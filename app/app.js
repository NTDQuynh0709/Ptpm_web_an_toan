'use strict';

// Ứng dụng Express chính

const express = require('express');
const session = require('express-session');
const path = require('path');
require('dotenv').config();

const app = express();

// 1. Cấu hình IP khi chạy sau Nginx
// Chỉ tin header X-Forwarded-For khi thật sự chạy sau Nginx (đặt TRUST_PROXY=1).
// Nếu luôn bật mà ứng dụng nhận request trực tiếp, kẻ tấn công tự gửi
// X-Forwarded-For giả cho mỗi request là đổi được "IP" và vượt qua giới hạn
// 5 lần/IP của bruteGuard.
const trustProxy = Number(process.env.TRUST_PROXY || 0);
if (trustProxy > 0) {
    app.set('trust proxy', trustProxy);
}

// Không lộ công nghệ máy chủ và đặt security header cho mọi phản hồi
app.disable('x-powered-by');
app.use(require('./middleware/securityHeaders'));

// 2. Middleware xử lý dữ liệu
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// 3. Cấu hình Session
if (!process.env.SESSION_SECRET) {
    console.warn('Chưa đặt SESSION_SECRET trong file .env – đang dùng khóa tạm, chỉ dùng khi chạy thử trên máy.');
}
app.use(session({
    secret: process.env.SESSION_SECRET || 'khoa-tam-chi-dung-khi-chay-thu',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 60 * 1000
    }
}));

// 4. Router Vulnerable
app.use('/vulnerable', require('./routes/vulnerable'));

// 5. Router Secure (middleware chống brute-force của Linh)
const db = require('./db');
const logger = require('./utils/logger');
const { MemoryStore } = require('./store/memoryStore');
const { createBruteGuard, DEFAULTS } = require('./middleware/bruteGuard');
const { createCaptcha } = require('./middleware/captcha');
const localOnly = require('./middleware/localOnly');
const { createMonitor } = require('./utils/monitor');
const { createSecureRouter } = require('./routes/secure');

// Số lần thử không cần CAPTCHA; 0 = tắt CAPTCHA
const captchaAfter = Number(process.env.CAPTCHA_AFTER || 3);
if (!Number.isInteger(captchaAfter) || captchaAfter < 0) {
    throw new Error('CAPTCHA_AFTER phải là số nguyên không âm');
}
const captcha = captchaAfter > 0 ? createCaptcha({ threshold: captchaAfter }) : null;

const store = new MemoryStore();
const monitor = createMonitor({ logger, store, limits: DEFAULTS });
const guard = createBruteGuard({ store, logger: monitor.logger });
app.use('/secure', createSecureRouter({ db, guard, captcha, logger: monitor.logger }));

// Dữ liệu cho trang giám sát /monitor.html, chỉ mở được từ chính máy chủ
app.get('/api/monitor', localOnly, (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(monitor.snapshot());
});

// 6. Phục vụ giao diện trong views
app.use(express.static(path.join(__dirname, 'views')));

// 7. Trang chủ -> trang đăng nhập
app.get('/', (req, res) => {
    res.redirect('/login.html');
});

// Thông tin người đang đăng nhập (trang hồ sơ dùng)
app.get('/api/me', (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ message: 'Chưa đăng nhập' });
    }
    res.json({ userId: req.session.userId, username: req.session.username || null });
});

// Đăng xuất: hủy session trên máy chủ
app.post('/logout', (req, res, next) => {
    req.session.destroy(err => {
        if (err) return next(err);
        res.clearCookie('connect.sid');
        res.json({ message: 'Đã đăng xuất' });
    });
});

// 8. Xử lý lỗi 404
app.use((req, res) => {
    res.status(404).json({
        message: 'Không tìm thấy đường dẫn'
    });
});

// 9. Xử lý lỗi: request sai định dạng trả 4xx, lỗi của máy chủ trả 500
app.use(require('./middleware/errorHandler'));

// 10. Khởi chạy server
const PORT = process.env.PORT || 3000;
// Chỉ nghe ở 127.0.0.1 để không ai gọi thẳng cổng 3000 bỏ qua Nginx.
// Demo trên máy ảo mà máy khác cần gọi thẳng: chạy với HOST=0.0.0.0
const HOST = process.env.HOST || '127.0.0.1';

app.listen(PORT, HOST, () => {
    console.log(`SecureLogin chạy tại http://${HOST}:${PORT}`);
});
