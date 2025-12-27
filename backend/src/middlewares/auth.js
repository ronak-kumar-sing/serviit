const jwt = require('jsonwebtoken');
const User = require('../models/User');
const jwtConfig = require('../config/jwt');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Protect routes - verify JWT access token
 */
exports.authenticate = asyncHandler(async (req, res, next) => {
  let token;

  // Check for token in Authorization header
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw ApiError.unauthorized('Access denied. No token provided. Please login.');
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, jwtConfig.accessToken.secret);

    // Get user from token
    const user = await User.findById(decoded.id);

    if (!user) {
      throw ApiError.unauthorized('User not found. Please login again.');
    }

    if (!user.isActive) {
      throw ApiError.forbidden('Account is deactivated. Please contact support.');
    }

    // Check if user changed password after token was issued
    if (user.changedPasswordAfter && user.changedPasswordAfter(decoded.iat)) {
      throw ApiError.unauthorized('Password recently changed. Please login again.');
    }

    // Attach user to request
    req.user = {
      id: user._id,
      role: user.role,
      email: user.email,
      phone: user.user_phone,
      firstName: user.firstName,
      lastName: user.lastName,
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      throw ApiError.unauthorized('Invalid token. Please login again.');
    }
    if (error.name === 'TokenExpiredError') {
      throw ApiError.unauthorized('Token expired. Please refresh your token or login again.');
    }
    throw error;
  }
});

/**
 * Optional authentication - doesn't require token but attaches user if present
 */
exports.optionalAuth = asyncHandler(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, jwtConfig.accessToken.secret);
      const user = await User.findById(decoded.id);

      if (user && user.isActive) {
        req.user = {
          id: user._id,
          role: user.role,
          email: user.email,
          phone: user.user_phone,
          firstName: user.firstName,
          lastName: user.lastName,
        };
      }
    } catch (error) {
      // Token invalid or expired, but we don't throw error for optional auth
      req.user = null;
    }
  }

  next();
});
