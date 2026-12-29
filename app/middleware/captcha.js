'use strict';

/**
 * CAPTCHA đơn giản, tự sinh ảnh SVG, không cần dịch vụ ngoài.
 *
 * - Bắt buộc khi một IP hoặc một tài khoản đã thử quá `threshold` lần trong cửa sổ
 *   của bruteGuard (dùng chung bộ đếm, xem req.bruteGuard).
 * - Đáp án chỉ lưu ở máy chủ, mỗi mã dùng MỘT lần và hết hạn sau `ttlSec` giây.
 * - Chữ số được vẽ bằng nét (không dùng thẻ <text>) nên không đọc được thẳng từ mã SVG.
 *
 * Hạn chế: chỉ cản bot đơn giản; công cụ nhận dạng ảnh vẫn có thể giải được.
 * Hệ thống thật nên dùng dịch vụ như Turnstile hoặc reCAPTCHA.
 */

const crypto = require('node:crypto');

// Nét vẽ của từng chữ số trên lưới 4 x 6
const STROKES = {
  0: [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]]],
  1: [[[1, 1], [2, 0], [2, 6]], [[0, 6], [4, 6]]],
  2: [[[0, 0], [4, 0], [4, 3], [0, 3], [0, 6], [4, 6]]],
  3: [[[0, 0], [4, 0], [4, 6], [0, 6]], [[1, 3], [4, 3]]],
  4: [[[0, 0], [0, 3], [4, 3]], [[4, 0], [4, 6]]],
  5: [[[4, 0], [0, 0], [0, 3], [4, 3], [4, 6], [0, 6]]],
  6: [[[4, 0], [0, 0], [0, 6], [4, 6], [4, 3], [0, 3]]],
  7: [[[0, 0], [4, 0], [2, 6]]],
  8: [[[0, 0], [4, 0], [4, 6], [0, 6], [0, 0]], [[0, 3], [4, 3]]],
  9: [[[4, 3], [0, 3], [0, 0], [4, 0], [4, 6], [0, 6]]],
};
const WIDTH = 170;
const HEIGHT = 56;

/** Số thực ngẫu nhiên trong [min, max]. */
const rand = (min, max) => min + (crypto.randomInt(0, 1001) / 1000) * (max - min);

function renderSvg(code) {
  const parts = [];
  [...code].forEach((digit, i) => {
    const angle = rand(-0.25, 0.25);
    const cx = 25 + i * 30 + rand(-2, 2);
    const cy = HEIGHT / 2 + rand(-5, 5);
    for (const line of STROKES[digit]) {
      const points = line.map(([gx, gy]) => {
        const x = (gx - 2) * 4.5 + rand(-1.2, 1.2);
        const y = (gy - 3) * 5 + rand(-1.2, 1.2);
        return `${(cx + x * Math.cos(angle) - y * Math.sin(angle)).toFixed(1)},${(cy + x * Math.sin(angle) + y * Math.cos(angle)).toFixed(1)}`;
      });
      parts.push(`<polyline points="${points.join(' ')}" stroke-width="3"/>`);
    }
  });
  for (let i = 0; i < 5; i++) {
    parts.push(`<polyline points="0,${rand(4, 52).toFixed(1)} ${rand(50, 120).toFixed(1)},${rand(4, 52).toFixed(1)} ${WIDTH},${rand(4, 52).toFixed(1)}" stroke-width="1"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">` +
    `<rect width="100%" height="100%" fill="#f1f5f9"/><g fill="none" stroke="#334155" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g></svg>`;
}

/**
 * @param {object}   [options]
 * @param {number}   [options.threshold]  số lần thử không cần CAPTCHA (mặc định 3)
 * @param {number}   [options.ttlSec]     thời hạn của một mã (giây)
 * @param {number}   [options.maxPending] số mã chờ tối đa, để bộ nhớ không phình to
 * @param {Function} [options.now]        thời gian hiện tại (ms) – thay được khi kiểm thử
 * @param {Function} [options.generate]   hàm sinh mã – thay được khi kiểm thử
 */
function createCaptcha({
  threshold = 3,
  ttlSec = 120,
  maxPending = 10_000,
  now = () => Date.now(),
  generate = () => String(crypto.randomInt(0, 100_000)).padStart(5, '0'),
} = {}) {
  const pending = new Map(); // id -> { answer, expiresAt }, theo thứ tự tạo

  function issue() {
    for (const [id, entry] of pending) {
      if (entry.expiresAt > now() && pending.size < maxPending) break;
      pending.delete(id);
    }
    const id = crypto.randomUUID();
    const answer = generate();
    pending.set(id, { answer, expiresAt: now() + ttlSec * 1000 });
    return { id, svg: renderSvg(answer) };
  }

  /** Kiểm tra đáp án; đúng hay sai thì mã cũng bị hủy. */
  function verify(id, answer) {
    if (typeof id !== 'string' || typeof answer !== 'string') return false;
    const entry = pending.get(id);
    if (!entry) return false;
    pending.delete(id);
    return entry.expiresAt > now() && entry.answer === answer.trim();
  }

  const attemptsOf = ({ ipCount = 0, userCount = 0 } = {}) => Math.max(ipCount, userCount);

  return {
    issue,
    verify,
    /** Lần thử hiện tại có phải kèm CAPTCHA không. */
    isRequired: (counts) => attemptsOf(counts) > threshold,
    /** Lần thử kế tiếp có phải kèm CAPTCHA không (để giao diện hiện sẵn). */
    isRequiredNext: (counts) => attemptsOf(counts) >= threshold,
  };
}

module.exports = { createCaptcha };
