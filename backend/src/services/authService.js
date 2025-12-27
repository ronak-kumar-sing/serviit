const User = require('../models/User');
const OTP = require('../models/OTP');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { generateOTP, sendOTP } = require('../config/sms');
const jwtConfig = require('../config/jwt');
const ApiError = require('../utils/apiError');

class AuthService {
  // ===== PHONE/OTP AUTHENTICATION =====

  /**
   * Send OTP to phone number
   * @param {string} phoneNumber - 10 digit phone number
   * @param {string} type - 'registration' | 'login' | 'password_reset'
   */
  async sendOTPToPhone(phoneNumber, type = 'login') {
    // Validate phone number format
    if (!/^[6-9]\d{9}$/.test(phoneNumber)) {
      throw ApiError.badRequest('Invalid phone number format. Must be 10 digits starting with 6-9.');
    }

    // Rate limiting: Check if OTP was sent recently (within 1 minute)
    const recentOTP = await OTP.findOne({
      phoneNumber,
      type,
      createdAt: { $gte: new Date(Date.now() - 60 * 1000) },
    });

    if (recentOTP) {
      throw ApiError.badRequest('OTP already sent. Please wait 1 minute before requesting again.');
    }

    // For registration, check if user already exists
    if (type === 'registration') {
      const existingUser = await User.findOne({ user_phone: phoneNumber });
      if (existingUser) {
        throw ApiError.conflict('User already registered with this phone number. Please login.');
      }
    }

    // For login, check if user exists
    if (type === 'login') {
      const user = await User.findOne({ user_phone: phoneNumber });
      if (!user) {
        throw ApiError.notFound('No account found with this phone number. Please register first.');
      }
      if (!user.isActive) {
        throw ApiError.forbidden('Account is deactivated. Please contact support.');
      }
    }

    // Generate 6-digit OTP
    const otp = generateOTP();

    // Delete any existing unverified OTPs for this phone and type
    await OTP.deleteMany({ phoneNumber, type, isVerified: false });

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
   * Verify OTP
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
      throw ApiError.badRequest('OTP expired or invalid. Please request a new OTP.');
    }

    // Check attempt limit
    if (otpRecord.attempts >= 5) {
      throw ApiError.badRequest('Maximum OTP verification attempts exceeded. Please request a new OTP.');
    }

    // Increment attempt count
    otpRecord.attempts += 1;
    await otpRecord.save();

    // Verify OTP
    const isValid = await otpRecord.verifyOTP(otp);
    if (!isValid) {
      const remainingAttempts = 5 - otpRecord.attempts;
      throw ApiError.badRequest(`Invalid OTP. ${remainingAttempts} attempts remaining.`);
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

    // Verify OTP was verified recently
    const verifiedOTP = await OTP.findOne({
      phoneNumber,
      type: 'registration',
      isVerified: true,
      expiresAt: { $gt: new Date(Date.now() - 5 * 60 * 1000) }, // Within last 5 minutes
    });

    if (!verifiedOTP) {
      throw ApiError.badRequest('OTP verification required or expired. Please verify OTP first.');
    }

    // Check if user already exists
    const existingUser = await User.findOne({ user_phone: phoneNumber });
    if (existingUser) {
      throw ApiError.conflict('User already registered with this phone number.');
    }

    // Check if email already exists (if provided)
    if (email) {
      const existingEmail = await User.findOne({ email });
      if (existingEmail) {
        throw ApiError.conflict('Email already registered.');
      }
    }

    // Create user
    const user = await User.create({
      user_phone: phoneNumber,
      firstName,
      lastName,
      role: role || 'customer',
      email: email || undefined,
      password: password || undefined,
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
    const user = await User.findOne({ user_phone: phoneNumber });
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (!user.isActive) {
      throw ApiError.forbidden('Account is deactivated');
    }

    // Generate tokens
    const { accessToken, refreshToken } = this.generateTokens(user);

    // Save hashed refresh token
    user.refreshToken = await bcrypt.hash(refreshToken, 10);
    user.lastLogin = new Date();
    await user.save();

    // Clean up used OTPs
    await OTP.deleteMany({ phoneNumber, type: 'login' });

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
      throw ApiError.unauthorized('Invalid email or password');
    }

    if (!user.password) {
      throw ApiError.badRequest('Password not set. Please use phone number login or set a password.');
    }

    if (!user.isActive) {
      throw ApiError.forbidden('Account is deactivated');
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      throw ApiError.unauthorized('Invalid email or password');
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
      throw ApiError.notFound('User not found');
    }

    // Check if email already exists
    if (email) {
      const existingEmail = await User.findOne({ email, _id: { $ne: userId } });
      if (existingEmail) {
        throw ApiError.conflict('Email already registered to another account');
      }
      user.email = email;
    }

    if (password) {
      user.password = password; // Will be hashed by pre-save hook
    }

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

      // Find user with refresh token
      const user = await User.findById(decoded.id).select('+refreshToken');
      if (!user || !user.isActive) {
        throw ApiError.unauthorized('User not found or inactive');
      }

      // Verify stored refresh token matches
      if (!user.refreshToken) {
        throw ApiError.unauthorized('No refresh token stored. Please login again.');
      }

      const isValidRefreshToken = await bcrypt.compare(refreshToken, user.refreshToken);
      if (!isValidRefreshToken) {
        throw ApiError.unauthorized('Invalid refresh token. Please login again.');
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
      if (error instanceof ApiError) throw error;
      throw ApiError.unauthorized('Invalid or expired refresh token. Please login again.');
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

  /**
   * Get user by ID
   */
  async getUserById(userId) {
    const user = await User.findById(userId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }
    return this.sanitizeUser(user);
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
