const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const { Connection } = require('../models/Connection');
const Conversation = require('../models/Conversation');
const { Notification } = require('../models/Notification');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase6';

let server;
let baseUrl;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Connection.syncIndexes(),
    Conversation.syncIndexes(),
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

async function registerUser(name, email, username) {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, username, password: 'password123' }),
  });
  return (await res.json()).data;
}

test('Connection request lifecycle, authorization checks, duplicate guards, and notifications', async () => {
  const alice = await registerUser('Alice', 'alice_p6@talex.dev', 'alice_p6');
  const bob = await registerUser('Bob', 'bob_p6@talex.dev', 'bob_p6');
  const carol = await registerUser('Carol', 'carol_p6@talex.dev', 'carol_p6');

  // Self-connection fails
  const selfRes = await fetch(`${baseUrl}/api/connections/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${alice.token}`,
    },
    body: JSON.stringify({ receiverId: alice.user._id }),
  });
  assert.equal(selfRes.status, 400);

  // Alice sends connection request to Bob
  const reqRes = await fetch(`${baseUrl}/api/connections/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${alice.token}`,
    },
    body: JSON.stringify({
      receiverId: bob.user._id,
      skillToLearn: 'Python',
      skillToTeach: 'React',
      message: 'Let us swap skills!',
    }),
  });
  const reqBody = await reqRes.json();
  assert.equal(reqRes.status, 201);
  const connId = reqBody.data.connection.id;

  // Duplicate reverse request from Bob to Alice fails with 409
  const dupRes = await fetch(`${baseUrl}/api/connections/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bob.token}`,
    },
    body: JSON.stringify({ receiverId: alice.user._id }),
  });
  assert.equal(dupRes.status, 409);

  // Sender (Alice) cannot accept her own request (403)
  const senderAcceptRes = await fetch(`${baseUrl}/api/connections/${connId}/accept`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  assert.equal(senderAcceptRes.status, 403);

  // Bob received notification & request
  const bobNotifsRes = await fetch(`${baseUrl}/api/notifications`, {
    headers: { Authorization: `Bearer ${bob.token}` },
  });
  const bobNotifsBody = await bobNotifsRes.json();
  assert.equal(bobNotifsBody.data.unreadCount, 1);
  assert.equal(bobNotifsBody.data.notifications[0].type, 'connection_request');

  // Bob accepts
  const acceptRes = await fetch(`${baseUrl}/api/connections/${connId}/accept`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${bob.token}` },
  });
  assert.equal(acceptRes.status, 200);

  // Alice receives connection_accepted notification and marks all read
  const aliceNotifsRes = await fetch(`${baseUrl}/api/notifications`, {
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  const aliceNotifsBody = await aliceNotifsRes.json();
  assert.equal(aliceNotifsBody.data.notifications[0].type, 'connection_accepted');

  const markAllRes = await fetch(`${baseUrl}/api/notifications/read-all`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  assert.equal(markAllRes.status, 200);

  // Both see accepted connection
  const aliceConnsRes = await fetch(`${baseUrl}/api/connections`, {
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  const aliceConnsBody = await aliceConnsRes.json();
  assert.equal(aliceConnsBody.data.connections.length, 1);
  assert.equal(aliceConnsBody.data.connections[0].partner.username, 'bob_p6');

  // Alice sends to Carol then cancels
  const carolReqRes = await fetch(`${baseUrl}/api/connections/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${alice.token}`,
    },
    body: JSON.stringify({ receiverUsername: 'carol_p6' }),
  });
  const carolConnId = (await carolReqRes.json()).data.connection.id;

  const cancelRes = await fetch(`${baseUrl}/api/connections/${carolConnId}/cancel`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  assert.equal(cancelRes.status, 200);
});
