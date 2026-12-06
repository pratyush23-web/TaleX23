const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { connectDB, disconnectDB } = require('../config/db');
const { User } = require('../models/User');
const Skill = require('../models/Skill');
const { seedStandardSkills } = require('../utils/seedSkills');

const TEST_DB_URI = 'mongodb://127.0.0.1:27017/talex_test_phase4';

let server;
let baseUrl;

test.before(async () => {
  await connectDB(TEST_DB_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all([User.syncIndexes(), Skill.syncIndexes()]);
  await seedStandardSkills();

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

test('Profile setup, skill catalog, add/update/remove skills, location, availability, and explore', async () => {
  // Register user
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'elena@tuberlin.de',
      password: 'password123',
    }),
  });
  const { data: regData } = await regRes.json();
  const token = regData.token;

  // Step 2 Profile Setup
  const profileRes = await fetch(`${baseUrl}/api/users/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      name: 'Elena Rostova',
      username: 'elena_ui',
      institution: 'TU Berlin',
      bio: 'Product designer focused on scalable design systems.',
      teachingSkills: [{ name: 'UI Design & Figma', level: 'Advanced', category: 'Design' }],
      learningSkills: [{ name: 'React Development', level: 'Beginner', category: 'Programming' }],
      interests: ['Design Systems', 'Open Source'],
    }),
  });
  const profileBody = await profileRes.json();
  assert.equal(profileRes.status, 200);
  assert.equal(profileBody.data.user.isProfileComplete, true);
  assert.equal(profileBody.data.user.teaches, 'UI Design & Figma');

  // Update location & availability & profile image
  const locRes = await fetch(`${baseUrl}/api/users/location`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ city: 'Berlin', country: 'Germany' }),
  });
  assert.equal(locRes.status, 200);

  const availRes = await fetch(`${baseUrl}/api/users/availability`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      days: ['Mon', 'Wed', 'Sat'],
      timeSlots: ['Evening'],
      timezone: 'Europe/Berlin',
    }),
  });
  assert.equal(availRes.status, 200);

  const imgRes = await fetch(`${baseUrl}/api/users/profile-image`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ profileImage: 'https://example.com/elena.png' }),
  });
  assert.equal(imgRes.status, 200);

  // Add custom teaching skill
  const addTeachRes = await fetch(`${baseUrl}/api/users/skills/teaching`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      name: 'Blender 3D',
      category: 'Design',
      level: 'Intermediate',
    }),
  });
  const addTeachBody = await addTeachRes.json();
  assert.equal(addTeachRes.status, 201);
  assert.equal(addTeachBody.data.user.teachingSkills.length, 2);

  const blenderEntryId = addTeachBody.data.user.teachingSkills.find(
    (s) => s.name === 'Blender 3D'
  )._id;

  // Update experience level
  const patchSkillRes = await fetch(
    `${baseUrl}/api/users/skills/teaching/${blenderEntryId}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ level: 'Advanced' }),
    }
  );
  const patchSkillBody = await patchSkillRes.json();
  assert.equal(patchSkillRes.status, 200);
  assert.equal(
    patchSkillBody.data.user.teachingSkills.find((s) => s._id === blenderEntryId).level,
    'Advanced'
  );

  // Remove skill
  const delSkillRes = await fetch(
    `${baseUrl}/api/users/skills/teaching/${blenderEntryId}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const delSkillBody = await delSkillRes.json();
  assert.equal(delSkillRes.status, 200);
  assert.equal(delSkillBody.data.user.teachingSkills.length, 1);

  // Catalog search & explore
  const skillsRes = await fetch(`${baseUrl}/api/skills?q=blender`);
  const skillsBody = await skillsRes.json();
  assert.equal(skillsRes.status, 200);
  assert.equal(skillsBody.data.skills[0].name, 'Blender 3D');

  const exploreRes = await fetch(`${baseUrl}/api/users/explore?q=Figma&category=Design`);
  const exploreBody = await exploreRes.json();
  assert.equal(exploreRes.status, 200);
  assert.equal(exploreBody.data.users.length, 1);
  assert.equal(exploreBody.data.users[0].username, 'elena_ui');
  assert.equal(exploreBody.data.users[0].email, undefined);
});

test('POST /api/upload/avatar enforces auth, MIME type, 5 MB limit, and persists Cloudinary URL', async () => {
  const { PassThrough } = require('node:stream');
  const cloudinary = require('cloudinary').v2;
  const config = require('../config/env');

  // Register user for upload test
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'avatar_user@talex.dev',
      username: 'avatar_user',
      password: 'password123',
    }),
  });
  const { data: regData } = await regRes.json();
  const token = regData.token;

  // 1. Unauthenticated upload rejected (401)
  const unauthForm = new FormData();
  unauthForm.append('avatar', new Blob(['fake'], { type: 'image/png' }), 'avatar.png');
  const unauthRes = await fetch(`${baseUrl}/api/upload/avatar`, {
    method: 'POST',
    body: unauthForm,
  });
  assert.equal(unauthRes.status, 401);

  // 2. Missing file rejected (400)
  const emptyRes = await fetch(`${baseUrl}/api/upload/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: new FormData(),
  });
  assert.equal(emptyRes.status, 400);

  // 3. Disallowed MIME type rejected (400)
  const badMimeForm = new FormData();
  badMimeForm.append('avatar', new Blob(['hello'], { type: 'text/plain' }), 'notes.txt');
  const badMimeRes = await fetch(`${baseUrl}/api/upload/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: badMimeForm,
  });
  assert.equal(badMimeRes.status, 400);

  // 4. Oversized (> 5 MB) file rejected (400)
  const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 64, 1);
  const bigForm = new FormData();
  bigForm.append('avatar', new Blob([oversizedBuffer], { type: 'image/png' }), 'huge.png');
  const bigRes = await fetch(`${baseUrl}/api/upload/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: bigForm,
  });
  assert.equal(bigRes.status, 400);

  // 5. Valid PNG uploaded via Cloudinary stream mock persists HTTPS URL on User.profileImage
  const prevCloudinaryConfig = { ...config.cloudinary };
  const origUploadStream = cloudinary.uploader.upload_stream;
  const uploadedUrl = 'https://res.cloudinary.com/demo/image/upload/v1/talex/avatars/test.webp';

  config.cloudinary = {
    cloudName: 'demo',
    apiKey: 'key123',
    apiSecret: 'secret123',
  };
  cloudinary.uploader.upload_stream = (_options, cb) => {
    const pass = new PassThrough();
    const chunks = [];
    pass.on('data', (chunk) => chunks.push(chunk));
    pass.on('end', () => {
      cb(null, {
        secure_url: uploadedUrl,
        public_id: 'talex/avatars/test',
      });
    });
    return pass;
  };

  try {
    const validForm = new FormData();
    validForm.append(
      'avatar',
      new Blob([Buffer.from('png-binary-stub')], { type: 'image/png' }),
      'me.png'
    );
    const uploadRes = await fetch(`${baseUrl}/api/upload/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: validForm,
    });
    const uploadBody = await uploadRes.json();
    assert.equal(uploadRes.status, 200);
    assert.equal(uploadBody.data.profileImage, uploadedUrl);
    assert.equal(uploadBody.data.user.profileImage, uploadedUrl);

    const savedUser = await User.findById(regData.user._id);
    assert.equal(savedUser.profileImage, uploadedUrl);
  } finally {
    config.cloudinary = prevCloudinaryConfig;
    cloudinary.uploader.upload_stream = origUploadStream;
  }
});
