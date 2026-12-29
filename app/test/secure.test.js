'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { MemoryStore } = require('../store/memoryStore');
const { createBruteGuard } = require('../middleware/bruteGuard');
const { createSecureRouter, checkPasswordPolicy, GENERIC_LOGIN_ERROR } = require('../routes/secure');

const PASSWORD = 'Sup3rStrong9x';

/** Dựng app thử với CSDL giả trong bộ nhớ (thay cho db của ứng dụng thật). */
async function startApp() {
  const clock = { t: 9_000_000 };
  const store = new MemoryStore({ now: () => clock.t, sweepIntervalMs: 0 });
  const logs = [];
  const logger = { warn: (m) => logs.push(m), info: (m) => logs.push(m) };
  const users = new Map();
  let nextId = 1;
  const db = {
    async findUserByUsername(username) { return users.get(username) || null; },
    async createUser({ username, passwordHash }) {
      if (users.has(username)) throw new Error('UNIQUE constraint failed: users.username');
      const id = nextId++;
      users.set(username, { id, username, passwordHash });
      return { id };
    },
  };
  const guard = createBruteGuard({ store, logger, baseDelayMs: 0 });

  const app = express();
  app.set('trust proxy', true); // giả lập chạy sau Nginx: IP lấy từ X-Forwarded-For
  app.use(express.json());
  app.use('/secure', createSecureRouter({ db, guard, logger, bcryptCost: 4 }));

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  async function post(path, body, ip = '10.0.0.1') {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    });
    return { status: res.status, retryAfter: res.headers.get('retry-after'), body: await res.json() };
  }

  async function close() {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }

  return { post, close, users, logs, clock };
}

test('checkPasswordPolicy', () => {
  assert.deepEqual(checkPasswordPolicy(PASSWORD, 'alice'), []);
  assert.ok(checkPasswordPolicy('abc1', 'alice').length > 0, 'quá ngắn');
  assert.ok(checkPasswordPolicy('abcdefghij', 'alice').length > 0, 'không có số');
  assert.ok(checkPasswordPolicy('password123', 'alice').length > 0, 'quá phổ biến');
  assert.ok(checkPasswordPolicy('alice2024xyz', 'alice').length > 0, 'chứa tên đăng nhập');
});

test('route secure', async (t) => {
  const app = await startApp();
  t.after(() => app.close());

  await t.test('đăng ký: mật khẩu yếu bị từ chối, mạnh thì lưu dạng bcrypt', async () => {
    const weak = await app.post('/secure/register', { username: 'alice', password: '12345678' });
    assert.equal(weak.status, 400);

    const ok = await app.post('/secure/register', { username: 'Alice', password: PASSWORD });
    assert.equal(ok.status, 201);
    const saved = app.users.get('alice');
    assert.ok(saved.passwordHash.startsWith('$2'), 'mật khẩu được băm bằng bcrypt');
    assert.notEqual(saved.passwordHash, PASSWORD);

    const dup = await app.post('/secure/register', { username: 'alice', password: PASSWORD });
    assert.equal(dup.status, 409);
  });

  await t.test('đăng ký trùng tên cùng lúc: một request thành công, còn lại trả 409', async () => {
    const results = await Promise.all([1, 2, 3].map(() =>
      app.post('/secure/register', { username: 'songsong', password: PASSWORD })));
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
  });

  await t.test('sai mật khẩu và user không tồn tại trả cùng một thông báo', async () => {
    const wrongPass = await app.post('/secure/login', { username: 'alice', password: 'Sai12345' }, '10.0.1.1');
    const noUser = await app.post('/secure/login', { username: 'khongco', password: 'Sai12345' }, '10.0.1.2');
    assert.equal(wrongPass.status, 401);
    assert.equal(noUser.status, 401);
    assert.equal(wrongPass.body.message, GENERIC_LOGIN_ERROR);
    assert.deepEqual(wrongPass.body, noUser.body);
  });

  await t.test('người dùng thật: nhập sai 2 lần rồi đúng vẫn đăng nhập được', async () => {
    await app.post('/secure/login', { username: 'alice', password: 'nham111' }, '10.0.2.1');
    await app.post('/secure/login', { username: 'alice', password: 'nham222' }, '10.0.2.1');
    const ok = await app.post('/secure/login', { username: 'alice', password: PASSWORD }, '10.0.2.1');
    assert.equal(ok.status, 200);
    assert.equal(ok.body.user.username, 'alice');
  });

  await t.test('đăng nhập đúng nhiều lần liên tiếp không bị chặn', async () => {
    for (let i = 0; i < 8; i++) {
      const r = await app.post('/secure/login', { username: 'alice', password: PASSWORD }, '10.0.3.1');
      assert.equal(r.status, 200, `lần ${i + 1}`);
    }
  });

  await t.test('kẻ tấn công bị 429 từ lần thứ 6, chủ tài khoản ở IP khác không bị ảnh hưởng', async () => {
    const statuses = [];
    for (let i = 0; i < 8; i++) {
      statuses.push((await app.post('/secure/login', { username: 'alice', password: `doan${i}` }, '6.6.6.6')).status);
    }
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429, 429, 429]);

    const owner = await app.post('/secure/login', { username: 'alice', password: PASSWORD }, '10.0.4.1');
    assert.equal(owner.status, 200);
  });

  await t.test('20 request song song: chỉ 5 request được kiểm tra mật khẩu', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        app.post('/secure/login', { username: 'alice', password: `song${i}` }, '7.7.7.7'))
    );
    const count = (code) => results.filter((r) => r.status === code).length;
    assert.equal(count(401), 5);
    assert.equal(count(429), 15);
    assert.ok(Number(results.find((r) => r.status === 429).retryAfter) > 0);
  });

  await t.test('hết 15 phút thì IP bị chặn được thử lại', async () => {
    app.clock.t += 15 * 60 * 1000;
    const r = await app.post('/secure/login', { username: 'alice', password: PASSWORD }, '6.6.6.6');
    assert.equal(r.status, 200);
  });

  await t.test('log LOGIN_FAILED đúng định dạng và không bị chèn dòng giả', async () => {
    await app.post('/secure/login', { username: 'x\nLOGIN_FAILED ip=1.2.3.4', password: 'Sai12345' }, '10.0.5.1');
    const line = app.logs.findLast((m) => m.startsWith('LOGIN_FAILED ip=10.0.5.1'));
    assert.ok(line, 'có dòng log của IP thật');
    assert.ok(!line.includes('\n'));
    assert.match(line, /^LOGIN_FAILED ip=10\.0\.5\.1 user=x_login_failed_ip=1\.2\.3\.4$/);
  });

  await t.test('dữ liệu sai kiểu bị từ chối với thông báo chung', async () => {
    const r = await app.post('/secure/login', { username: ['alice'], password: { $ne: '' } }, '10.0.6.1');
    assert.equal(r.status, 401);
    assert.equal(r.body.message, GENERIC_LOGIN_ERROR);
  });
});

test('đăng nhập đúng: đổi session ID và lưu userId, username vào session', async (t) => {
  const session = require('express-session');
  const bcrypt = require('bcryptjs');
  const store = new MemoryStore({ sweepIntervalMs: 0 });
  const logger = { warn() {}, info() {} };
  const passwordHash = bcrypt.hashSync(PASSWORD, 4);
  const db = {
    async findUserByUsername(u) { return u === 'alice' ? { id: 7, username: 'alice', passwordHash } : null; },
    async createUser() { throw new Error('không dùng'); },
  };
  const guard = createBruteGuard({ store, logger, baseDelayMs: 0 });

  const app = express();
  app.use(express.json());
  app.use(session({ secret: 'test-secret', resave: false, saveUninitialized: true }));
  app.get('/touch', (req, res) => { req.session.visited = true; res.json({}); });
  app.get('/me', (req, res) => res.json({ userId: req.session.userId, username: req.session.username }));
  app.use('/secure', createSecureRouter({ db, guard, logger, bcryptCost: 4 }));

  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { server.closeAllConnections(); await new Promise((r) => server.close(r)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];

  const before = cookieOf(await fetch(`${base}/touch`));
  const login = await fetch(`${base}/secure/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: before },
    body: JSON.stringify({ username: 'alice', password: PASSWORD }),
  });
  assert.equal(login.status, 200);
  const after = cookieOf(login);
  assert.ok(after && after !== before, 'session ID phải đổi sau khi đăng nhập (chống session fixation)');

  const me = await (await fetch(`${base}/me`, { headers: { cookie: after } })).json();
  assert.deepEqual(me, { userId: 7, username: 'alice' });
});
