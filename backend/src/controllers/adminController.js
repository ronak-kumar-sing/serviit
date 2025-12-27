const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const adminService = require('../services/adminService');

/**
 * Get platform statistics
 * GET /api/admin/stats
 */
exports.getPlatformStats = asyncHandler(async (req, res) => {
  const stats = await adminService.getPlatformStats();
  res.json(new ApiResponse(200, stats, 'Platform stats fetched successfully'));
});

/**
 * Get pending provider approvals
 * GET /api/admin/providers/pending
 */
exports.getPendingProviders = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const result = await adminService.getPendingProviders(parseInt(page), parseInt(limit));
  res.json(new ApiResponse(200, result, 'Pending providers fetched successfully'));
});

/**
 * Get provider details for approval
 * GET /api/admin/providers/:providerId
 */
exports.getProviderDetails = asyncHandler(async (req, res) => {
  const provider = await adminService.getProviderForApproval(req.params.providerId);
  res.json(new ApiResponse(200, provider, 'Provider details fetched successfully'));
});

/**
 * Approve provider
 * POST /api/admin/providers/:providerId/approve
 */
exports.approveProvider = asyncHandler(async (req, res) => {
  const result = await adminService.approveProvider(req.user._id, req.params.providerId);
  res.json(new ApiResponse(200, result, 'Provider approved successfully'));
});

/**
 * Reject provider
 * POST /api/admin/providers/:providerId/reject
 */
exports.rejectProvider = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const result = await adminService.rejectProvider(req.user._id, req.params.providerId, reason);
  res.json(new ApiResponse(200, result, 'Provider rejected successfully'));
});

/**
 * Toggle user status (suspend/activate)
 * POST /api/admin/users/:userId/toggle-status
 */
exports.toggleUserStatus = asyncHandler(async (req, res) => {
  const { reason } = req.body;
  const result = await adminService.toggleUserStatus(req.user._id, req.params.userId, reason);
  res.json(new ApiResponse(200, result, 'User status updated successfully'));
});

/**
 * Get all users
 * GET /api/admin/users
 */
exports.getAllUsers = asyncHandler(async (req, res) => {
  const { role, isActive, search, isApproved, page = 1, limit = 20 } = req.query;

  const filters = {
    role,
    isActive: isActive !== undefined ? isActive === 'true' : undefined,
    search,
    isApproved: isApproved !== undefined ? isApproved === 'true' : undefined,
  };

  const result = await adminService.getAllUsers(filters, parseInt(page), parseInt(limit));
  res.json(new ApiResponse(200, result, 'Users fetched successfully'));
});

/**
 * Get user by ID
 * GET /api/admin/users/:userId
 */
exports.getUserById = asyncHandler(async (req, res) => {
  const user = await adminService.getUserById(req.params.userId);
  res.json(new ApiResponse(200, user, 'User fetched successfully'));
});

// ================== CATEGORY MANAGEMENT ==================

/**
 * Create category
 * POST /api/admin/categories
 */
exports.createCategory = asyncHandler(async (req, res) => {
  const category = await adminService.createCategory(req.body);
  res.status(201).json(new ApiResponse(201, category, 'Category created successfully'));
});

/**
 * Update category
 * PUT /api/admin/categories/:categoryId
 */
exports.updateCategory = asyncHandler(async (req, res) => {
  const category = await adminService.updateCategory(req.params.categoryId, req.body);
  res.json(new ApiResponse(200, category, 'Category updated successfully'));
});

/**
 * Delete category
 * DELETE /api/admin/categories/:categoryId
 */
exports.deleteCategory = asyncHandler(async (req, res) => {
  const result = await adminService.deleteCategory(req.params.categoryId);
  res.json(new ApiResponse(200, result, 'Category deleted successfully'));
});

/**
 * Get all categories (admin view - includes inactive)
 * GET /api/admin/categories
 */
exports.getAllCategories = asyncHandler(async (req, res) => {
  const { includeInactive } = req.query;
  const categories = await adminService.getAllCategories(includeInactive === 'true');
  res.json(new ApiResponse(200, categories, 'Categories fetched successfully'));
});
