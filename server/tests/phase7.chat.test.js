const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { io: Client } = require('socket.io-client');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const { Connection } = require('../models/Connection');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { Notification } = require('../models/Notification');
const { initSocketServer } = require('../sockets/socketHandler');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase7';

let server;
let ioServer;
let baseUrl;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([
    User.syncIndexes(),
    Connection.syncIndexes(),
    Conversation.syncIndexes(),
    Message.syncIndexes(),
    Notification.syncIndexes(),
  ]);

  server = http.createServer(app);
  ioServer = initSocketServer(server);

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => ioServer.close(() => resolve()));
  await new Promise((resolve) => setTimeout(resolve, 50));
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

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = Client(baseUrl, {
      auth: token ? { token } : {},
      transports: ['websocket'],
    });
    socket.on('connect', () => resolve(socket));
    socket.on('connect_error', (err) => reject(err));
  });
}

test('Socket.IO auth, accepted-connection enforcement, real-time messaging, persistence, and read receipts', async () => {
  const alice = await registerUser('Alice', 'alice_p7@talex.dev', 'alice_p7');
  const bob = await registerUser('Bob', 'bob_p7@talex.dev', 'bob_p7');
  const eve = await registerUser('Eve', 'eve_p7@talex.dev', 'eve_p7');

  // 1. Unauthenticated socket rejected
  await assert.rejects(() => connectSocket(null), /token/i);

  // 2. Non-connected users cannot create conversation
  const blockedConvRes = await fetch(`${baseUrl}/api/messages/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${alice.token}`,
    },
    body: JSON.stringify({ partnerId: bob.user._id }),
  });
  assert.equal(blockedConvRes.status, 403);

  // 3. Create accepted connection between Alice and Bob
  await Connection.create({
    sender: alice.user._id,
    receiver: bob.user._id,
    status: 'accepted',
    skillToLearn: 'Python',
    skillToTeach: 'React',
  });

  // 4. Retrieve/create conversation
  const convRes = await fetch(`${baseUrl}/api/messages/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${alice.token}`,
    },
    body: JSON.stringify({ partnerId: bob.user._id }),
  });
  const convBody = await convRes.json();
  assert.equal(convRes.status, 200);
  const conversationId = convBody.data.conversation.id;

  // 5. Connect authenticated sockets
  const aliceSocket = await connectSocket(alice.token);
  const bobSocket = await connectSocket(bob.token);
  const eveSocket = await connectSocket(eve.token);

  try {
    // Eve cannot join Alice-Bob conversation
    const eveJoinAck = await new Promise((resolve) => {
      eveSocket.emit('conversation:join', { conversationId }, resolve);
    });
    assert.equal(eveJoinAck.success, false);

    // Alice & Bob join room
    const aliceJoinAck = await new Promise((resolve) => {
      aliceSocket.emit('conversation:join', { conversationId }, resolve);
    });
    const bobJoinAck = await new Promise((resolve) => {
      bobSocket.emit('conversation:join', { conversationId }, resolve);
    });
    assert.equal(aliceJoinAck.success, true);
    assert.equal(bobJoinAck.success, true);

    // Bob listens for incoming message & notification
    const receivedMessagePromise = new Promise((resolve) => {
      bobSocket.once('message:new', resolve);
    });
    const receivedNotifPromise = new Promise((resolve) => {
      bobSocket.once('notification:new', resolve);
    });

    const sendAck = await new Promise((resolve) => {
      aliceSocket.emit(
        'message:send',
        { conversationId, message: 'Hey Bob! Ready for our Python swap?' },
        resolve
      );
    });
    assert.equal(sendAck.success, true);

    const [bobMsg, bobNotif] = await Promise.all([
      receivedMessagePromise,
      receivedNotifPromise,
    ]);
    assert.equal(bobMsg.message, 'Hey Bob! Ready for our Python swap?');
    assert.equal(bobNotif.type, 'new_message');

    // Eve cannot read Alice-Bob messages via REST
    const eveGetRes = await fetch(`${baseUrl}/api/messages/${conversationId}`, {
      headers: { Authorization: `Bearer ${eve.token}` },
    });
    assert.equal(eveGetRes.status, 403);

    // Alice & Bob fetch persisted message history
    const historyRes = await fetch(`${baseUrl}/api/messages/${conversationId}`, {
      headers: { Authorization: `Bearer ${bob.token}` },
    });
    const historyBody = await historyRes.json();
    assert.equal(historyRes.status, 200);
    assert.equal(historyBody.data.messages.length, 1);
    assert.equal(historyBody.data.messages[0].read, false);

    // Bob marks messages read via Socket.IO & Alice receives read receipt
    const receiptPromise = new Promise((resolve) => {
      aliceSocket.once('message:read_receipt', resolve);
    });
    const readAck = await new Promise((resolve) => {
      bobSocket.emit('message:read', { conversationId }, resolve);
    });
    assert.equal(readAck.success, true);
    assert.equal(readAck.data.modifiedCount, 1);

    const receipt = await receiptPromise;
    assert.equal(receipt.conversationId, conversationId);
  } finally {
    aliceSocket.disconnect();
    bobSocket.disconnect();
    eveSocket.disconnect();
  }
});

test('Accepting a connection request via API preserves pairKey and allows immediate REST & Socket.IO chat', async () => {
  const { buildPairKey } = require('../models/Connection');
  const { repairPairKeys } = require('../utils/repairKeys');

  const dana = await registerUser('Dana', 'dana_p7@talex.dev', 'dana_p7');
  const frank = await registerUser('Frank', 'frank_p7@talex.dev', 'frank_p7');

  // 1. Dana sends connection request to Frank
  const reqRes = await fetch(`${baseUrl}/api/connections/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${dana.token}`,
    },
    body: JSON.stringify({
      receiverId: frank.user._id,
      skillToLearn: 'Public Speaking',
      skillToTeach: 'Cooking & Baking',
    }),
  });
  const reqBody = await reqRes.json();
  assert.equal(reqRes.status, 201);
  const connectionId = reqBody.data.connection._id || reqBody.data.connection.id;

  // 2. Frank accepts the request (this previously corrupted Connection.pairKey via populated save())
  const acceptRes = await fetch(`${baseUrl}/api/connections/${connectionId}/accept`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${frank.token}` },
  });
  assert.equal(acceptRes.status, 200);

  const expectedKey = buildPairKey(dana.user._id, frank.user._id);
  const savedConn = await Connection.findById(connectionId);
  assert.equal(savedConn.pairKey, expectedKey);

  // 3. Dana opens conversation and sends message via REST
  const convRes = await fetch(`${baseUrl}/api/messages/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${dana.token}`,
    },
    body: JSON.stringify({ partnerId: frank.user._id }),
  });
  assert.equal(convRes.status, 200);
  const convId = (await convRes.json()).data.conversation.id;

  const msgRes = await fetch(`${baseUrl}/api/messages/${convId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${dana.token}`,
    },
    body: JSON.stringify({ message: 'Hey Frank, chat works!' }),
  });
  assert.equal(msgRes.status, 201);

  const savedConv = await Conversation.findById(convId);
  assert.equal(savedConv.participantKey, expectedKey);

  // 4. Simulate legacy corrupted pairKey in DB and verify chat + repairPairKeys both succeed
  await Connection.updateOne({ _id: connectionId }, { $set: { pairKey: '{corrupted}' } });
  const listMsgRes = await fetch(`${baseUrl}/api/messages/${convId}`, {
    headers: { Authorization: `Bearer ${frank.token}` },
  });
  assert.equal(listMsgRes.status, 200);

  const repairedAfterCorrupt = await Connection.findById(connectionId);
  assert.equal(repairedAfterCorrupt.pairKey, expectedKey);

  await Connection.updateOne({ _id: connectionId }, { $set: { pairKey: '{corrupted2}' } });
  const repairResult = await repairPairKeys();
  assert.equal(repairResult.repairedConnections, 1);
  assert.equal((await Connection.findById(connectionId)).pairKey, expectedKey);
});
