'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const securityHeaders = require('../middleware/securityHeaders');

test('securityHeaders: đặt đủ header, bỏ X-Powered-By, cho data: cho ảnh CAPTCHA', async (t) => {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.get('/x', (req, res) => res.send('ok'));

  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });

  const res = await fetch(`http://127.0.0.1:${server.address().port}/x`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(res.headers.get('x-powered-by'), null, 'không lộ công nghệ máy chủ');

  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /img-src 'self' data:/, 'ảnh CAPTCHA data: URI phải tải được');
  assert.match(csp, /frame-ancestors 'none'/, 'chống clickjacking');
});
