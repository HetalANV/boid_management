import fs from "fs";
import readline from "readline";
import logger from "../logger/winston.logger.js";
import { ApiError } from "./apierror.util.js";

/**
 * Parse CSV or TXT file with BOID data
 * Format: BOID~STATUS~DATE~ OR BOID,STATUS,DATE,
 * Supports both tilde (~) and comma (,) delimiters
 * Skips first and last rows
 * @param {string} filePath - Path to the file
 * @returns {Promise<Object>} Object with {records: Array, totalRows: number, invalidRows: number}
 */
export const parseBoidFile = async (filePath) => {
  return new Promise((resolve, reject) => {
    const records = [];
    const invalidRows = [];
    const fileStream = fs.createReadStream(filePath);
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity,
    });

    let lineNumber = 0;
    let firstLine = null;
    const dataLines = [];

    rl.on("line", (line) => {
      lineNumber++;
      const trimmedLine = line.trim();

      if (!trimmedLine) {
        return; // Skip empty lines (don't count)
      }

      if (lineNumber === 1) {
        firstLine = trimmedLine; // Store first line to skip later
        return;
      }

      // Store all other lines
      dataLines.push(trimmedLine);
    });

    rl.on("close", () => {
      try {
        // Remove last line (footer)
        let lastLine = null;
        if (dataLines.length > 0) {
          lastLine = dataLines.pop();
        }

        const totalDataRows = dataLines.length; // Count of actual data rows (excluding header/footer)

        // Parse each data line
        dataLines.forEach((line, index) => {
          // Detect delimiter: comma or tilde
          const delimiter = line.includes(',') ? ',' : '~';
          const parts = line.split(delimiter).map(part => part.trim());

          if (parts.length < 3) {
            logger.warn(
              `parseBoidFile: Skipping malformed line ${
                index + 2
              } - insufficient columns: ${line}`
            );
            invalidRows.push({
              lineNumber: index + 2,
              reason: 'Insufficient columns',
              content: line
            });
            return;
          }

          const boid = parts[0]?.trim();
          let usedStatus = parts[1]?.trim() || "No";
          const dateStr = parts[2]?.trim();

          if (!boid) {
            logger.warn(
              `parseBoidFile: Skipping line ${index + 2} - missing BOID: ${line}`
            );
            invalidRows.push({
              lineNumber: index + 2,
              reason: 'Missing BOID',
              content: line
            });
            return;
          }

          // Map legacy status values to new format
          if (usedStatus.toUpperCase() === "UNUSED") {
            usedStatus = "No";
          } else if (usedStatus.toUpperCase() === "USED") {
            usedStatus = "Yes";
          } else if (usedStatus.toUpperCase() !== "YES" && usedStatus.toUpperCase() !== "NO") {
            // Default to "No" if unrecognized
            usedStatus = "No";
          }

          // Parse date and convert to MSSQL datetime string format
          let formattedDate = null;
          if (dateStr) {
            let dateObj = null;
            
            // Format 1: DDMMYYYY (e.g., 24092025)
            if (dateStr.length === 8 && /^\d{8}$/.test(dateStr)) {
              const day = parseInt(dateStr.substring(0, 2));
              const month = parseInt(dateStr.substring(2, 4)) - 1;
              const year = parseInt(dateStr.substring(4, 8));
              dateObj = new Date(year, month, day, 0, 0, 0, 0);
            }
            // Format 2: Already in correct format (e.g., 2024-05-03 15:09:10.397)
            else if (dateStr.match(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/)) {
              formattedDate = dateStr; // Already in correct format
            }
            // Format 3: Other formats, convert to Date object
            else {
              dateObj = new Date(dateStr);
            }

            // Convert Date object to MSSQL datetime string: YYYY-MM-DD HH:MM:SS.mmm
            if (dateObj && !isNaN(dateObj.getTime())) {
              const year = dateObj.getFullYear();
              const month = String(dateObj.getMonth() + 1).padStart(2, '0');
              const day = String(dateObj.getDate()).padStart(2, '0');
              const hours = String(dateObj.getHours()).padStart(2, '0');
              const minutes = String(dateObj.getMinutes()).padStart(2, '0');
              const seconds = String(dateObj.getSeconds()).padStart(2, '0');
              const ms = String(dateObj.getMilliseconds()).padStart(3, '0');
              formattedDate = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}.${ms}`;
            } else if (!formattedDate && dateStr) {
              logger.warn(
                `parseBoidFile: Invalid date format at line ${
                  index + 2
                }: ${dateStr}`
              );
            }
          }

          records.push({
            BOID: boid,
            UsedStatus: usedStatus,
            CDate: formattedDate,
            UDate: formattedDate,
          });
        });

        logger.info(
          `parseBoidFile: Total data rows: ${totalDataRows}, Valid: ${records.length}, Invalid: ${invalidRows.length} from ${filePath}`
        );
        
        resolve({
          records,
          totalRows: totalDataRows,
          validRows: records.length,
          invalidRows: invalidRows.length,
          invalidRowDetails: invalidRows
        });
      } catch (error) {
        logger.error(`parseBoidFile: Error parsing file - ${error.message}`);
        reject(
          new ApiError(500, "Error parsing BOID file", [error.message])
        );
      }
    });

    rl.on("error", (error) => {
      logger.error(
        `parseBoidFile: Error reading file ${filePath} - ${error.message}`
      );
      reject(new ApiError(500, "Error reading file", [error.message]));
    });
  });
};

/**
 * Delete uploaded file after processing
 * @param {string} filePath - Path to file to delete
 */
export const deleteFile = async (filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      logger.info(`deleteFile: Deleted file ${filePath}`);
    }
  } catch (error) {
    logger.error(`deleteFile: Failed to delete ${filePath} - ${error.message}`);
  }
};
