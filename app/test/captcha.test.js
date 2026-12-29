'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const bcrypt = require('bcryptjs');
const { MemoryStore } = require('../store/memoryStore');
const { createBruteGuard, DEFAULTS } = require('../middleware/bruteGuard');
const { createCaptcha } = require('../middleware/captcha');
const localOnly = require('../middleware/localOnly');
const { createMonitor } = require('../utils/monitor');
const { createSecureRouter } = require('../routes/secure');

const PASSWORD = 'Sup3rStrong9x';
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

async function startApp(t) {
  const store = new MemoryStore({ sweepIntervalMs: 0 });
  const monitor = createMonitor({ logger: { info() {}, warn() {} }, store, limits: DEFAULTS });
  const guard = createBruteGuard({ store, logger: monitor.logger, baseDelayMs: 0 });
  const captcha = createCaptcha({ generate: () => '12345' });
  const db = {
    async findUserByUsername(u) { return u === 'alice' ? { id: 1, username: 'alice', passwordHash } : null; },
    async createUser() { throw new Error('không dùng'); },
  };
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  app.use('/secure', createSecureRouter({ db, guard, captcha, logger: monitor.logger, bcryptCost: 4 }));
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    store,
    monitor,
    async login(password, ip, extra = {}) {
      const res = await fetch(`${base}/secure/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
        body: JSON.stringify({ username: 'alice', password, ...extra }),
      });
      return { status: res.status, body: await res.json() };
    },
    newCaptcha: async () => (await fetch(`${base}/secure/captcha`)).json(),
  };
}

test('captcha: đúng thì qua, dùng một lần, hết hạn, sai kiểu dữ liệu', () => {
  const clock = { t: 0 };
  const captcha = createCaptcha({ ttlSec: 10, now: () => clock.t, generate: () => '01234' });
  const first = captcha.issue();
  assert.ok(!first.svg.includes('01234') && !first.svg.includes('<text'), 'SVG không lộ đáp án');
  assert.equal(captcha.verify(first.id, ' 01234 '), true);
  assert.equal(captcha.verify(first.id, '01234'), false, 'không dùng lại được');

  const wrong = captcha.issue();
  assert.equal(captcha.verify(wrong.id, '99999'), false);
  assert.equal(captcha.verify(wrong.id, '01234'), false, 'sai một lần là phải lấy mã mới');

  const old = captcha.issue();
  clock.t = 10_000;
  assert.equal(captcha.verify(old.id, '01234'), false, 'hết hạn');
  assert.equal(captcha.verify({ $ne: '' }, ['01234']), false);
});

test('captcha: số mã chờ không vượt quá maxPending', () => {
  const captcha = createCaptcha({ maxPending: 2, generate: () => '11111' });
  const ids = [1, 2, 3].map(() => captcha.issue().id);
  assert.deepEqual(ids.map((id) => captcha.verify(id, '11111')), [false, true, true]);
});

test('đăng nhập: cần CAPTCHA từ lần thứ 4, có mã đúng và mật khẩu đúng thì vào được', async (t) => {
  const app = await startApp(t);
  const flags = [];
  for (let i = 0; i < 3; i++) {
    const r = await app.login('sai', '10.0.0.1');
    assert.equal(r.status, 401);
    flags.push(Boolean(r.body.captchaRequired));
  }
  assert.deepEqual(flags, [false, false, true], 'lần sai thứ 3 báo giao diện hiện CAPTCHA');

  const missing = await app.login(PASSWORD, '10.0.0.1');
  assert.equal(missing.status, 403, 'mật khẩu đúng nhưng thiếu CAPTCHA vẫn không được kiểm tra');

  const { id } = await app.newCaptcha();
  const ok = await app.login(PASSWORD, '10.0.0.1', { captchaId: id, captchaAnswer: '12345' });
  assert.equal(ok.status, 200);
});

test('bot không giải CAPTCHA: không khóa được tài khoản, IP của bot vẫn bị chặn', async (t) => {
  const app = await startApp(t);
  const statuses = [];
  for (const ip of ['6.6.6.1', '6.6.6.2', '6.6.6.3']) {
    for (let i = 0; i < 6; i++) statuses.push((await app.login('sai', ip)).status);
  }
  assert.equal(statuses.filter((s) => s === 401).length, 3, 'chỉ 3 mật khẩu được kiểm tra');
  assert.equal(statuses.filter((s) => s === 429).length, 3, 'mỗi IP bị chặn ở lần thứ 6');

  const { id } = await app.newCaptcha();
  const owner = await app.login(PASSWORD, '10.0.0.9', { captchaId: id, captchaAnswer: '12345' });
  assert.equal(owner.status, 200);
});

test('monitor: đếm sự kiện và liệt kê IP đang bị khóa', async (t) => {
  const app = await startApp(t);
  for (let i = 0; i < 6; i++) await app.login('sai', '6.6.6.6');
  const s = app.monitor.snapshot();
  assert.deepEqual(s.totals, { LOGIN_FAILED: 3, LOGIN_BLOCKED: 1, LOGIN_CAPTCHA: 2, LOGIN_SUCCESS: 0 });
  assert.equal(s.ips[0].name, '6.6.6.6');
  assert.equal(s.ips[0].locked, true);
  assert.equal(s.users[0].locked, false);
  assert.equal(s.events[0].type, 'LOGIN_BLOCKED');
  assert.equal(s.events[0].reason, 'ip');
});

test('localOnly: chỉ cho máy chủ truy cập, không tin header giả', () => {
  const check = ({ remote = '127.0.0.1', ip = remote, host = 'localhost:3000', xff, trust = false }) => {
    let status = 200;
    const req = {
      socket: { remoteAddress: remote }, ip, app: { get: () => trust },
      headers: { host, ...(xff ? { 'x-forwarded-for': xff } : {}) },
    };
    const res = { status(code) { status = code; return this; }, json() {} };
    localOnly(req, res, () => {});
    return status;
  };
  assert.equal(check({}), 200);
  assert.equal(check({ remote: '::ffff:127.0.0.1' }), 200);
  assert.equal(check({ remote: '192.168.56.20' }), 403);
  assert.equal(check({ remote: '192.168.56.20', ip: '127.0.0.1', xff: '127.0.0.1', trust: 1 }), 403, 'giả X-Forwarded-For');
  assert.equal(check({ ip: '192.168.56.20', xff: '192.168.56.20', trust: 1 }), 403, 'máy khác đi qua Nginx');
  assert.equal(check({ xff: '192.168.56.20' }), 403, 'sau proxy nhưng chưa bật TRUST_PROXY');
  assert.equal(check({ host: 'evil.example' }), 403, 'DNS rebinding');
});
