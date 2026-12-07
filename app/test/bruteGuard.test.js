'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createBruteGuard,
  computeDelay,
  normalizeUsername,
  sanitizeForLog,
} = require('../middleware/bruteGuard');
const { MemoryStore } = require('../store/memoryStore');

/** Gọi middleware với request/response giả, trả về kết quả. */
function run(guard, { ip = '10.0.0.1', username } = {}) {
  return new Promise((resolve, reject) => {
    const req = { ip, body: username === undefined ? {} : { username } };
    const res = {
      headers: {},
      statusCode: 200,
      set(k, v) { this.headers[k] = v; return this; },
      status(c) { this.statusCode = c; return this; },
      json(body) { resolve({ blocked: true, status: this.statusCode, headers: this.headers, body, req }); return this; },
    };
    guard.middleware(req, res, (err) => (err ? reject(err) : resolve({ blocked: false, req })));
  });
}

function setup(extra = {}) {
  const clock = { t: 5_000_000 };
  const store = new MemoryStore({ now: () => clock.t, sweepIntervalMs: 0 });
  const logs = [];
  const sleeps = [];
  const guard = createBruteGuard({
    store,
    logger: { warn: (m) => logs.push(m) },
    sleep: async (ms) => { sleeps.push(ms); },
    ...extra,
  });
  return { guard, store, clock, logs, sleeps };
}

test('computeDelay tăng gấp đôi và có giới hạn trên', () => {
  assert.equal(computeDelay(0), 0);
  assert.equal(computeDelay(1), 200);
  assert.equal(computeDelay(2), 400);
  assert.equal(computeDelay(3), 800);
  assert.equal(computeDelay(10), 5000);
  assert.equal(computeDelay(3, 0), 0, 'base = 0 thì tắt độ trễ');
});

test('normalizeUsername và sanitizeForLog', () => {
  assert.equal(normalizeUsername('  Admin '), 'admin');
  assert.equal(normalizeUsername(['admin']), '');
  assert.equal(sanitizeForLog('a\nLOGIN_FAILED ip=1.2.3.4'), 'a_LOGIN_FAILED_ip=1.2.3.4');
  assert.equal(sanitizeForLog(''), '-');
});

test('cho qua 5 lần đầu của một IP, lần thứ 6 bị chặn 429 kèm Retry-After', async () => {
  const { guard, logs } = setup();
  for (let i = 1; i <= 5; i++) {
    const r = await run(guard, { username: 'alice' });
    assert.equal(r.blocked, false, `lần ${i} phải được cho qua`);
  }
  const r = await run(guard, { username: 'alice' });
  assert.equal(r.blocked, true);
  assert.equal(r.status, 429);
  assert.equal(r.headers['Retry-After'], String(15 * 60));
  assert.match(logs.at(-1), /^LOGIN_BLOCKED ip=10\.0\.0\.1 user=alice reason=ip$/);
});

test('độ trễ tăng dần theo số lần đã thử', async () => {
  const { guard, sleeps } = setup();
  for (let i = 0; i < 4; i++) await run(guard, { username: 'alice' });
  assert.deepEqual(sleeps, [200, 400, 800]);
});

test('password spraying: một IP thử nhiều tài khoản vẫn bị chặn theo IP', async () => {
  const { guard } = setup();
  for (let i = 1; i <= 5; i++) {
    assert.equal((await run(guard, { username: `user${i}` })).blocked, false);
  }
  assert.equal((await run(guard, { username: 'user6' })).blocked, true);
});

test('tấn công phân tán: nhiều IP vào một tài khoản bị chặn theo tài khoản', async () => {
  const { guard, logs } = setup();
  for (let i = 1; i <= 10; i++) {
    assert.equal((await run(guard, { ip: `10.1.0.${i}`, username: 'alice' })).blocked, false);
  }
  const r = await run(guard, { ip: '10.1.0.99', username: 'alice' });
  assert.equal(r.status, 429);
  assert.match(logs.at(-1), /reason=user$/);
});

test('IP đã bị chặn không làm tăng bộ đếm của tài khoản nạn nhân', async () => {
  const { guard, store } = setup();
  for (let i = 0; i < 30; i++) await run(guard, { ip: '6.6.6.6', username: 'bob' });
  assert.equal(await store.get('attempt:user:bob'), 5);
  const victim = await run(guard, { ip: '10.0.0.2', username: 'bob' });
  assert.equal(victim.blocked, false, 'chủ tài khoản ở IP khác vẫn đăng nhập được');
});

test('onSuccess trả lại lượt cho IP và xóa bộ đếm tài khoản', async () => {
  const { guard, store } = setup();
  await run(guard, { username: 'alice' });
  await run(guard, { username: 'alice' });
  const ok = await run(guard, { username: 'alice' });
  await guard.onSuccess(ok.req);
  assert.equal(await store.get('attempt:ip:10.0.0.1'), 2, 'chỉ còn 2 lần sai được tính');
  assert.equal(await store.get('attempt:user:alice'), 0);
});

test('đăng nhập đúng nhiều lần liên tiếp không bị chặn', async () => {
  const { guard } = setup();
  for (let i = 0; i < 20; i++) {
    const r = await run(guard, { username: 'alice' });
    assert.equal(r.blocked, false, `lần ${i + 1}`);
    await guard.onSuccess(r.req);
  }
});

test('hết cửa sổ 15 phút thì được thử lại', async () => {
  const { guard, clock } = setup();
  for (let i = 0; i < 6; i++) await run(guard, { username: 'alice' });
  clock.t += 15 * 60 * 1000;
  assert.equal((await run(guard, { username: 'alice' })).blocked, false);
});

test('request không có username vẫn bị giới hạn theo IP', async () => {
  const { guard } = setup();
  for (let i = 0; i < 5; i++) assert.equal((await run(guard)).blocked, false);
  assert.equal((await run(guard)).blocked, true);
});

test('thiếu store thì báo lỗi khi khởi tạo', () => {
  assert.throws(() => createBruteGuard({}), /thiếu store/);
});
