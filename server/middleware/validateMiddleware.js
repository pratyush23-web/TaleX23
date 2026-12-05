const ApiError = require('../utils/ApiError');

/**
 * Recursively sanitize an object in-place to block NoSQL injection operators
 * (keys beginning with "$" or containing ".").
 */
function sanitizeObjectInPlace(target) {
  if (!target || typeof target !== 'object') {
    return target;
  }

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      sanitizeObjectInPlace(target[i]);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete target[key];
      continue;
    }

    const value = target[key];
    if (value && typeof value === 'object') {
      sanitizeObjectInPlace(value);
    }
  }

  return target;
}

/**
 * Express middleware that strips potentially dangerous MongoDB query operators
 * from req.body, req.query, and req.params.
 */
function sanitizeInput(req, _res, next) {
  if (req.body) sanitizeObjectInPlace(req.body);
  if (req.query) sanitizeObjectInPlace(req.query);
  if (req.params) sanitizeObjectInPlace(req.params);
  next();
}

/**
 * Middleware factory to validate required fields in req.body.
 */
function requireFields(fields) {
  return (req, _res, next) => {
    const missing = fields.filter((field) => {
      const value = req.body?.[field];
      if (value === undefined || value === null) return true;
      if (typeof value === 'string' && value.trim() === '') return true;
      return false;
    });

    if (missing.length > 0) {
      return next(
        new ApiError(400, `Missing required field(s): ${missing.join(', ')}`, {
          missingFields: missing,
        })
      );
    }
    return next();
  };
}

module.exports = {
  sanitizeObjectInPlace,
  sanitizeInput,
  requireFields,
};
