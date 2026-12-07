'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MemoryStore } = require('../store/memoryStore');

function makeStore() {
  const clock = { t: 1_000_000 };
  const store = new MemoryStore({ now: () => clock.t, sweepIntervalMs: 0 });
  return { store, clock };
}

test('incr tăng bộ đếm và đặt thời hạn ở lần đầu', async () => {
  const { store } = makeStore();
  assert.equal(await store.incr('k', 60), 1);
  assert.equal(await store.incr('k', 60), 2);
  assert.equal(await store.get('k'), 2);
  assert.equal(await store.ttl('k'), 60);
});

test('cửa sổ cố định: lần tăng sau không kéo dài thời hạn', async () => {
  const { store, clock } = makeStore();
  await store.incr('k', 60);
  clock.t += 30_000;
  await store.incr('k', 60);
  assert.equal(await store.ttl('k'), 30);
});

test('hết thời hạn thì bộ đếm về 0', async () => {
  const { store, clock } = makeStore();
  await store.incr('k', 60);
  clock.t += 60_000;
  assert.equal(await store.get('k'), 0);
  assert.equal(await store.ttl('k'), 0);
  assert.equal(await store.incr('k', 60), 1, 'bắt đầu cửa sổ mới');
});

test('decr không giảm dưới 0 và giữ nguyên thời hạn', async () => {
  const { store } = makeStore();
  await store.incr('k', 60);
  assert.equal(await store.decr('k'), 0);
  assert.equal(await store.decr('k'), 0);
  assert.equal(await store.ttl('k'), 60);
  assert.equal(await store.decr('khong-co'), 0);
});

test('reset xóa bộ đếm', async () => {
  const { store } = makeStore();
  await store.incr('k', 60);
  await store.reset('k');
  assert.equal(await store.get('k'), 0);
});

test('sweep dọn các khóa hết hạn', async () => {
  const { store, clock } = makeStore();
  await store.incr('a', 10);
  await store.incr('b', 100);
  clock.t += 20_000;
  store.sweep();
  assert.equal(store.entries.size, 1);
  assert.ok(store.entries.has('b'));
});
