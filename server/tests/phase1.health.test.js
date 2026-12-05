const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.NODE_ENV = 'test';

const app = require('../app');
const { sanitizeObjectInPlace } = require('../middleware/validateMiddleware');

function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('GET / returns TaleX welcome response', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.service, 'TaleX Backend');
  } finally {
    server.close();
  }
});

test('GET /api/health returns healthy status', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.status, 'ok');
  } finally {
    server.close();
  }
});

test('Unknown route returns standardized 404 JSON error', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/does-not-exist`);
    const body = await res.json();
    assert.equal(res.status, 404);
    assert.equal(body.success, false);
    assert.match(body.message, /Route not found/);
  } finally {
    server.close();
  }
});

test('sanitizeObjectInPlace removes $ and dotted keys recursively', () => {
  const payload = {
    email: 'user@example.com',
    $ne: 'attack',
    nested: {
      'profile.role': 'admin',
      safe: 'value',
    },
  };
  sanitizeObjectInPlace(payload);
  assert.deepEqual(payload, {
    email: 'user@example.com',
    nested: { safe: 'value' },
  });
});
