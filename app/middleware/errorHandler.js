'use strict';

/**
 * Xử lý lỗi chung của ứng dụng.
 * - Lỗi do client (JSON sai định dạng: 400, dữ liệu quá lớn: 413...): giữ đúng mã 4xx.
 * - Lỗi khác: ghi log và trả 500, không để lộ chi tiết lỗi ra ngoài.
 */
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const status = err.status || err.statusCode;
  if (status >= 400 && status < 500) {
    return res.status(status).json({ message: 'Yêu cầu không hợp lệ' });
  }

  console.error(err);
  return res.status(500).json({ message: 'Lỗi máy chủ' });
}

module.exports = errorHandler;
