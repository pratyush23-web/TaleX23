const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const BlacklistedToken = require('../models/BlacklistedToken');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase3';

let server;
let baseUrl;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([User.syncIndexes(), BlacklistedToken.syncIndexes()]);

  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  server.close();
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

test('Register, duplicate email check, login, /me, and logout token blacklisting', async () => {
  // 1. Validation failure on invalid email & short password
  const badRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: '123' }),
  });
  assert.equal(badRes.status, 400);

  // 2. Successful registration
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Maya Lin',
      username: 'maya_lin',
      email: 'maya@berkeley.edu',
      password: 'password123',
      institution: 'UC Berkeley',
    }),
  });
  const regBody = await regRes.json();
  assert.equal(regRes.status, 201);
  assert.equal(regBody.success, true);
  assert.ok(regBody.data.token);
  assert.equal(regBody.data.user.email, 'maya@berkeley.edu');
  assert.equal(regBody.data.user.passwordHash, undefined);

  // 3. Duplicate email returns 409
  const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'maya@berkeley.edu',
      password: 'password123',
    }),
  });
  assert.equal(dupRes.status, 409);

  // 4. Wrong password returns 401
  const wrongPwRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'maya@berkeley.edu',
      password: 'wrongpassword',
    }),
  });
  assert.equal(wrongPwRes.status, 401);

  // 5. Successful login
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'maya@berkeley.edu',
      password: 'password123',
    }),
  });
  const loginBody = await loginRes.json();
  assert.equal(loginRes.status, 200);
  const token = loginBody.data.token;
  assert.ok(token);
  assert.equal(loginBody.data.user.passwordHash, undefined);

  // 6. Unauthorized /me fails with 401
  const unauthMe = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(unauthMe.status, 401);

  // 7. Authorized /me returns profile
  const meRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const meBody = await meRes.json();
  assert.equal(meRes.status, 200);
  assert.equal(meBody.data.user.username, 'maya_lin');
  assert.equal(meBody.data.user.passwordHash, undefined);

  // 8. Logout invalidates token
  const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(logoutRes.status, 200);

  const afterLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(afterLogoutMe.status, 401);

  // 9. Immediate re-login within the same second issues a fresh valid token
  const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'maya@berkeley.edu',
      password: 'password123',
    }),
  });
  const reloginBody = await reloginRes.json();
  assert.equal(reloginRes.status, 200);
  assert.notEqual(reloginBody.data.token, token);

  const reloginMeRes = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${reloginBody.data.token}` },
  });
  assert.equal(reloginMeRes.status, 200);
});
