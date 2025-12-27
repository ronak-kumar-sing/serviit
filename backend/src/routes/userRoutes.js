const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/rbac');
const { uploadAvatar, uploadPortfolioPhotos, uploadPortfolioVideos, uploadDocuments } = require('../middlewares/upload');
const { body, param } = require('express-validator');
const { validateRequest } = require('../middlewares/validateRequest');

// ================== USER PROFILE ROUTES ==================

// Get current user profile
router.get('/me', authenticate, userController.getProfile);

// Update user profile
router.put(
  '/me',
  authenticate,
  [
    body('firstName').optional().trim().isLength({ min: 2, max: 50 }).withMessage('First name must be 2-50 characters'),
    body('lastName').optional().trim().isLength({ min: 2, max: 50 }).withMessage('Last name must be 2-50 characters'),
    body('email').optional().isEmail().normalizeEmail().withMessage('Valid email required'),
  ],
  validateRequest,
  userController.updateProfile
);

// Update avatar
router.put('/me/avatar', authenticate, uploadAvatar, userController.updateAvatar);

// Change password
router.put(
  '/me/password',
  authenticate,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword')
      .isLength({ min: 8 })
      .withMessage('New password must be at least 8 characters')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
      .withMessage('Password must contain uppercase, lowercase, and number'),
  ],
  validateRequest,
  userController.changePassword
);

// Delete account
router.delete('/me', authenticate, userController.deleteAccount);

// ================== BOOKMARK ROUTES ==================

// Get bookmarks
router.get('/me/bookmarks', authenticate, userController.getBookmarks);

// Add bookmark
router.post(
  '/me/bookmarks/:serviceId',
  authenticate,
  param('serviceId').isMongoId().withMessage('Valid service ID required'),
  validateRequest,
  userController.addBookmark
);

// Remove bookmark
router.delete(
  '/me/bookmarks/:serviceId',
  authenticate,
  param('serviceId').isMongoId().withMessage('Valid service ID required'),
  validateRequest,
  userController.removeBookmark
);

// ================== PROVIDER PROFILE ROUTES ==================

// Complete provider profile
router.post(
  '/me/provider-profile',
  authenticate,
  restrictTo('provider'),
  [
    body('bio').optional().trim().isLength({ max: 1000 }).withMessage('Bio must be max 1000 characters'),
    body('businessName').optional().trim().isLength({ min: 2, max: 100 }),
    body('servicesOffered').optional().isArray(),
    body('pricing.hourlyRate').optional().isNumeric(),
    body('pricing.minimumCharge').optional().isNumeric(),
  ],
  validateRequest,
  userController.completeProviderProfile
);

// Upload portfolio photos
router.post(
  '/me/portfolio/photos',
  authenticate,
  restrictTo('provider'),
  uploadPortfolioPhotos,
  userController.uploadPortfolioPhotos
);

// Upload portfolio videos
router.post(
  '/me/portfolio/videos',
  authenticate,
  restrictTo('provider'),
  uploadPortfolioVideos,
  userController.uploadPortfolioVideos
);

// Delete portfolio item
router.delete(
  '/me/portfolio/:type/:itemId',
  authenticate,
  restrictTo('provider'),
  [
    param('type').isIn(['photos', 'videos']).withMessage('Type must be photos or videos'),
    param('itemId').isMongoId().withMessage('Valid item ID required'),
  ],
  validateRequest,
  userController.deletePortfolioItem
);

// Upload documents for verification
router.post(
  '/me/documents',
  authenticate,
  restrictTo('provider'),
  uploadDocuments,
  [
    body('documentType')
      .isIn(['identity_proof', 'address_proof', 'certification', 'license', 'other'])
      .withMessage('Valid document type required'),
  ],
  validateRequest,
  userController.uploadDocuments
);

// Submit for approval
router.post('/me/submit-approval', authenticate, restrictTo('provider'), userController.submitForApproval);

// Update availability
router.put(
  '/me/availability',
  authenticate,
  restrictTo('provider'),
  [
    body('schedule').optional().isObject(),
    body('isAvailable').optional().isBoolean(),
    body('vacationMode').optional().isBoolean(),
  ],
  validateRequest,
  userController.updateAvailability
);

// Get provider stats
router.get('/me/stats', authenticate, restrictTo('provider'), userController.getProviderStats);

// ================== PUBLIC ROUTES ==================

// Get public profile of a user
router.get(
  '/:userId',
  param('userId').isMongoId().withMessage('Valid user ID required'),
  validateRequest,
  userController.getPublicProfile
);

// Get provider public profile
router.get(
  '/providers/:providerId',
  param('providerId').isMongoId().withMessage('Valid provider ID required'),
  validateRequest,
  userController.getProviderPublicProfile
);

module.exports = router;
