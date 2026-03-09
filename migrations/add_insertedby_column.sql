-- Migration: Add InsertedBy column to EKYC_InstaBOID table
-- Date: October 23, 2025
-- Description: Tracks which ERP user (by UID) uploaded each BOID record

USE [YourDatabaseName] -- Replace with your actual database name
GO

-- Add InsertedBy column
ALTER TABLE [dbo].[EKYC_InstaBOID]
ADD [InsertedBy] VARCHAR(50) NULL;
GO

-- Optional: Add index for faster queries by InsertedBy
CREATE NONCLUSTERED INDEX [IX_EKYC_InstaBOID_InsertedBy] 
ON [dbo].[EKYC_InstaBOID] ([InsertedBy])
INCLUDE ([BOID], [CDate]);
GO

-- Verify the column was added
SELECT 
    COLUMN_NAME, 
    DATA_TYPE, 
    CHARACTER_MAXIMUM_LENGTH, 
    IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = 'EKYC_InstaBOID'
ORDER BY ORDINAL_POSITION;
GO

PRINT 'Migration completed: InsertedBy column added successfully';
GO
