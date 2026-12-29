'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const errorHandler = require('../middleware/errorHandler');

test('errorHandler: JSON sai định dạng trả 400, lỗi máy chủ trả 500 không lộ chi tiết', async (t) => {
  t.mock.method(console, 'error', () => {});
  const app = express();
  app.use(express.json());
  app.post('/ok', (req, res) => res.json({}));
  app.get('/hong', () => { throw new Error('chi tiết bí mật'); });
  app.use(errorHandler);

  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const bad = await fetch(`${base}/ok`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad',
  });
  assert.equal(bad.status, 400);
  assert.deepEqual(await bad.json(), { message: 'Yêu cầu không hợp lệ' });

  const broken = await fetch(`${base}/hong`);
  assert.equal(broken.status, 500);
  assert.deepEqual(await broken.json(), { message: 'Lỗi máy chủ' });
});
