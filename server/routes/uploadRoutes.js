const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { User } = require('../models/User');
const { avatarUpload, uploadAvatarBuffer } = require('../services/uploadService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { formatUserProfile } = require('../utils/userSerializer');

const router = express.Router();

/**
 * POST /api/upload/avatar
 * Validate, resize (400x400), upload a profile avatar to Cloudinary,
 * and persist the resulting HTTPS URL on User.profileImage.
 */
router.post(
  '/avatar',
  protect,
  avatarUpload.single('avatar'),
  asyncHandler(async (req, res) => {
    if (!req.file || !req.file.buffer) {
      throw new ApiError(400, 'Please select an image file to upload');
    }

    const { url } = await uploadAvatarBuffer(req.file.buffer, req.user._id);

    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { profileImage: url },
      { new: true, runValidators: true }
    );

    return sendSuccess(res, 200, 'Profile photo uploaded successfully', {
      profileImage: url,
      user: formatUserProfile(updatedUser),
    });
  })
);

module.exports = router;
