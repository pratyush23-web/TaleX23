const { User } = require('../models/User');
const { Connection } = require('../models/Connection');
const { calculateCompatibility } = require('../services/matchingService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { formatUserProfile } = require('../utils/userSerializer');
const { escapeRegex, isValidObjectId } = require('../utils/validators');

/**
 * GET /api/matches
 * Return ranked compatibility-based user recommendations for the authenticated user.
 * Excludes self and users with existing pending or accepted connections.
 */
const getMatches = asyncHandler(async (req, res) => {
  const currentUser = req.user;
  const { limit = 20, minScore = 0, skill, category, location } = req.query;

  // Exclude users already connected or having a pending connection request
  const existingConnections = await Connection.find({
    status: { $in: ['pending', 'accepted'] },
    $or: [{ sender: currentUser._id }, { receiver: currentUser._id }],
  })
    .select('sender receiver')
    .lean();

  const excludedUserIds = new Set([String(currentUser._id)]);
  for (const blockedId of currentUser.blockedUsers || []) {
    excludedUserIds.add(String(blockedId));
  }
  for (const conn of existingConnections) {
    excludedUserIds.add(String(conn.sender));
    excludedUserIds.add(String(conn.receiver));
  }

  const candidateFilter = {
    _id: { $nin: Array.from(excludedUserIds) },
    blockedUsers: { $ne: currentUser._id },
    'teachingSkills.0': { $exists: true },
  };

  if (category && category !== 'All') {
    candidateFilter['teachingSkills.category'] = new RegExp(
      `^${escapeRegex(String(category).trim())}$`,
      'i'
    );
  }

  if (skill && String(skill).trim()) {
    const skillRegex = new RegExp(escapeRegex(String(skill).trim()), 'i');
    candidateFilter['teachingSkills.name'] = skillRegex;
  }

  if (location && String(location).trim()) {
    const locRegex = new RegExp(escapeRegex(String(location).trim()), 'i');
    candidateFilter.$or = [
      { 'location.city': locRegex },
      { 'location.country': locRegex },
      { 'location.formatted': locRegex },
    ];
  }

  const candidates = await User.find(candidateFilter);

  const minScoreNum = Math.max(0, Number(minScore) || 0);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));

  const scoredMatches = candidates
    .map((candidate) => {
      const compatibility = calculateCompatibility(currentUser, candidate);
      return {
        user: formatUserProfile(candidate, { includeEmail: false }),
        ...compatibility,
      };
    })
    .filter((entry) => entry.compatibilityScore >= minScoreNum)
    .sort((a, b) => {
      if (b.compatibilityScore !== a.compatibilityScore) {
        return b.compatibilityScore - a.compatibilityScore;
      }
      return (b.user.ratingValue || 0) - (a.user.ratingValue || 0);
    })
    .slice(0, limitNum);

  return sendSuccess(res, 200, 'Skill matches computed successfully', {
    matches: scoredMatches,
    count: scoredMatches.length,
  });
});

/**
 * GET /api/matches/:userId
 * Compute detailed compatibility score and explanation between current user and target user.
 */
const getMatchWithUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (!isValidObjectId(userId)) {
    throw new ApiError(400, 'Invalid user ID');
  }
  if (String(userId) === String(req.user._id)) {
    throw new ApiError(400, 'Cannot compute match score with yourself');
  }

  const candidate = await User.findById(userId);
  if (!candidate) {
    throw new ApiError(404, 'Target user not found');
  }

  const compatibility = calculateCompatibility(req.user, candidate);

  return sendSuccess(res, 200, 'Compatibility score calculated successfully', {
    user: formatUserProfile(candidate, { includeEmail: false }),
    ...compatibility,
  });
});

module.exports = {
  getMatches,
  getMatchWithUser,
};
