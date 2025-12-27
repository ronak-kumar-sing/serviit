const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

// Cookie options
const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
});

// ===== PHONE/OTP ROUTES =====

/**
 * @route   POST /api/v1/auth/send-otp
 * @desc    Send OTP to phone number
 * @access  Public
 */
exports.sendOTP = asyncHandler(async (req, res) => {
  const { phoneNumber, type } = req.body;

  if (!phoneNumber || !type) {
    throw ApiError.badRequest('Phone number and type are required');
  }

  const result = await authService.sendOTPToPhone(phoneNumber, type);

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
    throw ApiError.badRequest('Phone number, OTP, and type are required');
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

  if (!phoneNumber || !firstName || !lastName) {
    throw ApiError.badRequest('Phone number, first name, and last name are required');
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
  res.cookie('refreshToken', result.refreshToken, getCookieOptions());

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
    throw ApiError.badRequest('Phone number and OTP are required');
  }

  const result = await authService.loginWithPhone(phoneNumber, otp);

  // Set refresh token as httpOnly cookie
  res.cookie('refreshToken', result.refreshToken, getCookieOptions());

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
    throw ApiError.badRequest('Email and password are required');
  }

  const result = await authService.loginWithEmail(email, password);

  // Set refresh token as httpOnly cookie
  res.cookie('refreshToken', result.refreshToken, getCookieOptions());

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

  if (!email && !password) {
    throw ApiError.badRequest('Email or password is required');
  }

  const result = await authService.addEmailPassword(req.user.id, email, password);

  res.status(200).json(new ApiResponse(200, result, 'Account updated successfully'));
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
    throw ApiError.unauthorized('Refresh token not found. Please login again.');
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
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
  });

  res.status(200).json(new ApiResponse(200, null, 'Logged out successfully'));
});

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current user
 * @access  Private
 */
exports.getCurrentUser = asyncHandler(async (req, res) => {
  const user = await authService.getUserById(req.user.id);

  res.status(200).json(new ApiResponse(200, { user }, 'User retrieved successfully'));
});
