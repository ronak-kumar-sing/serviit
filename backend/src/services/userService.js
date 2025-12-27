const User = require('../models/User');
const ApiError = require('../utils/apiError');

class UserService {
  /**
   * Get user profile by ID
   */
  async getUserProfile(userId) {
    const user = await User.findById(userId)
      .populate('providerProfile.servicesOffered.category', 'name slug')
      .select('-password -refreshToken');

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return user;
  }

  /**
   * Update user basic information
   */
  async updateProfile(userId, updateData) {
    const allowedUpdates = ['firstName', 'lastName', 'bio', 'address', 'user_name'];
    const updates = {};

    // Filter only allowed fields
    Object.keys(updateData).forEach((key) => {
      if (allowedUpdates.includes(key)) {
        updates[key] = updateData[key];
      }
    });

    // Check if username is already taken
    if (updates.user_name) {
      const existingUser = await User.findOne({
        user_name: updates.user_name,
        _id: { $ne: userId },
      });
      if (existingUser) {
        throw ApiError.conflict('Username already taken');
      }
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password -refreshToken');

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return user;
  }

  /**
   * Upload user avatar
   */
  async updateAvatar(userId, file) {
    const uploadService = require('./uploadService');

    const user = await User.findById(userId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    // Delete old avatar if exists
    if (user.avatar?.publicId) {
      await uploadService.deleteFile(user.avatar.publicId);
    }

    // Upload new avatar
    const uploadResult = await uploadService.uploadImage(file, 'avatars');

    user.avatar = {
      url: uploadResult.url,
      publicId: uploadResult.publicId,
    };

    await user.save();

    return user;
  }

  /**
   * Delete user account (soft delete)
   */
  async deleteAccount(userId) {
    const user = await User.findById(userId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    // Soft delete - mark as inactive
    user.isActive = false;
    await user.save();

    return {
      success: true,
      message: 'Account deactivated successfully',
    };
  }

  /**
   * Change password
   */
  async changePassword(userId, currentPassword, newPassword) {
    const user = await User.findById(userId).select('+password');
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (!user.password) {
      throw ApiError.badRequest('Password not set. Please use phone login or set password first.');
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      throw ApiError.unauthorized('Current password is incorrect');
    }

    // Update password
    user.password = newPassword; // Will be hashed by pre-save hook
    user.passwordChangedAt = Date.now();
    await user.save();

    return {
      success: true,
      message: 'Password changed successfully',
    };
  }

  // ===== CUSTOMER-SPECIFIC METHODS =====

  /**
   * Add service to bookmarks
   */
  async addBookmark(customerId, serviceId) {
    const user = await User.findById(customerId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (user.role !== 'customer') {
      throw ApiError.forbidden('Only customers can bookmark services');
    }

    // Initialize customerProfile if not exists
    if (!user.customerProfile) {
      user.customerProfile = { bookmarks: [], totalBookings: 0 };
    }

    // Check if already bookmarked
    if (user.customerProfile.bookmarks?.includes(serviceId)) {
      throw ApiError.badRequest('Service already bookmarked');
    }

    user.customerProfile.bookmarks.push(serviceId);
    await user.save();

    return {
      success: true,
      message: 'Service bookmarked successfully',
    };
  }

  /**
   * Remove service from bookmarks
   */
  async removeBookmark(customerId, serviceId) {
    const user = await User.findById(customerId);
    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (user.role !== 'customer') {
      throw ApiError.forbidden('Only customers can manage bookmarks');
    }

    if (!user.customerProfile?.bookmarks) {
      throw ApiError.notFound('No bookmarks found');
    }

    user.customerProfile.bookmarks = user.customerProfile.bookmarks.filter(
      (id) => id.toString() !== serviceId.toString()
    );

    await user.save();

    return {
      success: true,
      message: 'Bookmark removed successfully',
    };
  }

  /**
   * Get customer bookmarks
   */
  async getBookmarks(customerId) {
    const user = await User.findById(customerId).populate({
      path: 'customerProfile.bookmarks',
      select: 'title description pricing media rating serviceName',
      populate: {
        path: 'provider',
        select: 'firstName lastName avatar providerProfile.rating',
      },
    });

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (user.role !== 'customer') {
      throw ApiError.forbidden('Only customers can view bookmarks');
    }

    return user.customerProfile?.bookmarks || [];
  }

  /**
   * Get user by ID (public profile)
   */
  async getPublicProfile(userId) {
    const user = await User.findById(userId)
      .select('firstName lastName avatar bio role providerProfile.rating providerProfile.completedJobs providerProfile.servicesOffered providerProfile.experience')
      .populate('providerProfile.servicesOffered.category', 'name slug');

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    if (!user.isActive) {
      throw ApiError.notFound('User not found');
    }

    return user;
  }
}

module.exports = new UserService();
