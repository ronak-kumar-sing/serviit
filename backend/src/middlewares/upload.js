const multer = require('multer');
const path = require('path');
const fs = require('fs');
const ApiError = require('../utils/apiError');

// Ensure upload directory exists
const uploadDir = path.join(__dirname, '../../uploads/temp');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

// File filter configurations
const imageFilter = (req, file, cb) => {
  const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Invalid file type. Only images (JPEG, PNG, GIF, WebP) are allowed.'), false);
  }
};

const videoFilter = (req, file, cb) => {
  const allowedMimes = ['video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Invalid file type. Only videos (MP4, MPEG, MOV, AVI, WebM) are allowed.'), false);
  }
};

const documentFilter = (req, file, cb) => {
  const allowedMimes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/jpg',
    'image/png',
  ];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Invalid file type. Only PDF, DOC, DOCX, JPEG, PNG are allowed.'), false);
  }
};

const mixedFilter = (req, file, cb) => {
  const allowedMimes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'video/mp4',
    'video/mpeg',
    'video/quicktime',
    'video/webm',
    'application/pdf',
  ];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Invalid file type.'), false);
  }
};

// Size limits
const FILE_SIZE_LIMITS = {
  avatar: 5 * 1024 * 1024, // 5MB
  image: 10 * 1024 * 1024, // 10MB
  video: 100 * 1024 * 1024, // 100MB
  document: 20 * 1024 * 1024, // 20MB
};

// Upload configurations

/**
 * Single avatar upload
 */
const uploadAvatar = multer({
  storage,
  fileFilter: imageFilter,
  limits: { fileSize: FILE_SIZE_LIMITS.avatar },
}).single('avatar');

/**
 * Single image upload
 */
const uploadSingleImage = multer({
  storage,
  fileFilter: imageFilter,
  limits: { fileSize: FILE_SIZE_LIMITS.image },
}).single('image');

/**
 * Multiple portfolio images (max 10)
 */
const uploadPortfolioPhotos = multer({
  storage,
  fileFilter: imageFilter,
  limits: { fileSize: FILE_SIZE_LIMITS.image },
}).array('photos', 10);

/**
 * Multiple portfolio videos (max 5)
 */
const uploadPortfolioVideos = multer({
  storage,
  fileFilter: videoFilter,
  limits: { fileSize: FILE_SIZE_LIMITS.video },
}).array('videos', 5);

/**
 * Multiple documents (max 5)
 */
const uploadDocuments = multer({
  storage,
  fileFilter: documentFilter,
  limits: { fileSize: FILE_SIZE_LIMITS.document },
}).array('documents', 5);

/**
 * Service images (max 5)
 */
const uploadServiceImages = multer({
  storage,
  fileFilter: imageFilter,
  limits: { fileSize: FILE_SIZE_LIMITS.image },
}).array('images', 5);

/**
 * Mixed uploads - flexible for various use cases
 */
const uploadMixed = multer({
  storage,
  fileFilter: mixedFilter,
  limits: { fileSize: FILE_SIZE_LIMITS.video },
}).fields([
  { name: 'images', maxCount: 10 },
  { name: 'videos', maxCount: 5 },
  { name: 'documents', maxCount: 5 },
]);

/**
 * Middleware wrapper to handle multer errors
 */
const handleMulterError = (uploadMiddleware) => {
  return (req, res, next) => {
    uploadMiddleware(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new ApiError(400, 'File too large'));
        }
        if (err.code === 'LIMIT_FILE_COUNT') {
          return next(new ApiError(400, 'Too many files'));
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(new ApiError(400, 'Unexpected file field'));
        }
        return next(new ApiError(400, err.message));
      }
      if (err) {
        return next(err);
      }
      next();
    });
  };
};

module.exports = {
  uploadAvatar: handleMulterError(uploadAvatar),
  uploadSingleImage: handleMulterError(uploadSingleImage),
  uploadPortfolioPhotos: handleMulterError(uploadPortfolioPhotos),
  uploadPortfolioVideos: handleMulterError(uploadPortfolioVideos),
  uploadDocuments: handleMulterError(uploadDocuments),
  uploadServiceImages: handleMulterError(uploadServiceImages),
  uploadMixed: handleMulterError(uploadMixed),
  FILE_SIZE_LIMITS,
};
