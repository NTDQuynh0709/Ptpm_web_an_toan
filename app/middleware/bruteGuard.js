'use strict';

/**
 * bruteGuard – middleware chống tấn công brute-force cho route đăng nhập.
 * Người viết: Nguyễn Thị Khánh Linh
 *
 * Cách hoạt động – đếm theo LẦN THỬ (không chờ tới khi biết là sai):
 *  1. Request đăng nhập vừa tới là tăng bộ đếm theo IP ngay, trước khi kiểm tra
 *     mật khẩu. Nhờ vậy gửi nhiều request song song (Hydra mặc định 16 luồng)
 *     cũng không lọt qua ngưỡng.
 *  2. IP vượt ngưỡng: trả 429 + Retry-After, KHÔNG tính thêm vào tài khoản,
 *     để kẻ tấn công đã bị chặn không làm khóa luôn tài khoản của nạn nhân.
 *  3. Tăng bộ đếm theo tài khoản; vượt ngưỡng thì trả 429 (chống tấn công
 *     phân tán từ nhiều IP vào một tài khoản).
 *  4. Chưa vượt: chờ một khoảng tăng dần theo số lần đã thử, rồi cho qua.
 *  5. Đăng nhập đúng: route gọi guard.onSuccess(req) để
 *     - trả lại lượt vừa dùng cho IP (lần thử thành công không bị tính),
 *     - xóa bộ đếm của tài khoản.
 *     Cố ý KHÔNG xóa hẳn bộ đếm IP: nếu xóa, kẻ tấn công chỉ cần đăng nhập đúng
 *     vào tài khoản của chính mình là “làm mới” được giới hạn.
 *
 * Khi chạy sau Nginx, ứng dụng phải bật app.set('trust proxy', 1)
 * để req.ip là IP thật của client.
 */

const DEFAULTS = Object.freeze({
  maxPerIp: 5, // số lần thử tối đa của một IP trong một cửa sổ
  maxPerUser: 10, // số lần thử tối đa vào một tài khoản trong một cửa sổ
  windowSec: 15 * 60, // độ dài cửa sổ đếm (giây)
  baseDelayMs: 100, // độ trễ cơ sở
  maxDelayMs: 5000, // độ trễ tối đa
});

const BLOCK_MESSAGE = 'Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau.';

/** Độ trễ tăng dần: 2^(số lần đã thử trước đó) × base, tối đa maxDelayMs. */
function computeDelay(priorAttempts, baseDelayMs = DEFAULTS.baseDelayMs, maxDelayMs = DEFAULTS.maxDelayMs) {
  if (priorAttempts <= 0 || baseDelayMs <= 0) return 0;
  return Math.min(baseDelayMs * 2 ** priorAttempts, maxDelayMs);
}

/** Chuẩn hóa tên đăng nhập để "Admin", " admin " và "admin" dùng chung một bộ đếm. */
function normalizeUsername(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().slice(0, 100);
}

/**
 * Làm sạch giá trị trước khi ghi log: bỏ xuống dòng, khoảng trắng, ký tự điều khiển.
 * Tránh kẻ tấn công chèn dòng log giả (log injection) làm sai lệch việc giám sát.
 */
function sanitizeForLog(value) {
  return String(value).replace(/[\s\u0000-\u001f\u007f]/g, '_').slice(0, 100) || '-';
}

/**
 * @param {object}   options
 * @param {object}   options.store      bộ đếm: incr/decr/get/ttl/reset (MemoryStore hoặc Redis)
 * @param {object}   [options.logger]   có warn(msg); mặc định console
 * @param {Function} [options.getIp]    lấy IP từ request; mặc định req.ip
 * @param {Function} [options.sleep]    hàm chờ (ms) – thay được khi kiểm thử
 * @param {number}   [options.maxPerIp] [options.maxPerUser] [options.windowSec]
 *                   [options.baseDelayMs] [options.maxDelayMs]  xem DEFAULTS
 * @returns {{ middleware: Function, onSuccess: Function, refundUser: Function, options: object }}
 */
function createBruteGuard(options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const { store } = opts;
  if (!store) throw new Error('bruteGuard: thiếu store để lưu bộ đếm');
  const logger = opts.logger || console;
  const getIp = opts.getIp || ((req) => req.ip);
  const sleep = opts.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  function keysOf(req) {
    const ip = getIp(req) || 'unknown';
    const user = normalizeUsername(req.body && req.body.username);
    return {
      ip,
      user,
      ipKey: `attempt:ip:${ip}`,
      userKey: user ? `attempt:user:${user}` : null,
    };
  }

  async function block(res, keys, reason, keyToWait) {
    const retryAfter = Math.max(1, await store.ttl(keyToWait));
    logger.warn(
      `LOGIN_BLOCKED ip=${sanitizeForLog(keys.ip)} user=${sanitizeForLog(keys.user)} reason=${reason}`
    );
    res.set('Retry-After', String(retryAfter));
    return res.status(429).json({ message: BLOCK_MESSAGE, retryAfter });
  }

  async function middleware(req, res, next) {
    try {
      const keys = keysOf(req);
      req.bruteGuard = keys;

      const ipCount = await store.incr(keys.ipKey, opts.windowSec);
      if (ipCount > opts.maxPerIp) return await block(res, keys, 'ip', keys.ipKey);

      let userCount = 0;
      if (keys.userKey) {
        userCount = await store.incr(keys.userKey, opts.windowSec);
        if (userCount > opts.maxPerUser) return await block(res, keys, 'user', keys.userKey);
      }

      // Cho bước sau (CAPTCHA) biết đây là lần thử thứ mấy
      keys.ipCount = ipCount;
      keys.userCount = userCount;

      const delay = computeDelay(Math.max(ipCount, userCount) - 1, opts.baseDelayMs, opts.maxDelayMs);
      if (delay > 0) await sleep(delay);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  /** Gọi sau khi đăng nhập đúng. */
  async function onSuccess(req) {
    const keys = req.bruteGuard || keysOf(req);
    await store.decr(keys.ipKey);
    if (keys.userKey) await store.reset(keys.userKey);
  }

  /**
   * Trả lại lượt cho TÀI KHOẢN khi request chưa qua CAPTCHA (mật khẩu chưa được kiểm tra).
   * Nhờ vậy bot không giải CAPTCHA thì không khóa được tài khoản người khác.
   * Lượt của IP vẫn bị tính.
   */
  async function refundUser(req) {
    const { userKey } = req.bruteGuard || keysOf(req);
    if (userKey) await store.decr(userKey);
  }

  return { middleware, onSuccess, refundUser, options: opts };
}

module.exports = {
  createBruteGuard,
  computeDelay,
  normalizeUsername,
  sanitizeForLog,
  DEFAULTS,
  BLOCK_MESSAGE,
};
