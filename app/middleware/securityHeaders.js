'use strict';

/**
 * Đặt các HTTP security header cho mọi phản hồi.
 * Làm cùng việc của gói `helmet` nhưng không cần thêm phụ thuộc (giữ dự án gọn).
 *
 * - X-Content-Type-Options: nosniff  → trình duyệt không "đoán" kiểu nội dung.
 * - X-Frame-Options + frame-ancestors → chống nhúng trang vào iframe (clickjacking).
 * - Referrer-Policy                  → không rò rỉ đường dẫn qua header Referer.
 * - Content-Security-Policy          → chỉ cho tải tài nguyên từ chính máy chủ.
 *     Ảnh CAPTCHA là data: URI nên img-src thêm 'data:'. Các trang demo có
 *     <style>/<script> nội tuyến nên style-src/script-src phải cho 'unsafe-inline';
 *     hệ thống thật nên tách file và bỏ 'unsafe-inline' để chống XSS tốt hơn.
 */
const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Content-Security-Policy', CSP);
  next();
}

module.exports = securityHeaders;
