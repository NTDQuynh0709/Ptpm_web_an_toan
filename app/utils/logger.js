'use strict';

// Module ghi log – Nhung phụ trách. Xem GIAO_VIEC.md mục 1.
// Middleware và router secure của Linh gọi: logger.info(msg), logger.warn(msg), logger.error(msg)
//
// Định dạng mỗi dòng (fail2ban của Quỳnh dựa vào định dạng này):
//   2026-12-07T10:15:30.123Z WARN LOGIN_FAILED ip=192.168.56.20 user=admin
//
// TODO: ghi ra cả màn hình và file; file lấy từ process.env.LOG_FILE, mặc định logs/app.log
// TODO: tự tạo thư mục chứa file log nếu chưa có
// TODO: giữ nguyên nội dung message, không sửa/cắt

function info(message) {
  // TODO
}

function warn(message) {
  // TODO
}

function error(message) {
  // TODO
}

module.exports = { info, warn, error };
