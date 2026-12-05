/**
 * Standardize TaleX JSON API responses.
 */
function sendSuccess(res, statusCode = 200, message = 'Operation completed successfully', data = {}) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

function sendError(res, statusCode = 500, message = 'Something went wrong', errors = null) {
  const payload = {
    success: false,
    message,
  };
  if (errors) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
  sendError,
};
