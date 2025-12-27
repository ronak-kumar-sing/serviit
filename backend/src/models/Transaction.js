const mongoose = require('mongoose');

// Helper to generate unique transaction ID
const generateTransactionId = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const random = Math.floor(Math.random() * 100000)
    .toString()
    .padStart(5, '0');
  return `TXN${year}${month}${random}`;
};

const transactionSchema = new mongoose.Schema(
  {
    transactionId: {
      type: String,
      unique: true,
      index: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: [true, 'Booking reference is required'],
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
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0, 'Amount cannot be negative'],
    },
    currency: {
      type: String,
      default: 'INR',
    },
    type: {
      type: String,
      enum: {
        values: ['payment', 'refund', 'payout'],
        message: 'Transaction type must be payment, refund, or payout',
      },
      required: [true, 'Transaction type is required'],
    },
    status: {
      type: String,
      enum: {
        values: ['pending', 'completed', 'failed', 'refunded'],
        message: 'Invalid transaction status',
      },
      default: 'pending',
      index: true,
    },
    paymentGateway: {
      type: String,
      enum: ['stripe', 'razorpay', 'paypal'],
    },
    gatewayTransactionId: {
      type: String,
    },
    gatewayResponse: {
      type: mongoose.Schema.Types.Mixed,
    },
    breakdown: {
      serviceAmount: {
        type: Number,
        min: 0,
      },
      platformFee: {
        type: Number,
        min: 0,
        default: 0,
      },
      tax: {
        type: Number,
        min: 0,
        default: 0,
      },
      providerEarnings: {
        type: Number,
        min: 0,
      },
    },
    description: {
      type: String,
      maxlength: [255, 'Description cannot exceed 255 characters'],
    },
    failureReason: {
      type: String,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
transactionSchema.index({ customer: 1, createdAt: -1 });
transactionSchema.index({ provider: 1, createdAt: -1 });
transactionSchema.index({ status: 1 });
transactionSchema.index({ type: 1, status: 1 });
transactionSchema.index({ createdAt: -1 });

// Pre-save middleware to generate transaction ID
transactionSchema.pre('save', function (next) {
  if (this.isNew && !this.transactionId) {
    this.transactionId = generateTransactionId();
  }
  next();
});

// Post-save middleware to update provider earnings
transactionSchema.post('save', async function () {
  if (this.type === 'payment' && this.status === 'completed' && this.breakdown?.providerEarnings) {
    await mongoose.model('User').findByIdAndUpdate(this.provider, {
      $inc: { 'providerProfile.totalEarning': this.breakdown.providerEarnings },
    });
  }

  // Handle refunds - deduct from provider earnings
  if (this.type === 'refund' && this.status === 'completed' && this.breakdown?.providerEarnings) {
    await mongoose.model('User').findByIdAndUpdate(this.provider, {
      $inc: { 'providerProfile.totalEarning': -this.breakdown.providerEarnings },
    });
  }
});

// Static method to get transaction summary for a provider
transactionSchema.statics.getProviderSummary = async function (providerId, startDate, endDate) {
  const matchStage = {
    provider: providerId,
    status: 'completed',
    type: 'payment',
  };

  if (startDate && endDate) {
    matchStage.createdAt = {
      $gte: startDate,
      $lte: endDate,
    };
  }

  const summary = await this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalEarnings: { $sum: '$breakdown.providerEarnings' },
        totalTransactions: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
      },
    },
  ]);

  return summary[0] || { totalEarnings: 0, totalTransactions: 0, totalAmount: 0 };
};

const Transaction = mongoose.model('Transaction', transactionSchema);

module.exports = Transaction;
