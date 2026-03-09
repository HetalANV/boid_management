import { Sequelize } from "sequelize";

const boidSequelize = new Sequelize(
  process.env.E_KYC_DB_NAME,
  process.env.E_KYC_DB_USERNAME,
  process.env.E_KYC_DB_PASSWORD,
  {
    host: process.env.E_KYC_DB_HOST,
    dialect: "mssql",
    // Connection Pool Configuration
    pool: {
      max: 10,          // Maximum number of connections in pool
      min: 2,           // Minimum number of connections in pool
      acquire: 30000,   // Maximum time (ms) to try to get connection before throwing error
      idle: 10000,      // Maximum time (ms) that a connection can be idle before being released
    },

    dialectOptions: {
      options: {
        encrypt: true,
        trustServerCertificate: true,
        useUTC: false, // Don't convert dates to UTC - keep local time
        connectionTimeout: 30000, // Connection timeout in ms
        requestTimeout: 30000,    // Request timeout in ms
      },
    },

    timezone: '+00:00', // Adjust to your timezone if needed
    logging: false, // Set to console.log to debug SQL queries

    // Retry configuration
    retry: {
      max: 3, // Maximum retry attempts
    },
  }
);

export { boidSequelize };
