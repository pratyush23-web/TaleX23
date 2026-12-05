const mongoose = require('mongoose');
const Review = require('../models/Review');
const { Session } = require('../models/Session');
const { User } = require('../models/User');
const { createNotification } = require('../services/notificationService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { isValidObjectId } = require('../utils/validators');

/**
 * Recalculate and persist a user's aggregate average rating and review count.
 */
async function recalculateUserRating(userId) {
  const [stats] = await Review.aggregate([
    { $match: { receiver: new mongoose.Types.ObjectId(userId) } },
    {
      $group: {
        _id: '$receiver',
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  const average = stats ? Math.round(stats.average * 10) / 10 : 0;
  const count = stats ? stats.count : 0;

  await User.findByIdAndUpdate(userId, {
    'rating.average': average,
    'rating.count': count,
  });

  return { average, count };
}

/**
 * POST /api/reviews
 * Submit a rating (1-5) and optional feedback for a completed learning session.
 */
const submitReview = asyncHandler(async (req, res) => {
  const { sessionId, rating, comment = '', skill } = req.body;

  if (!isValidObjectId(sessionId)) {
    throw new ApiError(400, 'Valid sessionId is required');
  }

  const numericRating = Number(rating);
  if (Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
    throw new ApiError(400, 'Rating must be a number between 1 and 5');
  }

  const session = await Session.findById(sessionId);
  if (!session) {
    throw new ApiError(404, 'Learning session not found');
  }

  if (session.status !== 'completed') {
    throw new ApiError(400, 'Reviews can only be submitted for completed learning sessions');
  }

  const isTeacher = String(session.teacher) === String(req.user._id);
  const isLearner = String(session.learner) === String(req.user._id);
  if (!isTeacher && !isLearner) {
    throw new ApiError(403, 'Only participants of this session can submit a review');
  }

  const receiverId = isTeacher ? session.learner : session.teacher;

  const existingReview = await Review.findOne({
    session: session._id,
    reviewer: req.user._id,
  }).lean();

  if (existingReview) {
    throw new ApiError(409, 'You have already submitted a review for this session');
  }

  const review = await Review.create({
    session: session._id,
    reviewer: req.user._id,
    receiver: receiverId,
    rating: numericRating,
    comment: String(comment || '').trim(),
    skill: skill ? String(skill).trim() : session.skill,
  });

  const updatedRating = await recalculateUserRating(receiverId);

  await review.populate('reviewer', 'name username initials gradient profileImage');

  const reviewerName = req.user.name || req.user.username || 'Your partner';
  await createNotification({
    user: receiverId,
    actor: req.user._id,
    type: 'review_received',
    reference: review._id,
    referenceModel: 'Review',
    title: 'New Session Review Received',
    message: `${reviewerName} rated your ${review.skill} session ${numericRating}/5 ★.`,
    emoji: '⭐',
    route: '/dashboard',
  });

  return sendSuccess(res, 201, 'Review submitted successfully', {
    review,
    receiverRating: updatedRating,
  });
});

/**
 * GET /api/reviews/user/:userId
 * Fetch all reviews received by a user along with their aggregate rating.
 */
const getUserReviews = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) {
    throw new ApiError(400, 'Invalid user ID');
  }

  const user = await User.findById(userId).select('name username rating');
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const reviews = await Review.find({ receiver: userId })
    .sort({ createdAt: -1 })
    .populate('reviewer', 'name username initials gradient profileImage collegeOrOrganization');

  return sendSuccess(res, 200, 'User reviews fetched successfully', {
    rating: user.rating,
    reviews,
    count: reviews.length,
  });
});

/**
 * GET /api/reviews/session/:sessionId
 * Fetch reviews submitted for a specific session (participants only).
 */
const getSessionReviews = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  if (!isValidObjectId(sessionId)) {
    throw new ApiError(400, 'Invalid session ID');
  }

  const session = await Session.findById(sessionId);
  if (!session) {
    throw new ApiError(404, 'Session not found');
  }

  const isParticipant =
    String(session.teacher) === String(req.user._id) ||
    String(session.learner) === String(req.user._id);

  if (!isParticipant) {
    throw new ApiError(403, 'Only session participants can view session reviews');
  }

  const reviews = await Review.find({ session: sessionId })
    .sort({ createdAt: -1 })
    .populate('reviewer', 'name username initials gradient')
    .populate('receiver', 'name username initials gradient');

  return sendSuccess(res, 200, 'Session reviews fetched successfully', {
    reviews,
    count: reviews.length,
  });
});

module.exports = {
  submitReview,
  getUserReviews,
  getSessionReviews,
  recalculateUserRating,
};
