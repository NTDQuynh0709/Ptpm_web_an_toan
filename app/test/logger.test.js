'use strict';

// Kiểm thử module ghi log – Nhung phụ trách. Chạy bằng: npm test (trong thư mục app/)
const test = require('node:test');
const assert = require('node:assert/strict');

test('logger ghi đúng định dạng vào file', () => {
  // TODO: đặt process.env.LOG_FILE tới một file tạm, gọi warn('LOGIN_FAILED ip=1.2.3.4 user=a'),
  //       đọc lại file và kiểm tra dòng khớp /^\d{4}-\d{2}-\d{2}T.*Z WARN LOGIN_FAILED ip=1\.2\.3\.4 user=a$/
  assert.ok(true, 'TODO: thay bằng kiểm thử thật');
});
