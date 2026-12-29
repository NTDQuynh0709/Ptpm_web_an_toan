'use strict';

/**
 * Bộ giám sát: đứng giữa bruteGuard/route secure và logger, ghi nhận các sự kiện
 * LOGIN_* để trang /monitor.html hiển thị. Log vẫn được ghi ra file như cũ.
 * Chỉ giữ trong bộ nhớ, khởi động lại ứng dụng thì đếm lại từ đầu.
 */

const EVENT = /^(LOGIN_[A-Z]+) ip=(\S+) user=(\S*)(?: reason=(\S+))?$/;

/**
 * @param {object} deps
 * @param {object} deps.logger  logger thật: info(msg), warn(msg), error(msg)
 * @param {object} deps.store   MemoryStore dùng chung với bruteGuard
 * @param {object} deps.limits  { maxPerIp, maxPerUser }
 * @param {number} [deps.maxEvents] số sự kiện gần nhất được giữ lại
 */
function createMonitor({ logger, store, limits, maxEvents = 50 }) {
  const events = [];
  const totals = { LOGIN_FAILED: 0, LOGIN_BLOCKED: 0, LOGIN_CAPTCHA: 0, LOGIN_SUCCESS: 0 };
  const startedAt = new Date().toISOString();

  function record(message) {
    const match = EVENT.exec(message);
    if (!match) return;
    const [, type, ip, user, reason = ''] = match;
    if (Object.hasOwn(totals, type)) totals[type] += 1;
    events.unshift({ time: new Date().toISOString(), type, ip, user, reason });
    if (events.length > maxEvents) events.pop();
  }

  const list = (prefix, max) => store.list(prefix)
    .map(({ key, count, ttl }) => ({ name: key.slice(prefix.length), count, max, ttl, locked: count >= max }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 50);

  return {
    logger: {
      info(message) { record(message); logger.info(message); },
      warn(message) { record(message); logger.warn(message); },
      error(message) { record(message); logger.error(message); },
    },
    snapshot: () => ({
      startedAt,
      totals: { ...totals },
      ips: list('attempt:ip:', limits.maxPerIp),
      users: list('attempt:user:', limits.maxPerUser),
      events: [...events],
    }),
  };
}

module.exports = { createMonitor };
