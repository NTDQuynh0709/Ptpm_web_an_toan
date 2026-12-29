'use strict';

/**
 * Route đăng nhập / đăng ký – bản SECURE.
 * Người viết: Nguyễn Thị Khánh Linh
 *
 * So với bản vulnerable:
 *  - Có middleware bruteGuard giới hạn số lần thử (429 + Retry-After).
 *  - Yêu cầu CAPTCHA sau vài lần thử (middleware/captcha.js).
 *  - Mật khẩu băm bằng bcrypt, không lưu plaintext.
 *  - Một thông báo lỗi chung cho mọi trường hợp sai → không dò được username.
 *  - Luôn chạy bcrypt.compare (kể cả khi user không tồn tại) → thời gian phản hồi
 *    như nhau, không dò username qua thời gian (timing attack).
 *  - Kiểm tra kiểu và độ dài dữ liệu đầu vào.
 *  - Đổi session ID sau khi đăng nhập (chống session fixation).
 *  - Ghi log LOGIN_FAILED / LOGIN_SUCCESS để phát hiện và giám sát tấn công.
 *
 * Phụ thuộc truyền vào (do các phần khác của dự án cung cấp):
 *  - db:     findUserByUsername(username) -> { id, username, passwordHash } | null
 *            createUser({ username, passwordHash }) -> { id }
 *            username luôn được truyền vào ở dạng đã chuẩn hóa (chữ thường).
 *  - logger: warn(msg), info(msg)
 *  - guard:  kết quả của createBruteGuard(...)
 */

const express = require('express');
const bcrypt = require('bcryptjs');
const { normalizeUsername, sanitizeForLog } = require('../middleware/bruteGuard');

const GENERIC_LOGIN_ERROR = 'Sai tên đăng nhập hoặc mật khẩu';
const MAX_PASSWORD_BYTES = 72; // bcrypt chỉ dùng 72 byte đầu của mật khẩu
const USERNAME_PATTERN = /^[a-z0-9_.]{3,30}$/;

const COMMON_PASSWORDS = new Set([
  '12345678', '123456789', '1234567890', 'password', 'password1', 'password123',
  'qwerty123', '11111111', '00000000', 'abc12345', 'iloveyou', 'admin123',
  'matkhau123', 'matkhau1', 'abcd1234', '1q2w3e4r',
]);

/** Trả về danh sách lỗi; rỗng nghĩa là mật khẩu đạt yêu cầu. */
function checkPasswordPolicy(password, username = '') {
  const errors = [];
  if (password.length < 8) errors.push('Mật khẩu phải có ít nhất 8 ký tự');
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    errors.push(`Mật khẩu tối đa ${MAX_PASSWORD_BYTES} byte`);
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.push('Mật khẩu phải có cả chữ cái và chữ số');
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) errors.push('Mật khẩu quá phổ biến');
  if (username && password.toLowerCase().includes(username)) {
    errors.push('Mật khẩu không được chứa tên đăng nhập');
  }
  return errors;
}

const isText = (value, maxLength) =>
  typeof value === 'string' && value.length > 0 && value.length <= maxLength;

/**
 * @param {object} deps
 * @param {object} deps.db
 * @param {object} deps.guard
 * @param {object} [deps.captcha]     kết quả của createCaptcha(...); bỏ trống = không dùng CAPTCHA
 * @param {object} [deps.logger]      mặc định console
 * @param {number} [deps.bcryptCost]  mặc định 12
 */
function createSecureRouter({ db, guard, captcha = null, logger = console, bcryptCost = 12 } = {}) {
  if (!db || !guard) throw new Error('createSecureRouter: cần db và guard');

  const router = express.Router();
  // Hash giả cùng cost với hash thật, dùng khi user không tồn tại để thời gian xử lý như nhau.
  const dummyHash = bcrypt.hashSync('dummy-password-for-equal-timing', bcryptCost);

  if (captcha) {
    router.get('/captcha', (req, res) => {
      res.set('Cache-Control', 'no-store');
      res.json(captcha.issue());
    });
  }

  /** Báo giao diện hiện CAPTCHA cho lần thử kế tiếp. */
  const loginError = (req) => ({
    message: GENERIC_LOGIN_ERROR,
    ...(captcha && captcha.isRequiredNext(req.bruteGuard) ? { captchaRequired: true } : {}),
  });

  router.post('/login', guard.middleware, async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      const ip = sanitizeForLog(req.bruteGuard.ip);
      const logUser = sanitizeForLog(normalizeUsername(username));

      if (captcha && captcha.isRequired(req.bruteGuard)) {
        const { captchaId, captchaAnswer } = req.body || {};
        if (!captcha.verify(captchaId, captchaAnswer)) {
          await guard.refundUser(req);
          logger.warn(`LOGIN_CAPTCHA ip=${ip} user=${logUser} reason=${captchaId ? 'wrong' : 'missing'}`);
          return res.status(403).json({ message: 'Vui lòng nhập đúng mã CAPTCHA', captchaRequired: true });
        }
      }

      if (!isText(username, 100) || !isText(password, 200)) {
        logger.warn(`LOGIN_FAILED ip=${ip} user=${logUser} reason=invalid_input`);
        return res.status(401).json(loginError(req));
      }

      const user = await db.findUserByUsername(normalizeUsername(username));
      const passwordOk = await bcrypt.compare(password, user ? user.passwordHash : dummyHash);

      if (!user || !passwordOk) {
        logger.warn(`LOGIN_FAILED ip=${ip} user=${logUser}`);
        return res.status(401).json(loginError(req));
      }

      await guard.onSuccess(req);
      logger.info(`LOGIN_SUCCESS ip=${ip} user=${logUser}`);

      const respond = () => {
        if (req.session) {
          req.session.userId = user.id;
          req.session.username = user.username; // trang hồ sơ (/api/me) hiển thị tên
        }
        res.json({ message: 'Đăng nhập thành công', user: { id: user.id, username: user.username } });
      };
      if (req.session && typeof req.session.regenerate === 'function') {
        return req.session.regenerate((err) => (err ? next(err) : respond()));
      }
      return respond();
    } catch (err) {
      return next(err);
    }
  });

  router.post('/register', async (req, res, next) => {
    try {
      const { username, password } = req.body || {};
      if (!isText(username, 100) || !USERNAME_PATTERN.test(normalizeUsername(username))) {
        return res.status(400).json({
          message: 'Tên đăng nhập dài 3–30 ký tự, chỉ gồm chữ thường, số, dấu _ và dấu .',
        });
      }
      if (!isText(password, 200)) {
        return res.status(400).json({ message: 'Vui lòng nhập mật khẩu' });
      }

      const name = normalizeUsername(username);
      const errors = checkPasswordPolicy(password, name);
      if (errors.length > 0) {
        return res.status(400).json({ message: 'Mật khẩu chưa đủ mạnh', errors });
      }
      if (await db.findUserByUsername(name)) {
        return res.status(409).json({ message: 'Tên đăng nhập đã tồn tại' });
      }

      const passwordHash = await bcrypt.hash(password, bcryptCost);
      let created;
      try {
        created = await db.createUser({ username: name, passwordHash });
      } catch (err) {
        // Hai request cùng tên có thể cùng qua bước kiểm tra ở trên trong lúc chờ bcrypt;
        // ràng buộc UNIQUE của CSDL chặn request đến sau.
        if (await db.findUserByUsername(name)) {
          return res.status(409).json({ message: 'Tên đăng nhập đã tồn tại' });
        }
        throw err;
      }
      logger.info(`REGISTER ip=${sanitizeForLog(req.ip)} user=${sanitizeForLog(name)}`);
      return res.status(201).json({ message: 'Đăng ký thành công', user: { id: created.id, username: name } });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createSecureRouter, checkPasswordPolicy, GENERIC_LOGIN_ERROR };
