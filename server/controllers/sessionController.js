const { Session } = require('../models/Session');
const { User } = require('../models/User');
const { Connection, buildPairKey } = require('../models/Connection');
const { createNotification } = require('../services/notificationService');
const { skillsMatch } = require('../services/matchingService');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/apiResponse');
const { formatUserProfile } = require('../utils/userSerializer');
const { isValidHttpUrl, isValidObjectId } = require('../utils/validators');

function parseDurationMinutes(rawDuration) {
  if (typeof rawDuration === 'number' && !Number.isNaN(rawDuration)) {
    return rawDuration;
  }
  if (typeof rawDuration === 'string') {
    const normalized = rawDuration.trim().toLowerCase();
    if (normalized === '30 minutes' || normalized === '30 min') return 30;
    if (normalized === '1 hour' || normalized === '60 minutes') return 60;
    if (normalized === '2 hours' || normalized === '120 minutes') return 120;
    const parsed = Number(normalized.replace(/[^0-9.]/g, ''));
    if (!Number.isNaN(parsed) && parsed > 0) {
      return normalized.includes('hour') ? Math.round(parsed * 60) : Math.round(parsed);
    }
  }
  return 60;
}

function formatSessionDoc(sessionDoc, currentUserId) {
  const sess = typeof sessionDoc.toObject === 'function' ? sessionDoc.toObject() : { ...sessionDoc };
  const isTeacher = String(sess.teacher?._id || sess.teacher) === String(currentUserId);
  const partnerDoc = isTeacher ? sess.learner : sess.teacher;
  const partner =
    partnerDoc && partnerDoc._id
      ? formatUserProfile(partnerDoc, { includeEmail: false })
      : null;

  const confirmedIds = (sess.confirmedBy || []).map((id) => String(id));
  const partnerId = partner?.id || String(isTeacher ? sess.learner?._id || sess.learner : sess.teacher?._id || sess.teacher);

  return {
    ...sess,
    id: String(sess._id),
    role: isTeacher ? 'Teaching' : 'Learning',
    partner,
    isConfirmedByMe: confirmedIds.includes(String(currentUserId)),
    isConfirmedByPartner: confirmedIds.includes(partnerId),
    durationLabel:
      sess.duration === 30
        ? '30 minutes'
        : sess.duration === 60
          ? '1 hour'
          : sess.duration === 120
            ? '2 hours'
            : `${sess.duration} minutes`,
  };
}

/**
 * Validate that the selected skill belongs to the participants' learning exchange.
 */
function isSkillRelevantToExchange(skillName, teacher, learner, connection) {
  const target = { name: skillName };
  const relevantPool = [
    ...(teacher.teachingSkills || []),
    ...(learner.learningSkills || []),
    ...(connection.skillToLearn ? [{ name: connection.skillToLearn }] : []),
    ...(connection.skillToTeach ? [{ name: connection.skillToTeach }] : []),
  ];

  if (relevantPool.length === 0) {
    return true;
  }

  return relevantPool.some((entry) => skillsMatch(target, entry));
}

/**
 * POST /api/sessions
 * Schedule a learning session between two connected users.
 */
const scheduleSession = asyncHandler(async (req, res) => {
  const {
    teacherId,
    learnerId,
    partnerId,
    role = 'learning',
    skill,
    skillEmoji = '✨',
    title,
    date,
    time,
    duration = 60,
    meetingLink = '',
    format = 'Video Call',
    note = '',
    requireConfirmation = false,
  } = req.body;

  let resolvedTeacherId = teacherId;
  let resolvedLearnerId = learnerId;

  if (!resolvedTeacherId && !resolvedLearnerId && partnerId) {
    if (String(role).toLowerCase() === 'teaching') {
      resolvedTeacherId = req.user._id;
      resolvedLearnerId = partnerId;
    } else {
      resolvedTeacherId = partnerId;
      resolvedLearnerId = req.user._id;
    }
  }

  if (!isValidObjectId(resolvedTeacherId) || !isValidObjectId(resolvedLearnerId)) {
    throw new ApiError(400, 'Valid teacherId and learnerId are required');
  }

  if (String(resolvedTeacherId) === String(resolvedLearnerId)) {
    throw new ApiError(400, 'Teacher and learner must be different users');
  }

  const callerIsParticipant =
    String(req.user._id) === String(resolvedTeacherId) ||
    String(req.user._id) === String(resolvedLearnerId);

  if (!callerIsParticipant) {
    throw new ApiError(403, 'You can only schedule sessions that you participate in');
  }

  const [teacher, learner] = await Promise.all([
    User.findById(resolvedTeacherId),
    User.findById(resolvedLearnerId),
  ]);

  if (!teacher || !learner) {
    throw new ApiError(404, 'Teacher or learner user not found');
  }

  const connection = await Connection.findOne({
    pairKey: buildPairKey(teacher._id, learner._id),
    status: 'accepted',
  });

  if (!connection) {
    throw new ApiError(
      403,
      'You can only schedule learning sessions with accepted connections'
    );
  }

  if (!skill || !String(skill).trim()) {
    throw new ApiError(400, 'Skill is required');
  }

  const cleanedSkill = String(skill).trim();
  if (!isSkillRelevantToExchange(cleanedSkill, teacher, learner, connection)) {
    throw new ApiError(
      400,
      `Selected skill "${cleanedSkill}" does not match the skills in this learning exchange`
    );
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date).trim())) {
    throw new ApiError(400, 'Date must be in YYYY-MM-DD format');
  }

  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time).trim())) {
    throw new ApiError(400, 'Time must be in HH:MM (24-hour) format');
  }

  const scheduledAt = new Date(`${String(date).trim()}T${String(time).trim()}:00`);
  if (Number.isNaN(scheduledAt.getTime())) {
    throw new ApiError(400, 'Invalid date or time combination');
  }

  const todayIso = new Date().toISOString().split('T')[0];
  if (String(date).trim() < todayIso) {
    throw new ApiError(400, 'Session date cannot be in the past');
  }

  if (meetingLink && !isValidHttpUrl(meetingLink)) {
    throw new ApiError(400, 'Meeting link must be a valid http:// or https:// URL');
  }

  const durationMinutes = parseDurationMinutes(duration);
  if (durationMinutes < 15 || durationMinutes > 360) {
    throw new ApiError(400, 'Duration must be between 15 and 360 minutes');
  }

  const session = await Session.create({
    teacher: teacher._id,
    learner: learner._id,
    createdBy: req.user._id,
    skill: cleanedSkill,
    skillEmoji,
    title: title ? String(title).trim() : `${cleanedSkill} Session`,
    date: String(date).trim(),
    time: String(time).trim(),
    scheduledAt,
    duration: durationMinutes,
    meetingLink: meetingLink ? String(meetingLink).trim() : '',
    format: String(format || 'Video Call').trim(),
    note: String(note || '').trim(),
    status: requireConfirmation ? 'pending' : 'scheduled',
    confirmedBy: [req.user._id],
  });

  await session.populate(['teacher', 'learner']);

  const otherUserId =
    String(teacher._id) === String(req.user._id) ? learner._id : teacher._id;
  const actorName = req.user.name || req.user.username || 'Your partner';

  await createNotification({
    user: otherUserId,
    actor: req.user._id,
    type: 'session_scheduled',
    reference: session._id,
    referenceModel: 'Session',
    title: 'New Learning Session Scheduled',
    message: `${actorName} scheduled a ${cleanedSkill} session on ${session.date} at ${session.time}.`,
    emoji: '📅',
    route: '/sessions',
  });

  return sendSuccess(res, 201, 'Learning session scheduled successfully', {
    session: formatSessionDoc(session, req.user._id),
  });
});

/**
 * GET /api/sessions
 * Fetch sessions for the authenticated user (optional ?status=).
 */
const getSessions = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const filter = {
    $or: [{ teacher: req.user._id }, { learner: req.user._id }],
  };

  if (status && ['pending', 'scheduled', 'completed', 'cancelled'].includes(status)) {
    filter.status = status;
  }

  const sessions = await Session.find(filter)
    .sort({ scheduledAt: 1 })
    .populate('teacher')
    .populate('learner');

  return sendSuccess(res, 200, 'Sessions fetched successfully', {
    sessions: sessions.map((s) => formatSessionDoc(s, req.user._id)),
    count: sessions.length,
  });
});

/**
 * GET /api/sessions/upcoming
 */
const getUpcomingSessions = asyncHandler(async (req, res) => {
  const sessions = await Session.find({
    status: 'scheduled',
    $or: [{ teacher: req.user._id }, { learner: req.user._id }],
  })
    .sort({ scheduledAt: 1 })
    .populate('teacher')
    .populate('learner');

  return sendSuccess(res, 200, 'Upcoming sessions fetched successfully', {
    sessions: sessions.map((s) => formatSessionDoc(s, req.user._id)),
    count: sessions.length,
  });
});

/**
 * GET /api/sessions/past
 */
const getPastSessions = asyncHandler(async (req, res) => {
  const sessions = await Session.find({
    status: { $in: ['completed', 'cancelled'] },
    $or: [{ teacher: req.user._id }, { learner: req.user._id }],
  })
    .sort({ scheduledAt: -1 })
    .populate('teacher')
    .populate('learner');

  return sendSuccess(res, 200, 'Past sessions fetched successfully', {
    sessions: sessions.map((s) => formatSessionDoc(s, req.user._id)),
    count: sessions.length,
  });
});

async function loadAuthorizedSession(sessionId, userId) {
  if (!isValidObjectId(sessionId)) {
    throw new ApiError(400, 'Invalid session ID');
  }
  const session = await Session.findById(sessionId)
    .populate('teacher')
    .populate('learner');

  if (!session) {
    throw new ApiError(404, 'Session not found');
  }

  const isParticipant =
    String(session.teacher._id) === String(userId) ||
    String(session.learner._id) === String(userId);

  if (!isParticipant) {
    throw new ApiError(403, 'You are not authorized to access or modify this session');
  }

  return session;
}

/**
 * PATCH /api/sessions/:id
 * Update/reschedule session date, time, duration, meetingLink, or note.
 */
const updateSession = asyncHandler(async (req, res) => {
  const session = await loadAuthorizedSession(req.params.id, req.user._id);

  if (!['pending', 'scheduled'].includes(session.status)) {
    throw new ApiError(400, `Cannot update a session that is already ${session.status}`);
  }

  const { date, time, duration, meetingLink, note, title, format } = req.body;

  if (date !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date).trim())) {
      throw new ApiError(400, 'Date must be in YYYY-MM-DD format');
    }
    const todayIso = new Date().toISOString().split('T')[0];
    if (String(date).trim() < todayIso) {
      throw new ApiError(400, 'Rescheduled date cannot be in the past');
    }
    session.date = String(date).trim();
  }

  if (time !== undefined) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(time).trim())) {
      throw new ApiError(400, 'Time must be in HH:MM (24-hour) format');
    }
    session.time = String(time).trim();
  }

  if (duration !== undefined) {
    const mins = parseDurationMinutes(duration);
    if (mins < 15 || mins > 360) {
      throw new ApiError(400, 'Duration must be between 15 and 360 minutes');
    }
    session.duration = mins;
  }

  if (meetingLink !== undefined) {
    if (meetingLink !== '' && !isValidHttpUrl(meetingLink)) {
      throw new ApiError(400, 'Meeting link must be a valid http:// or https:// URL');
    }
    session.meetingLink = String(meetingLink).trim();
  }

  if (note !== undefined) session.note = String(note).trim();
  if (title !== undefined && String(title).trim()) session.title = String(title).trim();
  if (format !== undefined && String(format).trim()) session.format = String(format).trim();

  await session.save();

  const otherUserId =
    String(session.teacher._id) === String(req.user._id)
      ? session.learner._id
      : session.teacher._id;
  const actorName = req.user.name || req.user.username || 'Your partner';

  await createNotification({
    user: otherUserId,
    actor: req.user._id,
    type: 'session_updated',
    reference: session._id,
    referenceModel: 'Session',
    title: 'Learning Session Updated',
    message: `${actorName} updated the ${session.skill} session (${session.date} at ${session.time}).`,
    emoji: '🕒',
    route: '/sessions',
  });

  return sendSuccess(res, 200, 'Session updated successfully', {
    session: formatSessionDoc(session, req.user._id),
  });
});

/**
 * PATCH /api/sessions/:id/confirm
 * Confirm/accept a pending (or unconfirmed) learning session.
 */
const confirmSession = asyncHandler(async (req, res) => {
  const session = await loadAuthorizedSession(req.params.id, req.user._id);

  if (!['pending', 'scheduled'].includes(session.status)) {
    throw new ApiError(400, `Cannot confirm a session that is already ${session.status}`);
  }

  session.status = 'scheduled';
  if (!session.confirmedBy.some((id) => String(id) === String(req.user._id))) {
    session.confirmedBy.push(req.user._id);
  }
  await session.save();

  const otherUserId =
    String(session.teacher._id) === String(req.user._id)
      ? session.learner._id
      : session.teacher._id;
  const actorName = req.user.name || req.user.username || 'Your partner';

  await createNotification({
    user: otherUserId,
    actor: req.user._id,
    type: 'session_updated',
    reference: session._id,
    referenceModel: 'Session',
    title: 'Learning Session Confirmed',
    message: `${actorName} confirmed the ${session.skill} session on ${session.date} at ${session.time}.`,
    emoji: '✅',
    route: '/sessions',
  });

  return sendSuccess(res, 200, 'Session confirmed successfully', {
    session: formatSessionDoc(session, req.user._id),
  });
});

/**
 * PATCH /api/sessions/:id/complete
 * Mark a scheduled session as completed.
 */
const completeSession = asyncHandler(async (req, res) => {
  const session = await loadAuthorizedSession(req.params.id, req.user._id);

  if (!['pending', 'scheduled'].includes(session.status)) {
    throw new ApiError(400, `Cannot complete a session that is already ${session.status}`);
  }

  session.status = 'completed';
  session.completedAt = new Date();
  await session.save();

  // Increment sessionsTaught counter on matching teaching skill if present
  const teacherDoc = await User.findById(session.teacher._id);
  if (teacherDoc) {
    const matchedTeach = teacherDoc.teachingSkills.find((s) =>
      skillsMatch(s, { name: session.skill })
    );
    if (matchedTeach) {
      matchedTeach.sessionsTaught = (matchedTeach.sessionsTaught || 0) + 1;
      await teacherDoc.save();
    }
  }

  const otherUserId =
    String(session.teacher._id) === String(req.user._id)
      ? session.learner._id
      : session.teacher._id;
  const actorName = req.user.name || req.user.username || 'Your partner';

  await createNotification({
    user: otherUserId,
    actor: req.user._id,
    type: 'session_completed',
    reference: session._id,
    referenceModel: 'Session',
    title: 'Session Completed',
    message: `${actorName} marked your ${session.skill} session as completed. You can now leave a review!`,
    emoji: '✅',
    route: '/sessions',
  });

  return sendSuccess(res, 200, 'Session marked as completed', {
    session: formatSessionDoc(session, req.user._id),
  });
});

/**
 * PATCH /api/sessions/:id/cancel
 * Cancel a scheduled session.
 */
const cancelSession = asyncHandler(async (req, res) => {
  const session = await loadAuthorizedSession(req.params.id, req.user._id);

  if (!['pending', 'scheduled'].includes(session.status)) {
    throw new ApiError(400, `Cannot cancel a session that is already ${session.status}`);
  }

  session.status = 'cancelled';
  session.cancelledAt = new Date();
  await session.save();

  const otherUserId =
    String(session.teacher._id) === String(req.user._id)
      ? session.learner._id
      : session.teacher._id;
  const actorName = req.user.name || req.user.username || 'Your partner';

  await createNotification({
    user: otherUserId,
    actor: req.user._id,
    type: 'session_cancelled',
    reference: session._id,
    referenceModel: 'Session',
    title: 'Learning Session Cancelled',
    message: `${actorName} cancelled the ${session.skill} session scheduled for ${session.date}.`,
    emoji: '❌',
    route: '/sessions',
  });

  return sendSuccess(res, 200, 'Session cancelled successfully', {
    session: formatSessionDoc(session, req.user._id),
  });
});

module.exports = {
  scheduleSession,
  getSessions,
  getUpcomingSessions,
  getPastSessions,
  updateSession,
  confirmSession,
  completeSession,
  cancelSession,
};
