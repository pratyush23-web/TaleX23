const { Notification } = require('../models/Notification');

let ioInstance = null;

function setSocketServer(io) {
  ioInstance = io;
}

function formatTimeAgo(dateInput) {
  if (!dateInput) return 'Just now';
  const diffMs = Date.now() - new Date(dateInput).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatNotification(doc) {
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  delete obj.__v;
  return {
    ...obj,
    id: String(obj._id),
    timeAgo: formatTimeAgo(obj.createdAt),
  };
}

/**
 * Persist a notification in MongoDB and emit it in real time via Socket.IO
 * if the recipient has an active socket room.
 */
async function createNotification({
  user,
  actor = null,
  type,
  reference = null,
  referenceModel = null,
  title,
  message,
  emoji = '🔔',
  route = '/dashboard',
}) {
  const notification = await Notification.create({
    user,
    actor,
    type,
    reference,
    referenceModel,
    title,
    message,
    emoji,
    route,
    read: false,
  });

  const formatted = formatNotification(notification);

  if (ioInstance) {
    ioInstance.to(`user:${String(user)}`).emit('notification:new', formatted);
  }

  return formatted;
}

module.exports = {
  setSocketServer,
  createNotification,
  formatNotification,
  formatTimeAgo,
};
