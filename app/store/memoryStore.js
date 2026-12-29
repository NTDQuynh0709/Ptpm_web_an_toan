'use strict';

/**
 * MemoryStore – bộ đếm có thời hạn (TTL) lưu trong bộ nhớ.
 * Người viết: Nguyễn Thị Khánh Linh
 *
 * Dùng cho bruteGuard để đếm số lần thử đăng nhập theo IP và theo tài khoản.
 * Cửa sổ thời gian là cửa sổ cố định, bắt đầu từ lần thử đầu tiên:
 * hết cửa sổ thì bộ đếm tự xóa.
 *
 * Giao diện (giống các lệnh Redis tương ứng, để sau này thay bằng Redis):
 *   incr(key, windowSec) -> số lần sau khi tăng      (INCR + EXPIRE)
 *   decr(key)            -> số lần sau khi giảm (≥ 0) (DECR)
 *   get(key)             -> số lần hiện tại          (GET)
 *   ttl(key)             -> số giây còn lại          (TTL)
 *   reset(key)                                       (DEL)
 *
 * Hạn chế: dữ liệu mất khi khởi động lại và không chia sẻ được giữa nhiều server.
 */
class MemoryStore {
  /**
   * @param {object}   [options]
   * @param {Function} [options.now]             hàm trả về thời gian hiện tại (ms), để kiểm thử
   * @param {number}   [options.sweepIntervalMs] chu kỳ dọn khóa hết hạn; 0 = không dọn tự động
   */
  constructor({ now = () => Date.now(), sweepIntervalMs = 60_000 } = {}) {
    this.now = now;
    this.entries = new Map();
    this.timer = null;
    if (sweepIntervalMs > 0) {
      this.timer = setInterval(() => this.sweep(), sweepIntervalMs);
      this.timer.unref();
    }
  }

  live(key) {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry;
  }

  async incr(key, windowSec) {
    let entry = this.live(key);
    if (!entry) {
      entry = { count: 0, expiresAt: this.now() + windowSec * 1000 };
      this.entries.set(key, entry);
    }
    entry.count += 1;
    return entry.count;
  }

  async decr(key) {
    const entry = this.live(key);
    if (!entry) return 0;
    entry.count = Math.max(0, entry.count - 1);
    return entry.count;
  }

  async get(key) {
    const entry = this.live(key);
    return entry ? entry.count : 0;
  }

  async ttl(key) {
    const entry = this.live(key);
    return entry ? Math.ceil((entry.expiresAt - this.now()) / 1000) : 0;
  }

  async reset(key) {
    this.entries.delete(key);
  }

  /** Liệt kê các bộ đếm còn hạn theo tiền tố khóa (cho trang giám sát). */
  list(prefix) {
    const now = this.now();
    const result = [];
    for (const [key, entry] of this.entries) {
      if (key.startsWith(prefix) && entry.expiresAt > now && entry.count > 0) {
        result.push({ key, count: entry.count, ttl: Math.ceil((entry.expiresAt - now) / 1000) });
      }
    }
    return result;
  }

  /** Xóa các khóa đã hết hạn để bộ nhớ không phình to khi bị tấn công từ nhiều IP. */
  sweep() {
    const now = this.now();
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key);
    }
  }

  close() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = { MemoryStore };
