const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middlewares/auth');
const { validateRequest } = require('../middlewares/validateRequest');
const { body } = require('express-validator');

// ===== PHONE/OTP ROUTES =====

/**
 * @route   POST /api/v1/auth/send-otp
 * @desc    Send OTP to phone number
 */
router.post(
  '/send-otp',
  [
    body('phoneNumber')
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Invalid phone number. Must be 10 digits starting with 6-9.'),
    body('type')
      .isIn(['registration', 'login', 'password_reset'])
      .withMessage('Type must be registration, login, or password_reset'),
  ],
  validateRequest,
  authController.sendOTP
);

/**
 * @route   POST /api/v1/auth/verify-otp
 * @desc    Verify OTP (only verifies, doesn't login)
 */
router.post(
  '/verify-otp',
  [
    body('phoneNumber')
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Invalid phone number'),
    body('otp')
      .isLength({ min: 6, max: 6 })
      .withMessage('OTP must be 6 digits'),
    body('type')
      .isIn(['registration', 'login', 'password_reset'])
      .withMessage('Invalid type'),
  ],
  validateRequest,
  authController.verifyOTP
);

/**
 * @route   POST /api/v1/auth/register/phone
 * @desc    Register with phone number (after OTP verification)
 */
router.post(
  '/register/phone',
  [
    body('phoneNumber')
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Invalid phone number'),
    body('firstName')
      .trim()
      .notEmpty()
      .withMessage('First name is required')
      .isLength({ max: 50 })
      .withMessage('First name cannot exceed 50 characters'),
    body('lastName')
      .trim()
      .notEmpty()
      .withMessage('Last name is required')
      .isLength({ max: 50 })
      .withMessage('Last name cannot exceed 50 characters'),
    body('role')
      .optional()
      .isIn(['customer', 'provider'])
      .withMessage('Role must be customer or provider'),
    body('email')
      .optional()
      .isEmail()
      .withMessage('Invalid email address')
      .normalizeEmail(),
    body('password')
      .optional()
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters'),
  ],
  validateRequest,
  authController.registerWithPhone
);

/**
 * @route   POST /api/v1/auth/login/phone
 * @desc    Login with phone number + OTP
 */
router.post(
  '/login/phone',
  [
    body('phoneNumber')
      .matches(/^[6-9]\d{9}$/)
      .withMessage('Invalid phone number'),
    body('otp')
      .isLength({ min: 6, max: 6 })
      .withMessage('OTP must be 6 digits'),
  ],
  validateRequest,
  authController.loginWithPhone
);

// ===== EMAIL/PASSWORD ROUTES =====

/**
 * @route   POST /api/v1/auth/login/email
 * @desc    Login with email + password
 */
router.post(
  '/login/email',
  [
    body('email')
      .isEmail()
      .withMessage('Invalid email address')
      .normalizeEmail(),
    body('password')
      .notEmpty()
      .withMessage('Password is required'),
  ],
  validateRequest,
  authController.loginWithEmail
);

/**
 * @route   POST /api/v1/auth/add-email
 * @desc    Add email/password to existing account
 */
router.post(
  '/add-email',
  authenticate,
  [
    body('email')
      .optional()
      .isEmail()
      .withMessage('Invalid email address')
      .normalizeEmail(),
    body('password')
      .optional()
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters'),
  ],
  validateRequest,
  authController.addEmailPassword
);

// ===== TOKEN ROUTES =====

/**
 * @route   POST /api/v1/auth/refresh-token
 * @desc    Refresh access token using refresh token cookie
 */
router.post('/refresh-token', authController.refreshToken);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user and invalidate refresh token
 */
router.post('/logout', authenticate, authController.logout);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current authenticated user
 */
router.get('/me', authenticate, authController.getCurrentUser);

module.exports = router;
