const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');
const pool = require('../config/db');

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  await pool.end();
});

test('system health endpoint responds with a successful JSON status', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.message, 'InvoiceAI API is running');
  assert.ok(body.timestamp);
});

test('protected report endpoint rejects requests without an access token', async () => {
  const response = await fetch(`${baseUrl}/api/reports/summary?year=2026`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.success, false);
  assert.match(body.message, /Access token required/);
});

test('recurring invoice endpoints reject requests without an access token', async () => {
  const response = await fetch(`${baseUrl}/api/recurring`);
  const body = await response.json();

  assert.equal(response.status, 401);
  assert.equal(body.success, false);
  assert.match(body.message, /Access token required/);
});

test('unknown API paths return the documented JSON 404 response', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-real-route`);
  const body = await response.json();

  assert.equal(response.status, 404);
  assert.equal(body.success, false);
  assert.equal(body.message, 'Route not found');
});
