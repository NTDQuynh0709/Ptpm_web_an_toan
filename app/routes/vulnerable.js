'use strict';

// Route đăng nhập / đăng ký bản VULNERABLE – Quỳnh phụ trách.
// Cố ý có lỗ hổng để demo.

const express = require('express');
const router = express.Router();

const {
    findVulnUserByUsername,
    createVulnUser
} = require('../db');

// POST /vulnerable/login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        // Kiểm tra dữ liệu đầu vào cơ bản
        if (typeof username !== 'string' || typeof password !== 'string' ||
            !username || !password) {
            return res.status(400).json({
                message: 'Vui lòng nhập username và password'
            });
        }

        // LỖ HỔNG: Không giới hạn số lần đăng nhập sai (Brute Force).
        // LỖ HỔNG: Không có cơ chế khóa tài khoản hoặc trì hoãn đăng nhập.

        const user = await findVulnUserByUsername(
            username.trim().toLowerCase()
        );

        // LỖ HỔNG: Thông báo lỗi khác nhau ("User không tồn tại" / "Sai mật khẩu")
        // giúp kẻ tấn công dò ra username nào có thật (user enumeration).
        if (!user) {
            return res.status(401).json({
                message: 'User không tồn tại'
            });
        }

        // LỖ HỔNG: Mật khẩu được lưu và so sánh dưới dạng plaintext.
        if (password !== user.password) {
            return res.status(401).json({
                message: 'Sai mật khẩu'
            });
        }

        // LỖ HỔNG: Không đổi session ID sau khi đăng nhập (session fixation).
        if (req.session) {
            req.session.userId = user.id;
            req.session.username = user.username;
        }

        return res.status(200).json({
            message: 'Đăng nhập thành công',
            user: {
                id: user.id,
                username: user.username
            }
        });

    } catch (error) {
        console.error('Vulnerable login error:', error);

        return res.status(500).json({
            message: 'Lỗi máy chủ'
        });
    }
});


// POST /vulnerable/register
router.post('/register', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (typeof username !== 'string' || typeof password !== 'string' ||
            !username || !password) {
            return res.status(400).json({
                message: 'Vui lòng nhập username và password'
            });
        }

        const normalizedUsername = username.trim().toLowerCase();

        // LỖ HỔNG: Không kiểm tra độ mạnh mật khẩu.
        // Cho phép mật khẩu yếu như 123456, abc123.

        // Kiểm tra username đã tồn tại
        const existingUser = await findVulnUserByUsername(
            normalizedUsername
        );

        if (existingUser) {
            return res.status(409).json({
                message: 'Username đã tồn tại'
            });
        }

        // LỖ HỔNG: Lưu mật khẩu trực tiếp dưới dạng plaintext.
        await createVulnUser({
            username: normalizedUsername,
            password: password
        });

        return res.status(201).json({
            message: 'Đăng ký thành công'
        });

    } catch (error) {
        console.error('Vulnerable register error:', error);

        // LỖ HỔNG: Không xử lý riêng trường hợp UNIQUE constraint.
        return res.status(500).json({
            message: 'Lỗi máy chủ'
        });
    }
});

module.exports = router;
