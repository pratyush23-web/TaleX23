const { Server } = require('socket.io');
const mongoose = require('mongoose');
const config = require('../config/env');
const { User } = require('../models/User');
const { verifyAuthToken } = require('../middleware/authMiddleware');
const { setSocketServer } = require('../services/notificationService');
const {
  setChatSocketServer,
  authorizeConversationAccess,
  sendPrivateMessage,
  markConversationMessagesRead,
} = require('../services/chatService');

// Track active socket IDs per userId to handle multiple tabs accurately
const onlineSocketsByUser = new Map();

function getOnlineUserIds() {
  return Array.from(onlineSocketsByUser.keys());
}

/**
 * Initialize and configure Socket.IO on the HTTP server.
 */
function initSocketServer(httpServer) {
  const allowedOrigins = config.clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  setSocketServer(io);
  setChatSocketServer(io);

  // Authenticate every socket handshake via JWT
  io.use(async (socket, next) => {
    try {
      const authToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null);

      const { user } = await verifyAuthToken(authToken);
      socket.user = user;
      next();
    } catch (error) {
      next(new Error(error.message || 'Unauthorized socket connection'));
    }
  });

  io.on('connection', (socket) => {
    const userId = String(socket.user._id);
    socket.join(`user:${userId}`);

    if (!onlineSocketsByUser.has(userId)) {
      onlineSocketsByUser.set(userId, new Set());
    }
    const userSockets = onlineSocketsByUser.get(userId);
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);

    // Register all event handlers synchronously before any async DB calls
    // Join an authorized private conversation room
    socket.on('conversation:join', async ({ conversationId }, callback) => {
      try {
        await authorizeConversationAccess(conversationId, userId);
        socket.join(`conversation:${String(conversationId)}`);
        if (typeof callback === 'function') {
          callback({ success: true, conversationId: String(conversationId) });
        }
      } catch (error) {
        if (typeof callback === 'function') {
          callback({ success: false, message: error.message });
        }
      }
    });

    socket.on('conversation:leave', ({ conversationId }) => {
      if (conversationId) {
        socket.leave(`conversation:${String(conversationId)}`);
      }
    });

    // Send a private message in real time and persist to MongoDB
    socket.on('message:send', async ({ conversationId, message, text }, callback) => {
      try {
        const saved = await sendPrivateMessage({
          conversationId,
          senderUser: socket.user,
          text: message ?? text,
        });
        if (typeof callback === 'function') {
          callback({ success: true, data: { message: saved } });
        }
      } catch (error) {
        if (typeof callback === 'function') {
          callback({ success: false, message: error.message });
        }
      }
    });

    // Mark messages in a conversation as read
    socket.on('message:read', async ({ conversationId }, callback) => {
      try {
        const modifiedCount = await markConversationMessagesRead(conversationId, userId);
        if (typeof callback === 'function') {
          callback({ success: true, data: { modifiedCount } });
        }
      } catch (error) {
        if (typeof callback === 'function') {
          callback({ success: false, message: error.message });
        }
      }
    });

    socket.on('typing:start', ({ conversationId }) => {
      if (conversationId) {
        socket.to(`conversation:${String(conversationId)}`).emit('typing:start', {
          conversationId: String(conversationId),
          userId,
        });
      }
    });

    socket.on('typing:stop', ({ conversationId }) => {
      if (conversationId) {
        socket.to(`conversation:${String(conversationId)}`).emit('typing:stop', {
          conversationId: String(conversationId),
          userId,
        });
      }
    });

    socket.on('disconnect', async () => {
      const sockets = onlineSocketsByUser.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineSocketsByUser.delete(userId);
          const lastSeenAt = new Date();
          try {
            if (mongoose.connection.readyState === 1) {
              await User.findByIdAndUpdate(userId, { isOnline: false, lastSeenAt });
            }
          } catch {
            // Ignore DB update error if server is shutting down
          }
          io.emit('user:status', {
            userId,
            isOnline: false,
            lastSeenAt: lastSeenAt.toISOString(),
          });
        }
      }
    });

    socket.emit('users:online', { userIds: getOnlineUserIds() });

    if (wasOffline) {
      User.findByIdAndUpdate(userId, { isOnline: true, lastSeenAt: new Date() })
        .then(() => {
          io.emit('user:status', { userId, isOnline: true });
        })
        .catch(() => {});
    }
  });

  return io;
}

module.exports = {
  initSocketServer,
  getOnlineUserIds,
};
