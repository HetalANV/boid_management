import { ApiError } from "../utils/apierror.util.js";
import logger from "../logger/winston.logger.js";

/**
 * Validate uploaded files for BOID processing
 * Ensures files are CSV or TXT format
 */
export const validateBoidFiles = (req, res, next) => {
  try {
    const files = req.files;

    if (!files || files.length === 0) {
      throw new ApiError(400, "No files uploaded. Please upload at least one CSV or TXT file.");
    }

    // Check each file type
    const allowedMimeTypes = ["text/csv", "text/plain"];
    const allowedExtensions = [".csv", ".txt"];

    const invalidFiles = files.filter((file) => {
      const isValidMimeType = allowedMimeTypes.includes(file.mimetype);
      const hasValidExtension = allowedExtensions.some((ext) =>
        file.originalname.toLowerCase().endsWith(ext)
      );

      return !isValidMimeType && !hasValidExtension;
    });

    if (invalidFiles.length > 0) {
      const invalidFileNames = invalidFiles.map((f) => f.originalname).join(", ");
      throw new ApiError(
        400,
        `Invalid file type(s): ${invalidFileNames}. Only CSV and TXT files are allowed for BOID uploads.`
      );
    }

    logger.info(
      `validateBoidFiles: Validated ${files.length} file(s) - ${files
        .map((f) => f.originalname)
        .join(", ")}`
    );

    next();
  } catch (error) {
    next(error);
  }
};
