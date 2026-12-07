'use strict';

// Kết nối SQLite – Quỳnh phụ trách. Router secure của Linh gọi ĐÚNG tên các hàm dưới đây.
// Dùng truy vấn có tham số (?), không nối chuỗi SQL.

// TODO: mở file SQLite, tạo bảng nếu chưa có:
//   users      (id, username UNIQUE – chữ thường, password_hash)   – bản secure
//   users_vuln (id, username UNIQUE, password – plaintext)        – bản vulnerable

/** @returns {Promise<{id:number, username:string, passwordHash:string} | null>} */
async function findUserByUsername(username) {
  throw new Error('TODO: chưa làm');
}

/** @returns {Promise<{id:number}>} */
async function createUser({ username, passwordHash }) {
  throw new Error('TODO: chưa làm');
}

// TODO: các hàm cho bảng users_vuln dùng trong routes/vulnerable.js

module.exports = { findUserByUsername, createUser };
