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

test('Prevents duplicate connections across concurrent requests, exposes state in explore, and deduplicates legacy DB duplicates', async () => {
  const { deduplicateAndRepairConnections } = require('../utils/repairKeys');
  const { buildPairKey } = require('../models/Connection');

  const dave = await registerUser('Dave', 'dave_p6@talex.dev', 'dave_p6');
  const erin = await registerUser('Erin', 'erin_p6@talex.dev', 'erin_p6');
  const fiona = await registerUser('Fiona', 'fiona_p6@talex.dev', 'fiona_p6');

  // Concurrent POST requests from Dave -> Erin: one succeeds (201), duplicate(s) get 409 Conflict
  const [r1, r2, r3] = await Promise.all([
    fetch(`${baseUrl}/api/connections/request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dave.token}`,
      },
      body: JSON.stringify({ receiverId: erin.user._id, skillToLearn: 'React' }),
    }),
    fetch(`${baseUrl}/api/connections/request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dave.token}`,
      },
      body: JSON.stringify({ receiverId: erin.user._id, skillToLearn: 'React' }),
    }),
    fetch(`${baseUrl}/api/connections/request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${erin.token}`,
      },
      body: JSON.stringify({ receiverId: dave.user._id, skillToLearn: 'Python' }),
    }),
  ]);

  const statuses = [r1.status, r2.status, r3.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409, 409]);

  // Same-direction repeat returns 409 with existingConnection metadata
  const repeatRes = await fetch(`${baseUrl}/api/connections/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${dave.token}`,
    },
    body: JSON.stringify({ receiverId: erin.user._id }),
  });
  assert.equal(repeatRes.status, 409);
  const repeatBody = await repeatRes.json();
  assert.equal(repeatBody.errors?.[0]?.existingConnection?.status, 'pending');
  assert.equal(repeatBody.errors?.[0]?.existingConnection?.direction, 'sent');

  // Explore endpoint attaches live connection state for logged-in caller
  const exploreRes = await fetch(`${baseUrl}/api/users/explore?q=erin_p6`, {
    headers: { Authorization: `Bearer ${dave.token}` },
  });
  const exploreBody = await exploreRes.json();
  assert.equal(exploreRes.status, 200);
  const erinCard = exploreBody.data.users.find((u) => u.username === 'erin_p6');
  assert.equal(erinCard.connection.status, 'pending');
  assert.equal(erinCard.connection.direction, 'sent');

  // Simulate legacy duplicate DB records bypassing the index
  await Connection.collection.dropIndexes();
  const pairKeyDF = buildPairKey(dave.user._id, fiona.user._id);
  const c1 = await Connection.collection.insertOne({
    sender: new mongoose.Types.ObjectId(dave.user._id),
    receiver: new mongoose.Types.ObjectId(fiona.user._id),
    pairKey: pairKeyDF,
    status: 'accepted',
    createdAt: new Date(Date.now() - 10000),
    updatedAt: new Date(Date.now() - 10000),
  });
  await Connection.collection.insertOne({
    sender: new mongoose.Types.ObjectId(fiona.user._id),
    receiver: new mongoose.Types.ObjectId(dave.user._id),
    pairKey: '{legacy-corrupted}',
    status: 'accepted',
    createdAt: new Date(Date.now() - 5000),
    updatedAt: new Date(Date.now() - 5000),
  });
  await Connection.collection.insertOne({
    sender: new mongoose.Types.ObjectId(dave.user._id),
    receiver: new mongoose.Types.ObjectId(fiona.user._id),
    pairKey: '{legacy-pending}',
    status: 'pending',
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // GET /api/connections deduplicates even before migration runs
  const preCleanGet = await fetch(`${baseUrl}/api/connections`, {
    headers: { Authorization: `Bearer ${dave.token}` },
  });
  const preCleanBody = await preCleanGet.json();
  assert.equal(preCleanBody.data.connections.length, 1);
  assert.equal(preCleanBody.data.count, 1);

  // Deduplication migration cleans duplicates and rebuilds unique partial index
  const cleanupResult = await deduplicateAndRepairConnections({ syncIndexes: true });
  assert.equal(cleanupResult.removedDuplicateConnections, 2);

  const remainingDF = await Connection.find({
    $or: [
      { sender: dave.user._id, receiver: fiona.user._id },
      { sender: fiona.user._id, receiver: dave.user._id },
    ],
  });
  assert.equal(remainingDF.length, 1);
  assert.equal(String(remainingDF[0]._id), String(c1.insertedId));
});
