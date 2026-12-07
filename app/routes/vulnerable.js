'use strict';

// Route đăng nhập / đăng ký bản VULNERABLE – Quỳnh phụ trách.
// Cố ý có lỗ hổng để demo. Ghi chú rõ từng lỗ hổng bằng comment "// LỖ HỔNG: ..."
// để Linh dùng khi so sánh với bản secure trong báo cáo.

const express = require('express');

const router = express.Router();

// TODO: POST /login
//   - không giới hạn số lần thử
//   - user không tồn tại -> 401 "User không tồn tại"; sai mật khẩu -> 401 "Sai mật khẩu"
//   - so sánh mật khẩu plaintext

// TODO: POST /register – không kiểm tra độ mạnh mật khẩu

module.exports = router;
