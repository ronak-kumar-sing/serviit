const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Provider is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Service title is required'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    description: {
      type: String,
      required: [true, 'Service description is required'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Category is required'],
      index: true,
    },
    serviceName: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      index: true,
    },
    media: {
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
          isPrimary: {
            type: Boolean,
            default: false,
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
    pricing: {
      type: {
        type: String,
        enum: {
          values: ['hourly', 'area_based', 'fixed'],
          message: 'Pricing type must be hourly, area_based, or fixed',
        },
        default: 'hourly',
      },
      hourlyRate: {
        type: Number,
        min: [0, 'Hourly rate cannot be negative'],
      },
      areaRate: {
        type: Number,
        min: [0, 'Area rate cannot be negative'],
      },
      fixedRate: {
        type: Number,
        min: [0, 'Fixed rate cannot be negative'],
      },
      currency: {
        type: String,
        default: 'INR',
      },
    },
    timeOfService: {
      estimatedDuration: {
        type: Number,
        min: [1, 'Duration must be at least 1'],
      },
      unit: {
        type: String,
        enum: ['minutes', 'hours', 'days'],
        default: 'hours',
      },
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
      city: {
        type: String,
        index: true,
      },
      state: {
        type: String,
      },
    },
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
    isActive: {
      type: Boolean,
      default: true,
    },
    views: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes
serviceSchema.index({ provider: 1, isActive: 1 });
serviceSchema.index({ category: 1, isActive: 1 });
serviceSchema.index({ serviceName: 'text', title: 'text', description: 'text' });
serviceSchema.index({ location: '2dsphere' });
serviceSchema.index({ 'location.city': 1 });
serviceSchema.index({ 'media.photos.isPrimary': 1 });
serviceSchema.index({ createdAt: -1 });

// Virtual to get primary photo
serviceSchema.virtual('primaryPhoto').get(function () {
  if (this.media && this.media.photos && this.media.photos.length > 0) {
    const primary = this.media.photos.find((photo) => photo.isPrimary);
    return primary ? primary.url : this.media.photos[0].url;
  }
  return null;
});

// Virtual populate for reviews
serviceSchema.virtual('reviews', {
  ref: 'Review',
  localField: '_id',
  foreignField: 'service',
});

const Service = mongoose.model('Service', serviceSchema);

module.exports = Service;
