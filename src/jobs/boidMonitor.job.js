import cron from 'node-cron';
import logger from '../logger/winston.logger.js';
import { Op } from 'sequelize';
import EKYC_InstaBOID from '../models/boid.model.js';

/**
 * Dummy function to send email notification
 * Replace this with actual email service implementation
 */
const sendEmailNotification = async (unusedCount) => {
  logger.info(`[EMAIL] Low BOID Alert: Only ${unusedCount} unused BOIDs remaining`);
  // TODO: Implement actual email sending logic
  // Example: await emailService.send({
  //   to: process.env.ADMIN_EMAIL,
  //   subject: 'Low BOID Alert',
  //   body: `Only ${unusedCount} unused BOIDs remaining`
  // });
};

/**
 * Dummy function to send push notification
 * Replace this with actual notification service implementation
 */
const sendPushNotification = async (unusedCount) => {
  logger.info(`[NOTIFICATION] Low BOID Alert: Only ${unusedCount} unused BOIDs remaining`);
  // TODO: Implement actual notification sending logic
  // Example: await notificationService.send({
  //   title: 'Low BOID Alert',
  //   message: `Only ${unusedCount} unused BOIDs remaining`,
  //   priority: 'high'
  // });
};

/**
 * Check unused BOID count and send alerts if below threshold
 */
const checkUnusedBoidCount = async () => {
  try {
    logger.info('BOID Monitor: Starting scheduled check for unused BOIDs');

    // Count unused BOIDs
    const unusedCount = await EKYC_InstaBOID.count({
      where: {
        UsedStatus: 'No'
      }
    });

    logger.info(`BOID Monitor: Found ${unusedCount} unused BOIDs`);

    // Check if below threshold
    const THRESHOLD = 50;
    if (unusedCount < THRESHOLD) {
      logger.warn(`BOID Monitor: Alert! Unused BOIDs (${unusedCount}) below threshold (${THRESHOLD})`);
      
      // Send notifications
      await Promise.all([
        sendEmailNotification(unusedCount),
        sendPushNotification(unusedCount)
      ]);

      logger.info('BOID Monitor: Alert notifications sent successfully');
    } else {
      logger.info(`BOID Monitor: Unused BOIDs (${unusedCount}) above threshold (${THRESHOLD}) - No alert needed`);
    }

  } catch (error) {
    logger.error(`BOID Monitor: Error checking unused BOIDs - ${error.message}`, {
      error: error.stack
    });
  }
};

/**
 * Initialize BOID monitoring cron job
 * Runs every day at 9:00 AM
 * Cron schedule format: * * * * * *
 * ┬ ┬ ┬ ┬ ┬ ┬
 * │ │ │ │ │ │
 * │ │ │ │ │ └ day of week (0 - 7) (0 or 7 is Sun)
 * │ │ │ │ └───── month (1 - 12)
 * │ │ │ └────────── day of month (1 - 31)
 * │ │ └─────────────── hour (0 - 23)
 * │ └──────────────────── minute (0 - 59)
 * └───────────────────────── second (0 - 59, OPTIONAL)
 */
export const initBoidMonitorJob = () => {
  // Run every day at 9:00 AM
  const cronSchedule = '0 9 * * *';
  
  cron.schedule(cronSchedule, async () => {
    await checkUnusedBoidCount();
  }, {
    scheduled: true,
    timezone: "Asia/Kolkata" // Adjust timezone as needed
  });

  logger.info(`BOID Monitor Job: Initialized - Will run daily at 9:00 AM (IST)`);
  
  // Optional: Run immediately on startup for testing
  // Uncomment the line below if you want to check BOIDs immediately when server starts
  // checkUnusedBoidCount();
};

/**
 * Manual trigger function for testing
 * Can be called via API endpoint for manual checks
 */
export const triggerBoidCheck = async () => {
  logger.info('BOID Monitor: Manual check triggered');
  await checkUnusedBoidCount();
};

export default {
  initBoidMonitorJob,
  triggerBoidCheck
};
