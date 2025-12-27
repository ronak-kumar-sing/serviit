const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/rbac');
const { body, param, query } = require('express-validator');
const { validateRequest } = require('../middlewares/validateRequest');

// All admin routes require authentication and admin role
router.use(authenticate, restrictTo('admin'));

// ================== PLATFORM STATS ==================

// Get platform statistics
router.get('/stats', adminController.getPlatformStats);

// ================== PROVIDER MANAGEMENT ==================

// Get pending provider approvals
router.get('/providers/pending', adminController.getPendingProviders);

// Get provider details for approval
router.get(
  '/providers/:providerId',
  param('providerId').isMongoId().withMessage('Valid provider ID required'),
  validateRequest,
  adminController.getProviderDetails
);

// Approve provider
router.post(
  '/providers/:providerId/approve',
  param('providerId').isMongoId().withMessage('Valid provider ID required'),
  validateRequest,
  adminController.approveProvider
);

// Reject provider
router.post(
  '/providers/:providerId/reject',
  [
    param('providerId').isMongoId().withMessage('Valid provider ID required'),
    body('reason').notEmpty().withMessage('Rejection reason is required'),
  ],
  validateRequest,
  adminController.rejectProvider
);

// ================== USER MANAGEMENT ==================

// Get all users
router.get(
  '/users',
  [
    query('role').optional().isIn(['customer', 'provider', 'admin']).withMessage('Invalid role'),
    query('isActive').optional().isIn(['true', 'false']),
    query('isApproved').optional().isIn(['true', 'false']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
  ],
  validateRequest,
  adminController.getAllUsers
);

// Get user by ID
router.get(
  '/users/:userId',
  param('userId').isMongoId().withMessage('Valid user ID required'),
  validateRequest,
  adminController.getUserById
);

// Toggle user status (suspend/activate)
router.post(
  '/users/:userId/toggle-status',
  [
    param('userId').isMongoId().withMessage('Valid user ID required'),
    body('reason').optional().isString(),
  ],
  validateRequest,
  adminController.toggleUserStatus
);

// ================== CATEGORY MANAGEMENT ==================

// Get all categories
router.get('/categories', adminController.getAllCategories);

// Create category
router.post(
  '/categories',
  [
    body('name').notEmpty().trim().withMessage('Category name is required'),
    body('description').optional().trim(),
    body('icon').optional().trim(),
    body('image').optional().trim(),
    body('parentCategory').optional().isMongoId().withMessage('Valid parent category ID required'),
    body('order').optional().isInt({ min: 0 }),
  ],
  validateRequest,
  adminController.createCategory
);

// Update category
router.put(
  '/categories/:categoryId',
  [
    param('categoryId').isMongoId().withMessage('Valid category ID required'),
    body('name').optional().trim(),
    body('description').optional().trim(),
    body('icon').optional().trim(),
    body('image').optional().trim(),
    body('isActive').optional().isBoolean(),
    body('order').optional().isInt({ min: 0 }),
  ],
  validateRequest,
  adminController.updateCategory
);

// Delete category
router.delete(
  '/categories/:categoryId',
  param('categoryId').isMongoId().withMessage('Valid category ID required'),
  validateRequest,
  adminController.deleteCategory
);

module.exports = router;
