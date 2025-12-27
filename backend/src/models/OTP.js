const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const otpSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: [true, 'Phone number is required'],
    match: [/^[6-9]\d{9}$/, 'Please provide a valid 10-digit Indian phone number'],
  },
  otp: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: {
      values: ['registration', 'login', 'password_reset'],
      message: 'Type must be registration, login, or password_reset',
    },
    required: true,
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  attempts: {
    type: Number,
    default: 0,
    max: [5, 'Maximum verification attempts exceeded'],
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
  if (this.isModified('otp') && !this.otp.startsWith('$2')) {
    this.otp = await bcrypt.hash(this.otp, 10);
  }
  next();
});

// Instance method to verify OTP
otpSchema.methods.verifyOTP = async function (candidateOTP) {
  return await bcrypt.compare(candidateOTP, this.otp);
};

const OTP = mongoose.model('OTP', otpSchema);

module.exports = OTP;
