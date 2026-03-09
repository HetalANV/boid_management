# BOID Upload API - Enhanced Response Format

## Problem Solved
If Excel file shows 5000 rows but API shows 4998 inserted, the response now clearly shows:
- **Total rows in file**: 5000 (actual data rows, excluding header/footer)
- **Invalid during parsing**: 2 (malformed rows, missing BOID, etc.)
- **Duplicates in database**: 0 (already exist)
- **Inserted**: 4998
- **Total skipped**: 2 (Invalid + Duplicates)

## API Response Structure

```json
{
  "statusCode": 200,
  "data": {
    "summary": {
      "totalFiles": 1,
      "successfulFiles": 1,
      "failedFiles": 0,
      "totalRowsInFiles": 5000,
      "totalValidParsed": 4998,
      "totalInvalidParsing": 2,
      "totalDuplicatesInDB": 0,
      "totalInserted": 4998,
      "totalSkipped": 2
    },
    "breakdown": {
      "description": "Skipped = Invalid rows during parsing + Duplicate rows in database",
      "invalidRowsParsing": 2,
      "duplicatesInDatabase": 0,
      "totalSkipped": 2
    },
    "fileDetails": [
      {
        "fileName": "boid_data.csv",
        "success": true,
        "totalRowsInFile": 5000,
        "validRowsParsed": 4998,
        "invalidRowsParsing": 2,
        "duplicatesInDB": 0,
        "inserted": 4998,
        "skipped": 2,
        "total": 4998
      }
    ]
  },
  "message": "BOID files processed successfully"
}
```

## Field Explanations

### Summary Level
- **totalRowsInFiles**: Total data rows found in all uploaded files (excluding header/footer)
- **totalValidParsed**: Rows that passed parsing validation
- **totalInvalidParsing**: Rows that failed parsing (malformed, missing BOID, etc.)
- **totalDuplicatesInDB**: Valid rows that already exist in database
- **totalInserted**: New records successfully inserted
- **totalSkipped**: Total rows not inserted (invalidParsing + duplicatesInDB)

### File Level (per file)
- **totalRowsInFile**: Actual data rows in this specific file
- **validRowsParsed**: Rows that passed parsing in this file
- **invalidRowsParsing**: Rows that failed parsing in this file
- **duplicatesInDB**: Valid rows from this file already in database
- **inserted**: New records inserted from this file
- **skipped**: Total not inserted from this file

## Example Scenarios

### Scenario 1: File with 5000 rows, 2 invalid, 0 duplicates
```
totalRowsInFiles: 5000
totalValidParsed: 4998
totalInvalidParsing: 2
totalDuplicatesInDB: 0
totalInserted: 4998
totalSkipped: 2
```
**Explanation**: 2 rows were malformed/missing BOID, rest inserted successfully

### Scenario 2: File with 5000 rows, 0 invalid, 500 duplicates
```
totalRowsInFiles: 5000
totalValidParsed: 5000
totalInvalidParsing: 0
totalDuplicatesInDB: 500
totalInserted: 4500
totalSkipped: 500
```
**Explanation**: All rows valid, but 500 BOIDs already exist in database

### Scenario 3: File with 5000 rows, 2 invalid, 500 duplicates
```
totalRowsInFiles: 5000
totalValidParsed: 4998
totalInvalidParsing: 2
totalDuplicatesInDB: 500
totalInserted: 4498
totalSkipped: 502
```
**Explanation**: 2 rows invalid + 500 duplicates = 502 total skipped

## Invalid Row Reasons Tracked
1. **Insufficient columns**: Less than 3 fields (BOID, STATUS, DATE)
2. **Missing BOID**: First field is empty
3. **Invalid date format**: Date cannot be parsed (logged as warning, still inserted with null date)

## Logs
Enhanced logging shows:
```
parseBoidFile: Total data rows: 5000, Valid: 4998, Invalid: 2 from /path/to/file.csv
processMultipleFiles: Completed - 1 successful, 0 failed, 4998 inserted, 2 skipped (2 invalid + 0 duplicates)
```
