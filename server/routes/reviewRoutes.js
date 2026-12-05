const express = require('express');
const {
  submitReview,
  getUserReviews,
  getSessionReviews,
} = require('../controllers/reviewController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/user/:userId', getUserReviews);
router.post('/', protect, submitReview);
router.get('/session/:sessionId', protect, getSessionReviews);

module.exports = router;
