import connectDB from "../db/loader.db.js";
import startServer from "./express.server.js";
import { initBoidMonitorJob } from "../jobs/boidMonitor.job.js";

const startApp = async () => {
  try {
    await connectDB();
    startServer();
    
    // Initialize BOID monitoring cron job
    initBoidMonitorJob();
    console.log("✅ BOID Monitor Job initialized");
  } catch (err) {
    console.error("Error starting the application:", err);
    process.exit(1); 
  }
};

export default startApp;
