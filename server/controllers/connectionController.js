const {
  Connection,
  buildPairKey,
  buildPairFilter,
  extractId,
} = require('../models/Connection');
const { User } = require('../models/User');
const Conversation = require('../models/Conversation');
const { createNotification, formatTimeAgo } = require('../services/notificationService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { formatUserProfile } = require('../utils/userSerializer');
const { isValidObjectId } = require('../utils/validators');

const CONNECTION_STATUS_PRIORITY = {
  accepted: 3,
  pending: 2,
  rejected: 1,
};

function deduplicateFormattedConnections(list) {
  const byPartner = new Map();
  for (const item of list) {
    const partnerId = item?.partner ? String(item.partner.id || item.partner._id || '') : '';
    if (!partnerId) continue;
    const prev = byPartner.get(partnerId);
    if (
      !prev ||
      (CONNECTION_STATUS_PRIORITY[item.status] || 0) >
        (CONNECTION_STATUS_PRIORITY[prev.status] || 0)
    ) {
      byPartner.set(partnerId, item);
    }
  }
  return Array.from(byPartner.values());
}

function throwConflictForExisting(existing, callerId) {
  const direction = extractId(existing.sender) === String(callerId) ? 'sent' : 'received';
  const message =
    existing.status === 'accepted'
      ? 'Users are already connected'
      : direction === 'sent'
        ? 'Connection request already sent'
        : 'This user has already sent you a connection request';
  throw new ApiError(409, message, [
    {
      existingConnection: {
        id: String(existing._id),
        status: existing.status,
        direction,
      },
    },
  ]);
}

function formatConnectionRecord(connDoc, currentUserId) {
  const conn = typeof connDoc.toObject === 'function' ? connDoc.toObject() : { ...connDoc };
  const isSender = String(conn.sender?._id || conn.sender) === String(currentUserId);
  const partnerDoc = isSender ? conn.receiver : conn.sender;
  const partner = partnerDoc && partnerDoc._id ? formatUserProfile(partnerDoc, { includeEmail: false }) : null;

  return {
    id: String(conn._id),
    _id: conn._id,
    status: conn.status,
    requestType: conn.requestType,
    skillToLearn: conn.skillToLearn,
    skillToTeach: conn.skillToTeach,
    learningOption: conn.learningOption,
    message: conn.message,
    direction: isSender ? 'sent' : 'received',
    timeAgo: formatTimeAgo(conn.createdAt),
    createdAt: conn.createdAt,
    respondedAt: conn.respondedAt,
    partner,
  };
}

/**
 * POST /api/connections/request
 * Send a new connection / skill-exchange request to another user.
 */
const sendConnectionRequest = asyncHandler(async (req, res) => {
  const {
    receiverId,
    receiverUsername,
    requestType = 'Skill Exchange',
    skillToLearn = '',
    skillToTeach = '',
    learningOption = '1-on-1 Video Call',
    message = '',
  } = req.body;

  let receiver = null;
  if (receiverId) {
    if (!isValidObjectId(receiverId)) {
      throw new ApiError(400, 'Invalid receiver user ID');
    }
    receiver = await User.findById(receiverId);
  } else if (receiverUsername) {
    receiver = await User.findOne({
      username: String(receiverUsername).trim().toLowerCase(),
    });
  } else {
    throw new ApiError(400, 'receiverId or receiverUsername is required');
  }

  if (!receiver) {
    throw new ApiError(404, 'Recipient user not found');
  }

  if (String(receiver._id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot send a connection request to yourself');
  }

  const callerBlocked = (req.user.blockedUsers || []).some(
    (b) => String(b) === String(receiver._id)
  );
  const targetBlocked = (receiver.blockedUsers || []).some(
    (b) => String(b) === String(req.user._id)
  );
  if (callerBlocked || targetBlocked) {
    throw new ApiError(403, 'Connection request is not allowed because one of the users is blocked');
  }

  const pairKey = buildPairKey(req.user._id, receiver._id);
  const existing = await Connection.findOne({
    ...buildPairFilter(req.user._id, receiver._id),
    status: { $in: ['pending', 'accepted'] },
  });

  if (existing) {
    throwConflictForExisting(existing, req.user._id);
  }

  let connection;
  try {
    connection = await Connection.create({
      sender: req.user._id,
      receiver: receiver._id,
      pairKey,
      status: 'pending',
      requestType,
      skillToLearn: String(skillToLearn).trim(),
      skillToTeach: String(skillToTeach).trim(),
      learningOption: String(learningOption).trim() || '1-on-1 Video Call',
      message: String(message).trim(),
    });
  } catch (err) {
    if (err?.code === 11000) {
      const concurrentExisting = await Connection.findOne({
        ...buildPairFilter(req.user._id, receiver._id),
        status: { $in: ['pending', 'accepted'] },
      });
      if (concurrentExisting) {
        throwConflictForExisting(concurrentExisting, req.user._id);
      }
      throw new ApiError(409, 'Connection request already sent');
    }
    throw err;
  }

  await connection.populate([
    { path: 'sender' },
    { path: 'receiver' },
  ]);

  const senderLabel = req.user.name || req.user.username || 'Someone';
  await createNotification({
    user: receiver._id,
    actor: req.user._id,
    type: 'connection_request',
    reference: connection._id,
    referenceModel: 'Connection',
    title: 'New Skill Exchange Request',
    message: `${senderLabel} sent you a ${requestType.toLowerCase()} request${
      skillToLearn ? ` for ${skillToLearn}` : ''
    }.`,
    emoji: '🤝',
    route: '/connections',
  });

  return sendSuccess(res, 201, 'Connection request sent successfully', {
    connection: formatConnectionRecord(connection, req.user._id),
  });
});

/**
 * GET /api/connections/received
 * Fetch connection requests received by the authenticated user.
 */
const getReceivedRequests = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = { receiver: req.user._id };

  if (status && ['pending', 'accepted', 'rejected'].includes(status)) {
    filter.status = status;
  } else {
    filter.status = { $in: ['pending', 'rejected'] };
  }

  const requests = await Connection.find(filter)
    .sort({ createdAt: -1 })
    .populate('sender')
    .populate('receiver');

  const uniqueRequests = deduplicateFormattedConnections(
    requests.map((r) => formatConnectionRecord(r, req.user._id))
  );

  return sendSuccess(res, 200, 'Received connection requests fetched successfully', {
    requests: uniqueRequests,
    count: uniqueRequests.length,
  });
});

/**
 * GET /api/connections/sent
 * Fetch connection requests sent by the authenticated user.
 */
const getSentRequests = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = { sender: req.user._id };

  if (status && ['pending', 'accepted', 'rejected'].includes(status)) {
    filter.status = status;
  }

  const requests = await Connection.find(filter)
    .sort({ createdAt: -1 })
    .populate('sender')
    .populate('receiver');

  const uniqueRequests = deduplicateFormattedConnections(
    requests.map((r) => formatConnectionRecord(r, req.user._id))
  );

  return sendSuccess(res, 200, 'Sent connection requests fetched successfully', {
    requests: uniqueRequests,
    count: uniqueRequests.length,
  });
});

/**
 * GET /api/connections
 * Fetch all accepted connections for the authenticated user.
 */
const getAcceptedConnections = asyncHandler(async (req, res) => {
  const connections = await Connection.find({
    status: 'accepted',
    $or: [{ sender: req.user._id }, { receiver: req.user._id }],
  })
    .sort({ respondedAt: -1, updatedAt: -1 })
    .populate('sender')
    .populate('receiver');

  const uniqueConnections = deduplicateFormattedConnections(
    connections.map((c) => formatConnectionRecord(c, req.user._id))
  );

  return sendSuccess(res, 200, 'Accepted connections fetched successfully', {
    connections: uniqueConnections,
    count: uniqueConnections.length,
  });
});

/**
 * PATCH /api/connections/:id/accept
 * Accept a pending connection request (receiver only).
 */
const acceptConnectionRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid connection ID');
  }

  const connection = await Connection.findById(id)
    .populate('sender')
    .populate('receiver');

  if (!connection) {
    throw new ApiError(404, 'Connection request not found');
  }

  if (String(connection.receiver._id) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the recipient can accept this connection request');
  }

  if (connection.status !== 'pending') {
    throw new ApiError(400, `Cannot accept a connection that is already ${connection.status}`);
  }

  connection.status = 'accepted';
  connection.respondedAt = new Date();
  await connection.save();

  // Remove any legacy duplicate pending records for the same pair
  await Connection.deleteMany({
    _id: { $ne: connection._id },
    status: 'pending',
    ...buildPairFilter(connection.sender._id, connection.receiver._id),
  });

  // Ensure a private Conversation exists between the two newly connected users
  const participantKey = buildPairKey(connection.sender._id, connection.receiver._id);
  const skillTopic = [connection.skillToLearn, connection.skillToTeach]
    .filter(Boolean)
    .join(' ↔ ') || 'Skill Exchange';

  await Conversation.findOneAndUpdate(
    { participantKey },
    {
      $setOnInsert: {
        participants: [connection.sender._id, connection.receiver._id],
        participantKey,
        connection: connection._id,
        skillTopic,
      },
    },
    { upsert: true, new: true }
  );

  const acceptorLabel = req.user.name || req.user.username || 'Your peer';
  await createNotification({
    user: connection.sender._id,
    actor: req.user._id,
    type: 'connection_accepted',
    reference: connection._id,
    referenceModel: 'Connection',
    title: 'Connection Request Accepted',
    message: `${acceptorLabel} accepted your connection request! You can now chat and schedule sessions.`,
    emoji: '✅',
    route: '/connections',
  });

  return sendSuccess(res, 200, 'Connection request accepted', {
    connection: formatConnectionRecord(connection, req.user._id),
  });
});

/**
 * PATCH /api/connections/:id/reject
 * Reject a pending connection request (receiver only).
 */
const rejectConnectionRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid connection ID');
  }

  const connection = await Connection.findById(id)
    .populate('sender')
    .populate('receiver');

  if (!connection) {
    throw new ApiError(404, 'Connection request not found');
  }

  if (String(connection.receiver._id) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the recipient can reject this connection request');
  }

  if (connection.status !== 'pending') {
    throw new ApiError(400, `Cannot reject a connection that is already ${connection.status}`);
  }

  connection.status = 'rejected';
  connection.respondedAt = new Date();
  await connection.save();

  return sendSuccess(res, 200, 'Connection request rejected', {
    connection: formatConnectionRecord(connection, req.user._id),
  });
});

/**
 * DELETE /api/connections/:id/cancel
 * Cancel a pending connection request (sender only).
 */
const cancelSentRequest = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid connection ID');
  }

  const connection = await Connection.findById(id);
  if (!connection) {
    throw new ApiError(404, 'Connection request not found');
  }

  if (String(connection.sender) !== String(req.user._id)) {
    throw new ApiError(403, 'Only the sender can cancel this connection request');
  }

  if (connection.status !== 'pending') {
    throw new ApiError(400, 'Only pending requests can be cancelled');
  }

  await connection.deleteOne();

  return sendSuccess(res, 200, 'Connection request cancelled', { id });
});

/**
 * DELETE /api/connections/:id
 * Remove an existing accepted connection (or dismiss a rejected request).
 */
const removeConnection = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, 'Invalid connection ID');
  }

  const connection = await Connection.findById(id);
  if (!connection) {
    throw new ApiError(404, 'Connection not found');
  }

  const isParticipant =
    String(connection.sender) === String(req.user._id) ||
    String(connection.receiver) === String(req.user._id);

  if (!isParticipant) {
    throw new ApiError(403, 'You are not authorized to remove this connection');
  }

  if (connection.status === 'pending' && String(connection.sender) !== String(req.user._id)) {
    throw new ApiError(403, 'Use reject endpoint to decline an incoming pending request');
  }

  await connection.deleteOne();

  return sendSuccess(res, 200, 'Connection removed successfully', { id });
});

module.exports = {
  sendConnectionRequest,
  getReceivedRequests,
  getSentRequests,
  getAcceptedConnections,
  acceptConnectionRequest,
  rejectConnectionRequest,
  cancelSentRequest,
  removeConnection,
};
