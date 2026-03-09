import EKYC_InstaBOID from "../models/boid.model.js";
import logger from "../logger/winston.logger.js";
import { bulkCreatedata, findAllData } from "../db/operations.db.js";
import { boidSequelize } from "../db/connection.db.js";
import { ApiError } from "../utils/apierror.util.js";
import { Op } from "sequelize";

/**
 * Bulk insert BOID records with deduplication
 * @param {Array} records - Array of BOID records to insert
 * @param {string} insertedBy - UID of the ERP user uploading the file
 * @param {Object} transaction - Sequelize transaction (optional)
 * @returns {Promise<Object>} Result with inserted, skipped, and total counts
 */
export const bulkInsertBoidRecords = async (
  records,
  insertedBy = null,
  transaction = null
) => {
  const t = transaction || (await boidSequelize.transaction());
  const shouldCommit = !transaction; // Only commit if we created the transaction

  try {
    if (!records || records.length === 0) {
      logger.warn("bulkInsertBoidRecords: No records to insert");
      return {
        inserted: 0,
        skipped: 0,
        total: 0,
      };
    }

    logger.info(
      `bulkInsertBoidRecords: Processing ${records.length} records`
    );

    // Extract all BOIDs from incoming records
    const incomingBoids = records.map((r) => r.BOID);

    // Query existing BOIDs in database (in one batch)
    const existingRecords = await findAllData(EKYC_InstaBOID, {
      where: {
        BOID: {
          [Op.in]: incomingBoids,
        },
      },
      attributes: ["BOID"],
      transaction: t,
    });

    // Create a Set of existing BOIDs for fast lookup
    const existingBoidSet = new Set(
      existingRecords.map((record) => record.BOID)
    );

    // Filter out duplicates
    const newRecords = records.filter(
      (record) => !existingBoidSet.has(record.BOID)
    );

    logger.info(
      `bulkInsertBoidRecords: Found ${existingRecords.length} existing records, inserting ${newRecords.length} new records`
    );

    let insertedCount = 0;
    if (newRecords.length > 0) {
      // Add InsertedBy and set ClientCode to null initially
      const recordsToInsert = newRecords.map((record) => ({
        ...record,
        ClientCode: null,
        InsertedBy: insertedBy,
      }));

      // Bulk insert with transaction
      const result = await bulkCreatedata(
        EKYC_InstaBOID,
        recordsToInsert,
        t
      );
      insertedCount = result.length;

      logger.info(
        `bulkInsertBoidRecords: Successfully inserted ${insertedCount} records`
      );
    }

    // Commit transaction if we created it
    if (shouldCommit) {
      await t.commit();
      logger.info("bulkInsertBoidRecords: Transaction committed");
    }

    return {
      inserted: insertedCount,
      skipped: existingRecords.length,
      total: records.length,
    };
  } catch (error) {
    // Rollback transaction if we created it
    if (shouldCommit) {
      await t.rollback();
      logger.error(
        `bulkInsertBoidRecords: Transaction rolled back - ${error.message}`
      );
    }

    logger.error(
      `bulkInsertBoidRecords: Error occurred - ${error.message}`
    );
    throw error instanceof ApiError
      ? error
      : new ApiError(
        500,
        "Failed to insert BOID records",
        [error.message],
        error.stack
      );
  }
};

/**
 * Process multiple files in parallel with Promise.all
 * @param {Array} fileRecordsArray - Array of {fileName, records, totalRows, validRows, invalidRows} objects
 * @param {string} insertedBy - UID of the ERP user uploading the file
 * @returns {Promise<Object>} Aggregate results
 */
export const processMultipleFiles = async (
  fileRecordsArray,
  insertedBy = null
) => {
  try {
    logger.info(
      `processMultipleFiles: Processing ${fileRecordsArray.length} files`
    );

    // Process all files in parallel using Promise.all
    const results = await Promise.all(
      fileRecordsArray.map(async (fileData) => {
        const transaction = await boidSequelize.transaction();
        try {
          const result = await bulkInsertBoidRecords(
            fileData.records,
            insertedBy,
            transaction
          );
          await transaction.commit();
          
          // Calculate total skipped: parsing failures + database duplicates
          const totalSkipped = fileData.invalidRows + result.skipped;
          
          return {
            fileName: fileData.fileName,
            success: true,
            totalRowsInFile: fileData.totalRows,
            validRowsParsed: fileData.validRows,
            invalidRowsParsing: fileData.invalidRows,
            duplicatesInDB: result.skipped,
            inserted: result.inserted,
            skipped: totalSkipped, // Total skipped = parsing failures + DB duplicates
            total: result.total,
          };
        } catch (error) {
          await transaction.rollback();
          logger.error(
            `processMultipleFiles: Failed to process ${fileData.fileName} - ${error.message}`
          );
          return {
            fileName: fileData.fileName,
            success: false,
            error: error.message,
            totalRowsInFile: fileData.totalRows,
            validRowsParsed: 0,
            invalidRowsParsing: fileData.invalidRows,
            duplicatesInDB: 0,
            inserted: 0,
            skipped: fileData.totalRows, // All rows skipped if processing failed
            total: fileData.totalRows,
          };
        }
      })
    );

    // Aggregate results
    const aggregated = results.reduce(
      (acc, result) => {
        acc.totalRowsInFiles += result.totalRowsInFile;
        acc.totalValidParsed += result.validRowsParsed;
        acc.totalInvalidParsing += result.invalidRowsParsing;
        acc.totalDuplicatesInDB += result.duplicatesInDB;
        acc.totalInserted += result.inserted;
        acc.totalSkipped += result.skipped;
        acc.totalRecords += result.total;
        if (result.success) {
          acc.successfulFiles++;
        } else {
          acc.failedFiles++;
        }
        return acc;
      },
      {
        totalRowsInFiles: 0,
        totalValidParsed: 0,
        totalInvalidParsing: 0,
        totalDuplicatesInDB: 0,
        totalInserted: 0,
        totalSkipped: 0,
        totalRecords: 0,
        successfulFiles: 0,
        failedFiles: 0,
        fileResults: results,
      }
    );

    logger.info(
      `processMultipleFiles: Completed - ${aggregated.successfulFiles} successful, ${aggregated.failedFiles} failed, ${aggregated.totalInserted} inserted, ${aggregated.totalSkipped} skipped (${aggregated.totalInvalidParsing} invalid + ${aggregated.totalDuplicatesInDB} duplicates)`
    );

    return aggregated;
  } catch (error) {
    logger.error(
      `processMultipleFiles: Error occurred - ${error.message}`
    );
    throw error instanceof ApiError
      ? error
      : new ApiError(
        500,
        "Failed to process files",
        [error.message],
        error.stack
      );
  }
};

/**
 * Get BOID summary statistics
 * @returns {Promise<Object>} Summary with total, used, unused counts
 */
export const getBoidSummary = async () => {
  try {
    logger.info("getBoidSummary: Fetching BOID statistics");

    const [totalCount, usedCount, unusedCount] = await Promise.all([
      EKYC_InstaBOID.count(),
      EKYC_InstaBOID.count({ where: { UsedStatus: "Yes" } }),
      EKYC_InstaBOID.count({ where: { UsedStatus: { [Op.or]: [null, "No"] } } }), //TODO : Fix UsedStatus count sometime we can use No ( the status value ) and sometimes null
    ]);

    logger.info(
      `getBoidSummary: Total: ${totalCount}, Used: ${usedCount}, Unused: ${unusedCount}`
    );

    return {
      total: totalCount,
      used: usedCount,
      unused: unusedCount,
      usagePercentage: totalCount > 0 ? ((usedCount / totalCount) * 100).toFixed(2) : 0,
    };
  } catch (error) {
    logger.error(`getBoidSummary: Error - ${error.message}`);
    throw new ApiError(500, "Failed to fetch BOID summary", [error.message]);
  }
};

/**
 * Get detailed BOID records with filters
 * @param {Object} filters - Filter options (status, startDate, endDate, insertedBy, page, limit)
 * @returns {Promise<Object>} Paginated BOID records
 */
export const getBoidRecords = async (filters = {}) => {
  try {
    const {
      status,
      startDate,
      endDate,
      insertedBy,
      page = 1,
      limit = 50,
      sortBy = "CDate",
      sortOrder = "DESC",
    } = filters;

    logger.info(`getBoidRecords: Fetching records with filters:`, filters);

    const whereClause = {};

    if (status) {
      //  whereClause.UsedStatus = status;
      console.log("Status filter applied:", status);
      if (typeof status === "string" && status.toLowerCase() === "no") {
        // Treat 'UNUSED' status as any of: null, No, or explicit UNUSED (case variants)
        whereClause[Op.or] = [
          { UsedStatus: null },
          { UsedStatus: "No" },
          // { UsedStatus: "UNUSED" },
        ];
      } else {
        whereClause.UsedStatus = status;
      }
    }

    if (startDate || endDate) {
      whereClause.CDate = {};
      if (startDate) whereClause.CDate[Op.gte] = new Date(startDate);
      if (endDate) whereClause.CDate[Op.lte] = new Date(endDate);
    }

    if (insertedBy) {
      whereClause.InsertedBy = insertedBy;
    }

    const offset = (page - 1) * limit;

    const { count, rows } = await EKYC_InstaBOID.findAndCountAll({
      where: whereClause,
      limit: parseInt(limit),
      offset: offset,
      order: [[sortBy, sortOrder]],
      attributes: [
        "RowID",
        "BOID",
        "Pan",
        "ClientCode",
        "UsedStatus",
        "InsertedBy",
        "CDate",
        "UDate",
        "updated_at",
      ],
    });

    logger.info(`getBoidRecords: Found ${count} total records, returning ${rows.length}`);

    return {
      records: rows,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(count / limit),
      },
    };
  } catch (error) {
    logger.error(`getBoidRecords: Error - ${error.message}`);
    throw new ApiError(500, "Failed to fetch BOID records", [error.message]);
  }
};

/**
 * Get BOID records for export (no pagination)
 * @param {Object} filters - Filter options (status, startDate, endDate, insertedBy)
 * @returns {Promise<Array>} Array of BOID records
 */
export const getBoidRecordsForExport = async (filters = {}) => {
  try {
    const { status, startDate, endDate, insertedBy } = filters;

    logger.info(`getBoidRecordsForExport: Fetching records for export with filters:`, filters);

    const whereClause = {};

    if (status) {
      console.log("Status filter applied:", status);
      if (typeof status === "string" && status.toLowerCase() === "no") {
        // Treat 'UNUSED' status as any of: null, No, or explicit UNUSED (case variants)
        whereClause[Op.or] = [
          { UsedStatus: null },
          { UsedStatus: "No" },
          // { UsedStatus: "UNUSED" },
        ];
      } else {
        whereClause.UsedStatus = status;
      }
    }

    if (startDate || endDate) {
      whereClause.CDate = {};
      if (startDate) whereClause.CDate[Op.gte] = new Date(startDate);
      if (endDate) whereClause.CDate[Op.lte] = new Date(endDate);
    }

    if (insertedBy) {
      whereClause.InsertedBy = insertedBy;
    }

    const records = await findAllData(EKYC_InstaBOID, {
      where: whereClause,
      order: [["CDate", "DESC"]],
      attributes: [
        "RowID",
        "BOID",
        "Pan",
        "ClientCode",
        "UsedStatus",
        "InsertedBy",
        "CDate",
        "UDate",
        "updated_at",
      ],
    });

    logger.info(`getBoidRecordsForExport: Fetched ${records.length} records for export`);

    return records;
  } catch (error) {
    logger.error(`getBoidRecordsForExport: Error - ${error.message}`);
    throw new ApiError(500, "Failed to fetch records for export", [error.message]);
  }
};

