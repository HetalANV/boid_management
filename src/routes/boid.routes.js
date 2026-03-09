import express from 'express';
const router = express.Router();
import { upload } from '../middlewares/multer.middleware.js';
import { validate } from '../middlewares/validation.middleware.js';
import { verifyERPUser } from '../middlewares/auth.middleware.js';
import { 
  uploadBoidFile, 
  getBoidDashboard, 
  getBoidDetails, 
  exportBoidRecords,
  checkBoidAvailability 
} from '../controllers/boid.controller.js';
import { 
  boidUploadQueryValidator, 
  validateUploadedFiles,
  boidRecordsQueryValidator,
  boidExportQueryValidator
} from '../validators/boid.validator.js';

/**
 * @swagger
 * /boid:
 *   post:
 *     summary: Upload BOID CSV/TXT files
 *     description: |
 *       Upload one or more CSV/TXT files containing BOID records. 
 *       Supported formats:
 *       - BOID~STATUS~DATE~ (tilde-delimited)
 *       - BOID,STATUS,DATE, (comma-delimited)
 *       
 *       Status values: USED/Yes or UNUSED/No (case-insensitive)
 *       Date format: DDMMYYYY (e.g., 10112025 for Nov 10, 2025)
 *       
 *       First and last rows are automatically skipped.
 *       Trailing spaces are handled automatically.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: source
 *         schema:
 *           type: string
 *           enum: [manual, automated, bulk, api]
 *         description: Source of the upload
 *       - in: query
 *         name: batchId
 *         schema:
 *           type: string
 *         description: Optional batch identifier
 *     requestBody:
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *               source:
 *                 type: string
 *                 enum: [manual, automated, bulk, api]
 *               description:
 *                 type: string
 *                 maxLength: 500
 *     responses:
 *       200:
 *         description: Files processed successfully
 *       400:
 *         description: Invalid file format or no files uploaded
 *       401:
 *         description: Unauthorized
 */
router.route('/boid-upload')
    .post(
      verifyERPUser,
      upload.any(),
      validate({ query: boidUploadQueryValidator}),
      validateUploadedFiles,
      uploadBoidFile
    );

/**
 * @swagger
 * /boid/summary:
 *   get:
 *     summary: Get BOID dashboard summary
 *     description: Returns total count, used count, unused count, and usage percentage of BOIDs
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Summary fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 total:
 *                   type: number
 *                 used:
 *                   type: number
 *                 unused:
 *                   type: number
 *                 usagePercentage:
 *                   type: number
 *       401:
 *         description: Unauthorized
 */
router.route('/boid/summary')
    .get(
      verifyERPUser,
      getBoidDashboard
    );

/**
 * @swagger
 * /boid/records:
 *   get:
 *     summary: Get detailed BOID records
 *     description: Returns paginated BOID records with filters for status, date range, and user
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Yes, No]
 *         description: Filter by status
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter records from this date (ISO format)
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter records until this date (ISO format)
 *       - in: query
 *         name: insertedBy
 *         schema:
 *           type: string
 *         description: Filter by user who uploaded the records
 *       - in: query
 *         name: page
 *         schema:
 *           type: number
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           default: 50
 *           maximum: 1000
 *         description: Records per page
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [RowID, BOID, CDate, UDate, UsedStatus, InsertedBy, updated_at]
 *           default: RowID
 *         description: Field to sort by
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [ASC, DESC]
 *           default: DESC
 *         description: Sort order
 *     responses:
 *       200:
 *         description: Records fetched successfully
 *       401:
 *         description: Unauthorized
 */
router.route('/boid/records')
    .get(
      verifyERPUser,
      validate({ query: boidRecordsQueryValidator }),
      getBoidDetails
    );

/**
 * @swagger
 * /boid/export:
 *   get:
 *     summary: Export BOID records to CSV
 *     description: Downloads all BOID records matching filters as a CSV file
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Yes, No]
 *         description: Filter by status
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter records from this date (ISO format)
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter records until this date (ISO format)
 *       - in: query
 *         name: insertedBy
 *         schema:
 *           type: string
 *         description: Filter by user who uploaded the records
 *     responses:
 *       200:
 *         description: CSV file downloaded successfully
 *         content:
 *           text/csv:
 *             schema:
 *               type: string
 *               format: binary
 *       404:
 *         description: No records found for export
 *       401:
 *         description: Unauthorized
 */
router.route('/boid/export')
    .get(
      verifyERPUser,
      validate({ query: boidExportQueryValidator }),
      exportBoidRecords
    );

/**
 * @swagger
 * /boid/check-availability:
 *   post:
 *     summary: Manually trigger BOID availability check
 *     description: Triggers the monitoring job to check unused BOID count and send alerts if below threshold (50)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: BOID check completed successfully
 *       401:
 *         description: Unauthorized
 */
router.route('/boid/check-availability')
    .post(
      verifyERPUser,
      checkBoidAvailability
    );

export default router;

