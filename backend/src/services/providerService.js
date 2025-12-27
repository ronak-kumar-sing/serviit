const User = require('../models/User');
const Category = require('../models/Category');
const ApiError = require('../utils/apiError');

class ProviderService {
  /**
   * Complete provider profile (onboarding step 1)
   */
  async completeProviderProfile(userId, profileData) {
    const user = await User.findById(userId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (user.role !== 'provider') {
      throw ApiError.forbidden('Only providers can complete provider profile');
    }

    const {
      servicesOffered,
      experience,
      hourlyRate,
      areaRate,
      bio,
      location,
    } = profileData;

    // Validate categories exist
    if (servicesOffered && servicesOffered.length > 0) {
      const categoryIds = servicesOffered
        .filter((s) => s.category)
        .map((s) => s.category);

      if (categoryIds.length > 0) {
        const categories = await Category.find({ _id: { $in: categoryIds } });
        if (categories.length !== categoryIds.length) {
          throw ApiError.badRequest('Invalid category IDs provided');
        }
      }
    }

    // Update basic fields
    if (bio) user.bio = bio;

    // Initialize providerProfile if not exists
    if (!user.providerProfile) {
      user.providerProfile = {
        isApproved: false,
        servicesOffered: [],
        portfolio: { photos: [], videos: [] },
        documentation: [],
        rating: { average: 0, count: 0 },
        completedJobs: 0,
        totalEarning: 0,
      };
    }

    // Update provider profile fields
    if (servicesOffered) {
      user.providerProfile.servicesOffered = servicesOffered;
    }

    if (experience !== undefined) {
      user.providerProfile.experience = experience;
    }

    user.providerProfile.pricing = {
      hourlyRate: hourlyRate || user.providerProfile.pricing?.hourlyRate || 0,
      areaRate: areaRate || user.providerProfile.pricing?.areaRate || 0,
      currency: 'INR',
    };

    if (location?.coordinates) {
      user.providerProfile.location = {
        type: 'Point',
        coordinates: location.coordinates,
        address: location.address || '',
      };
    }

    await user.save();

    return user;
  }

  /**
   * Upload portfolio photos
   */
  async uploadPortfolioPhotos(userId, files) {
    const uploadService = require('./uploadService');

    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw ApiError.notFound('Provider not found');
    }

    if (!user.providerProfile) {
      user.providerProfile = {};
    }

    if (!user.providerProfile.portfolio) {
      user.providerProfile.portfolio = { photos: [], videos: [] };
    }

    // Upload all photos
    const uploadPromises = files.map(async (file) => {
      const result = await uploadService.uploadImage(file, 'portfolio/photos');
      return {
        url: result.url,
        publicId: result.publicId,
        caption: file.caption || '',
        uploadedAt: new Date(),
      };
    });

    const uploadedPhotos = await Promise.all(uploadPromises);
    user.providerProfile.portfolio.photos.push(...uploadedPhotos);

    await user.save();

    return {
      success: true,
      uploadedCount: uploadedPhotos.length,
      photos: uploadedPhotos,
    };
  }

  /**
   * Upload portfolio videos
   */
  async uploadPortfolioVideos(userId, files) {
    const uploadService = require('./uploadService');

    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw ApiError.notFound('Provider not found');
    }

    if (!user.providerProfile) {
      user.providerProfile = {};
    }

    if (!user.providerProfile.portfolio) {
      user.providerProfile.portfolio = { photos: [], videos: [] };
    }

    // Upload all videos
    const uploadPromises = files.map(async (file) => {
      const result = await uploadService.uploadVideo(file, 'portfolio/videos');
      return {
        url: result.url,
        publicId: result.publicId,
        thumbnail: result.thumbnail || '',
        caption: file.caption || '',
        duration: result.duration || 0,
        uploadedAt: new Date(),
      };
    });

    const uploadedVideos = await Promise.all(uploadPromises);
    user.providerProfile.portfolio.videos.push(...uploadedVideos);

    await user.save();

    return {
      success: true,
      uploadedCount: uploadedVideos.length,
      videos: uploadedVideos,
    };
  }

  /**
   * Delete portfolio item
   */
  async deletePortfolioItem(userId, itemId, type) {
    const uploadService = require('./uploadService');

    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw ApiError.notFound('Provider not found');
    }

    const portfolio = user.providerProfile?.portfolio;
    if (!portfolio) {
      throw ApiError.notFound('Portfolio not found');
    }

    let itemFound = false;

    if (type === 'photo') {
      const itemIndex = portfolio.photos.findIndex(
        (p) => p._id.toString() === itemId
      );
      if (itemIndex !== -1) {
        const item = portfolio.photos[itemIndex];
        await uploadService.deleteFile(item.publicId);
        portfolio.photos.splice(itemIndex, 1);
        itemFound = true;
      }
    } else if (type === 'video') {
      const itemIndex = portfolio.videos.findIndex(
        (v) => v._id.toString() === itemId
      );
      if (itemIndex !== -1) {
        const item = portfolio.videos[itemIndex];
        await uploadService.deleteFile(item.publicId, 'video');
        portfolio.videos.splice(itemIndex, 1);
        itemFound = true;
      }
    }

    if (!itemFound) {
      throw ApiError.notFound('Portfolio item not found');
    }

    await user.save();

    return {
      success: true,
      message: 'Portfolio item deleted successfully',
    };
  }

  /**
   * Upload verification documents
   */
  async uploadDocuments(userId, files, documentType = 'id_proof') {
    const uploadService = require('./uploadService');

    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw ApiError.notFound('Provider not found');
    }

    if (!user.providerProfile) {
      user.providerProfile = {};
    }

    if (!user.providerProfile.documentation) {
      user.providerProfile.documentation = [];
    }

    // Upload documents
    const uploadPromises = files.map(async (file) => {
      const result = await uploadService.uploadDocument(file, 'documents');
      return {
        type: file.documentType || documentType,
        url: result.url,
        publicId: result.publicId,
      };
    });

    const uploadedDocs = await Promise.all(uploadPromises);
    user.providerProfile.documentation.push(...uploadedDocs);

    await user.save();

    return {
      success: true,
      uploadedCount: uploadedDocs.length,
      documents: uploadedDocs,
    };
  }

  /**
   * Submit profile for approval
   */
  async submitForApproval(userId) {
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw ApiError.notFound('Provider not found');
    }

    const profile = user.providerProfile;

    // Validation: Check if profile is complete
    if (!profile?.servicesOffered?.length) {
      throw ApiError.badRequest('Please add at least one service offered');
    }

    if (!profile?.documentation?.length) {
      throw ApiError.badRequest('Please upload verification documents');
    }

    if (!profile?.experience && profile?.experience !== 0) {
      throw ApiError.badRequest('Please add your experience');
    }

    if (!profile?.pricing?.hourlyRate && !profile?.pricing?.areaRate) {
      throw ApiError.badRequest('Please set your pricing (hourly or area rate)');
    }

    if (profile.isApproved) {
      throw ApiError.badRequest('Profile already approved');
    }

    // Profile is ready for review
    // TODO: Send notification to admin
    // await notificationService.notifyAdmins('new_provider_submission', userId);

    return {
      success: true,
      message: 'Profile submitted for approval. You will be notified once reviewed.',
    };
  }

  /**
   * Update availability
   */
  async updateAvailability(userId, availability) {
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw ApiError.notFound('Provider not found');
    }

    if (!user.providerProfile?.isApproved) {
      throw ApiError.forbidden('Profile must be approved before setting availability');
    }

    user.providerProfile.availability = availability;
    await user.save();

    return {
      success: true,
      availability: user.providerProfile.availability,
    };
  }

  /**
   * Get provider statistics
   */
  async getProviderStats(userId) {
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw ApiError.notFound('Provider not found');
    }

    const Booking = require('../models/Booking');
    const Review = require('../models/Review');

    const [totalBookings, completedBookings, pendingBookings, avgRating, totalEarnings] =
      await Promise.all([
        Booking.countDocuments({ provider: userId }),
        Booking.countDocuments({ provider: userId, status: 'completed' }),
        Booking.countDocuments({ provider: userId, status: 'pending' }),
        Review.aggregate([
          { $match: { provider: user._id } },
          { $group: { _id: null, avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
        ]),
        Booking.aggregate([
          { $match: { provider: user._id, status: 'completed' } },
          { $group: { _id: null, total: { $sum: '$pricingDetails.totalAmount' } } },
        ]),
      ]);

    return {
      totalBookings,
      completedBookings,
      pendingBookings,
      inProgressBookings: totalBookings - completedBookings - pendingBookings,
      rating: {
        average: avgRating[0]?.avgRating ? Math.round(avgRating[0].avgRating * 10) / 10 : 0,
        count: avgRating[0]?.count || 0,
      },
      earnings: {
        total: totalEarnings[0]?.total || 0,
        currency: 'INR',
      },
      isApproved: user.providerProfile?.isApproved || false,
    };
  }

  /**
   * Get provider profile by ID (public)
   */
  async getProviderPublicProfile(providerId) {
    const provider = await User.findOne({
      _id: providerId,
      role: 'provider',
      isActive: true,
      'providerProfile.isApproved': true,
    })
      .select(
        'firstName lastName avatar bio providerProfile.servicesOffered providerProfile.portfolio providerProfile.experience providerProfile.pricing providerProfile.rating providerProfile.completedJobs providerProfile.availability providerProfile.location'
      )
      .populate('providerProfile.servicesOffered.category', 'name slug');

    if (!provider) {
      throw ApiError.notFound('Provider not found');
    }

    return provider;
  }
}

module.exports = new ProviderService();
