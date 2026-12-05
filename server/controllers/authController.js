const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { User } = require('../models/User');
const BlacklistedToken = require('../models/BlacklistedToken');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { isValidEmail, isValidUsername } = require('../utils/validators');

const BCRYPT_SALT_ROUNDS = 10;

function generateToken(userId) {
  return jwt.sign({ userId: String(userId) }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    jwtid: crypto.randomUUID(),
  });
}

function normalizeSkillInput(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      if (typeof item === 'string' && item.trim()) {
        return { name: item.trim(), level: 'Intermediate' };
      }
      if (item && typeof item === 'object' && item.name && String(item.name).trim()) {
        return {
          name: String(item.name).trim(),
          category: item.category ? String(item.category).trim() : 'General',
          level: item.level || 'Intermediate',
          emoji: item.emoji || '✨',
        };
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * POST /api/auth/register
 * Register a new TaleX user with bcrypt password hashing and return a signed JWT.
 */
const register = asyncHandler(async (req, res) => {
  const {
    name,
    username,
    email,
    password,
    bio,
    collegeOrOrganization,
    institution,
    location,
    teachingSkills,
    learningSkills,
    interests,
    availability,
  } = req.body;

  if (!isValidEmail(email)) {
    throw new ApiError(400, 'Please provide a valid email address');
  }

  if (typeof password !== 'string' || password.length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters long');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingEmail = await User.findOne({ email: normalizedEmail }).lean();
  if (existingEmail) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  let normalizedUsername;
  if (username !== undefined && String(username).trim() !== '') {
    if (!isValidUsername(username)) {
      throw new ApiError(
        400,
        'Username must be 3-24 characters using letters, numbers, _ or .'
      );
    }
    normalizedUsername = String(username).trim().toLowerCase();
    const existingUsername = await User.findOne({ username: normalizedUsername }).lean();
    if (existingUsername) {
      throw new ApiError(409, 'This username is already taken');
    }
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const normalizedTeaching = normalizeSkillInput(teachingSkills);
  const normalizedLearning = normalizeSkillInput(learningSkills);
  const orgValue = (collegeOrOrganization || institution || '').trim();

  const locationObj =
    typeof location === 'string'
      ? { city: location.trim(), formatted: location.trim() }
      : location && typeof location === 'object'
        ? {
            city: (location.city || '').trim(),
            state: (location.state || '').trim(),
            country: (location.country || '').trim(),
            formatted: (
              location.formatted ||
              [location.city, location.country].filter(Boolean).join(', ')
            ).trim(),
            coordinates: {
              lat: location.coordinates?.lat ?? location.lat ?? null,
              lng: location.coordinates?.lng ?? location.lng ?? null,
            },
          }
        : {};

  const displayName =
    (name && String(name).trim()) ||
    normalizedUsername ||
    normalizedEmail.split('@')[0];

  const user = await User.create({
    name: displayName,
    ...(normalizedUsername ? { username: normalizedUsername } : {}),
    email: normalizedEmail,
    passwordHash,
    bio: bio ? String(bio).trim() : '',
    collegeOrOrganization: orgValue,
    location: locationObj,
    teachingSkills: normalizedTeaching,
    learningSkills: normalizedLearning,
    interests: Array.isArray(interests)
      ? interests.map((i) => String(i).trim()).filter(Boolean)
      : [],
    availability: availability && typeof availability === 'object' ? availability : {},
    isProfileComplete:
      Boolean(normalizedUsername || orgValue) &&
      normalizedTeaching.length > 0 &&
      normalizedLearning.length > 0,
  });

  const token = generateToken(user._id);

  return sendSuccess(res, 201, 'User registered successfully', {
    user: user.toJSON(),
    token,
  });
});

/**
 * POST /api/auth/login
 * Authenticate an existing user by email & password and issue a JWT.
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!isValidEmail(email)) {
    throw new ApiError(400, 'Please provide a valid email address');
  }

  if (typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, 'Password is required');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }

  user.lastSeenAt = new Date();
  await user.save();

  const token = generateToken(user._id);

  return sendSuccess(res, 200, 'Logged in successfully', {
    user: user.toJSON(),
    token,
  });
});

/**
 * POST /api/auth/logout
 * Invalidate the current JWT by storing it in BlacklistedToken until expiry.
 */
const logout = asyncHandler(async (req, res) => {
  const token = req.token;
  const decoded = req.tokenPayload;

  if (token) {
    const expiresAt = decoded?.exp
      ? new Date(decoded.exp * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await BlacklistedToken.updateOne(
      { token },
      { $setOnInsert: { token, expiresAt } },
      { upsert: true }
    );
  }

  if (req.user) {
    await User.findByIdAndUpdate(req.user._id, {
      isOnline: false,
      lastSeenAt: new Date(),
    });
  }

  return sendSuccess(res, 200, 'Logged out successfully', {});
});

/**
 * GET /api/auth/me
 * Return the currently authenticated user's profile.
 */
const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, 200, 'Authenticated user fetched successfully', {
    user: req.user.toJSON(),
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  generateToken,
  normalizeSkillInput,
};
