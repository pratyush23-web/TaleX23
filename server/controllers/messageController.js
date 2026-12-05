const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const {
  getOrCreateConversation,
  authorizeConversationAccess,
  formatConversationDoc,
  formatMessageDoc,
  sendPrivateMessage,
  markConversationMessagesRead,
} = require('../services/chatService');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');

/**
 * GET /api/messages/conversations
 * List all conversations for the authenticated user with unread message counts.
 */
const getConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({ participants: req.user._id })
    .sort({ updatedAt: -1 })
    .populate('participants');

  const unreadAgg = await Message.aggregate([
    { $match: { receiver: req.user._id, read: false } },
    { $group: { _id: '$conversationId', count: { $sum: 1 } } },
  ]);

  const unreadMap = new Map(unreadAgg.map((row) => [String(row._id), row.count]));

  const formatted = conversations.map((conv) =>
    formatConversationDoc(conv, req.user._id, unreadMap.get(String(conv._id)) || 0)
  );

  return sendSuccess(res, 200, 'Conversations fetched successfully', {
    conversations: formatted,
    count: formatted.length,
  });
});

/**
 * POST /api/messages/conversations
 * Create or retrieve a private conversation with an accepted connection.
 */
const createOrGetConversation = asyncHandler(async (req, res) => {
  const { partnerId } = req.body;
  const conversation = await getOrCreateConversation(req.user._id, partnerId);

  const unreadCount = await Message.countDocuments({
    conversationId: conversation._id,
    receiver: req.user._id,
    read: false,
  });

  return sendSuccess(res, 200, 'Conversation ready', {
    conversation: formatConversationDoc(conversation, req.user._id, unreadCount),
  });
});

/**
 * GET /api/messages/:conversationId
 * Fetch persistent messages for an authorized conversation.
 */
const getConversationMessages = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const { limit = 50, before } = req.query;

  const { conversation } = await authorizeConversationAccess(conversationId, req.user._id);

  const filter = { conversationId: conversation._id };
  if (before) {
    const beforeDate = new Date(before);
    if (!Number.isNaN(beforeDate.getTime())) {
      filter.timestamp = { $lt: beforeDate };
    }
  }

  const limitNum = Math.min(100, Math.max(1, Number(limit) || 50));
  const messages = await Message.find(filter)
    .sort({ timestamp: 1 })
    .limit(limitNum);

  return sendSuccess(res, 200, 'Messages fetched successfully', {
    conversationId: String(conversation._id),
    messages: messages.map(formatMessageDoc),
    count: messages.length,
  });
});

/**
 * POST /api/messages/:conversationId
 * REST fallback for sending a private message in an authorized conversation.
 */
const postMessage = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const messageText = req.body.message ?? req.body.text;

  const saved = await sendPrivateMessage({
    conversationId,
    senderUser: req.user,
    text: messageText,
  });

  return sendSuccess(res, 201, 'Message sent successfully', {
    message: saved,
  });
});

/**
 * PATCH /api/messages/:conversationId/read
 * Mark unread messages in the conversation as read by the current user.
 */
const markAsRead = asyncHandler(async (req, res) => {
  const { conversationId } = req.params;
  const modifiedCount = await markConversationMessagesRead(conversationId, req.user._id);

  return sendSuccess(res, 200, 'Messages marked as read', {
    conversationId,
    modifiedCount,
  });
});

module.exports = {
  getConversations,
  createOrGetConversation,
  getConversationMessages,
  postMessage,
  markAsRead,
};
