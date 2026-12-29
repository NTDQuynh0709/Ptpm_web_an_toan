'use strict';

/**
 * Chỉ cho truy cập từ chính máy chủ (127.0.0.1 / ::1).
 * Kiểm tra cả kết nối thật lẫn req.ip để vẫn đúng khi chạy sau Nginx, và từ chối
 * nếu có proxy đứng trước mà chưa bật TRUST_PROXY (lúc đó không biết IP thật).
 * Kiểm tra thêm header Host để chống DNS rebinding.
 */

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

function isLoopback(ip) {
  const value = String(ip || '').replace(/^::ffff:/, '');
  return value === '::1' || /^127\.\d+\.\d+\.\d+$/.test(value);
}

function localOnly(req, res, next) {
  const hiddenProxy = req.headers['x-forwarded-for'] && !req.app.get('trust proxy');
  if (!hiddenProxy && isLoopback(req.socket.remoteAddress) && isLoopback(req.ip) &&
      LOCAL_HOST.test(req.headers.host || '')) {
    return next();
  }
  return res.status(403).json({ message: 'Trang giám sát chỉ mở được từ chính máy chủ' });
}

module.exports = localOnly;
