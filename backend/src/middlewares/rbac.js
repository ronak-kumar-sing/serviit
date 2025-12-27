const User = require('../models/User');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Restrict route access to specific roles
 * @param  {...string} roles - Allowed roles (e.g., 'admin', 'provider', 'customer')
 */
exports.restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      throw ApiError.unauthorized('Authentication required');
    }

    if (!roles.includes(req.user.role)) {
      throw ApiError.forbidden(
        `Access denied. This action requires one of the following roles: ${roles.join(', ')}`
      );
    }
    next();
  };
};

/**
 * Check if provider is approved (for provider-only actions)
 */
exports.checkProviderApproval = asyncHandler(async (req, res, next) => {
  if (!req.user) {
    throw ApiError.unauthorized('Authentication required');
  }

  // Skip check for non-providers
  if (req.user.role !== 'provider') {
    return next();
  }

  const user = await User.findById(req.user.id);

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  if (!user.providerProfile?.isApproved) {
    throw ApiError.forbidden(
      'Your provider account is pending approval. Please wait for admin verification.'
    );
  }

  next();
});

/**
 * Check if user owns the resource or is admin
 * @param {string} modelName - Name of the model (e.g., 'Booking', 'Service')
 * @param {string} userField - Field name that contains user ID (e.g., 'customer', 'provider')
 */
exports.checkOwnership = (modelName, userField = 'user') => {
  return asyncHandler(async (req, res, next) => {
    const Model = require(`../models/${modelName}`);
    const resourceId = req.params.id;

    const resource = await Model.findById(resourceId);

    if (!resource) {
      throw ApiError.notFound(`${modelName} not found`);
    }

    // Admin can access everything
    if (req.user.role === 'admin') {
      req.resource = resource;
      return next();
    }

    // Check if user owns the resource
    const ownerId = resource[userField]?.toString();
    if (ownerId !== req.user.id.toString()) {
      throw ApiError.forbidden('You do not have permission to access this resource');
    }

    req.resource = resource;
    next();
  });
};

/**
 * Check admin permissions for specific actions
 * @param {string} permission - Required permission (e.g., 'verify_providers', 'manage_users')
 */
exports.checkAdminPermission = (permission) => {
  return asyncHandler(async (req, res, next) => {
    if (req.user.role !== 'admin') {
      throw ApiError.forbidden('Admin access required');
    }

    const admin = await User.findById(req.user.id);

    if (!admin) {
      throw ApiError.notFound('Admin not found');
    }

    if (!admin.adminProfile?.permissions?.includes(permission)) {
      throw ApiError.forbidden(`You do not have the '${permission}' permission`);
    }

    next();
  });
};
