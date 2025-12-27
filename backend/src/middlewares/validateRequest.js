const { validationResult } = require('express-validator');
const ApiError = require('../utils/apiError');

/**
 * Middleware to validate request using express-validator
 * Must be placed after validation rules and before controller
 */
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const extractedErrors = errors.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
      value: err.value,
    }));

    // Create error message from first error
    const firstError = extractedErrors[0];
    const message = `Validation failed: ${firstError.message}`;

    throw new ApiError(message, 400);
  }

  next();
};

module.exports = { validateRequest };
