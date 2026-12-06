const { User, SKILL_LEVELS } = require('../models/User');
const { Connection, buildPairFilter, extractId } = require('../models/Connection');
const { Session } = require('../models/Session');
const Review = require('../models/Review');
const { Report } = require('../models/Report');
const { resolveOrCreateSkill } = require('./skillController');
const {
  normalizeLocationInput,
  geocodeIfConfigured,
} = require('../services/locationService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { formatUserProfile } = require('../utils/userSerializer');
const {
  escapeRegex,
  isValidHttpUrl,
  isValidObjectId,
  isValidUsername,
} = require('../utils/validators');

async function buildUserSkillEntries(items, userId, defaultEmoji = '✨') {
  if (!Array.isArray(items)) return [];

  const entries = [];
  const seenNames = new Set();

  for (const item of items) {
    const rawName = typeof item === 'string' ? item : item?.name;
    if (!rawName || !String(rawName).trim()) continue;

    const cleanedName = String(rawName).trim();
    const dedupKey = cleanedName.toLowerCase();
    if (seenNames.has(dedupKey)) continue;
    seenNames.add(dedupKey);

    const level =
      typeof item === 'object' && item?.level ? String(item.level).trim() : 'Intermediate';
    if (!SKILL_LEVELS.includes(level)) {
      throw new ApiError(
        400,
        `Invalid experience level "${level}". Allowed: ${SKILL_LEVELS.join(', ')}`
      );
    }

    const catalogSkill = await resolveOrCreateSkill({
      name: cleanedName,
      category: typeof item === 'object' ? item?.category : 'General',
      emoji: (typeof item === 'object' && item?.emoji) || defaultEmoji,
      userId,
    });

    entries.push({
      skillId: catalogSkill._id,
      name: catalogSkill.name,
      category: catalogSkill.category,
      level,
      emoji: (typeof item === 'object' && item?.emoji) || catalogSkill.emoji || defaultEmoji,
      progress: typeof item === 'object' && typeof item.progress === 'number' ? item.progress : 0,
      hoursLogged:
        typeof item === 'object' && typeof item.hoursLogged === 'number' ? item.hoursLogged : 0,
    });
  }

  return entries;
}

/**
 * GET /api/users/me
 * Fetch the currently authenticated user's profile.
 */
const getMyProfile = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, 'Profile fetched successfully', {
    user: formatUserProfile(req.user),
  });
});

/**
 * POST /api/users/profile & PUT /api/users/profile
 * Create/complete or update the current user's profile.
 */
const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const {
    name,
    username,
    bio,
    collegeOrOrganization,
    institution,
    university,
    location,
    profileImage,
    interests,
    learningOptions,
    availability,
    teachingSkills,
    learningSkills,
  } = req.body;

  if (username !== undefined && String(username).trim() !== '') {
    const cleanedUsername = String(username).trim().toLowerCase();
    if (!isValidUsername(cleanedUsername)) {
      throw new ApiError(
        400,
        'Username must be 3-24 characters using letters, numbers, _ or .'
      );
    }
    const duplicate = await User.findOne({
      username: cleanedUsername,
      _id: { $ne: user._id },
    }).lean();
    if (duplicate) {
      throw new ApiError(409, 'This username is already taken');
    }
    user.username = cleanedUsername;
  }

  if (name !== undefined) {
    user.name = String(name).trim();
  } else if (!user.name && user.username) {
    user.name = user.username;
  }

  if (bio !== undefined) {
    user.bio = String(bio).trim();
  }

  const org = collegeOrOrganization ?? institution ?? university;
  if (org !== undefined) {
    user.collegeOrOrganization = String(org).trim();
  }

  if (profileImage !== undefined) {
    if (profileImage !== '' && !isValidHttpUrl(profileImage)) {
      throw new ApiError(400, 'Profile image must be a valid http:// or https:// URL');
    }
    user.profileImage = String(profileImage).trim();
  }

  if (location !== undefined) {
    const normalizedLoc = normalizeLocationInput(location);
    if (normalizedLoc) {
      user.location = await geocodeIfConfigured(normalizedLoc);
    }
  }

  if (Array.isArray(interests)) {
    user.interests = Array.from(
      new Set(interests.map((i) => String(i).trim()).filter(Boolean))
    );
  }

  if (Array.isArray(learningOptions) && learningOptions.length > 0) {
    user.learningOptions = Array.from(
      new Set(learningOptions.map((o) => String(o).trim()).filter(Boolean))
    );
  }

  if (availability && typeof availability === 'object') {
    user.availability = {
      days: Array.isArray(availability.days)
        ? availability.days.map((d) => String(d).trim()).filter(Boolean)
        : user.availability?.days || [],
      timeSlots: Array.isArray(availability.timeSlots)
        ? availability.timeSlots.map((t) => String(t).trim()).filter(Boolean)
        : user.availability?.timeSlots || [],
      timezone: availability.timezone
        ? String(availability.timezone).trim()
        : user.availability?.timezone || 'Asia/Kolkata',
    };
  }

  if (Array.isArray(teachingSkills)) {
    user.teachingSkills = await buildUserSkillEntries(teachingSkills, user._id, '🎓');
  }

  if (Array.isArray(learningSkills)) {
    user.learningSkills = await buildUserSkillEntries(learningSkills, user._id, '🔍');
  }

  user.isProfileComplete =
    Boolean(user.username || user.collegeOrOrganization) &&
    user.teachingSkills.length > 0 &&
    user.learningSkills.length > 0;

  await user.save();

  return sendSuccess(res, 200, 'Profile updated successfully', {
    user: formatUserProfile(user),
  });
});

/**
 * PATCH /api/users/profile-image
 */
const updateProfileImage = asyncHandler(async (req, res) => {
  const { profileImage } = req.body;
  if (profileImage === undefined) {
    throw new ApiError(400, 'profileImage field is required');
  }

  if (profileImage !== '' && !isValidHttpUrl(profileImage)) {
    throw new ApiError(400, 'Profile image must be a valid http:// or https:// URL');
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { profileImage: String(profileImage).trim() },
    { new: true, runValidators: true }
  );

  return sendSuccess(res, 200, 'Profile image updated successfully', {
    user: formatUserProfile(user),
  });
});

/**
 * PATCH /api/users/location
 */
const updateLocation = asyncHandler(async (req, res) => {
  const normalizedLoc = normalizeLocationInput(req.body.location ?? req.body);
  if (!normalizedLoc || (!normalizedLoc.city && !normalizedLoc.formatted)) {
    throw new ApiError(400, 'Please provide a valid location (city or formatted address)');
  }

  const geocoded = await geocodeIfConfigured(normalizedLoc);

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { location: geocoded },
    { new: true, runValidators: true }
  );

  return sendSuccess(res, 200, 'Location updated successfully', {
    user: formatUserProfile(user),
  });
});

/**
 * PATCH /api/users/availability
 */
const updateAvailability = asyncHandler(async (req, res) => {
  const { days, timeSlots, timezone } = req.body;

  if (!Array.isArray(days) && !Array.isArray(timeSlots) && !timezone) {
    throw new ApiError(400, 'Provide days, timeSlots, or timezone to update availability');
  }

  const user = await User.findById(req.user._id);
  user.availability = {
    days: Array.isArray(days)
      ? days.map((d) => String(d).trim()).filter(Boolean)
      : user.availability?.days || [],
    timeSlots: Array.isArray(timeSlots)
      ? timeSlots.map((t) => String(t).trim()).filter(Boolean)
      : user.availability?.timeSlots || [],
    timezone: timezone ? String(timezone).trim() : user.availability?.timezone || 'Asia/Kolkata',
  };

  await user.save();

  return sendSuccess(res, 200, 'Availability updated successfully', {
    user: formatUserProfile(user),
  });
});

/**
 * Helper to add a teaching or learning skill.
 */
async function addSkillToUser(req, res, type) {
  const { name, category, level = 'Intermediate', emoji, progress, hoursLogged } = req.body;

  if (!name || !String(name).trim()) {
    throw new ApiError(400, 'Skill name is required');
  }

  if (!SKILL_LEVELS.includes(level)) {
    throw new ApiError(
      400,
      `Experience level must be one of: ${SKILL_LEVELS.join(', ')}`
    );
  }

  const user = await User.findById(req.user._id);
  const targetField = type === 'teaching' ? 'teachingSkills' : 'learningSkills';

  const alreadyExists = user[targetField].some(
    (s) => s.name.toLowerCase() === String(name).trim().toLowerCase()
  );
  if (alreadyExists) {
    throw new ApiError(409, `"${String(name).trim()}" is already in your ${type} skills`);
  }

  const catalogSkill = await resolveOrCreateSkill({
    name,
    category,
    emoji: emoji || (type === 'teaching' ? '🎓' : '🔍'),
    userId: user._id,
  });

  user[targetField].push({
    skillId: catalogSkill._id,
    name: catalogSkill.name,
    category: catalogSkill.category,
    level,
    emoji: emoji || catalogSkill.emoji || (type === 'teaching' ? '🎓' : '🔍'),
    ...(type === 'learning'
      ? {
          progress: typeof progress === 'number' ? Math.max(0, Math.min(100, progress)) : 0,
          hoursLogged: typeof hoursLogged === 'number' ? Math.max(0, hoursLogged) : 0,
        }
      : {}),
  });

  user.isProfileComplete =
    Boolean(user.username || user.collegeOrOrganization) &&
    user.teachingSkills.length > 0 &&
    user.learningSkills.length > 0;

  await user.save();

  return sendSuccess(res, 201, `Added "${catalogSkill.name}" to ${type} skills`, {
    user: formatUserProfile(user),
  });
}

const addTeachingSkill = asyncHandler((req, res) => addSkillToUser(req, res, 'teaching'));
const addLearningSkill = asyncHandler((req, res) => addSkillToUser(req, res, 'learning'));

/**
 * PATCH /api/users/skills/:type/:skillEntryId
 * Update experience level (or learning progress/hours) on a user's skill entry.
 */
const updateUserSkill = asyncHandler(async (req, res) => {
  const { type, skillEntryId } = req.params;
  if (!['teaching', 'learning'].includes(type)) {
    throw new ApiError(400, 'Skill type must be "teaching" or "learning"');
  }

  const targetField = type === 'teaching' ? 'teachingSkills' : 'learningSkills';
  const user = await User.findById(req.user._id);
  const entry = user[targetField].id(skillEntryId);

  if (!entry) {
    throw new ApiError(404, 'Skill entry not found on your profile');
  }

  if (req.body.level !== undefined) {
    if (!SKILL_LEVELS.includes(req.body.level)) {
      throw new ApiError(
        400,
        `Experience level must be one of: ${SKILL_LEVELS.join(', ')}`
      );
    }
    entry.level = req.body.level;
  }

  if (type === 'learning') {
    if (typeof req.body.progress === 'number') {
      entry.progress = Math.max(0, Math.min(100, req.body.progress));
    }
    if (typeof req.body.hoursLogged === 'number') {
      entry.hoursLogged = Math.max(0, req.body.hoursLogged);
    }
  }

  await user.save();

  return sendSuccess(res, 200, 'Skill updated successfully', {
    user: formatUserProfile(user),
  });
});

/**
 * DELETE /api/users/skills/:type/:skillEntryId
 * Remove a skill from teachingSkills or learningSkills.
 */
const removeUserSkill = asyncHandler(async (req, res) => {
  const { type, skillEntryId } = req.params;
  if (!['teaching', 'learning'].includes(type)) {
    throw new ApiError(400, 'Skill type must be "teaching" or "learning"');
  }

  const targetField = type === 'teaching' ? 'teachingSkills' : 'learningSkills';
  const user = await User.findById(req.user._id);
  const entry = user[targetField].id(skillEntryId);

  if (!entry) {
    throw new ApiError(404, 'Skill entry not found on your profile');
  }

  entry.deleteOne();
  await user.save();

  return sendSuccess(res, 200, 'Skill removed successfully', {
    user: formatUserProfile(user),
  });
});

/**
 * GET /api/users/explore
 * Discover TaleX users with optional ?q=, ?category=, ?location= filters.
 */
const exploreUsers = asyncHandler(async (req, res) => {
  const { q, category, location, page = 1, limit = 20 } = req.query;
  const filter = {};

  if (req.user) {
    const blockedIds = (req.user.blockedUsers || []).map((b) => String(b));
    filter._id = { $nin: [req.user._id, ...blockedIds] };
    filter.blockedUsers = { $ne: req.user._id };
  }

  if (category && category !== 'All') {
    const catRegex = new RegExp(`^${escapeRegex(String(category).trim())}$`, 'i');
    filter['teachingSkills.category'] = catRegex;
  }

  if (location && String(location).trim()) {
    const locRegex = new RegExp(escapeRegex(String(location).trim()), 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { 'location.city': locRegex },
        { 'location.country': locRegex },
        { 'location.formatted': locRegex },
      ],
    });
  }

  if (q && String(q).trim()) {
    const qRegex = new RegExp(escapeRegex(String(q).trim()), 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { name: qRegex },
        { username: qRegex },
        { collegeOrOrganization: qRegex },
        { 'teachingSkills.name': qRegex },
        { 'learningSkills.name': qRegex },
        { 'location.city': qRegex },
        { interests: qRegex },
      ],
    });
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ 'rating.average': -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    User.countDocuments(filter),
  ]);

  const connectionMap = new Map();
  if (req.user && users.length > 0) {
    const userIds = users.map((u) => u._id);
    const activeConnections = await Connection.find({
      status: { $in: ['pending', 'accepted'] },
      $or: [
        { sender: req.user._id, receiver: { $in: userIds } },
        { receiver: req.user._id, sender: { $in: userIds } },
      ],
    })
      .select('_id sender receiver status')
      .lean();

    for (const conn of activeConnections) {
      const isSender = extractId(conn.sender) === String(req.user._id);
      const partnerId = isSender ? extractId(conn.receiver) : extractId(conn.sender);
      const prev = connectionMap.get(partnerId);
      if (!prev || conn.status === 'accepted') {
        connectionMap.set(partnerId, {
          id: String(conn._id),
          status: conn.status,
          direction: isSender ? 'sent' : 'received',
        });
      }
    }
  }

  return sendSuccess(res, 200, 'Users fetched successfully', {
    users: users.map((u) => {
      const profile = formatUserProfile(u, { includeEmail: false });
      profile.connection = connectionMap.get(String(profile.id || profile._id)) || null;
      return profile;
    }),
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum),
    },
  });
});

/**
 * GET /api/users/:id
 * Fetch public user profile by MongoDB ID or username, including completed sessions,
 * recent reviews, and connection status with the caller.
 */
const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const query = isValidObjectId(id)
    ? { _id: id }
    : { username: String(id).trim().toLowerCase() };

  const user = await User.findOne(query);
  if (!user) {
    throw new ApiError(404, 'User profile not found');
  }

  const [completedSessionsCount, recentReviews] = await Promise.all([
    Session.countDocuments({
      status: 'completed',
      $or: [{ teacher: user._id }, { learner: user._id }],
    }),
    Review.find({ receiver: user._id })
      .sort({ createdAt: -1 })
      .limit(10)
      .populate('reviewer', 'name username initials gradient profileImage collegeOrOrganization'),
  ]);

  let connectionInfo = null;
  let isBlockedByMe = false;

  if (req.user) {
    isBlockedByMe = (req.user.blockedUsers || []).some(
      (b) => String(b) === String(user._id)
    );
    const hasBlockedMe = (user.blockedUsers || []).some(
      (b) => String(b) === String(req.user._id)
    );
    if (hasBlockedMe) {
      throw new ApiError(404, 'User profile not found');
    }

    if (String(req.user._id) !== String(user._id)) {
      const pairConnections = await Connection.find(
        buildPairFilter(req.user._id, user._id)
      ).sort({ createdAt: -1 });
      const connPriority = { accepted: 3, pending: 2, rejected: 1 };
      const conn = pairConnections.sort(
        (a, b) => (connPriority[b.status] || 0) - (connPriority[a.status] || 0)
      )[0];
      if (conn) {
        connectionInfo = {
          id: String(conn._id),
          status: conn.status,
          direction: String(conn.sender) === String(req.user._id) ? 'sent' : 'received',
          requestType: conn.requestType,
          skillToLearn: conn.skillToLearn,
          skillToTeach: conn.skillToTeach,
          learningOption: conn.learningOption,
          message: conn.message,
        };
      }
    }
  }

  const profilePayload = formatUserProfile(user, { includeEmail: false });
  profilePayload.completedSessionsCount = completedSessionsCount;

  return sendSuccess(res, 200, 'User profile fetched successfully', {
    user: profilePayload,
    reviews: recentReviews,
    completedSessionsCount,
    connection: connectionInfo,
    isBlocked: isBlockedByMe,
  });
});

/**
 * GET /api/users/blocked
 * List users blocked by the currently authenticated user.
 */
const getBlockedUsers = asyncHandler(async (req, res) => {
  const me = await User.findById(req.user._id).populate(
    'blockedUsers',
    'name username initials gradient profileImage collegeOrOrganization'
  );
  return sendSuccess(res, 200, 'Blocked users fetched successfully', {
    blockedUsers: (me?.blockedUsers || []).map((u) =>
      formatUserProfile(u, { includeEmail: false })
    ),
  });
});

/**
 * POST /api/users/:id/block
 * Block another user and remove any existing pending or accepted connection.
 */
const blockUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid user ID');
  }
  if (String(id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot block yourself');
  }

  const target = await User.findById(id);
  if (!target) {
    throw new ApiError(404, 'User not found');
  }

  await User.findByIdAndUpdate(req.user._id, {
    $addToSet: { blockedUsers: target._id },
  });

  // Remove any existing connection between the two users
  await Connection.deleteMany(buildPairFilter(req.user._id, target._id));

  return sendSuccess(res, 200, `Blocked ${target.name || target.username || 'user'}`, {
    blockedUserId: String(target._id),
  });
});

/**
 * DELETE /api/users/:id/block
 * Unblock a previously blocked user.
 */
const unblockUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid user ID');
  }

  await User.findByIdAndUpdate(req.user._id, {
    $pull: { blockedUsers: id },
  });

  return sendSuccess(res, 200, 'User unblocked successfully', {
    unblockedUserId: String(id),
  });
});

/**
 * POST /api/users/:id/report
 * Submit a safety/moderation report against another user.
 */
const reportUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason, details = '' } = req.body;

  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid user ID');
  }
  if (String(id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot report yourself');
  }
  if (!reason || !String(reason).trim()) {
    throw new ApiError(400, 'Please provide a report reason');
  }

  const target = await User.findById(id);
  if (!target) {
    throw new ApiError(404, 'User not found');
  }

  const report = await Report.create({
    reporter: req.user._id,
    reportedUser: target._id,
    reason: String(reason).trim(),
    details: String(details || '').trim(),
  });

  return sendSuccess(res, 201, 'Report submitted. Thank you for helping keep TaleX safe.', {
    report,
  });
});

module.exports = {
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
};
