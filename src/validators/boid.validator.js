import joi from 'joi';

/**
 * Validator for BOID file upload query parameters
 * Can be used for optional source tracking or metadata
 */
export const boidUploadQueryValidator = joi.object({
  source: joi.string().valid('erp').optional().messages({
    'string.base': 'Source must be a string',
    'any.only': 'Source must be one of: manual, automated, bulk, api'
  })
});

/**
 * Validator for BOID file upload body parameters
 * Can be used if additional metadata is sent with the upload
 */
export const boidUploadBodyValidator = joi.object({
  source: joi.string().valid('manual', 'automated', 'bulk', 'api').optional().messages({
    'string.base': 'Source must be a string',
    'any.only': 'Source must be one of: manual, automated, bulk, api'
  }),
  description: joi.string().max(500).optional().messages({
    'string.base': 'Description must be a string',
    'string.max': 'Description cannot exceed 500 characters'
  }),
  notes: joi.string().max(1000).optional().messages({
    'string.base': 'Notes must be a string',
    'string.max': 'Notes cannot exceed 1000 characters'
  })
}).unknown(false); // Don't allow unknown fields

/**
 * Custom Joi validator for file objects
 * Note: This validates req.files after multer has processed them
 */
export const validateUploadedFiles = (req, res, next) => {
  const files = req.files;

  // Check if files exist
  if (!files || files.length === 0) {
    return res.status(400).json({
      success: false,
      message: 'No files uploaded',
      errors: ['At least one file is required']
    });
  }

  // Validate each file
  const errors = [];
  const allowedMimeTypes = ['text/csv', 'text/plain'];
  const allowedExtensions = ['.csv', '.txt'];
  const maxFileSize = 10 * 1024 * 1024; // 10 MB

  files.forEach((file, index) => {
    // Check file size
    if (file.size > maxFileSize) {
      errors.push(`File ${index + 1} (${file.originalname}): Size exceeds 10MB limit`);
    }

    // Check mime type
    if (!allowedMimeTypes.includes(file.mimetype)) {
      errors.push(`File ${index + 1} (${file.originalname}): Invalid type. Only CSV and TXT files allowed`);
    }

    // Check file extension
    const hasValidExtension = allowedExtensions.some(ext =>
      file.originalname.toLowerCase().endsWith(ext)
    );
    if (!hasValidExtension) {
      errors.push(`File ${index + 1} (${file.originalname}): Invalid extension. Only .csv and .txt allowed`);
    }

    // Check if file has content
    if (file.size === 0) {
      errors.push(`File ${index + 1} (${file.originalname}): File is empty`);
    }
  });

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'File validation failed',
      errors: errors
    });
  }

  next();
};

/**
 * Schema for validating individual BOID record structure
 * Useful for API endpoints that accept JSON BOID data
 */
export const boidRecordValidator = joi.object({
  BOID: joi.string().length(16).pattern(/^\d+$/).required().messages({
    'string.base': 'BOID must be a string',
    'string.empty': 'BOID is required',
    'string.length': 'BOID must be exactly 16 characters',
    'string.pattern.base': 'BOID must contain only digits',
    'any.required': 'BOID is required'
  }),
  UsedStatus: joi.string().valid('Yes', 'No').default('No').messages({
    'string.base': 'UsedStatus must be a string',
    'any.only': 'UsedStatus must be either Yes or No'
  }),
  CDate: joi.date().optional().messages({
    'date.base': 'CDate must be a valid date'
  }),
  UDate: joi.date().optional().messages({
    'date.base': 'UDate must be a valid date'
  }),
  Pan: joi.string().length(10).optional().messages({
    'string.base': 'PAN must be a string',
    'string.length': 'PAN must be exactly 10 characters'
  }),
  ClientCode: joi.string().max(10).optional().messages({
    'string.base': 'ClientCode must be a string',
    'string.max': 'ClientCode cannot exceed 10 characters'
  })
});

/**
 * Validator for bulk BOID records array
 */
export const boidBulkRecordsValidator = joi.object({
  records: joi.array().items(boidRecordValidator).min(1).max(1000).required().messages({
    'array.base': 'Records must be an array',
    'array.min': 'At least one record is required',
    'array.max': 'Cannot process more than 1000 records at once',
    'any.required': 'Records array is required'
  }),
  source: joi.string().optional()
});

/**
 * Validator for BOID records query parameters
 * Used for fetching detailed records with filters and pagination
 */
export const boidRecordsQueryValidator = joi.object({
  source: joi.string().valid('erp').optional().messages({
    'string.base': 'Source must be a string',
    'any.only': 'Source must be one of: manual, automated, bulk, api'
  }),
  status: joi.string().valid('Yes', 'No').optional().messages({
    'string.base': 'Status must be a string',
    'any.only': 'Status must be either Yes or No'
  }),
  startDate: joi.date().iso().optional().messages({
    'date.base': 'Start date must be a valid date',
    'date.format': 'Start date must be in ISO format'
  }),
  endDate: joi.date().iso().min(joi.ref('startDate')).optional().messages({
    'date.base': 'End date must be a valid date',
    'date.format': 'End date must be in ISO format',
    'date.min': 'End date must be after start date'
  }),
  insertedBy: joi.string().max(50).optional().messages({
    'string.base': 'InsertedBy must be a string',
    'string.max': 'InsertedBy cannot exceed 50 characters'
  }),
  page: joi.number().integer().min(1).default(1).optional().messages({
    'number.base': 'Page must be a number',
    'number.integer': 'Page must be an integer',
    'number.min': 'Page must be at least 1'
  }),
  limit: joi.number().integer().min(1).max(1000).default(50).optional().messages({
    'number.base': 'Limit must be a number',
    'number.integer': 'Limit must be an integer',
    'number.min': 'Limit must be at least 1',
    'number.max': 'Limit cannot exceed 1000'
  }),
  sortBy: joi.string().valid('RowID', 'BOID', 'CDate', 'UDate', 'UsedStatus', 'InsertedBy', 'updated_at').default('RowID').optional().messages({
    'string.base': 'SortBy must be a string',
    'any.only': 'SortBy must be one of: RowID, BOID, CDate, UDate, UsedStatus, InsertedBy, updated_at'
  }),
  sortOrder: joi.string().valid('ASC', 'DESC').default('DESC').optional().messages({
    'string.base': 'SortOrder must be a string',
    'any.only': 'SortOrder must be either ASC or DESC'
  })
}).unknown(false);

/**
 * Validator for BOID export query parameters
 * Used for exporting records to CSV with filters
 */
export const boidExportQueryValidator = joi.object({
  source: joi.string().valid('erp').optional().messages({
    'string.base': 'Source must be a string',
    'any.only': 'Source must be one of: manual, automated, bulk, api'
  }),
  status: joi.string().valid('Yes', 'No').optional().messages({
    'string.base': 'Status must be a string',
    'any.only': 'Status must be either Yes or No'
  }),
  startDate: joi.date().iso().optional().messages({
    'date.base': 'Start date must be a valid date',
    'date.format': 'Start date must be in ISO format'
  }),
  endDate: joi.date().iso().min(joi.ref('startDate')).optional().messages({
    'date.base': 'End date must be a valid date',
    'date.format': 'End date must be in ISO format',
    'date.min': 'End date must be after start date'
  }),
  insertedBy: joi.string().max(50).optional().messages({
    'string.base': 'InsertedBy must be a string',
    'string.max': 'InsertedBy cannot exceed 50 characters'
  })
}).unknown(false);
