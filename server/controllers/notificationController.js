const { Notification } = require('../models/Notification');
const { formatNotification } = require('../services/notificationService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { isValidObjectId } = require('../utils/validators');

/**
 * GET /api/notifications
 * Fetch notifications for the currently authenticated user.
 */
const getNotifications = asyncHandler(async (req, res) => {
  const { unreadOnly, limit = 30 } = req.query;
  const filter = { user: req.user._id };

  if (unreadOnly === 'true') {
    filter.read = false;
  }

  const limitNum = Math.min(100, Math.max(1, Number(limit) || 30));

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate('actor', 'name username initials gradient profileImage'),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);

  return sendSuccess(res, 200, 'Notifications fetched successfully', {
    notifications: notifications.map(formatNotification),
    unreadCount,
  });
});

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read.
 */
const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid notification ID');
  }

  const notification = await Notification.findById(id);
  if (!notification) {
    throw new ApiError(404, 'Notification not found');
  }

  if (String(notification.user) !== String(req.user._id)) {
    throw new ApiError(403, 'You are not authorized to modify this notification');
  }

  if (!notification.read) {
    notification.read = true;
    await notification.save();
  }

  return sendSuccess(res, 200, 'Notification marked as read', {
    notification: formatNotification(notification),
  });
});

/**
 * PATCH /api/notifications/read-all
 * Mark all notifications for the current user as read.
 */
const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { user: req.user._id, read: false },
    { $set: { read: true } }
  );

  return sendSuccess(res, 200, 'All notifications marked as read', {
    modifiedCount: result.modifiedCount,
  });
});

module.exports = {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
};
