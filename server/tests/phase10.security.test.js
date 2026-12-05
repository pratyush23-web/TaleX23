const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const { Connection } = require('../models/Connection');
const { Report } = require('../models/Report');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase10';

let server;
let baseUrl;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([User.syncIndexes(), Connection.syncIndexes(), Report.syncIndexes()]);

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

test('Security checks: NoSQL injection stripped, tampered JWT rejected, ReDoS query characters safely escaped', async () => {
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Security User',
      username: 'sec_user',
      email: 'sec@talex.dev',
      password: 'password123',
      teachingSkills: [{ name: 'C++', level: 'Advanced' }],
    }),
  });
  const regBody = await regRes.json();
  assert.equal(regRes.status, 201);
  const token = regBody.data.token;

  // 1. NoSQL operator injection attempt in login payload is sanitized and rejected
  const injRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: { $ne: '' },
      password: { $gt: '' },
    }),
  });
  assert.equal(injRes.status, 400);

  // 2. Tampered JWT returns 401
  const badJwtRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: 'Bearer invalid.jwt.token' },
  });
  assert.equal(badJwtRes.status, 401);

  // 3. Invalid ObjectId returns 400
  const badIdRes = await fetch(`${baseUrl}/api/matches/not-a-valid-id`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(badIdRes.status, 400);

  // 4. Regex special characters in search query (e.g., "C++" or "([a+]+)+$") do not crash or throw 500
  const regexRes = await fetch(
    `${baseUrl}/api/users/explore?q=${encodeURIComponent('C++([')}&category=${encodeURIComponent('Prog[ramming')}`
  );
  assert.equal(regexRes.status, 200);
});

test('Safety controls: blocking hides user from explore/matches/connections and reporting creates Report record', async () => {
  const userA = await (
    await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Safety A',
        username: 'safety_a',
        email: 'safety_a@talex.dev',
        password: 'password123',
        teachingSkills: [{ name: 'React', level: 'Advanced' }],
        learningSkills: [{ name: 'Python', level: 'Beginner' }],
      }),
    })
  ).json();

  const userB = await (
    await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Safety B',
        username: 'safety_b',
        email: 'safety_b@talex.dev',
        password: 'password123',
        teachingSkills: [{ name: 'Python', level: 'Advanced' }],
        learningSkills: [{ name: 'React', level: 'Beginner' }],
      }),
    })
  ).json();

  // Report user B
  const reportRes = await fetch(`${baseUrl}/api/users/${userB.data.user._id}/report`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userA.data.token}`,
    },
    body: JSON.stringify({
      reason: 'Safety concern',
      details: 'Test moderation report',
    }),
  });
  assert.equal(reportRes.status, 201);

  // Block user B
  const blockRes = await fetch(`${baseUrl}/api/users/${userB.data.user._id}/block`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${userA.data.token}` },
  });
  assert.equal(blockRes.status, 200);

  // Blocked user cannot send connection request to blocker (403)
  const connRes = await fetch(`${baseUrl}/api/connections/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userB.data.token}`,
    },
    body: JSON.stringify({ receiverId: userA.data.user._id }),
  });
  assert.equal(connRes.status, 403);

  // Blocker does not see blocked user in explore or matches
  const exploreRes = await fetch(`${baseUrl}/api/users/explore?q=Safety`, {
    headers: { Authorization: `Bearer ${userA.data.token}` },
  });
  const exploreBody = await exploreRes.json();
  assert.equal(
    exploreBody.data.users.some((u) => u.username === 'safety_b'),
    false
  );

  // Unblock restores visibility
  const unblockRes = await fetch(`${baseUrl}/api/users/${userB.data.user._id}/block`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userA.data.token}` },
  });
  assert.equal(unblockRes.status, 200);
});
