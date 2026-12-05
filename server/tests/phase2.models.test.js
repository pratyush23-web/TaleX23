const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';

const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const Skill = require('../models/Skill');
const { Connection } = require('../models/Connection');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { Session } = require('../models/Session');
const Review = require('../models/Review');
const { Notification } = require('../models/Notification');
const { seedStandardSkills } = require('../utils/seedSkills');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase2';

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Skill.syncIndexes(),
    Connection.syncIndexes(),
    Conversation.syncIndexes(),
    Message.syncIndexes(),
    Session.syncIndexes(),
    Review.syncIndexes(),
    Notification.syncIndexes(),
  ]);
});

test.after(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

test('User schema hides passwordHash in JSON and enforces unique email', async () => {
  const userA = await User.create({
    name: 'Aarav Mehta',
    email: 'aarav@talex.dev',
    username: 'aarav_m',
    passwordHash: 'hashed_pw_123',
    teachingSkills: [{ name: 'Python', level: 'Advanced' }],
    learningSkills: [{ name: 'React', level: 'Beginner' }],
  });

  const serialized = userA.toJSON();
  assert.equal(serialized.passwordHash, undefined);
  assert.equal(serialized.initials, 'AM');

  await assert.rejects(
    () =>
      User.create({
        name: 'Duplicate',
        email: 'aarav@talex.dev',
        passwordHash: 'hashed_pw_456',
      }),
    (err) => err.code === 11000
  );
});

test('Connection prevents self-connection and duplicate pending/accepted requests', async () => {
  const user1 = await User.create({
    name: 'User One',
    email: 'u1@talex.dev',
    passwordHash: 'hash1',
  });
  const user2 = await User.create({
    name: 'User Two',
    email: 'u2@talex.dev',
    passwordHash: 'hash2',
  });

  await assert.rejects(
    () =>
      Connection.create({
        sender: user1._id,
        receiver: user1._id,
      }),
    /cannot send a connection request to yourself/i
  );

  await Connection.create({
    sender: user1._id,
    receiver: user2._id,
    status: 'pending',
  });

  // Reverse direction duplicate should also fail while pending
  await assert.rejects(
    () =>
      Connection.create({
        sender: user2._id,
        receiver: user1._id,
        status: 'pending',
      }),
    (err) => err.code === 11000
  );
});

test('Skill seeding, Session, Review uniqueness, and Notification models work', async () => {
  await seedStandardSkills();
  const skillsCount = await Skill.countDocuments();
  assert.ok(skillsCount >= 15);

  const teacher = await User.create({
    name: 'Teacher',
    email: 'teacher@talex.dev',
    passwordHash: 'hash_t',
  });
  const learner = await User.create({
    name: 'Learner',
    email: 'learner@talex.dev',
    passwordHash: 'hash_l',
  });

  const session = await Session.create({
    teacher: teacher._id,
    learner: learner._id,
    createdBy: learner._id,
    skill: 'React Development',
    date: '2026-12-10',
    time: '18:00',
    duration: 60,
    meetingLink: 'https://meet.google.com/abc-defg-hij',
    status: 'completed',
  });

  assert.equal(session.title, 'React Development Session');

  await Review.create({
    session: session._id,
    reviewer: learner._id,
    receiver: teacher._id,
    rating: 5,
    comment: 'Great explanation of React hooks!',
    skill: 'React Development',
  });

  // Duplicate review for same session & reviewer fails
  await assert.rejects(
    () =>
      Review.create({
        session: session._id,
        reviewer: learner._id,
        receiver: teacher._id,
        rating: 4,
        skill: 'React Development',
      }),
    (err) => err.code === 11000
  );

  const notif = await Notification.create({
    user: teacher._id,
    actor: learner._id,
    type: 'review_received',
    reference: session._id,
    referenceModel: 'Session',
    title: 'New Review Received',
    message: 'Learner left a 5-star review.',
  });
  assert.equal(notif.read, false);
});
