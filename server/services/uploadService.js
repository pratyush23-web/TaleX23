const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const ALLOWED_AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = config.cloudinary || {};
  return Boolean(cloudName && apiKey && apiSecret);
}

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AVATAR_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_AVATAR_MIME_TYPES.includes(file.mimetype)) {
      return cb(
        new ApiError(400, 'Only JPG, PNG, and WebP images are allowed')
      );
    }
    return cb(null, true);
  },
});

/**
 * Stream an in-memory image buffer directly to Cloudinary without touching local disk.
 */
function uploadAvatarBuffer(buffer, userId) {
  if (!isCloudinaryConfigured()) {
    throw new ApiError(
      503,
      'Photo upload service is not configured yet. Please add Cloudinary keys to server environment.'
    );
  }

  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'talex/avatars',
        public_id: `user_${String(userId)}`,
        overwrite: true,
        invalidate: true,
        resource_type: 'image',
        transformation: [
          {
            width: 400,
            height: 400,
            crop: 'fill',
            gravity: 'face',
            quality: 'auto',
            fetch_format: 'auto',
          },
        ],
      },
      (error, result) => {
        if (error) {
          return reject(
            new ApiError(502, error.message || 'Failed to upload image to cloud storage')
          );
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.end(buffer);
  });
}

module.exports = {
  ALLOWED_AVATAR_MIME_TYPES,
  MAX_AVATAR_SIZE_BYTES,
  avatarUpload,
  uploadAvatarBuffer,
  isCloudinaryConfigured,
};
