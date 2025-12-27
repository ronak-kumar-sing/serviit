const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    user_name: {
      type: String,
      unique: true,
      sparse: true, // Allow multiple null values
      trim: true,
      lowercase: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [30, 'Username cannot exceed 30 characters'],
      match: [/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers and underscores'],
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      maxlength: [50, 'First name cannot exceed 50 characters'],
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      maxlength: [50, 'Last name cannot exceed 50 characters'],
    },
    user_phone: {
      type: String,
      required: [true, 'Phone number is required'],
      unique: true,
      match: [/^[6-9]\d{9}$/, 'Please provide a valid 10-digit Indian phone number'],
      index: true,
    },
    password: {
      type: String,
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },
    email: {
      type: String,
      unique: true,
      sparse: true, // Allow multiple null values
      lowercase: true,
      trim: true,
      match: [
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        'Please provide a valid email address',
      ],
    },
    role: {
      type: String,
      enum: {
        values: ['provider', 'customer', 'admin'],
        message: 'Role must be either provider, customer, or admin',
      },
      default: 'customer',
      index: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    refreshToken: {
      type: String,
      select: false,
    },
    lastLogin: {
      type: Date,
    },
    avatar: {
      url: {
        type: String,
        default: '',
      },
      publicId: {
        type: String,
        default: '',
      },
    },
    passwordChangedAt: {
      type: Date,
    },

    // Provider-Specific Fields
    providerProfile: {
      isApproved: {
        type: Boolean,
        default: false,
      },
      servicesOffered: [
        {
          serviceName: {
            type: String,
            required: true,
            trim: true,
          },
          description: {
            type: String,
            trim: true,
          },
          category: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Category',
          },
        },
      ],
      portfolio: {
        photos: [
          {
            url: {
              type: String,
              required: true,
            },
            publicId: {
              type: String,
              required: true,
            },
            caption: {
              type: String,
              default: '',
            },
            uploadedAt: {
              type: Date,
              default: Date.now,
            },
          },
        ],
        videos: [
          {
            url: {
              type: String,
              required: true,
            },
            publicId: {
              type: String,
              required: true,
            },
            thumbnail: {
              type: String,
              default: '',
            },
            caption: {
              type: String,
              default: '',
            },
            duration: {
              type: Number,
              default: 0,
            },
            uploadedAt: {
              type: Date,
              default: Date.now,
            },
          },
        ],
      },
      experience: {
        type: Number,
        min: [0, 'Experience cannot be negative'],
        default: 0,
      },
      pricing: {
        hourlyRate: {
          type: Number,
          min: [0, 'Hourly rate cannot be negative'],
        },
        areaRate: {
          type: Number,
          min: [0, 'Area rate cannot be negative'],
        },
        currency: {
          type: String,
          default: 'INR',
        },
      },
      availability: [
        {
          day: {
            type: String,
            enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
          },
          slots: [
            {
              startTime: String,
              endTime: String,
              isBooked: {
                type: Boolean,
                default: false,
              },
            },
          ],
        },
      ],
      documentation: [
        {
          type: {
            type: String,
            enum: ['id_proof', 'certificate', 'license'],
          },
          url: String,
          publicId: String,
        },
      ],
      rating: {
        average: {
          type: Number,
          min: 0,
          max: 5,
          default: 0,
        },
        count: {
          type: Number,
          default: 0,
        },
      },
      completedJobs: {
        type: Number,
        default: 0,
      },
      totalEarning: {
        type: Number,
        default: 0,
      },
      location: {
        type: {
          type: String,
          enum: ['Point'],
          default: 'Point',
        },
        coordinates: {
          type: [Number],
          default: [0, 0],
        },
        address: {
          type: String,
          default: '',
        },
      },
    },

    // Customer-Specific Fields
    customerProfile: {
      bookmarks: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Service',
        },
      ],
      totalBookings: {
        type: Number,
        default: 0,
      },
    },

    // Admin-Specific Fields
    adminProfile: {
      permissions: {
        type: [String],
        default: ['verify_providers', 'manage_users', 'view_analytics'],
      },
      canVerifyUsers: {
        type: Boolean,
        default: true,
      },
      eventOrData: {
        type: mongoose.Schema.Types.Mixed,
      },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ user_name: 1 }, { unique: true });
userSchema.index({ role: 1 });
userSchema.index({ 'providerProfile.isApproved': 1 });
userSchema.index({ 'providerProfile.servicesOffered.serviceName': 'text' });
userSchema.index({ 'providerProfile.location': '2dsphere' });

// Pre-save middleware to hash password
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);

    if (!this.isNew) {
      this.passwordChangedAt = Date.now() - 1000;
    }

    next();
  } catch (error) {
    next(error);
  }
});

// Instance method to compare passwords
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Instance method to check if password was changed after JWT was issued
userSchema.methods.changedPasswordAfter = function (JWTTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return JWTTimestamp < changedTimestamp;
  }
  return false;
};

// Virtual for full name or display name
userSchema.virtual('displayName').get(function () {
  return this.user_name;
});

const User = mongoose.model('User', userSchema);

module.exports = User;
