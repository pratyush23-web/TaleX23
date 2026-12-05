const jwt = require('jsonwebtoken');
const config = require('../config/env');
const { User } = require('../models/User');
const BlacklistedToken = require('../models/BlacklistedToken');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * Extract Bearer JWT from the Authorization header.
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

/**
 * Verify a JWT string, ensure it has not been blacklisted, and return the User + decoded payload.
 */
async function verifyAuthToken(token) {
  if (!token) {
    throw new ApiError(401, 'Authentication token is required');
  }

  const blacklisted = await BlacklistedToken.findOne({ token }).lean();
  if (blacklisted) {
    throw new ApiError(401, 'Session has been logged out. Please log in again');
  }

  const decoded = jwt.verify(token, config.jwtSecret);
  const user = await User.findById(decoded.userId).select('-passwordHash');
  if (!user) {
    throw new ApiError(401, 'User associated with this token no longer exists');
  }

  return { user, decoded };
}

/**
 * Protect middleware: requires a valid Bearer JWT.
 */
const protect = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    throw new ApiError(401, 'Not authorized. Missing Bearer token');
  }

  const { user, decoded } = await verifyAuthToken(token);
  req.user = user;
  req.token = token;
  req.tokenPayload = decoded;
  next();
});

/**
 * Optional auth middleware: populates req.user when a valid token is supplied,
 * otherwise continues as unauthenticated.
 */
const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const { user, decoded } = await verifyAuthToken(token);
    req.user = user;
    req.token = token;
    req.tokenPayload = decoded;
  } catch {
    req.user = null;
  }
  return next();
});

module.exports = {
  extractBearerToken,
  verifyAuthToken,
  protect,
  optionalAuth,
};
