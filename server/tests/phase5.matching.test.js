const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const { Connection } = require('../models/Connection');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase5';

let server;
let baseUrl;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([User.syncIndexes(), Connection.syncIndexes()]);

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
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  return body.data;
}

test('Matching engine ranks mutual high-compatibility matches first, allows far-away online matches, and excludes connected users', async () => {
  const me = await registerUser({
    name: 'Maya Lin',
    username: 'maya_m5',
    email: 'maya_m5@talex.dev',
    password: 'password123',
    location: { city: 'San Francisco', country: 'USA' },
    teachingSkills: [{ name: 'React Development', level: 'Advanced', category: 'Programming' }],
    learningSkills: [{ name: 'Python Programming', level: 'Beginner', category: 'Programming' }],
    availability: { days: ['Sat', 'Sun'], timeSlots: ['Evening'] },
    interests: ['AI', 'Open Source'],
  });

  // Strong mutual match far away (Mumbai vs San Francisco)
  const mutualRemote = await registerUser({
    name: 'Priya Sharma',
    username: 'priya_m5',
    email: 'priya_m5@talex.dev',
    password: 'password123',
    location: { city: 'Mumbai', country: 'India' },
    teachingSkills: [{ name: 'Python Programming', level: 'Advanced', category: 'Programming' }],
    learningSkills: [{ name: 'React Development', level: 'Beginner', category: 'Programming' }],
    availability: { days: ['Sat', 'Sun'], timeSlots: ['Evening'] },
    interests: ['AI', 'Music'],
  });

  // One-way match in same city
  await registerUser({
    name: 'Local OneWay',
    username: 'local_m5',
    email: 'local_m5@talex.dev',
    password: 'password123',
    location: { city: 'San Francisco', country: 'USA' },
    teachingSkills: [{ name: 'Python Programming', level: 'Intermediate', category: 'Programming' }],
    learningSkills: [{ name: 'Cooking', level: 'Beginner', category: 'Cooking' }],
    availability: { days: ['Mon'], timeSlots: ['Morning'] },
  });

  // Already connected user should be excluded from recommendations
  const alreadyConnected = await registerUser({
    name: 'Connected Peer',
    username: 'conn_m5',
    email: 'conn_m5@talex.dev',
    password: 'password123',
    teachingSkills: [{ name: 'Python Programming', level: 'Advanced', category: 'Programming' }],
    learningSkills: [{ name: 'React Development', level: 'Beginner', category: 'Programming' }],
  });

  await Connection.create({
    sender: me.user._id,
    receiver: alreadyConnected.user._id,
    status: 'accepted',
  });

  const res = await fetch(`${baseUrl}/api/matches`, {
    headers: { Authorization: `Bearer ${me.token}` },
  });
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.data.matches.length, 2);

  const top = body.data.matches[0];
  assert.equal(top.user.username, 'priya_m5');
  assert.equal(top.isMutualMatch, true);
  assert.ok(top.compatibilityScore >= 80, `Expected high remote online score, got ${top.compatibilityScore}`);
  assert.ok(top.explanation.includes('Mutual skill swap'));

  // Direct match endpoint works too
  const singleRes = await fetch(`${baseUrl}/api/matches/${mutualRemote.user._id}`, {
    headers: { Authorization: `Bearer ${me.token}` },
  });
  const singleBody = await singleRes.json();
  assert.equal(singleRes.status, 200);
  assert.equal(singleBody.data.compatibilityScore, top.compatibilityScore);
});
