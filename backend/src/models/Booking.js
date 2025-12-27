const mongoose = require('mongoose');

// Helper to generate unique booking ID
const generateBookingId = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const random = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, '0');
  return `BKG${year}${month}${random}`;
};

const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      unique: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Customer is required'],
      index: true,
    },
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Provider is required'],
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: [true, 'Service is required'],
    },
    location: {
      type: {
        type: String,
        enum: ['customer_location', 'provider_location'],
        default: 'customer_location',
      },
      address: {
        type: String,
        required: [true, 'Address is required'],
      },
      coordinates: {
        type: [Number],
        default: [0, 0],
      },
    },
    scheduledDate: {
      type: Date,
      required: [true, 'Scheduled date is required'],
      index: true,
    },
    scheduledTime: {
      start: {
        type: String,
        required: [true, 'Start time is required'],
      },
      end: {
        type: String,
        required: [true, 'End time is required'],
      },
    },
    pricingDetails: {
      serviceAmount: {
        type: Number,
        required: [true, 'Service amount is required'],
        min: [0, 'Amount cannot be negative'],
      },
      platformFee: {
        type: Number,
        default: 0,
        min: [0, 'Platform fee cannot be negative'],
      },
      tax: {
        type: Number,
        default: 0,
        min: [0, 'Tax cannot be negative'],
      },
      totalAmount: {
        type: Number,
        required: [true, 'Total amount is required'],
        min: [0, 'Total cannot be negative'],
      },
      currency: {
        type: String,
        default: 'INR',
      },
    },
    paymentMethod: {
      type: String,
      enum: {
        values: ['card', 'upi', 'wallet', 'cash'],
        message: 'Payment method must be card, upi, wallet, or cash',
      },
      required: [true, 'Payment method is required'],
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'approved', 'rejected', 'in_progress', 'completed', 'cancelled', 'disputed'],
        message: 'Invalid booking status',
      },
      default: 'pending',
      index: true,
    },
    statusHistory: [
      {
        status: {
          type: String,
          required: true,
        },
        timestamp: {
          type: Date,
          default: Date.now,
        },
        note: {
          type: String,
          default: '',
        },
      },
    ],
    providerResponse: {
      status: {
        type: String,
        enum: ['pending', 'accepted', 'rejected'],
        default: 'pending',
      },
      message: {
        type: String,
        default: '',
      },
      respondedAt: {
        type: Date,
      },
    },
    customerNotes: {
      type: String,
      maxlength: [500, 'Customer notes cannot exceed 500 characters'],
    },
    providerNotes: {
      type: String,
      maxlength: [500, 'Provider notes cannot exceed 500 characters'],
    },
    cancellation: {
      cancelledBy: {
        type: String,
        enum: ['customer', 'provider', 'admin'],
      },
      reason: {
        type: String,
      },
      cancelledAt: {
        type: Date,
      },
      refundStatus: {
        type: String,
        enum: ['pending', 'processed', 'failed'],
      },
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ provider: 1, createdAt: -1 });
bookingSchema.index({ status: 1 });
bookingSchema.index({ scheduledDate: 1 });
bookingSchema.index({ provider: 1, scheduledDate: 1, status: 1 });

// Pre-save middleware to generate booking ID and track status history
bookingSchema.pre('save', function (next) {
  // Generate bookingId if new document
  if (this.isNew) {
    this.bookingId = generateBookingId();
    this.statusHistory.push({
      status: this.status,
      timestamp: new Date(),
      note: 'Booking created',
    });
  }

  // Track status changes
  if (!this.isNew && this.isModified('status')) {
    this.statusHistory.push({
      status: this.status,
      timestamp: new Date(),
    });

    // Set completedAt when status is completed
    if (this.status === 'completed') {
      this.completedAt = new Date();
    }
  }

  next();
});

// Static method to find bookings by provider with date range
bookingSchema.statics.findByProviderAndDate = function (providerId, startDate, endDate) {
  return this.find({
    provider: providerId,
    scheduledDate: {
      $gte: startDate,
      $lte: endDate,
    },
    status: { $nin: ['cancelled', 'rejected'] },
  });
};

// Instance method to check if booking can be cancelled
bookingSchema.methods.canBeCancelled = function () {
  const nonCancellableStatuses = ['completed', 'cancelled', 'in_progress'];
  return !nonCancellableStatuses.includes(this.status);
};

// Virtual for review
bookingSchema.virtual('review', {
  ref: 'Review',
  localField: '_id',
  foreignField: 'booking',
  justOne: true,
});

const Booking = mongoose.model('Booking', bookingSchema);

module.exports = Booking;
