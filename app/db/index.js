'use strict';

// node:sqlite có sẵn trong Node.js 22.5+, không cần cài thêm và không phải biên dịch C++
// (better-sqlite3 trước đây không cài được trên Node 24/Windows nếu thiếu Visual C++).
const { DatabaseSync } = require('node:sqlite');
const path = require('path');

// Mở file SQLite
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new DatabaseSync(dbPath);

// Tạo bảng nếu chưa tồn tại
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users_vuln (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL
    );
`);

// Chuẩn bị sẵn các câu truy vấn (một lần khi khởi động)
const findUserStmt = db.prepare(`
        SELECT id, username, password_hash
        FROM users
        WHERE username = ?
    `);

const insertUserStmt = db.prepare(`
        INSERT INTO users (username, password_hash)
        VALUES (?, ?)
    `);

const findVulnUserStmt = db.prepare(`
        SELECT id, username, password
        FROM users_vuln
        WHERE username = ?
    `);

const insertVulnUserStmt = db.prepare(`
        INSERT INTO users_vuln (username, password)
        VALUES (?, ?)
    `);

/**
 * Tìm user trong bảng secure
 * @returns {Promise<{id:number, username:string, passwordHash:string} | null>}
 */
async function findUserByUsername(username) {
    const user = findUserStmt.get(username);

    if (!user) return null;

    return {
        id: user.id,
        username: user.username,
        passwordHash: user.password_hash
    };
}

/**
 * Tạo user trong bảng secure
 * @returns {Promise<{id:number}>}
 */
async function createUser({ username, passwordHash }) {
    const result = insertUserStmt.run(username, passwordHash);

    return {
        id: Number(result.lastInsertRowid)
    };
}

// ========================================
// CÁC HÀM CHO BẢNG VULNERABLE
// ========================================

/**
 * Tìm user trong bảng vulnerable
 */
async function findVulnUserByUsername(username) {
    const user = findVulnUserStmt.get(username);

    if (!user) return null;

    return {
        id: user.id,
        username: user.username,
        password: user.password
    };
}

/**
 * Tạo user vulnerable (lưu plaintext)
 */
async function createVulnUser({ username, password }) {
    const result = insertVulnUserStmt.run(username, password);

    return {
        id: Number(result.lastInsertRowid)
    };
}

module.exports = {
    findUserByUsername,
    createUser,
    findVulnUserByUsername,
    createVulnUser
};
