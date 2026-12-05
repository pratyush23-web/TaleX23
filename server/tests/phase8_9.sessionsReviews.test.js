const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const { Connection } = require('../models/Connection');
const { Session } = require('../models/Session');
const Review = require('../models/Review');
const { Notification } = require('../models/Notification');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase8_9';

let server;
let baseUrl;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Connection.syncIndexes(),
    Session.syncIndexes(),
    Review.syncIndexes(),
    Notification.syncIndexes(),
  ]);

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  server.close();
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

async function registerUser(payload) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'password123', ...payload }),
  });
  return (await res.json()).data;
}

function futureDateIso(daysAhead = 5) {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().split('T')[0];
}

test('Session scheduling, skill relevance, rescheduling, completion, cancellation, and session-scoped reviews', async () => {
  const teacher = await registerUser({
    name: 'Siddharth Rao',
    username: 'sid_p8',
    email: 'sid_p8@talex.dev',
    teachingSkills: [{ name: 'Cloud & Docker Basics', level: 'Advanced' }],
    learningSkills: [{ name: 'React Development', level: 'Beginner' }],
  });
  const learner = await registerUser({
    name: 'Maya Lin',
    username: 'maya_p8',
    email: 'maya_p8@talex.dev',
    teachingSkills: [{ name: 'React Development', level: 'Advanced' }],
    learningSkills: [{ name: 'Cloud & Docker Basics', level: 'Beginner' }],
  });
  const outsider = await registerUser({
    name: 'Outsider',
    username: 'out_p8',
    email: 'out_p8@talex.dev',
  });

  // 1. Scheduling without accepted connection fails (403)
  const unconnRes = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({
      teacherId: teacher.user._id,
      learnerId: learner.user._id,
      skill: 'Cloud & Docker Basics',
      date: futureDateIso(3),
      time: '18:00',
    }),
  });
  assert.equal(unconnRes.status, 403);

  // 2. Establish accepted connection
  await Connection.create({
    sender: learner.user._id,
    receiver: teacher.user._id,
    status: 'accepted',
    skillToLearn: 'Cloud & Docker Basics',
    skillToTeach: 'React Development',
  });

  // 3. Irrelevant skill rejected (400)
  const badSkillRes = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({
      teacherId: teacher.user._id,
      learnerId: learner.user._id,
      skill: 'Underwater Basket Weaving',
      date: futureDateIso(3),
      time: '18:00',
    }),
  });
  assert.equal(badSkillRes.status, 400);

  // 4. Schedule valid session with Google Meet link
  const schedRes = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({
      teacherId: teacher.user._id,
      learnerId: learner.user._id,
      skill: 'Cloud & Docker Basics',
      date: futureDateIso(3),
      time: '18:00',
      duration: '1 hour',
      meetingLink: 'https://meet.google.com/talex-demo-room',
      note: 'Containerizing Vite + React app',
    }),
  });
  const schedBody = await schedRes.json();
  assert.equal(schedRes.status, 201);
  const sessionId = schedBody.data.session.id;
  assert.equal(schedBody.data.session.duration, 60);

  // 5. Reschedule session
  const reschedRes = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${teacher.token}`,
    },
    body: JSON.stringify({
      date: futureDateIso(4),
      time: '19:30',
      duration: 90,
    }),
  });
  assert.equal(reschedRes.status, 200);

  // 6. Review before completion rejected (400)
  const earlyReviewRes = await fetch(`${baseUrl}/api/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({ sessionId, rating: 5, comment: 'Too early' }),
  });
  assert.equal(earlyReviewRes.status, 400);

  // 7. Complete session
  const completeRes = await fetch(`${baseUrl}/api/sessions/${sessionId}/complete`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${teacher.token}` },
  });
  assert.equal(completeRes.status, 200);

  // 8. Outsider cannot review (403) & invalid rating rejected (400)
  const outsiderReviewRes = await fetch(`${baseUrl}/api/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${outsider.token}`,
    },
    body: JSON.stringify({ sessionId, rating: 5 }),
  });
  assert.equal(outsiderReviewRes.status, 403);

  const badRatingRes = await fetch(`${baseUrl}/api/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({ sessionId, rating: 6 }),
  });
  assert.equal(badRatingRes.status, 400);

  // 9. Valid review updates teacher rating
  const reviewRes = await fetch(`${baseUrl}/api/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({
      sessionId,
      rating: 5,
      comment: 'Clear Docker multi-stage build walkthrough!',
    }),
  });
  const reviewBody = await reviewRes.json();
  assert.equal(reviewRes.status, 201);
  assert.equal(reviewBody.data.receiverRating.average, 5);
  assert.equal(reviewBody.data.receiverRating.count, 1);

  // 10. Duplicate review fails (409)
  const dupReviewRes = await fetch(`${baseUrl}/api/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({ sessionId, rating: 4 }),
  });
  assert.equal(dupReviewRes.status, 409);

  // 11. Fetch teacher reviews
  const userReviewsRes = await fetch(
    `${baseUrl}/api/reviews/user/${teacher.user._id}`
  );
  const userReviewsBody = await userReviewsRes.json();
  assert.equal(userReviewsRes.status, 200);
  assert.equal(userReviewsBody.data.reviews.length, 1);
  assert.equal(userReviewsBody.data.rating.average, 5);

  // 12. Schedule second session & cancel it
  const sched2Res = await fetch(`${baseUrl}/api/sessions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${learner.token}`,
    },
    body: JSON.stringify({
      partnerId: teacher.user._id,
      role: 'learning',
      skill: 'Cloud & Docker Basics',
      date: futureDateIso(7),
      time: '17:00',
    }),
  });
  const sched2Id = (await sched2Res.json()).data.session.id;

  const cancelRes = await fetch(`${baseUrl}/api/sessions/${sched2Id}/cancel`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${learner.token}` },
  });
  assert.equal(cancelRes.status, 200);

  const pastRes = await fetch(`${baseUrl}/api/sessions/past`, {
    headers: { Authorization: `Bearer ${learner.token}` },
  });
  const pastBody = await pastRes.json();
  assert.equal(pastBody.data.sessions.length, 2);
});
