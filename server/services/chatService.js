const { Connection, buildPairKey, extractId } = require('../models/Connection');
const { User } = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { createNotification } = require('./notificationService');
const ApiError = require('../utils/ApiError');
const { formatUserProfile } = require('../utils/userSerializer');
const { isValidObjectId } = require('../utils/validators');

let chatIoInstance = null;

function setChatSocketServer(io) {
  chatIoInstance = io;
}

/**
 * Verify that two users have an accepted connection.
 */
async function assertAcceptedConnection(userAId, userBId) {
  const cleanA = extractId(userAId);
  const cleanB = extractId(userBId);
  const pairKey = buildPairKey(cleanA, cleanB);
  const [conn, userA, userB] = await Promise.all([
    Connection.findOne({
      status: 'accepted',
      $or: [
        { pairKey },
        { sender: cleanA, receiver: cleanB },
        { sender: cleanB, receiver: cleanA },
      ],
    }),
    User.findById(cleanA).select('blockedUsers').lean(),
    User.findById(cleanB).select('blockedUsers').lean(),
  ]);
  const blocked =
    (userA?.blockedUsers || []).some((b) => String(b) === cleanB) ||
    (userB?.blockedUsers || []).some((b) => String(b) === cleanA);
  if (blocked) {
    throw new ApiError(403, 'Messaging is unavailable because a user has been blocked');
  }
  if (!conn) {
    throw new ApiError(
      403,
      'Chat is only allowed between users with an accepted connection'
    );
  }
  if (conn.pairKey !== pairKey) {
    await Connection.updateOne({ _id: conn._id }, { $set: { pairKey } }).catch(() => {});
  }
  return conn;
}

/**
 * Create or retrieve a private conversation between two accepted connections.
 */
async function getOrCreateConversation(currentUserId, partnerId) {
  if (!isValidObjectId(partnerId)) {
    throw new ApiError(400, 'Invalid partner user ID');
  }
  if (String(currentUserId) === String(partnerId)) {
    throw new ApiError(400, 'Cannot create a conversation with yourself');
  }

  const connection = await assertAcceptedConnection(currentUserId, partnerId);
  const participantKey = buildPairKey(currentUserId, partnerId);
  const skillTopic =
    [connection.skillToLearn, connection.skillToTeach].filter(Boolean).join(' ↔ ') ||
    'Skill Exchange';

  let conversation = await Conversation.findOne({ participantKey }).populate('participants');

  if (!conversation) {
    conversation = await Conversation.create({
      participants: [currentUserId, partnerId],
      participantKey,
      connection: connection._id,
      skillTopic,
    });
    await conversation.populate('participants');
  }

  return conversation;
}

/**
 * Verify the caller is a participant of the conversation AND still has an accepted connection.
 */
async function authorizeConversationAccess(conversationId, userId) {
  if (!isValidObjectId(conversationId)) {
    throw new ApiError(400, 'Invalid conversation ID');
  }

  const conversation = await Conversation.findById(conversationId).populate('participants');
  if (!conversation) {
    throw new ApiError(404, 'Conversation not found');
  }

  const participantIds = conversation.participants.map((p) => String(p._id || p));
  if (!participantIds.includes(String(userId))) {
    throw new ApiError(403, 'You are not authorized to access this conversation');
  }

  const partnerId = participantIds.find((id) => id !== String(userId));
  await assertAcceptedConnection(userId, partnerId);

  return { conversation, partnerId };
}

function formatMessageDoc(msgDoc) {
  const msg = typeof msgDoc.toObject === 'function' ? msgDoc.toObject() : { ...msgDoc };
  delete msg.__v;
  return {
    ...msg,
    id: String(msg._id),
    conversationId: String(msg.conversationId),
    sender: String(msg.sender),
    receiver: String(msg.receiver),
  };
}

function formatConversationDoc(convDoc, currentUserId, unreadCount = 0) {
  const conv = typeof convDoc.toObject === 'function' ? convDoc.toObject() : { ...convDoc };
  const partnerDoc = (conv.participants || []).find(
    (p) => String(p._id || p) !== String(currentUserId)
  );
  const partner =
    partnerDoc && partnerDoc._id
      ? formatUserProfile(partnerDoc, { includeEmail: false })
      : null;

  return {
    id: String(conv._id),
    _id: conv._id,
    skillTopic: conv.skillTopic,
    isAcceptedConnection: true,
    unreadCount,
    lastMessage: conv.lastMessage || null,
    partner,
    updatedAt: conv.updatedAt,
  };
}

/**
 * Persist a private message, update conversation metadata, emit Socket.IO events,
 * and trigger a real-time notification.
 */
async function sendPrivateMessage({ conversationId, senderUser, text }) {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    throw new ApiError(400, 'Message text cannot be empty');
  }
  if (trimmed.length > 2000) {
    throw new ApiError(400, 'Message cannot exceed 2000 characters');
  }

  const { conversation, partnerId } = await authorizeConversationAccess(
    conversationId,
    senderUser._id
  );

  const now = new Date();
  const messageDoc = await Message.create({
    conversationId: conversation._id,
    sender: senderUser._id,
    receiver: partnerId,
    message: trimmed,
    timestamp: now,
    read: false,
  });

  conversation.lastMessage = {
    text: trimmed,
    sender: senderUser._id,
    timestamp: now,
  };
  await conversation.save();

  const formattedMessage = formatMessageDoc(messageDoc);

  if (chatIoInstance) {
    chatIoInstance
      .to(`conversation:${String(conversation._id)}`)
      .emit('message:new', formattedMessage);
    chatIoInstance
      .to(`user:${String(partnerId)}`)
      .emit('message:new', formattedMessage);
  }

  const senderName = senderUser.name || senderUser.username || 'Someone';
  await createNotification({
    user: partnerId,
    actor: senderUser._id,
    type: 'new_message',
    reference: conversation._id,
    referenceModel: 'Conversation',
    title: `New Message from ${senderName}`,
    message: trimmed.length > 100 ? `${trimmed.slice(0, 97)}...` : trimmed,
    emoji: '💬',
    route: '/messages',
  });

  return formattedMessage;
}

/**
 * Mark all unread messages sent to userId in conversationId as read.
 */
async function markConversationMessagesRead(conversationId, userId) {
  const { partnerId } = await authorizeConversationAccess(conversationId, userId);

  const now = new Date();
  const result = await Message.updateMany(
    {
      conversationId,
      receiver: userId,
      read: false,
    },
    {
      $set: { read: true, readAt: now },
    }
  );

  if (result.modifiedCount > 0 && chatIoInstance) {
    const receipt = {
      conversationId: String(conversationId),
      readerId: String(userId),
      readAt: now.toISOString(),
    };
    chatIoInstance.to(`conversation:${String(conversationId)}`).emit('message:read_receipt', receipt);
    chatIoInstance.to(`user:${String(partnerId)}`).emit('message:read_receipt', receipt);
  }

  return result.modifiedCount;
}

module.exports = {
  setChatSocketServer,
  assertAcceptedConnection,
  getOrCreateConversation,
  authorizeConversationAccess,
  formatMessageDoc,
  formatConversationDoc,
  sendPrivateMessage,
  markConversationMessagesRead,
};
