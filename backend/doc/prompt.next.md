# AI Agent Prompt: User Management & Provider Approval System

## Context
Build a complete user management system with role-specific features and provider approval workflow for a Smart Service Marketplace. This includes profile management for customers, provider onboarding with document verification, and admin approval workflows.

---

## System Overview

```
User Roles & Workflows:

CUSTOMER                    PROVIDER                    ADMIN
    ↓                          ↓                          ↓
Profile Management      Onboarding Process        Approval Dashboard
- Update profile        - Complete profile        - Review providers
- Upload avatar         - Upload portfolio        - Verify documents
- Manage addresses      - Submit documents        - Approve/reject
- View bookings         - Wait for approval       - Manage all users
- Bookmark services     - Manage services         - Platform analytics
```

---

## Required Files to Generate

### **1. backend/src/services/userService.js**
Business logic for user operations.

```javascript
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const uploadService = require('./uploadService');

class UserService {
  /**
   * Get user profile by ID
   */
  async getUserProfile(userId) {
    const user = await User.findById(userId)
      .populate('providerProfile.categories', 'name slug')
      .select('-password -refreshToken');

    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    return user;
  }

  /**
   * Update user basic information
   */
  async updateProfile(userId, updateData) {
    const allowedUpdates = ['firstName', 'lastName', 'bio', 'address'];
    const updates = {};

    // Filter only allowed fields
    Object.keys(updateData).forEach((key) => {
      if (allowedUpdates.includes(key)) {
        updates[key] = updateData[key];
      }
    });

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password -refreshToken');

    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    return user;
  }

  /**
   * Upload user avatar
   */
  async updateAvatar(userId, file) {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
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
      throw new ApiError(404, 'User not found');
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
      throw new ApiError(404, 'User not found');
    }

    if (!user.password) {
      throw new ApiError(400, 'Password not set. Please use phone login or set password first.');
    }

    // Verify current password
    const isPasswordValid = await user.comparePassword(currentPassword);
    if (!isPasswordValid) {
      throw new ApiError(401, 'Current password is incorrect');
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
    if (!user || user.role !== 'customer') {
      throw new ApiError(404, 'Customer not found');
    }

    // Check if already bookmarked
    if (user.customerProfile?.bookmarks?.includes(serviceId)) {
      throw new ApiError(400, 'Service already bookmarked');
    }

    if (!user.customerProfile) {
      user.customerProfile = { bookmarks: [] };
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
    if (!user || user.role !== 'customer') {
      throw new ApiError(404, 'Customer not found');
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
      select: 'title description pricing media rating',
      populate: {
        path: 'provider',
        select: 'firstName lastName avatar providerProfile.rating',
      },
    });

    if (!user || user.role !== 'customer') {
      throw new ApiError(404, 'Customer not found');
    }

    return user.customerProfile?.bookmarks || [];
  }
}

module.exports = new UserService();
```

---

### **2. backend/src/services/providerService.js**
Provider-specific operations and onboarding.

```javascript
const User = require('../models/User');
const Category = require('../models/Category');
const ApiError = require('../utils/apiError');
const uploadService = require('./uploadService');

class ProviderService {
  /**
   * Complete provider profile (onboarding step 1)
   */
  async completeProviderProfile(userId, profileData) {
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw new ApiError(404, 'Provider not found');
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
      const categoryIds = servicesOffered.map((s) => s.category);
      const categories = await Category.find({ _id: { $in: categoryIds } });
      if (categories.length !== categoryIds.length) {
        throw new ApiError(400, 'Invalid category IDs provided');
      }
    }

    // Update provider profile
    user.bio = bio || user.bio;
    user.address = location || user.address;

    if (!user.providerProfile) {
      user.providerProfile = {};
    }

    user.providerProfile.servicesOffered = servicesOffered;
    user.providerProfile.experience = experience;
    user.providerProfile.pricing = {
      hourlyRate: hourlyRate || 0,
      areaRate: areaRate || 0,
      currency: 'INR',
    };

    if (location?.coordinates) {
      user.providerProfile.location = {
        type: 'Point',
        coordinates: location.coordinates,
        address: location.address,
      };
    }

    await user.save();

    return user;
  }

  /**
   * Upload portfolio photos
   */
  async uploadPortfolioPhotos(userId, files) {
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw new ApiError(404, 'Provider not found');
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
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw new ApiError(404, 'Provider not found');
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
        thumbnail: result.thumbnail,
        caption: file.caption || '',
        duration: result.duration,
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
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw new ApiError(404, 'Provider not found');
    }

    const portfolio = user.providerProfile?.portfolio;
    if (!portfolio) {
      throw new ApiError(404, 'Portfolio not found');
    }

    let item;
    if (type === 'photo') {
      item = portfolio.photos.id(itemId);
      if (item) {
        await uploadService.deleteFile(item.publicId);
        portfolio.photos.pull(itemId);
      }
    } else if (type === 'video') {
      item = portfolio.videos.id(itemId);
      if (item) {
        await uploadService.deleteFile(item.publicId);
        portfolio.videos.pull(itemId);
      }
    }

    if (!item) {
      throw new ApiError(404, 'Portfolio item not found');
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
  async uploadDocuments(userId, files) {
    const user = await User.findById(userId);
    if (!user || user.role !== 'provider') {
      throw new ApiError(404, 'Provider not found');
    }

    if (!user.providerProfile) {
      user.providerProfile = {};
    }

    if (!user.providerProfile.documents) {
      user.providerProfile.documents = [];
    }

    // Upload documents
    const uploadPromises = files.map(async (file) => {
      const result = await uploadService.uploadDocument(file, 'documents');
      return {
        type: file.documentType, // 'id_proof', 'certificate', 'license'
        url: result.url,
        publicId: result.publicId,
      };
    });

    const uploadedDocs = await Promise.all(uploadPromises);
    user.providerProfile.documents.push(...uploadedDocs);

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
      throw new ApiError(404, 'Provider not found');
    }

    // Validation: Check if profile is complete
    const profile = user.providerProfile;

    if (!profile?.servicesOffered?.length) {
      throw new ApiError(400, 'Please add at least one service offered');
    }

    if (!profile?.documents?.length) {
      throw new ApiError(400, 'Please upload verification documents');
    }

    if (!profile?.experience) {
      throw new ApiError(400, 'Please add your experience');
    }

    if (!profile?.pricing?.hourlyRate && !profile?.pricing?.areaRate) {
      throw new ApiError(400, 'Please set your pricing');
    }

    // Mark as pending approval (if not already approved)
    if (profile.isApproved) {
      throw new ApiError(400, 'Profile already approved');
    }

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
      throw new ApiError(404, 'Provider not found');
    }

    if (!user.providerProfile.isApproved) {
      throw new ApiError(403, 'Profile must be approved before setting availability');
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
      throw new ApiError(404, 'Provider not found');
    }

    const Booking = require('../models/Booking');
    const Review = require('../models/Review');

    const [totalBookings, completedBookings, avgRating, totalEarnings] = await Promise.all([
      Booking.countDocuments({ provider: userId }),
      Booking.countDocuments({ provider: userId, status: 'completed' }),
      Review.aggregate([
        { $match: { provider: user._id } },
        { $group: { _id: null, avgRating: { $avg: '$rating' } } },
      ]),
      Booking.aggregate([
        { $match: { provider: user._id, status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$pricingDetails.totalAmount' } } },
      ]),
    ]);

    return {
      totalBookings,
      completedBookings,
      pendingBookings: totalBookings - completedBookings,
      rating: {
        average: avgRating[0]?.avgRating || 0,
        count: user.providerProfile?.rating?.count || 0,
      },
      earnings: {
        total: totalEarnings[0]?.total || 0,
        currency: 'INR',
      },
    };
  }
}

module.exports = new ProviderService();
```

---

### **3. backend/src/services/adminService.js**
Admin operations for provider approval and user management.

```javascript
const User = require('../models/User');
const ApiError = require('../utils/apiError');

class AdminService {
  /**
   * Get all pending provider approvals
   */
  async getPendingProviders(page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    const [providers, total] = await Promise.all([
      User.find({
        role: 'provider',
        'providerProfile.isApproved': false,
        'providerProfile.documents.0': { $exists: true }, // Has documents
      })
        .select('firstName lastName email user_phone providerProfile createdAt')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 }),
      User.countDocuments({
        role: 'provider',
        'providerProfile.isApproved': false,
        'providerProfile.documents.0': { $exists: true },
      }),
    ]);

    return {
      providers,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
        limit,
      },
    };
  }

  /**
   * Get provider details for approval
   */
  async getProviderForApproval(providerId) {
    const provider = await User.findOne({
      _id: providerId,
      role: 'provider',
    })
      .populate('providerProfile.categories', 'name slug')
      .select('-password -refreshToken');

    if (!provider) {
      throw new ApiError(404, 'Provider not found');
    }

    return provider;
  }

  /**
   * Approve provider
   */
  async approveProvider(adminId, providerId, approvalData) {
    const provider = await User.findOne({
      _id: providerId,
      role: 'provider',
    });

    if (!provider) {
      throw new ApiError(404, 'Provider not found');
    }

    if (provider.providerProfile.isApproved) {
      throw new ApiError(400, 'Provider already approved');
    }

    // Approve provider
    provider.providerProfile.isApproved = true;
    await provider.save();

    // TODO: Send approval notification to provider
    // await notificationService.notifyUser(providerId, 'profile_approved');

    // TODO: Send approval email
    // await emailService.sendProviderApprovalEmail(provider.email, provider.firstName);

    return {
      success: true,
      message: 'Provider approved successfully',
      provider,
    };
  }

  /**
   * Reject provider
   */
  async rejectProvider(adminId, providerId, reason) {
    const provider = await User.findOne({
      _id: providerId,
      role: 'provider',
    });

    if (!provider) {
      throw new ApiError(404, 'Provider not found');
    }

    if (provider.providerProfile.isApproved) {
      throw new ApiError(400, 'Cannot reject approved provider');
    }

    // TODO: Store rejection reason
    // TODO: Send rejection notification to provider
    // await notificationService.notifyUser(providerId, 'profile_rejected', { reason });

    return {
      success: true,
      message: 'Provider rejected successfully',
      reason,
    };
  }

  /**
   * Suspend/unsuspend user
   */
  async toggleUserStatus(adminId, userId, reason) {
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, 'User not found');
    }

    user.isActive = !user.isActive;
    await user.save();

    const action = user.isActive ? 'activated' : 'suspended';

    // TODO: Send notification
    // await notificationService.notifyUser(userId, `account_${action}`, { reason });

    return {
      success: true,
      message: `User ${action} successfully`,
      isActive: user.isActive,
    };
  }

  /**
   * Get all users with filters
   */
  async getAllUsers(filters = {}, page = 1, limit = 20) {
    const { role, isActive, search } = filters;
    const skip = (page - 1) * limit;

    const query = {};

    if (role) query.role = role;
    if (isActive !== undefined) query.isActive = isActive;
    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { user_phone: { $regex: search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(query)
        .select('-password -refreshToken')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 }),
      User.countDocuments(query),
    ]);

    return {
      users,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
        limit,
      },
    };
  }

  /**
   * Get platform statistics
   */
  async getPlatformStats() {
    const User = require('../models/User');
    const Booking = require('../models/Booking');
    const Transaction = require('../models/Transaction');

    const [
      totalUsers,
      totalCustomers,
      totalProviders,
      approvedProviders,
      pendingProviders,
      totalBookings,
      completedBookings,
      totalRevenue,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'provider' }),
      User.countDocuments({ role: 'provider', 'providerProfile.isApproved': true }),
      User.countDocuments({
        role: 'provider',
        'providerProfile.isApproved': false,
        'providerProfile.documents.0': { $exists: true },
      }),
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'completed' }),
      Transaction.aggregate([
        { $match: { status: 'completed', type: 'payment' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    return {
      users: {
        total: totalUsers,
        customers: totalCustomers,
        providers: totalProviders,
        approvedProviders,
        pendingProviders,
      },
      bookings: {
        total: totalBookings,
        completed: completedBookings,
        pending: totalBookings - completedBookings,
      },
      revenue: {
        total: totalRevenue[0]?.total || 0,
        currency: 'INR',
      },
    };
  }
}

module.exports = new AdminService();
```

---

### **4. backend/src/services/uploadService.js**
Cloudinary file upload service.

```javascript
const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const ApiError = require('../utils/apiError');

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

class UploadService {
  /**
   * Upload image to Cloudinary
   */
  async uploadImage(file, folder = 'general') {
    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: `smart-marketplace/${folder}`,
        transformation: [
          { width: 1200, height: 900, crop: 'limit', quality: 'auto' },
        ],
      });

      // Delete local file
      fs.unlinkSync(file.path);

      return {
        url: result.secure_url,
        publicId: result.public_id,
      };
    } catch (error) {
      // Clean up local file on error
      if (file.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      throw new ApiError(500, 'Image upload failed');
    }
  }

  /**
   * Upload video to Cloudinary
   */
  async uploadVideo(file, folder = 'general') {
    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: `smart-marketplace/${folder}`,
        resource_type: 'video',
        transformation: [
          { width: 1280, height: 720, crop: 'limit', quality: 'auto' },
        ],
        eager: [
          { width: 400, crop: 'scale', format: 'jpg' }, // Generate thumbnail
        ],
        eager_async: false,
      });

      // Delete local file
      fs.unlinkSync(file.path);

      return {
        url: result.secure_url,
        publicId: result.public_id,
        thumbnail: result.eager[0]?.secure_url || '',
        duration: result.duration || 0,
      };
    } catch (error) {
      if (file.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      throw new ApiError(500, 'Video upload failed');
    }
  }

  /**
   * Upload document (PDF, etc.)
   */
  async uploadDocument(file, folder = 'documents') {
    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder: `smart-marketplace/${folder}`,
        resource_type: 'auto',
      });

      fs.unlinkSync(file.path);

      return {
        url: result.secure_url,
        publicId: result.public_id,
      };
    } catch (error) {
      if (file.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      throw new ApiError(500, 'Document upload failed');
    }
  }

  /**
   * Delete file from Cloudinary
   */
  async deleteFile(publicId, resourceType = 'image') {
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
      return { success: true };
    } catch (error) {
      throw new ApiError(500, 'File deletion failed');
    }
  }
}

module.exports = new UploadService();
```

---

### **5. backend/src/middlewares/upload.js**
Multer configuration for file uploads.

```javascript
const multer = require('multer');
const path = require('path');
const ApiError = require('../utils/apiError');

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/temp'); // Temporary storage before Cloudinary
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  },
});

// File filter
const fileFilter = (req, file, cb) => {
  // Accept images and videos
  if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
    cb(null, true);
  } else if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Invalid file type. Only images, videos, and PDFs allowed.'), false);
  }
};

// Multer configuration
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max file size
  },
});

module.exports = upload;
```

---

### **6. backend/src/controllers/userController.js**

```javascript
const userService = require('../services/userService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

// Get current user profile
exports.getProfile = asyncHandler(async (req, res) => {
  const user = await userService.getUserProfile(req.user.id);
  res.status(200).json(new ApiResponse(200, { user }, 'Profile retrieved successfully'));
});

// Update profile
exports.updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateProfile(req.user.id, req.body);
  res.status(200).json(new ApiResponse(200, { user }, 'Profile updated successfully'));
});

// Upload avatar
exports.uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please upload an image');
  }
  const user = await userService.updateAvatar(req.user.id, req.file);
  res.status(200).json(new ApiResponse(200, { user }, 'Avatar uploaded successfully'));
});

// Change password
exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    throw new ApiError(400, 'Current and new password are required');
  }
  const result = await userService.changePassword(req.user.id, currentPassword, newPassword);
  res.status(200).json(new ApiResponse(200, result));
});

// Delete account
exports.deleteAccount = asyncHandler(async (req, res) => {
  const result = await userService.deleteAccount(req.user.id);
  res.status(200).json(new ApiResponse(200, result));
});

// Add bookmark
exports.addBookmark = asyncHandler(async (req, res) => {
  const { serviceId } = req.body;
  const result = await userService.addBookmark(req.user.id, serviceId);
  res.status(200).json(new ApiResponse(200, result));
});

// Remove bookmark
exports.removeBookmark = asyncHandler(async (req, res) => {
  const { serviceId } = req.params;
  const result = await userService.removeBookmark(req.user.id, serviceId);
  res.status(200).json(new ApiResponse(200, result));
});

// Get bookmarks
exports.getBookmarks = asyncHandler(async (req, res) => {
  const bookmarks = await userService.getBookmarks(req.user.id);
  res.status(200).json(new ApiResponse(200, { bookmarks }));
});

module.exports = exports;
```

---

### **7. backend/src/controllers/providerController.js**

```javascript
const providerService = require('../services/providerService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

// Complete provider profile
exports.completeProfile = asyncHandler(async (req, res) => {
  const provider = await providerService.completeProviderProfile(req.user.id, req.body);
  res.status(200).json(new ApiResponse(200, { provider }, 'Profile completed successfully'));
});

// Upload portfolio photos
exports.uploadPhotos = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    throw new ApiError(400, 'Please upload at least one photo');
  }
  const result = await providerService.uploadPortfolioPhotos(req.user.id, req.files);
  res.status(200).json(new ApiResponse(200, result));
});

// Upload portfolio videos
exports.uploadVideos = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    throw new ApiError(400, 'Please upload at least one video');
  }
  const result = await providerService.uploadPortfolioVideos(req.user.id, req.files);
  res.status(200).json(new ApiResponse(200, result));
});

// Delete portfolio item
exports.deletePortfolioItem = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const { type } = req.query; // 'photo' or 'video'
  const result = await providerService.deletePortfolioItem(req.user.id, itemId, type);
  res.status(200).json(new ApiResponse(200, result));
});

// Upload verification documents
exports.uploadDocuments = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    throw new ApiError(400, 'Please upload at least one document');
  }
  // Add document type from request body to each file
  req.files.forEach((file) => {
    file.documentType = req.body.documentType || 'id_proof';
  });
  const result = await providerService.uploadDocuments(req.user.id, req.files);
  res.status(200).json(new ApiResponse(200, result));
});

// Submit for approval
exports.submitForApproval = asyncHandler(async (req, res) => {
  const result = await providerService.submitForApproval(req.user.id);
  res.status(200).json(new ApiResponse(200, result));
});

// Update availability
exports.updateAvailability = asyncHandler(async (req, res) => {
  const { availability } = req.body;
  const result = await providerService.updateAvailability(req.user.id, availability);
  res.status(200).json(new ApiResponse(200, result));
});

// Get provider statistics
exports.getStats = asyncHandler(async (req, res) => {
  const stats = await providerService.getProviderStats(req.user.id);
  res.status(200).json(new ApiResponse(200, { stats }));
});

module.exports = exports;
```

---

### **8. backend/src/controllers/adminController.js**

```javascript
const adminService = require('../services/adminService');
const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

// Get pending provider approvals
exports.getPendingProviders = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const result = await adminService.getPendingProviders(parseInt(page), parseInt(limit));
  res.status(200).json(new ApiResponse(200, result));
});

// Get provider details for approval
exports.getProviderDetails = asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const provider = await adminService.getProviderForApproval(providerId);
  res.status(200).json(new ApiResponse(200, { provider }));
});

// Approve provider
exports.approveProvider = asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const result = await adminService.approveProvider(req.user.id, providerId, req.body);
  res.status(200).json(new ApiResponse(200, result));
});

// Reject provider
exports.rejectProvider = asyncHandler(async (req, res) => {
  const { providerId } = req.params;
  const { reason } = req.body;
  if (!reason) {
    throw new ApiError(400, 'Rejection reason is required');
  }
  const result = await adminService.rejectProvider(req.user.id, providerId, reason);
  res.status(200).json(new ApiResponse(200, result));
});

// Toggle user status (suspend/activate)
exports.toggleUserStatus = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { reason } = req.body;
  const result = await adminService.toggleUserStatus(req.user.id, userId, reason);
  res.status(200).json(new ApiResponse(200, result));
});

// Get all users
exports.getAllUsers = asyncHandler(async (req, res) => {
  const { role, isActive, search, page = 1, limit = 20 } = req.query;
  const filters = { role, isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined, search };
  const result = await adminService.getAllUsers(filters, parseInt(page), parseInt(limit));
  res.status(200).json(new ApiResponse(200, result));
});

// Get platform statistics
exports.getPlatformStats = asyncHandler(async (req, res) => {
  const stats = await adminService.getPlatformStats();
  res.status(200).json(new ApiResponse(200, { stats }));
});

module.exports = exports;
```

---

### **9. backend/src/routes/userRoutes.js**

```javascript
const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticate } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/rbac');
const upload = require('../middlewares/upload');

// All routes require authentication
router.use(authenticate);

// Profile routes
router.get('/profile', userController.getProfile);
router.patch('/profile', userController.updateProfile);
router.post('/avatar', upload.single('avatar'), userController.uploadAvatar);
router.patch('/change-password', userController.changePassword);
router.delete('/account', userController.deleteAccount);

// Customer-specific routes
router.post('/bookmarks', restrictTo('customer'), userController.addBookmark);
router.delete('/bookmarks/:serviceId', restrictTo('customer'), userController.removeBookmark);
router.get('/bookmarks', restrictTo('customer'), userController.getBookmarks);

module.exports = router;
```

---

### **10. backend/src/routes/providerRoutes.js**

```javascript
const express = require('express');
const router = express.Router();
const providerController = require('../controllers/providerController');
const { authenticate } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/rbac');
const upload = require('../middlewares/upload');

// All routes require authentication and provider role
router.use(authenticate, restrictTo('provider'));

// Onboarding routes
router.post('/profile/complete', providerController.completeProfile);
router.post('/portfolio/photos', upload.array('photos', 10), providerController.uploadPhotos);
router.post('/portfolio/videos', upload.array('videos', 5), providerController.uploadVideos);
router.delete('/portfolio/:itemId', providerController.deletePortfolioItem);
router.post('/documents', upload.array('documents', 5), providerController.uploadDocuments);
router.post('/submit-approval', providerController.submitForApproval);

// Provider management routes
router.patch('/availability', providerController.updateAvailability);
router.get('/stats', providerController.getStats);

module.exports = router;
```

---

### **11. backend/src/routes/adminRoutes.js**

```javascript
const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate } = require('../middlewares/auth');
const { restrictTo } = require('../middlewares/rbac');

// All routes require authentication and admin role
router.use(authenticate, restrictTo('admin'));

// Provider approval routes
router.get('/providers/pending', adminController.getPendingProviders);
router.get('/providers/:providerId', adminController.getProviderDetails);
router.post('/providers/:providerId/approve', adminController.approveProvider);
router.post('/providers/:providerId/reject', adminController.rejectProvider);

// User management routes
router.get('/users', adminController.getAllUsers);
router.patch('/users/:userId/toggle-status', adminController.toggleUserStatus);

// Analytics routes
router.get('/stats', adminController.getPlatformStats);

module.exports = router;
```

---

### **12. Update backend/src/server.js**

Add new routes to server.js:

```javascript
// After auth routes, add:
const userRoutes = require('./routes/userRoutes');
const providerRoutes = require('./routes/providerRoutes');
const adminRoutes = require('./routes/adminRoutes');

// API routes
app.use('/api/v1/auth', authLimiter, authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/providers', providerRoutes);
app.use('/api/v1/admin', adminRoutes);
```

---

### **13. Update backend/.env**

Add Cloudinary configuration:

```env
# Cloudinary Configuration
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

---

### **14. Create uploads directory structure**

```bash
mkdir -p backend/uploads/temp
```

Add to .gitignore:
```
uploads/temp/*
!uploads/temp/.gitkeep
```

---

## API Endpoints Summary

### **User Management**
```
GET    /api/v1/users/profile              - Get current user profile
PATCH  /api/v1/users/profile              - Update profile
POST   /api/v1/users/avatar               - Upload avatar
PATCH  /api/v1/users/change-password      - Change password
DELETE /api/v1/users/account              - Delete account
```

### **Customer-Specific**
```
POST   /api/v1/users/bookmarks            - Add bookmark
DELETE /api/v1/users/bookmarks/:serviceId - Remove bookmark
GET    /api/v1/users/bookmarks            - Get all bookmarks
```

### **Provider Onboarding & Management**
```
POST   /api/v1/providers/profile/complete           - Complete profile
POST   /api/v1/providers/portfolio/photos           - Upload photos
POST   /api/v1/providers/portfolio/videos           - Upload videos
DELETE /api/v1/providers/portfolio/:itemId          - Delete portfolio item
POST   /api/v1/providers/documents                  - Upload verification docs
POST   /api/v1/providers/submit-approval            - Submit for approval
PATCH  /api/v1/providers/availability               - Update availability
GET    /api/v1/providers/stats                      - Get provider statistics
```

### **Admin Operations**
```
GET    /api/v1/admin/providers/pending              - Get pending approvals
GET    /api/v1/admin/providers/:providerId          - Get provider details
POST   /api/v1/admin/providers/:providerId/approve  - Approve provider
POST   /api/v1/admin/providers/:providerId/reject   - Reject provider
GET    /api/v1/admin/users                          - Get all users
PATCH  /api/v1/admin/users/:userId/toggle-status    - Suspend/activate user
GET    /api/v1/admin/stats                          - Platform statistics
```

---

## Provider Onboarding Workflow

```
Step 1: Complete Profile
POST /api/v1/providers/profile/complete
{
  "servicesOffered": [
    {
      "serviceName": "Plumbing",
      "description": "Expert residential plumbing",
      "category": "categoryId"
    }
  ],
  "experience": 5,
  "hourlyRate": 500,
  "bio": "Professional plumber with 5 years experience",
  "location": {
    "coordinates": [77.1025, 28.7041],
    "address": "New Delhi, India"
  }
}

Step 2: Upload Portfolio Photos
POST /api/v1/providers/portfolio/photos
Content-Type: multipart/form-data
photos: [file1.jpg, file2.jpg, file3.jpg]

Step 3: Upload Portfolio Videos (Optional)
POST /api/v1/providers/portfolio/videos
Content-Type: multipart/form-data
videos: [video1.mp4]

Step 4: Upload Verification Documents
POST /api/v1/providers/documents
Content-Type: multipart/form-data
documents: [id_proof.pdf, certificate.pdf]
documentType: "id_proof"

Step 5: Submit for Approval
POST /api/v1/providers/submit-approval

Step 6: Wait for Admin Approval ⏳

Step 7: Once Approved → Set Availability
PATCH /api/v1/providers/availability
{
  "availability": [
    {
      "day": "Monday",
      "slots": [
        { "startTime": "09:00", "endTime": "17:00", "isBooked": false }
      ]
    }
  ]
}

Step 8: Provider is Live ✅
```

---

## Admin Approval Workflow

```
Admin Dashboard View:

1. GET /api/v1/admin/providers/pending
   → Returns list of providers waiting for approval

2. Click on provider to view details
   GET /api/v1/admin/providers/:providerId
   → Shows complete profile, documents, portfolio

3. Review documents and portfolio

4a. APPROVE:
    POST /api/v1/admin/providers/:providerId/approve
    → Provider can now create services and accept bookings

4b. REJECT:
    POST /api/v1/admin/providers/:providerId/reject
    {
      "reason": "Insufficient documentation"
    }
    → Provider notified with reason
```

---

## Testing Instructions

### **1. Provider Onboarding Flow**

```bash
# Login as provider
POST http://localhost:5000/api/v1/auth/login/phone
{
  "phoneNumber": "9876543210",
  "otp": "123456"
}
# Save accessToken

# Complete profile
POST http://localhost:5000/api/v1/providers/profile/complete
Authorization: Bearer <token>
{
  "servicesOffered": [{
    "serviceName": "Plumbing",
    "description": "Expert plumbing services",
    "category": "categoryId"
  }],
  "experience": 5,
  "hourlyRate": 500
}

# Upload photos
POST http://localhost:5000/api/v1/providers/portfolio/photos
Authorization: Bearer <token>
Content-Type: multipart/form-data
photos: [select files]

# Submit for approval
POST http://localhost:5000/api/v1/providers/submit-approval
Authorization: Bearer <token>
```

### **2. Admin Approval Flow**

```bash
# Login as admin
POST http://localhost:5000/api/v1/auth/login/email
{
  "email": "admin@example.com",
  "password": "AdminPass123"
}

# Get pending providers
GET http://localhost:5000/api/v1/admin/providers/pending
Authorization: Bearer <admin_token>

# Approve provider
POST http://localhost:5000/api/v1/admin/providers/:providerId/approve
Authorization: Bearer <admin_token>
```

---

## Interview Questions & Answers

### **Q1: How do you handle file uploads securely?**

**Answer:**
"Multi-layer approach:
1. Multer validates file types and sizes at middleware level
2. Files temporarily stored locally, then uploaded to Cloudinary
3. Local files deleted immediately after upload
4. Cloudinary URLs are secure (HTTPS only)
5. publicId stored for deletion capability
6. File size limits enforced (50MB max)
7. Only authenticated users can upload"

---

### **Q2: Why soft delete instead of hard delete?**

**Answer:**
"For audit and compliance:
1. Preserve booking history (financial records)
2. Maintain referential integrity
3. Legal requirement to retain data
4. Ability to recover accidentally deleted accounts
5. Analytics need historical data
6. Dispute resolution requires past records
Simply set isActive: false instead of .remove()"

---

### **Q3: How do you prevent unauthorized access to admin routes?**

**Answer:**
"Three-layer protection:
1. authenticate middleware → Verifies JWT
2. restrictTo('admin') middleware → Checks role
3. Service layer validates admin permissions
4. All admin routes require both middlewares
5. Token includes role claim
6. Role cannot be changed by user (server-side only)"

---

### **Q4: How to handle large file uploads without blocking?**

**Answer:**
"Async upload strategy:
1. Multer streams files to disk (non-blocking)
2. Upload to Cloudinary happens asynchronously
3. Return immediate response with upload ID
4. Frontend polls for upload status
5. Alternative: WebSocket for real-time progress
6. Cloudinary handles optimization automatically
7. Use Promise.all() for batch uploads"

---

## Generate Now

Use this prompt to generate all files for:
- ✅ Complete user management system
- ✅ Provider onboarding with portfolio uploads
- ✅ Document verification workflow
- ✅ Admin approval system
- ✅ Role-based access control
- ✅ File upload with Cloudinary
- ✅ Platform analytics