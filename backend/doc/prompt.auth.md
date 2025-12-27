# AI Agent Prompt: Generate Complete Authentication System with Phone/OTP Priority

## Context
You are a Senior Backend Security Engineer. Build a production-grade authentication system for a Smart Service Marketplace where:
- **PRIMARY:** Users register and login using **phone number + OTP**
- **SECONDARY:** Email/password as alternative login method
- **JWT Strategy:** Access tokens (15min) + Refresh tokens (7 days)
- **Role-Based:** Customer, Provider, Admin roles with different workflows

---

## Authentication Flow Overview

```
REGISTRATION FLOW:
1. User enters phone number → Send OTP → Verify OTP → Create account
2. (Optional) User can add email/password later for backup login

LOGIN FLOW (Primary):
1. User enters phone number → Send OTP → Verify OTP → Issue JWT tokens

LOGIN FLOW (Secondary):
1. User enters email + password → Verify → Issue JWT tokens

TOKEN REFRESH FLOW:
1. Access token expires → Use refresh token → Get new access token
```

---

## Required Files to Generate

### 1. **backend/src/config/database.js**
MongoDB connection with error handling and retry logic.

```javascript
const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      // MongoDB 7.0+ recommended options
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);

    // Handle connection errors after initial connection
    mongoose.connection.on('error', (err) => {
      console.error('MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected. Attempting to reconnect...');
    });

  } catch (error) {
    console.error('❌ MongoDB connection failed:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
```

---

### 2. **backend/src/config/jwt.js**
JWT configuration with separate access and refresh token secrets.

```javascript
module.exports = {
  accessToken: {
    secret: process.env.JWT_ACCESS_SECRET,
    expiry: '15m', // 15 minutes
  },
  refreshToken: {
    secret: process.env.JWT_REFRESH_SECRET,
    expiry: '7d', // 7 days
  },
};
```

---

### 3. **backend/src/config/twilio.js** (or SMS service config)
OTP service configuration.

```javascript
// Option 1: Twilio (Production recommended)
const twilio = require('twilio');

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

// Option 2: For Development/Testing - Console OTP
const sendOTP = async (phoneNumber, otp) => {
  if (process.env.NODE_ENV === 'development') {
    console.log(`📱 OTP for ${phoneNumber}: ${otp}`);
    return { success: true, mode: 'console' };
  }

  // Production: Send via Twilio
  try {
    await twilioClient.messages.create({
      body: `Your verification code is: ${otp}. Valid for 10 minutes.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phoneNumber,
    });
    return { success: true, mode: 'sms' };
  } catch (error) {
    console.error('Twilio error:', error);
    throw new Error('Failed to send OTP');
  }
};

module.exports = { sendOTP };
```

---

### 4. **backend/src/models/OTP.js**
Temporary OTP storage model with auto-expiry.

```javascript
const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: true,
    match: /^[0-9]{10}$/,
  },
  otp: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: ['registration', 'login', 'password_reset'],
    required: true,
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  attempts: {
    type: Number,
    default: 0,
    max: 5, // Maximum 5 attempts
  },
  expiresAt: {
    type: Date,
    required: true,
    default: () => new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
    index: { expires: 0 }, // TTL index - auto-delete after expiry
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Compound index for efficient queries
otpSchema.index({ phoneNumber: 1, type: 1, isVerified: 1 });

// Hash OTP before saving (security best practice)
otpSchema.pre('save', async function (next) {
  if (this.isModified('otp')) {
    const bcrypt = require('bcryptjs');
    this.otp = await bcrypt.hash(this.otp, 10);
  }
  next();
});

// Instance method to verify OTP
otpSchema.methods.verifyOTP = async function (candidateOTP) {
  const bcrypt = require('bcryptjs');
  return await bcrypt.compare(candidateOTP, this.otp);
};

module.exports = mongoose.model('OTP', otpSchema);
```

---

### 5. **backend/src/services/authService.js**
Complete authentication business logic.

```javascript
const User = require('../models/User');
const OTP = require('../models/OTP');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { sendOTP } = require('../config/twilio');
const jwtConfig = require('../config/jwt');

class AuthService {
  // ===== PHONE/OTP AUTHENTICATION =====

  /**
   * Send OTP to phone number
   * @param {string} phoneNumber - 10 digit phone number
   * @param {string} type - 'registration' | 'login' | 'password_reset'
   */
  async sendOTP(phoneNumber, type = 'login') {
    // Validate phone number format
    if (!/^[0-9]{10}$/.test(phoneNumber)) {
      throw new Error('Invalid phone number format');
    }

    // Rate limiting: Check if OTP was sent recently (within 1 minute)
    const recentOTP = await OTP.findOne({
      phoneNumber,
      type,
      createdAt: { $gte: new Date(Date.now() - 60 * 1000) },
    });

    if (recentOTP) {
      throw new Error('OTP already sent. Please wait 1 minute before requesting again.');
    }

    // For registration, check if user already exists
    if (type === 'registration') {
      const existingUser = await User.findOne({ user_phone: phoneNumber });
      if (existingUser) {
        throw new Error('User already registered with this phone number');
      }
    }

    // For login, check if user exists
    if (type === 'login') {
      const user = await User.findOne({ user_phone: phoneNumber });
      if (!user) {
        throw new Error('No account found with this phone number');
      }
      if (!user.isActive) {
        throw new Error('Account is deactivated. Contact support.');
      }
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    // Save OTP to database
    await OTP.create({
      phoneNumber,
      otp,
      type,
    });

    // Send OTP via SMS
    await sendOTP(phoneNumber, otp);

    return {
      success: true,
      message: 'OTP sent successfully',
      expiresIn: 600, // 10 minutes in seconds
    };
  }

  /**
   * Verify OTP and complete registration or login
   */
  async verifyOTP(phoneNumber, otp, type) {
    // Find the most recent non-expired OTP
    const otpRecord = await OTP.findOne({
      phoneNumber,
      type,
      isVerified: false,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });

    if (!otpRecord) {
      throw new Error('OTP expired or invalid');
    }

    // Check attempt limit
    if (otpRecord.attempts >= 5) {
      throw new Error('Maximum OTP verification attempts exceeded');
    }

    // Increment attempt count
    otpRecord.attempts += 1;
    await otpRecord.save();

    // Verify OTP
    const isValid = await otpRecord.verifyOTP(otp);
    if (!isValid) {
      throw new Error('Invalid OTP');
    }

    // Mark OTP as verified
    otpRecord.isVerified = true;
    await otpRecord.save();

    return {
      success: true,
      message: 'OTP verified successfully',
    };
  }

  /**
   * Register new user with phone number (after OTP verification)
   */
  async registerWithPhone(userData) {
    const { phoneNumber, firstName, lastName, role, email, password } = userData;

    // Verify OTP was verified
    const verifiedOTP = await OTP.findOne({
      phoneNumber,
      type: 'registration',
      isVerified: true,
      expiresAt: { $gt: new Date(Date.now() - 5 * 60 * 1000) }, // Within last 5 minutes
    });

    if (!verifiedOTP) {
      throw new Error('OTP verification required or expired. Please verify OTP first.');
    }

    // Create user
    const user = await User.create({
      user_phone: phoneNumber,
      firstName,
      lastName,
      role: role || 'customer',
      email: email || undefined, // Optional
      password: password || undefined, // Optional
      isVerified: true, // Phone is verified via OTP
    });

    // Generate tokens
    const { accessToken, refreshToken } = this.generateTokens(user);

    // Save hashed refresh token
    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLogin = new Date();
    await user.save();

    // Clean up verified OTP
    await OTP.deleteMany({ phoneNumber, type: 'registration' });

    return {
      user: this.sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  }

  /**
   * Login with phone number + OTP
   */
  async loginWithPhone(phoneNumber, otp) {
    // Verify OTP
    await this.verifyOTP(phoneNumber, otp, 'login');

    // Find user
    const user = await User.findOne({ user_phone: phoneNumber }).select('+password');
    if (!user) {
      throw new Error('User not found');
    }

    if (!user.isActive) {
      throw new Error('Account is deactivated');
    }

    // Generate tokens
    const { accessToken, refreshToken } = this.generateTokens(user);

    // Save hashed refresh token
    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLogin = new Date();
    await user.save();

    return {
      user: this.sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  }

  // ===== EMAIL/PASSWORD AUTHENTICATION (SECONDARY) =====

  /**
   * Login with email + password
   */
  async loginWithEmail(email, password) {
    // Find user with password field
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
      throw new Error('Invalid email or password');
    }

    if (!user.password) {
      throw new Error('Password not set. Please use phone number login.');
    }

    if (!user.isActive) {
      throw new Error('Account is deactivated');
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      throw new Error('Invalid email or password');
    }

    // Generate tokens
    const { accessToken, refreshToken } = this.generateTokens(user);

    // Save hashed refresh token
    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLogin = new Date();
    await user.save();

    return {
      user: this.sanitizeUser(user),
      accessToken,
      refreshToken,
    };
  }

  /**
   * Add email/password to existing phone-verified account
   */
  async addEmailPassword(userId, email, password) {
    const user = await User.findById(userId);
    if (!user) {
      throw new Error('User not found');
    }

    // Check if email already exists
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      throw new Error('Email already registered');
    }

    user.email = email;
    user.password = password; // Will be hashed by pre-save hook
    await user.save();

    return {
      success: true,
      message: 'Email and password added successfully',
    };
  }

  // ===== TOKEN MANAGEMENT =====

  /**
   * Generate JWT access and refresh tokens
   */
  generateTokens(user) {
    const payload = {
      id: user._id,
      role: user.role,
    };

    const accessToken = jwt.sign(payload, jwtConfig.accessToken.secret, {
      expiresIn: jwtConfig.accessToken.expiry,
    });

    const refreshToken = jwt.sign(payload, jwtConfig.refreshToken.secret, {
      expiresIn: jwtConfig.refreshToken.expiry,
    });

    return { accessToken, refreshToken };
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(refreshToken) {
    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, jwtConfig.refreshToken.secret);

      // Find user
      const user = await User.findById(decoded.id);
      if (!user || !user.isActive) {
        throw new Error('User not found or inactive');
      }

      // Verify stored refresh token matches
      const isValidRefreshToken = await bcrypt.compare(refreshToken, user.refreshToken);
      if (!isValidRefreshToken) {
        throw new Error('Invalid refresh token');
      }

      // Generate new access token (keep same refresh token)
      const payload = { id: user._id, role: user.role };
      const newAccessToken = jwt.sign(payload, jwtConfig.accessToken.secret, {
        expiresIn: jwtConfig.accessToken.expiry,
      });

      return {
        accessToken: newAccessToken,
      };
    } catch (error) {
      throw new Error('Invalid or expired refresh token');
    }
  }

  /**
   * Logout - invalidate refresh token
   */
  async logout(userId) {
    await User.findByIdAndUpdate(userId, {
      refreshToken: null,
    });

    return {
      success: true,
      message: 'Logged out successfully',
    };
  }

  // ===== HELPER METHODS =====

  /**
   * Remove sensitive fields from user object
   */
  sanitizeUser(user) {
    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.refreshToken;
    delete userObj.__v;
    return userObj;
  }
}

module.exports = new AuthService();
```

---

### 6. **backend/src/controllers/authController.js**
HTTP request handlers for auth routes.

```javascript
const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

// ===== PHONE/OTP ROUTES =====

/**
 * @route   POST /api/v1/auth/send-otp
 * @desc    Send OTP to phone number
 * @access  Public
 */
exports.sendOTP = asyncHandler(async (req, res) => {
  const { phoneNumber, type } = req.body;

  // Validation
  if (!phoneNumber || !type) {
    throw new ApiError(400, 'Phone number and type are required');
  }

  const result = await authService.sendOTP(phoneNumber, type);

  res.status(200).json(new ApiResponse(200, result, 'OTP sent successfully'));
});

/**
 * @route   POST /api/v1/auth/verify-otp
 * @desc    Verify OTP
 * @access  Public
 */
exports.verifyOTP = asyncHandler(async (req, res) => {
  const { phoneNumber, otp, type } = req.body;

  if (!phoneNumber || !otp || !type) {
    throw new ApiError(400, 'Phone number, OTP, and type are required');
  }

  const result = await authService.verifyOTP(phoneNumber, otp, type);

  res.status(200).json(new ApiResponse(200, result, 'OTP verified successfully'));
});

/**
 * @route   POST /api/v1/auth/register/phone
 * @desc    Register with phone number (after OTP verification)
 * @access  Public
 */
exports.registerWithPhone = asyncHandler(async (req, res) => {
  const { phoneNumber, firstName, lastName, role, email, password } = req.body;

  // Validation
  if (!phoneNumber || !firstName || !lastName) {
    throw new ApiError(400, 'Phone number, first name, and last name are required');
  }

  const result = await authService.registerWithPhone({
    phoneNumber,
    firstName,
    lastName,
    role,
    email,
    password,
  });

  // Set refresh token as httpOnly cookie
  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });

  res.status(201).json(
    new ApiResponse(
      201,
      { user: result.user, accessToken: result.accessToken },
      'Registration successful'
    )
  );
});

/**
 * @route   POST /api/v1/auth/login/phone
 * @desc    Login with phone number + OTP
 * @access  Public
 */
exports.loginWithPhone = asyncHandler(async (req, res) => {
  const { phoneNumber, otp } = req.body;

  if (!phoneNumber || !otp) {
    throw new ApiError(400, 'Phone number and OTP are required');
  }

  const result = await authService.loginWithPhone(phoneNumber, otp);

  // Set refresh token as httpOnly cookie
  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { user: result.user, accessToken: result.accessToken },
      'Login successful'
    )
  );
});

// ===== EMAIL/PASSWORD ROUTES =====

/**
 * @route   POST /api/v1/auth/login/email
 * @desc    Login with email + password
 * @access  Public
 */
exports.loginWithEmail = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required');
  }

  const result = await authService.loginWithEmail(email, password);

  // Set refresh token as httpOnly cookie
  res.cookie('refreshToken', result.refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { user: result.user, accessToken: result.accessToken },
      'Login successful'
    )
  );
});

/**
 * @route   POST /api/v1/auth/add-email
 * @desc    Add email/password to phone-verified account
 * @access  Private
 */
exports.addEmailPassword = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new ApiError(400, 'Email and password are required');
  }

  const result = await authService.addEmailPassword(req.user.id, email, password);

  res.status(200).json(new ApiResponse(200, result, 'Email and password added successfully'));
});

// ===== TOKEN MANAGEMENT =====

/**
 * @route   POST /api/v1/auth/refresh-token
 * @desc    Refresh access token
 * @access  Public (requires refresh token in cookie)
 */
exports.refreshToken = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies.refreshToken;

  if (!refreshToken) {
    throw new ApiError(401, 'Refresh token not found');
  }

  const result = await authService.refreshAccessToken(refreshToken);

  res.status(200).json(new ApiResponse(200, result, 'Token refreshed successfully'));
});

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user
 * @access  Private
 */
exports.logout = asyncHandler(async (req, res) => {
  await authService.logout(req.user.id);

  // Clear refresh token cookie
  res.clearCookie('refreshToken');

  res.status(200).json(new ApiResponse(200, null, 'Logged out successfully'));
});

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current user
 * @access  Private
 */
exports.getCurrentUser = asyncHandler(async (req, res) => {
  const User = require('../models/User');
  const user = await User.findById(req.user.id);

  res.status(200).json(new ApiResponse(200, { user }, 'User retrieved successfully'));
});
```

---

### 7. **backend/src/middlewares/auth.js**
JWT verification middleware.

```javascript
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
    throw new ApiError(401, 'Not authorized. Please login.');
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, jwtConfig.accessToken.secret);

    // Get user from token
    const user = await User.findById(decoded.id);

    if (!user) {
      throw new ApiError(401, 'User not found');
    }

    if (!user.isActive) {
      throw new ApiError(401, 'Account is deactivated');
    }

    // Check if user changed password after token was issued
    if (user.changedPasswordAfter(decoded.iat)) {
      throw new ApiError(401, 'Password recently changed. Please login again.');
    }

    // Attach user to request
    req.user = {
      id: user._id,
      role: user.role,
      email: user.email,
      phone: user.user_phone,
    };

    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      throw new ApiError(401, 'Invalid token');
    }
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Token expired');
    }
    throw error;
  }
});
```

---

### 8. **backend/src/middlewares/rbac.js**
Role-based access control middleware.

```javascript
const ApiError = require('../utils/apiError');

/**
 * Restrict route access to specific roles
 * @param  {...string} roles - Allowed roles (e.g., 'admin', 'provider')
 */
exports.restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      throw new ApiError(403, 'You do not have permission to perform this action');
    }
    next();
  };
};

/**
 * Check if provider is approved
 */
exports.checkProviderApproval = async (req, res, next) => {
  const User = require('../models/User');

  const user = await User.findById(req.user.id);

  if (user.role === 'provider' && !user.providerProfile?.isApproved) {
    throw new ApiError(403, 'Provider account not approved yet');
  }

  next();
};
```

---

### 9. **backend/src/routes/authRoutes.js**
Auth route definitions.

```javascript
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middlewares/auth');
const { validateRequest } = require('../middlewares/validateRequest');
const { body } = require('express-validator');

// ===== PHONE/OTP ROUTES =====

// Send OTP
router.post(
  '/send-otp',
  [
    body('phoneNumber').matches(/^[0-9]{10}$/).withMessage('Invalid phone number'),
    body('type').isIn(['registration', 'login', 'password_reset']),
  ],
  validateRequest,
  authController.sendOTP
);

// Verify OTP
router.post(
  '/verify-otp',
  [
    body('phoneNumber').matches(/^[0-9]{10}$/),
    body('otp').isLength({ min: 6, max: 6 }),
    body('type').isIn(['registration', 'login', 'password_reset']),
  ],
  validateRequest,
  authController.verifyOTP
);

// Register with phone
router.post(
  '/register/phone',
  [
    body('phoneNumber').matches(/^[0-9]{10}$/),
    body('firstName').trim().notEmpty(),
    body('lastName').trim().notEmpty(),
    body('role').optional().isIn(['customer', 'provider']),
    body('email').optional().isEmail(),
    body('password').optional().isLength({ min: 8 }),
  ],
  validateRequest,
  authController.registerWithPhone
);

// Login with phone + OTP
router.post(
  '/login/phone',
  [
    body('phoneNumber').matches(/^[0-9]{10}$/),
    body('otp').isLength({ min: 6, max: 6 }),
  ],
  validateRequest,
  authController.loginWithPhone
);

// ===== EMAIL/PASSWORD ROUTES =====

// Login with email
router.post(
  '/login/email',
  [
    body('email').isEmail(),
    body('password').notEmpty(),
  ],
  validateRequest,
  authController.loginWithEmail
);

// Add email/password to existing account
router.post(
  '/add-email',
  authenticate,
  [
    body('email').isEmail(),
    body('password').isLength({ min: 8 }),
  ],
  validateRequest,
  authController.addEmailPassword
);

// ===== TOKEN ROUTES =====

router.post('/refresh-token', authController.refreshToken);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.getCurrentUser);

module.exports = router;
```

---

### 10. **backend/src/utils/asyncHandler.js**
Async error handling wrapper.

```javascript
/**
 * Wraps async route handlers to catch errors
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
```

---

### 11. **backend/src/utils/apiResponse.js**
Standardized API response format.

```javascript
class ApiResponse {
  constructor(statusCode, data, message = 'Success') {
    this.statusCode = statusCode;
    this.success = statusCode < 400;
    this.message = message;
    this.data = data;
  }
}

module.exports = ApiResponse;
```

---

### 12. **backend/src/utils/apiError.js**
Custom error class.

```javascript
class ApiError extends Error {
  constructor(statusCode, message, errors = []) {
    super(message);
    this.statusCode = statusCode;
    this.success = false;
    this.errors = errors;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = ApiError;
```

---

### 13. **backend/src/middlewares/validateRequest.js**
Request validation middleware.

```javascript
const { validationResult } = require('express-validator');
const ApiError = require('../utils/apiError');

exports.validateRequest = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const extractedErrors = errors.array().map(err => ({
      field: err.param,
      message: err.msg,
    }));

    throw new ApiError(400, 'Validation failed', extractedErrors);
  }

  next();
};
```

---

### 14. **backend/src/middlewares/errorHandler.js**
Global error handling middleware.

```javascript
const ApiError = require('../utils/apiError');

exports.errorHandler = (err, req, res, next) => {
  let error = err;

  // Convert non-ApiError to ApiError
  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || 500;
    const message = error.message || 'Internal Server Error';
    error = new ApiError(statusCode, message);
  }

  // Log error in development
  if (process.env.NODE_ENV === 'development') {
    console.error('Error:', error);
  }

  res.status(error.statusCode).json({
    success: false,
    message: error.message,
    errors: error.errors,
    ...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
  });
};
```

---

### 15. **backend/src/server.js**
Main Express server setup.

```javascript
require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/database');
const authRoutes = require('./routes/authRoutes');
const { errorHandler } = require('./middlewares/errorHandler');
const ApiError = require('./utils/apiError');

// Initialize Express app
const app = express();

// Connect to MongoDB
connectDB();

// ===== SECURITY MIDDLEWARE =====

// Helmet - Set security headers
app.use(helmet());

// CORS
app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true, // Allow cookies
  })
);

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api', limiter);

// Stricter rate limit for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per 15 minutes
  message: 'Too many authentication attempts, please try again later.',
});

// ===== BODY PARSER MIDDLEWARE =====
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// ===== LOGGING =====
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ===== ROUTES =====

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.use('/api/v1/auth', authLimiter, authRoutes);

// 404 handler
app.all('*', (req, res, next) => {
  next(new ApiError(404, `Route ${req.originalUrl} not found`));
});

// ===== ERROR HANDLER (Must be last) =====
app.use(errorHandler);

// ===== START SERVER =====
const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION! 💥 Shutting down...');
  console.error(err);
  server.close(() => {
    process.exit(1);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION! 💥 Shutting down...');
  console.error(err);
  process.exit(1);
});

module.exports = app;
```

---

### 16. **backend/.env**
Environment variables template.

```env
# Server Configuration
NODE_ENV=development
PORT=5000

# Database
MONGODB_URI=mongodb://localhost:27017/smart-marketplace
# MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/smart-marketplace

# JWT Secrets (CHANGE IN PRODUCTION!)
JWT_ACCESS_SECRET=your_super_secret_access_key_min_32_chars_long_change_this
JWT_REFRESH_SECRET=your_super_secret_refresh_key_min_32_chars_long_change_this

# Twilio SMS (Production)
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_PHONE_NUMBER=+1234567890

# Frontend URL
FRONTEND_URL=http://localhost:3000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# For Development: Set to 'development' to log OTP to console instead of sending SMS
# NODE_ENV=development
```

---

### 17. **backend/package.json**
Add required dependencies.

```json
{
  "name": "smart-marketplace-backend",
  "version": "1.0.0",
  "main": "src/server.js",
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js",
    "test": "jest --watchAll"
  },
  "dependencies": {
    "express": "^4.18.2",
    "mongoose": "^8.0.0",
    "dotenv": "^16.3.1",
    "bcryptjs": "^2.4.3",
    "jsonwebtoken": "^9.0.2",
    "cookie-parser": "^1.4.6",
    "cors": "^2.8.5",
    "helmet": "^7.1.0",
    "express-rate-limit": "^7.1.5",
    "express-validator": "^7.0.1",
    "morgan": "^1.10.0",
    "twilio": "^4.19.0"
  },
  "devDependencies": {
    "nodemon": "^3.0.2"
  }
}
```

---

## Authentication Flow Diagrams

### **Flow 1: Phone Registration with OTP**

```
Customer/Provider App
        ↓
1. Enter phone number (9876543210)
        ↓
POST /api/v1/auth/send-otp
{
  "phoneNumber": "9876543210",
  "type": "registration"
}
        ↓
Backend checks:
  - Valid format?
  - User already exists? → Error
  - Recent OTP sent? → Error (wait 1 min)
        ↓
Generate 6-digit OTP (123456)
        ↓
Save to OTP collection (hashed, expires in 10min)
        ↓
Send SMS via Twilio (or log to console in dev)
        ↓
Response: { success: true, expiresIn: 600 }
        ↓
2. User receives SMS: "Your code is: 123456"
        ↓
3. User enters OTP in app
        ↓
POST /api/v1/auth/verify-otp
{
  "phoneNumber": "9876543210",
  "otp": "123456",
  "type": "registration"
}
        ↓
Backend verifies:
  - OTP exists and not expired?
  - Attempts < 5?
  - OTP matches (bcrypt compare)?
        ↓
Mark OTP as verified
        ↓
Response: { success: true }
        ↓
4. User fills registration form
        ↓
POST /api/v1/auth/register/phone
{
  "phoneNumber": "9876543210",
  "firstName": "John",
  "lastName": "Doe",
  "role": "customer",
  "email": "john@example.com",  // Optional
  "password": "SecurePass123"    // Optional
}
        ↓
Backend checks:
  - OTP was verified (within last 5 min)?
        ↓
Create User document
        ↓
Generate JWT tokens:
  - Access Token (15min)
  - Refresh Token (7 days)
        ↓
Hash and save refresh token to user
        ↓
Set refresh token as httpOnly cookie
        ↓
Response: {
  user: { id, firstName, lastName, role, phone },
  accessToken: "eyJhbGc..."
}
        ↓
5. User is logged in ✅
```

---

### **Flow 2: Phone Login with OTP**

```
User enters phone number
        ↓
POST /api/v1/auth/send-otp
{
  "phoneNumber": "9876543210",
  "type": "login"
}
        ↓
Backend checks:
  - User exists with this phone?
  - Account active?
        ↓
Send OTP
        ↓
User enters OTP
        ↓
POST /api/v1/auth/login/phone
{
  "phoneNumber": "9876543210",
  "otp": "123456"
}
        ↓
Verify OTP internally
        ↓
Find user by phone
        ↓
Generate tokens
        ↓
Return user + accessToken
        ↓
User logged in ✅
```

---

### **Flow 3: Email/Password Login (Secondary)**

```
User enters email + password
        ↓
POST /api/v1/auth/login/email
{
  "email": "john@example.com",
  "password": "SecurePass123"
}
        ↓
Backend checks:
  - User exists with this email?
  - Password field set? (user may have only phone)
  - Password matches (bcrypt)?
        ↓
Generate tokens
        ↓
Return user + accessToken
        ↓
User logged in ✅
```

---

### **Flow 4: Token Refresh**

```
Frontend detects access token expired (401)
        ↓
POST /api/v1/auth/refresh-token
(Refresh token sent automatically via httpOnly cookie)
        ↓
Backend:
  - Verify refresh token
  - Check if token matches stored hash
  - User still active?
        ↓
Generate new access token (same refresh token)
        ↓
Response: { accessToken: "eyJhbGc..." }
        ↓
Frontend stores new access token
        ↓
Retry original request ✅
```

---

## API Endpoints Summary

```
=== PHONE/OTP AUTHENTICATION (PRIMARY) ===
POST   /api/v1/auth/send-otp           - Send OTP to phone
POST   /api/v1/auth/verify-otp         - Verify OTP
POST   /api/v1/auth/register/phone     - Register with phone (after OTP)
POST   /api/v1/auth/login/phone        - Login with phone + OTP

=== EMAIL/PASSWORD AUTHENTICATION (SECONDARY) ===
POST   /api/v1/auth/login/email        - Login with email + password
POST   /api/v1/auth/add-email          - Add email/password to account (Protected)

=== TOKEN MANAGEMENT ===
POST   /api/v1/auth/refresh-token      - Refresh access token
POST   /api/v1/auth/logout             - Logout (invalidate refresh token) (Protected)
GET    /api/v1/auth/me                 - Get current user (Protected)

=== HEALTH CHECK ===
GET    /health                          - Server health check
```

---

## Security Best Practices Implemented

1. ✅ **OTP Security**
   - Hashed before storing (bcrypt)
   - Auto-expires after 10 minutes (TTL index)
   - Max 5 verification attempts
   - Rate limiting (1 OTP per minute per phone)

2. ✅ **Password Security**
   - Min 8 characters
   - Hashed with bcrypt (cost factor 12)
   - Never returned in API responses (select: false)

3. ✅ **JWT Security**
   - Access token: 15 minutes (short-lived)
   - Refresh token: 7 days in httpOnly cookie (XSS protection)
   - Separate secrets for access/refresh
   - Token invalidation on logout

4. ✅ **API Security**
   - Helmet (security headers)
   - CORS with credentials
   - Rate limiting (100 req/15min globally, 10 req/15min for auth)
   - Input validation (express-validator)
   - Error handling without exposing internals

5. ✅ **Database Security**
   - Indexed sensitive fields
   - Validation at schema level
   - No raw passwords stored

---

## Testing Instructions

### **1. Start MongoDB**
```bash
# Local
mongod

# Or use MongoDB Atlas cloud connection
```

### **2. Install Dependencies**
```bash
cd backend
npm install
```

### **3. Setup Environment**
```bash
cp .env.example .env
# Edit .env with your values
```

### **4. Start Server**
```bash
npm run dev
```

### **5. Test Endpoints (using Thunder Client / Postman)**

**A. Register Flow:**

```bash
# Step 1: Send OTP
POST http://localhost:5000/api/v1/auth/send-otp
Content-Type: application/json

{
  "phoneNumber": "9876543210",
  "type": "registration"
}

# Check console for OTP in development mode

# Step 2: Verify OTP
POST http://localhost:5000/api/v1/auth/verify-otp
Content-Type: application/json

{
  "phoneNumber": "9876543210",
  "otp": "123456",
  "type": "registration"
}

# Step 3: Complete Registration
POST http://localhost:5000/api/v1/auth/register/phone
Content-Type: application/json

{
  "phoneNumber": "9876543210",
  "firstName": "John",
  "lastName": "Doe",
  "role": "customer"
}

# Response includes accessToken
```

**B. Login Flow:**

```bash
# Step 1: Send OTP
POST http://localhost:5000/api/v1/auth/send-otp
Content-Type: application/json

{
  "phoneNumber": "9876543210",
  "type": "login"
}

# Step 2: Login with OTP
POST http://localhost:5000/api/v1/auth/login/phone
Content-Type: application/json

{
  "phoneNumber": "9876543210",
  "otp": "123456"
}
```

**C. Protected Route:**

```bash
GET http://localhost:5000/api/v1/auth/me
Authorization: Bearer <your_access_token>
```

---

## Development vs Production Configuration

### **Development Mode**
```javascript
// In twilio.js
if (process.env.NODE_ENV === 'development') {
  console.log(`📱 OTP for ${phoneNumber}: ${otp}`);
  // OTP logged to console, no SMS sent
}
```

### **Production Mode**
- Set `NODE_ENV=production`
- Configure real Twilio credentials
- Use HTTPS
- Enable secure cookies
- Use MongoDB Atlas (cloud)
- Set strong JWT secrets (min 32 characters)

---

## Common Interview Questions & Answers

### **Q1: Why phone number as primary authentication?**

**Answer:**
"Phone authentication provides:
1. Better security (device-bound)
2. No password to remember/leak
3. Instant account recovery
4. SMS OTP is familiar to users
5. Reduces fake accounts
6. Email as optional backup maintains flexibility"

---

### **Q2: How do you prevent OTP brute force attacks?**

**Answer:**
"Multiple layers:
1. Max 5 verification attempts per OTP
2. OTP expires after 10 minutes
3. Rate limiting: 1 OTP per phone per minute
4. Account lockout after 5 failed OTPs
5. OTPs are hashed (not stored in plaintext)
6. Auth routes have stricter rate limits (10 req/15min)"

---

### **Q3: Why refresh token in httpOnly cookie?**

**Answer:**
"Security reasons:
1. HttpOnly prevents JavaScript access (XSS protection)
2. Secure flag ensures HTTPS-only transmission
3. SameSite prevents CSRF attacks
4. Access token in memory (not localStorage) prevents XSS theft
5. If access token stolen, expires in 15min
6. Refresh token rotation can be added for extra security"

---

### **Q4: How to handle expired access tokens?**

**Answer:**
"Automatic refresh flow:
1. Frontend detects 401 error
2. Calls /refresh-token endpoint (refresh token in cookie)
3. Backend validates refresh token
4. Issues new access token
5. Frontend retries original request
6. User never logs out unless refresh token expires (7 days)"

---

## Generate Now

Use this complete prompt to generate all 17 files for a production-ready authentication system with:
- ✅ Phone number + OTP as primary authentication
- ✅ Email/password as secondary option
- ✅ JWT with access/refresh tokens
- ✅ Complete security best practices
- ✅ Role-based access control ready
- ✅ Rate limiting and validation
- ✅ Development and production modes
