const User = require('../models/User');
const ApiError = require('../utils/apiError');

class AdminService {
  /**
   * Get all pending provider approvals
   */
  async getPendingProviders(page = 1, limit = 10) {
    const skip = (page - 1) * limit;

    const query = {
      role: 'provider',
      'providerProfile.isApproved': false,
      'providerProfile.documentation.0': { $exists: true }, // Has documents
    };

    const [providers, total] = await Promise.all([
      User.find(query)
        .select('firstName lastName email user_phone avatar providerProfile createdAt')
        .skip(skip)
        .limit(limit)
        .sort({ createdAt: -1 }),
      User.countDocuments(query),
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
      .populate('providerProfile.servicesOffered.category', 'name slug')
      .select('-password -refreshToken');

    if (!provider) {
      throw ApiError.notFound('Provider not found');
    }

    return provider;
  }

  /**
   * Approve provider
   */
  async approveProvider(adminId, providerId) {
    const provider = await User.findOne({
      _id: providerId,
      role: 'provider',
    });

    if (!provider) {
      throw ApiError.notFound('Provider not found');
    }

    if (provider.providerProfile?.isApproved) {
      throw ApiError.badRequest('Provider already approved');
    }

    // Approve provider
    if (!provider.providerProfile) {
      provider.providerProfile = {};
    }
    provider.providerProfile.isApproved = true;
    await provider.save();

    // TODO: Send approval notification to provider
    // await notificationService.notifyUser(providerId, 'profile_approved');

    // TODO: Send approval email
    // await emailService.sendProviderApprovalEmail(provider.email, provider.firstName);

    return {
      success: true,
      message: 'Provider approved successfully',
      provider: {
        id: provider._id,
        firstName: provider.firstName,
        lastName: provider.lastName,
        isApproved: provider.providerProfile.isApproved,
      },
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
      throw ApiError.notFound('Provider not found');
    }

    if (provider.providerProfile?.isApproved) {
      throw ApiError.badRequest('Cannot reject already approved provider. Use suspend instead.');
    }

    // TODO: Store rejection reason in a separate collection or field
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
      throw ApiError.notFound('User not found');
    }

    // Prevent admin from suspending themselves
    if (userId === adminId) {
      throw ApiError.badRequest('Cannot modify your own account status');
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
    const { role, isActive, search, isApproved } = filters;
    const skip = (page - 1) * limit;

    const query = {};

    if (role) query.role = role;
    if (isActive !== undefined) query.isActive = isActive;
    if (isApproved !== undefined && role === 'provider') {
      query['providerProfile.isApproved'] = isApproved;
    }

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { user_phone: { $regex: search, $options: 'i' } },
        { user_name: { $regex: search, $options: 'i' } },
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
   * Get user details by ID
   */
  async getUserById(userId) {
    const user = await User.findById(userId)
      .select('-password -refreshToken')
      .populate('providerProfile.servicesOffered.category', 'name slug');

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return user;
  }

  /**
   * Get platform statistics
   */
  async getPlatformStats() {
    const Booking = require('../models/Booking');
    const Transaction = require('../models/Transaction');
    const Service = require('../models/Service');
    const Category = require('../models/Category');

    const [
      totalUsers,
      totalCustomers,
      totalProviders,
      approvedProviders,
      pendingProviders,
      activeUsers,
      totalBookings,
      completedBookings,
      pendingBookings,
      totalServices,
      totalCategories,
      totalRevenue,
      recentUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'provider' }),
      User.countDocuments({ role: 'provider', 'providerProfile.isApproved': true }),
      User.countDocuments({
        role: 'provider',
        'providerProfile.isApproved': false,
        'providerProfile.documentation.0': { $exists: true },
      }),
      User.countDocuments({ isActive: true }),
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'completed' }),
      Booking.countDocuments({ status: 'pending' }),
      Service.countDocuments({ isActive: true }),
      Category.countDocuments({ isActive: true }),
      Transaction.aggregate([
        { $match: { status: 'completed', type: 'payment' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      User.find()
        .select('firstName lastName email role createdAt')
        .sort({ createdAt: -1 })
        .limit(5),
    ]);

    return {
      users: {
        total: totalUsers,
        customers: totalCustomers,
        providers: totalProviders,
        approvedProviders,
        pendingProviders,
        activeUsers,
      },
      bookings: {
        total: totalBookings,
        completed: completedBookings,
        pending: pendingBookings,
        inProgress: totalBookings - completedBookings - pendingBookings,
      },
      services: {
        total: totalServices,
      },
      categories: {
        total: totalCategories,
      },
      revenue: {
        total: totalRevenue[0]?.total || 0,
        currency: 'INR',
      },
      recentUsers,
    };
  }

  /**
   * Create category
   */
  async createCategory(categoryData) {
    const Category = require('../models/Category');

    const existingCategory = await Category.findOne({ name: categoryData.name });
    if (existingCategory) {
      throw ApiError.conflict('Category already exists');
    }

    const category = await Category.create(categoryData);
    return category;
  }

  /**
   * Update category
   */
  async updateCategory(categoryId, updateData) {
    const Category = require('../models/Category');

    const category = await Category.findByIdAndUpdate(
      categoryId,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!category) {
      throw ApiError.notFound('Category not found');
    }

    return category;
  }

  /**
   * Delete category (soft delete)
   */
  async deleteCategory(categoryId) {
    const Category = require('../models/Category');

    const category = await Category.findByIdAndUpdate(
      categoryId,
      { isActive: false },
      { new: true }
    );

    if (!category) {
      throw ApiError.notFound('Category not found');
    }

    return {
      success: true,
      message: 'Category deleted successfully',
    };
  }

  /**
   * Get all categories (admin view)
   */
  async getAllCategories(includeInactive = false) {
    const Category = require('../models/Category');

    const query = includeInactive ? {} : { isActive: true };
    const categories = await Category.find(query)
      .populate('parentCategory', 'name slug')
      .sort({ order: 1, name: 1 });

    return categories;
  }
}

module.exports = new AdminService();
