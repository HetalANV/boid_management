import logger from "../logger/winston.logger.js";
import { ApiError } from "../utils/apierror.util.js";
import { ApiResponse } from "../utils/apiResponse.util.js";
import { parseBoidFile, deleteFile } from "../utils/fileParser.util.js";
import { 
  processMultipleFiles, 
  getBoidSummary, 
  getBoidRecords,
  getBoidRecordsForExport 
} from "../services/boid.service.js";
import { triggerBoidCheck } from "../jobs/boidMonitor.job.js";

/**
 * Upload and process BOID file(s)
 * Handles multiple files in parallel
 * Skips first and last rows, parses BOID~STATUS~DATE format
 * Deduplicates against existing records
 */
export const uploadBoidFile = async (req, res, next) => {
  try {
    const { UID } = req.user.user;
    const ipAddress = req.ip || req.connection.remoteAddress;

    // Get uploaded files (upload.any() puts files in req.files array)
    const files = req.files;

    if (!files || files.length === 0) {
      throw new ApiError(400, "No files uploaded");
    }

    logger.info(
      `uploadBoidFile: Processing ${files.length} file(s) for user ${UID} from IP ${ipAddress}`
    );

    // Parse all files in parallel
    const parsePromises = files.map(async (file) => {
      try {
        const parseResult = await parseBoidFile(file.path);
        return {
          fileName: file.originalname,
          filePath: file.path,
          records: parseResult.records,
          totalRows: parseResult.totalRows,
          validRows: parseResult.validRows,
          invalidRows: parseResult.invalidRows,
          invalidRowDetails: parseResult.invalidRowDetails,
          success: true,
        };
      } catch (error) {
        logger.error(
          `uploadBoidFile: Failed to parse ${file.originalname} - ${error.message}`
        );
        return {
          fileName: file.originalname,
          filePath: file.path,
          records: [],
          totalRows: 0,
          validRows: 0,
          invalidRows: 0,
          invalidRowDetails: [],
          success: false,
          error: error.message,
        };
      }
    });

    const parsedFiles = await Promise.all(parsePromises);

    // Filter out failed files
    const successfulParsedFiles = parsedFiles.filter((f) => f.success);
    const failedParsedFiles = parsedFiles.filter((f) => !f.success);

    if (successfulParsedFiles.length === 0) {
      // Clean up uploaded files
      await Promise.all(files.map((f) => deleteFile(f.path)));
      throw new ApiError(
        400,
        "All files failed to parse",
        failedParsedFiles.map((f) => ({
          file: f.fileName,
          error: f.error,
        }))
      );
    }

    // Process all files and insert to database
    const result = await processMultipleFiles(
      successfulParsedFiles,
      UID
    );

    // Clean up uploaded files after processing
    await Promise.all(files.map((f) => deleteFile(f.path)));

    logger.info(
      `uploadBoidFile: Completed processing for user ${UID}. Rows in files: ${result.totalRowsInFiles}, Inserted: ${result.totalInserted}, Skipped: ${result.totalSkipped} (Invalid: ${result.totalInvalidParsing}, Duplicates: ${result.totalDuplicatesInDB})`
    );

    // Prepare response
    const responseData = {
      summary: {
        totalFiles: files.length,
        successfulFiles: result.successfulFiles,
        failedFiles: result.failedFiles + failedParsedFiles.length,
        totalRowsInFiles: result.totalRowsInFiles,
        totalValidParsed: result.totalValidParsed,
        totalInvalidParsing: result.totalInvalidParsing,
        totalDuplicatesInDB: result.totalDuplicatesInDB,
        totalInserted: result.totalInserted,
        totalSkipped: result.totalSkipped,
      },
      breakdown: {
        description: "Skipped = Invalid rows during parsing + Duplicate rows in database",
        invalidRowsParsing: result.totalInvalidParsing,
        duplicatesInDatabase: result.totalDuplicatesInDB,
        totalSkipped: result.totalSkipped
      },
      fileDetails: [
        ...result.fileResults,
        ...failedParsedFiles.map((f) => ({
          fileName: f.fileName,
          success: false,
          error: f.error,
          totalRowsInFile: f.totalRows || 0,
          validRowsParsed: 0,
          invalidRowsParsing: f.invalidRows || 0,
          duplicatesInDB: 0,
          inserted: 0,
          skipped: f.totalRows || 0,
          total: f.totalRows || 0,
        })),
      ],
    };

    res
      .status(200)
      .json(
        new ApiResponse(
          200,
          responseData,
          "BOID files processed successfully"
        )
      );
  } catch (error) {
    logger.error(`uploadBoidFile: Error - ${error.message}`);
    next(error);
  }
};

/**
 * Get BOID summary dashboard
 * Returns total, used, unused counts and usage percentage
 */
export const getBoidDashboard = async (req, res, next) => {
  try {
    logger.info("getBoidDashboard: Fetching dashboard summary");

    const summary = await getBoidSummary();

    res
      .status(200)
      .json(
        new ApiResponse(200, summary, "Dashboard summary fetched successfully")
      );
  } catch (error) {
    logger.error(`getBoidDashboard: Error - ${error.message}`);
    next(error);
  }
};

/**
 * Get detailed BOID records with filters
 * Supports pagination and filtering by status, date, user
 */
export const getBoidDetails = async (req, res, next) => {
  try {
    const { status, startDate, endDate, insertedBy, page, limit, sortBy, sortOrder } = req.query;

    logger.info("getBoidDetails: Fetching detailed records with filters");

    const result = await getBoidRecords({
      status,
      startDate,
      endDate,
      insertedBy,
      page,
      limit,
      sortBy,
      sortOrder,
    });

    res
      .status(200)
      .json(
        new ApiResponse(200, result, "BOID records fetched successfully")
      );
  } catch (error) {
    logger.error(`getBoidDetails: Error - ${error.message}`);
    next(error);
  }
};

/**
 * Export BOID records to CSV
 * Filters by status, date, and user
 */
export const exportBoidRecords = async (req, res, next) => {
  try {
    const { status, startDate, endDate, insertedBy } = req.query;

    logger.info("exportBoidRecords: Exporting records to CSV");

    const records = await getBoidRecordsForExport({
      status,
      startDate,
      endDate,
      insertedBy,
    });

    if (records.length === 0) {
      throw new ApiError(404, "No records found for export with given filters");
    }

    // Convert records to CSV format
    const headers = [
      "RowID",
      "BOID",
      "Pan",
      "ClientCode",
      "UsedStatus",
      "InsertedBy",
      "CDate",
      "UDate",
      "UpdatedAt"
    ];

    const csvRows = [headers.join(",")];

    records.forEach((record) => {
      const values = [
        record.RowID,
        record.BOID,
        record.Pan || "",
        record.ClientCode || "",
        record.UsedStatus || "",
        record.InsertedBy || "",
        record.CDate || "",
        record.UDate || "",
        record.updated_at || "",
      ];
      csvRows.push(values.join(","));
    });

    const csvContent = csvRows.join("\n");

    // Convert CSV content to base64
    const base64Content = Buffer.from(csvContent, 'utf-8').toString('base64');
    
    const filename = `BOID_Export_${status || 'All'}_${new Date().toISOString().split('T')[0]}.csv`;

    logger.info(`exportBoidRecords: Exported ${records.length} records to ${filename}`);

    res
      .status(200)
      .json(
        new ApiResponse(
          200,
          {
            filename: filename,
            content: base64Content,
            mimeType: 'text/csv',
            recordCount: records.length
          },
          "BOID records exported successfully"
        )
      );
  } catch (error) {
    logger.error(`exportBoidRecords: Error - ${error.message}`);
    next(error);
  }
};

/**
 * Manually trigger BOID count check
 * Useful for testing the monitoring job
 */
export const checkBoidAvailability = async (req, res, next) => {
  try {
    logger.info("checkBoidAvailability: Manual check triggered");

    await triggerBoidCheck();

    res
      .status(200)
      .json(
        new ApiResponse(
          200,
          null,
          "BOID availability check completed. Check logs for details."
        )
      );
  } catch (error) {
    logger.error(`checkBoidAvailability: Error - ${error.message}`);
    next(error);
  }
};