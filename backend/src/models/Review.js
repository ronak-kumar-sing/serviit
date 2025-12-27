const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: [true, 'Booking reference is required'],
      unique: true,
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
      index: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating is required'],
      min: [1, 'Rating must be at least 1'],
      max: [5, 'Rating cannot exceed 5'],
    },
    comment: {
      type: String,
      maxlength: [1000, 'Comment cannot exceed 1000 characters'],
      trim: true,
    },
    aspects: {
      professionalism: {
        type: Number,
        min: 1,
        max: 5,
      },
      communication: {
        type: Number,
        min: 1,
        max: 5,
      },
      quality: {
        type: Number,
        min: 1,
        max: 5,
      },
      timeliness: {
        type: Number,
        min: 1,
        max: 5,
      },
    },
    response: {
      text: {
        type: String,
        maxlength: [500, 'Response cannot exceed 500 characters'],
      },
      respondedAt: {
        type: Date,
      },
    },
    isVerified: {
      type: Boolean,
      default: true,
    },
    isFlagged: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
reviewSchema.index({ provider: 1, createdAt: -1 });
reviewSchema.index({ service: 1, createdAt: -1 });
reviewSchema.index({ customer: 1 });
reviewSchema.index({ rating: 1 });

// Static method to calculate average rating for a provider
reviewSchema.statics.calculateAverageRating = async function (providerId) {
  const stats = await this.aggregate([
    { $match: { provider: providerId } },
    {
      $group: {
        _id: '$provider',
        averageRating: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    return {
      average: Math.round(stats[0].averageRating * 10) / 10,
      count: stats[0].reviewCount,
    };
  }

  return { average: 0, count: 0 };
};

// Static method to calculate average rating for a service
reviewSchema.statics.calculateServiceRating = async function (serviceId) {
  const stats = await this.aggregate([
    { $match: { service: serviceId } },
    {
      $group: {
        _id: '$service',
        averageRating: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  if (stats.length > 0) {
    return {
      average: Math.round(stats[0].averageRating * 10) / 10,
      count: stats[0].reviewCount,
    };
  }

  return { average: 0, count: 0 };
};

// Post-save middleware to update provider and service ratings
reviewSchema.post('save', async function () {
  const Review = this.constructor;

  // Update provider rating
  const providerRating = await Review.calculateAverageRating(this.provider);
  await mongoose.model('User').findByIdAndUpdate(this.provider, {
    'providerProfile.rating.average': providerRating.average,
    'providerProfile.rating.count': providerRating.count,
  });

  // Update service rating
  const serviceRating = await Review.calculateServiceRating(this.service);
  await mongoose.model('Service').findByIdAndUpdate(this.service, {
    'rating.average': serviceRating.average,
    'rating.count': serviceRating.count,
  });
});

// Post-remove middleware to recalculate ratings when review is deleted
reviewSchema.post('findOneAndDelete', async function (doc) {
  if (doc) {
    const Review = mongoose.model('Review');

    // Update provider rating
    const providerRating = await Review.calculateAverageRating(doc.provider);
    await mongoose.model('User').findByIdAndUpdate(doc.provider, {
      'providerProfile.rating.average': providerRating.average,
      'providerProfile.rating.count': providerRating.count,
    });

    // Update service rating
    const serviceRating = await Review.calculateServiceRating(doc.service);
    await mongoose.model('Service').findByIdAndUpdate(doc.service, {
      'rating.average': serviceRating.average,
      'rating.count': serviceRating.count,
    });
  }
});

const Review = mongoose.model('Review', reviewSchema);

module.exports = Review;
