const express = require('express');
const {
  getMyProfile,
  updateProfile,
  updateProfileImage,
  updateLocation,
  updateAvailability,
  addTeachingSkill,
  addLearningSkill,
  updateUserSkill,
  removeUserSkill,
  exploreUsers,
  getUserById,
  getBlockedUsers,
  blockUser,
  unblockUser,
  reportUser,
} = require('../controllers/userController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/explore', optionalAuth, exploreUsers);
router.get('/blocked', protect, getBlockedUsers);
router.get('/me', protect, getMyProfile);
router.post('/profile', protect, updateProfile);
router.put('/profile', protect, updateProfile);
router.patch('/profile-image', protect, updateProfileImage);
router.patch('/location', protect, updateLocation);
router.patch('/availability', protect, updateAvailability);

router.post('/skills/teaching', protect, addTeachingSkill);
router.post('/skills/learning', protect, addLearningSkill);
router.patch('/skills/:type/:skillEntryId', protect, updateUserSkill);
router.delete('/skills/:type/:skillEntryId', protect, removeUserSkill);

router.post('/:id/block', protect, blockUser);
router.delete('/:id/block', protect, unblockUser);
router.post('/:id/report', protect, reportUser);
router.get('/:id', optionalAuth, getUserById);

module.exports = router;
