const asyncHandler = require('../utils/asyncHandler');
const ApiResponse = require('../utils/apiResponse');
const userService = require('../services/userService');
const providerService = require('../services/providerService');
const uploadService = require('../services/uploadService');

/**
 * Get current user's profile
 * GET /api/users/me
 */
exports.getProfile = asyncHandler(async (req, res) => {
  const user = await userService.getUserProfile(req.user._id);
  res.json(new ApiResponse(200, user, 'Profile fetched successfully'));
});

/**
 * Update user profile
 * PUT /api/users/me
 */
exports.updateProfile = asyncHandler(async (req, res) => {
  const updatedUser = await userService.updateProfile(req.user._id, req.body);
  res.json(new ApiResponse(200, updatedUser, 'Profile updated successfully'));
});

/**
 * Update avatar
 * PUT /api/users/me/avatar
 */
exports.updateAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json(new ApiResponse(400, null, 'No image file provided'));
  }

  // Upload to Cloudinary
  const uploadResult = await uploadService.uploadAvatar(req.file.path, req.user._id);

  // Update user avatar in database
  const updatedUser = await userService.updateAvatar(req.user._id, uploadResult.url);

  res.json(new ApiResponse(200, { avatar: updatedUser.avatar }, 'Avatar updated successfully'));
});

/**
 * Change password
 * PUT /api/users/me/password
 */
exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  await userService.changePassword(req.user._id, currentPassword, newPassword);

  res.json(new ApiResponse(200, null, 'Password changed successfully'));
});

/**
 * Delete account (soft delete)
 * DELETE /api/users/me
 */
exports.deleteAccount = asyncHandler(async (req, res) => {
  await userService.deleteAccount(req.user._id);
  res.json(new ApiResponse(200, null, 'Account deleted successfully'));
});

/**
 * Get public profile of a user
 * GET /api/users/:userId
 */
exports.getPublicProfile = asyncHandler(async (req, res) => {
  const user = await userService.getPublicProfile(req.params.userId);
  res.json(new ApiResponse(200, user, 'Profile fetched successfully'));
});

/**
 * Add bookmark
 * POST /api/users/me/bookmarks/:serviceId
 */
exports.addBookmark = asyncHandler(async (req, res) => {
  await userService.addBookmark(req.user._id, req.params.serviceId);
  res.json(new ApiResponse(200, null, 'Service bookmarked successfully'));
});

/**
 * Remove bookmark
 * DELETE /api/users/me/bookmarks/:serviceId
 */
exports.removeBookmark = asyncHandler(async (req, res) => {
  await userService.removeBookmark(req.user._id, req.params.serviceId);
  res.json(new ApiResponse(200, null, 'Bookmark removed successfully'));
});

/**
 * Get bookmarks
 * GET /api/users/me/bookmarks
 */
exports.getBookmarks = asyncHandler(async (req, res) => {
  const bookmarks = await userService.getBookmarks(req.user._id);
  res.json(new ApiResponse(200, bookmarks, 'Bookmarks fetched successfully'));
});

// ================== PROVIDER SPECIFIC CONTROLLERS ==================

/**
 * Complete provider profile
 * POST /api/users/me/provider-profile
 */
exports.completeProviderProfile = asyncHandler(async (req, res) => {
  const provider = await providerService.completeProviderProfile(req.user._id, req.body);
  res.json(new ApiResponse(200, provider, 'Provider profile completed successfully'));
});

/**
 * Upload portfolio photos
 * POST /api/users/me/portfolio/photos
 */
exports.uploadPortfolioPhotos = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json(new ApiResponse(400, null, 'No files provided'));
  }

  // Upload images to Cloudinary
  const uploadedPhotos = await uploadService.uploadMultipleImages(
    req.files,
    'portfolio',
    req.user._id
  );

  // Save to provider profile
  const updatedProvider = await providerService.uploadPortfolioPhotos(req.user._id, uploadedPhotos);

  res.json(new ApiResponse(200, updatedProvider.providerProfile.portfolio.photos, 'Photos uploaded successfully'));
});

/**
 * Upload portfolio videos
 * POST /api/users/me/portfolio/videos
 */
exports.uploadPortfolioVideos = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json(new ApiResponse(400, null, 'No files provided'));
  }

  // Upload videos to Cloudinary
  const uploadedVideos = await uploadService.uploadMultipleVideos(
    req.files,
    'portfolio',
    req.user._id
  );

  // Save to provider profile
  const updatedProvider = await providerService.uploadPortfolioVideos(req.user._id, uploadedVideos);

  res.json(new ApiResponse(200, updatedProvider.providerProfile.portfolio.videos, 'Videos uploaded successfully'));
});

/**
 * Delete portfolio item
 * DELETE /api/users/me/portfolio/:type/:itemId
 */
exports.deletePortfolioItem = asyncHandler(async (req, res) => {
  const { type, itemId } = req.params;

  await providerService.deletePortfolioItem(req.user._id, type, itemId);

  res.json(new ApiResponse(200, null, 'Portfolio item deleted successfully'));
});

/**
 * Upload documents for verification
 * POST /api/users/me/documents
 */
exports.uploadDocuments = asyncHandler(async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json(new ApiResponse(400, null, 'No documents provided'));
  }

  const { documentType } = req.body;

  // Upload documents to Cloudinary
  const uploadedDocs = [];
  for (const file of req.files) {
    const result = await uploadService.uploadDocument(file.path, documentType, req.user._id);
    uploadedDocs.push(result);
  }

  // Save to provider profile
  const updatedProvider = await providerService.uploadDocuments(req.user._id, uploadedDocs);

  res.json(new ApiResponse(200, updatedProvider.providerProfile.documentation, 'Documents uploaded successfully'));
});

/**
 * Submit for approval
 * POST /api/users/me/submit-approval
 */
exports.submitForApproval = asyncHandler(async (req, res) => {
  const result = await providerService.submitForApproval(req.user._id);
  res.json(new ApiResponse(200, result, 'Submitted for approval successfully'));
});

/**
 * Update availability
 * PUT /api/users/me/availability
 */
exports.updateAvailability = asyncHandler(async (req, res) => {
  const updatedProvider = await providerService.updateAvailability(req.user._id, req.body);
  res.json(new ApiResponse(200, updatedProvider.providerProfile.availability, 'Availability updated successfully'));
});

/**
 * Get provider stats
 * GET /api/users/me/stats
 */
exports.getProviderStats = asyncHandler(async (req, res) => {
  const stats = await providerService.getProviderStats(req.user._id);
  res.json(new ApiResponse(200, stats, 'Stats fetched successfully'));
});

/**
 * Get provider public profile
 * GET /api/providers/:providerId
 */
exports.getProviderPublicProfile = asyncHandler(async (req, res) => {
  const provider = await providerService.getProviderPublicProfile(req.params.providerId);
  res.json(new ApiResponse(200, provider, 'Provider profile fetched successfully'));
});
