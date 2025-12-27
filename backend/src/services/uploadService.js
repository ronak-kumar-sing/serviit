const cloudinary = require('../config/cloudinary');
const fs = require('fs');
const path = require('path');
const ApiError = require('../utils/apiError');

class UploadService {
  /**
   * Upload image to Cloudinary
   */
  async uploadImage(filePath, folder = 'general', options = {}) {
    try {
      const result = await cloudinary.uploader.upload(filePath, {
        folder: `serviit/${folder}`,
        resource_type: 'image',
        transformation: [
          { width: options.width || 1200, height: options.height || 1200, crop: 'limit' },
          { quality: 'auto:good' },
          { fetch_format: 'auto' },
        ],
        ...options,
      });

      // Delete temp file after upload
      this.deleteTempFile(filePath);

      return {
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
        format: result.format,
        size: result.bytes,
      };
    } catch (error) {
      this.deleteTempFile(filePath);
      console.error('Image upload error:', error);
      throw ApiError.internal('Failed to upload image');
    }
  }

  /**
   * Upload avatar image with specific transformations
   */
  async uploadAvatar(filePath, userId) {
    try {
      const result = await cloudinary.uploader.upload(filePath, {
        folder: 'serviit/avatars',
        resource_type: 'image',
        public_id: `user_${userId}`,
        overwrite: true,
        transformation: [
          { width: 400, height: 400, crop: 'fill', gravity: 'face' },
          { quality: 'auto:good' },
          { fetch_format: 'auto' },
        ],
      });

      this.deleteTempFile(filePath);

      return {
        url: result.secure_url,
        publicId: result.public_id,
      };
    } catch (error) {
      this.deleteTempFile(filePath);
      console.error('Avatar upload error:', error);
      throw ApiError.internal('Failed to upload avatar');
    }
  }

  /**
   * Upload portfolio image
   */
  async uploadPortfolioImage(filePath, userId) {
    try {
      const result = await cloudinary.uploader.upload(filePath, {
        folder: `serviit/portfolio/${userId}`,
        resource_type: 'image',
        transformation: [
          { width: 1920, height: 1080, crop: 'limit' },
          { quality: 'auto:good' },
          { fetch_format: 'auto' },
        ],
      });

      this.deleteTempFile(filePath);

      return {
        url: result.secure_url,
        publicId: result.public_id,
        width: result.width,
        height: result.height,
      };
    } catch (error) {
      this.deleteTempFile(filePath);
      console.error('Portfolio image upload error:', error);
      throw ApiError.internal('Failed to upload portfolio image');
    }
  }

  /**
   * Upload video to Cloudinary
   */
  async uploadVideo(filePath, folder = 'general', userId = null) {
    try {
      const folderPath = userId ? `serviit/${folder}/${userId}` : `serviit/${folder}`;

      const result = await cloudinary.uploader.upload(filePath, {
        folder: folderPath,
        resource_type: 'video',
        chunk_size: 6000000, // 6MB chunks for large files
        eager: [{ width: 720, crop: 'scale', quality: 'auto' }],
        eager_async: true,
      });

      this.deleteTempFile(filePath);

      return {
        url: result.secure_url,
        publicId: result.public_id,
        duration: result.duration,
        format: result.format,
        size: result.bytes,
      };
    } catch (error) {
      this.deleteTempFile(filePath);
      console.error('Video upload error:', error);
      throw ApiError.internal('Failed to upload video');
    }
  }

  /**
   * Upload document (PDF, DOC, etc.)
   */
  async uploadDocument(filePath, documentType, userId) {
    try {
      const result = await cloudinary.uploader.upload(filePath, {
        folder: `serviit/documents/${userId}`,
        resource_type: 'auto',
        public_id: `${documentType}_${Date.now()}`,
        access_mode: 'authenticated', // Private documents
      });

      this.deleteTempFile(filePath);

      return {
        url: result.secure_url,
        publicId: result.public_id,
        format: result.format || path.extname(filePath).slice(1),
        size: result.bytes,
        type: documentType,
      };
    } catch (error) {
      this.deleteTempFile(filePath);
      console.error('Document upload error:', error);
      throw ApiError.internal('Failed to upload document');
    }
  }

  /**
   * Upload multiple images
   */
  async uploadMultipleImages(files, folder, userId = null) {
    const uploadPromises = files.map((file) => {
      if (folder === 'portfolio') {
        return this.uploadPortfolioImage(file.path, userId);
      }
      return this.uploadImage(file.path, folder);
    });

    return Promise.all(uploadPromises);
  }

  /**
   * Upload multiple videos
   */
  async uploadMultipleVideos(files, folder, userId = null) {
    const uploadPromises = files.map((file) =>
      this.uploadVideo(file.path, folder, userId)
    );

    return Promise.all(uploadPromises);
  }

  /**
   * Delete file from Cloudinary
   */
  async deleteFile(publicId, resourceType = 'image') {
    try {
      const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
      });

      return result.result === 'ok';
    } catch (error) {
      console.error('Delete file error:', error);
      throw ApiError.internal('Failed to delete file');
    }
  }

  /**
   * Delete multiple files from Cloudinary
   */
  async deleteMultipleFiles(publicIds, resourceType = 'image') {
    try {
      const result = await cloudinary.api.delete_resources(publicIds, {
        resource_type: resourceType,
      });

      return result;
    } catch (error) {
      console.error('Delete multiple files error:', error);
      throw ApiError.internal('Failed to delete files');
    }
  }

  /**
   * Get signed URL for private resources
   */
  getSignedUrl(publicId, expiresInSeconds = 3600) {
    return cloudinary.url(publicId, {
      sign_url: true,
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
    });
  }

  /**
   * Delete temporary file from server
   */
  deleteTempFile(filePath) {
    try {
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error) {
      console.error('Error deleting temp file:', error);
    }
  }

  /**
   * Validate file type
   */
  validateFileType(mimetype, allowedTypes) {
    return allowedTypes.includes(mimetype);
  }

  /**
   * Get resource type for Cloudinary based on mimetype
   */
  getResourceType(mimetype) {
    if (mimetype.startsWith('image/')) return 'image';
    if (mimetype.startsWith('video/')) return 'video';
    return 'raw';
  }
}

module.exports = new UploadService();
