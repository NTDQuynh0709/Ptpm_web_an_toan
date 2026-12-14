# SecureLogin – Phát hiện và ngăn chặn tấn công brute-force

Đề tài 8 – demo tấn công brute-force vào form đăng nhập và cách ngăn chặn bằng
**custom middleware (Express.js)** và **fail2ban**.

## Yêu cầu

| Phần mềm | Phiên bản | Dùng cho |
|---|---|---|
| Node.js | 20 trở lên | Chạy ứng dụng và kiểm thử |
| Python | 3.10 trở lên | Script tấn công, đo đạc (`attack/`) |
| Git | bất kỳ | Tải mã nguồn |
| Ubuntu Server 22.04 (máy ảo) | – | Nginx, fail2ban, SSH (phần mở rộng) |

## Cài đặt

```bash
git clone https://github.com/NTDQuynh0709/Ptpm_web_an_toan.git
cd Ptpm_web_an_toan/app
npm install
```

## Chạy kiểm thử

```bash
cd app
npm test
```

Bộ kiểm thử dùng `node:test` có sẵn trong Node.js, gồm:

| File | Kiểm tra |
|---|---|
| `test/memoryStore.test.js` | Bộ đếm có thời hạn: tăng, giảm, hết hạn, dọn khóa cũ |
| `test/bruteGuard.test.js` | Chặn sau 5 lần/IP và 10 lần/tài khoản, độ trễ tăng dần, password spraying, tấn công phân tán, người dùng thật không bị chặn nhầm |
| `test/secure.test.js` | Đăng ký với mật khẩu mạnh, băm bcrypt, thông báo lỗi chung, 20 request song song chỉ 5 request được xử lý, chống chèn dòng log giả |
| `test/logger.test.js` | Định dạng dòng log |

## Chạy ứng dụng

```bash
cd app
npm start
```

Ứng dụng chạy tại http://localhost:3000. Biến môi trường:

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `PORT` | Cổng chạy ứng dụng | `3000` |
| `SESSION_SECRET` | Khóa ký session (bắt buộc đặt khi demo) | – |
| `LOG_FILE` | File log cho fail2ban đọc | `logs/app.log` |

## Hai phiên bản để so sánh

| Đường dẫn | Phiên bản | Đặc điểm |
|---|---|---|
| `POST /vulnerable/login` | Có lỗ hổng | Không giới hạn số lần thử, báo riêng “User không tồn tại” / “Sai mật khẩu”, mật khẩu plaintext |
| `POST /secure/login` | An toàn | Middleware `bruteGuard` (5 lần/IP, 10 lần/tài khoản trong 15 phút, trả 429 + `Retry-After`), bcrypt, thông báo lỗi chung |

Thử nhanh bằng `curl` (sau khi `app.js` đã gắn hai route trên):

```bash
curl -X POST http://localhost:3000/secure/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"sai\"}"
```

Gửi lệnh trên 6 lần liên tiếp: 5 lần đầu trả `401`, lần thứ 6 trả `429 Too Many Requests`.

## Chạy demo tấn công

> Phần này bổ sung khi ứng dụng nền (Quỳnh) và script tấn công (Nhung) hoàn thiện:
> tạo tài khoản mẫu (`npm run seed`), chạy `attack/brute_force.py`, `attack/spray.py`,
> `attack/measure.py`, lệnh Hydra trong `attack/HYDRA.md`, cấu hình Nginx và fail2ban trong `config/`.

**Chỉ chạy tấn công trong mạng nội bộ của nhóm (localhost / mạng host-only), không tấn công hệ thống thật.**

## Thành viên

| Thành viên | Vai trò |
|---|---|
| Nguyễn Thị Khánh Linh | Nhóm trưởng – middleware chống brute-force, bản secure |
| Nguyễn Thị Diễm Quỳnh | Phó nhóm – quản lý repo, ứng dụng nền, Nginx, fail2ban |
| Nguyễn Thị Hồng Nhung | Module ghi log, script tấn công và đo đạc, video |

## Cấu trúc thư mục

```
app/                 Ứng dụng Node.js/Express
  middleware/        bruteGuard – middleware chống brute-force        (Linh)
  store/             Bộ đếm số lần thử có thời hạn (TTL)              (Linh)
  routes/secure.js   Route đăng nhập/đăng ký bản secure              (Linh)
  routes/vulnerable.js, app.js, db/, views/  Ứng dụng nền            (Quỳnh)
  utils/logger.js    Ghi log LOGIN_FAILED / LOGIN_BLOCKED            (Nhung)
  test/              Kiểm thử tự động
attack/              Script tấn công, đo đạc                          (Nhung)
config/              Cấu hình Nginx, fail2ban                         (Quỳnh)
docs/                Báo cáo, slide, ảnh minh họa, hướng dẫn Git
```

## Quy ước Git

Xem [docs/HUONG_DAN_GIT.md](docs/HUONG_DAN_GIT.md).

- Cả nhóm làm chung trên nhánh `main`, không chia nhánh, không cần Pull Request.
- Luôn `git pull` trước khi làm và trước khi `git push`.
- Mỗi file một commit, mỗi người commit bằng tài khoản GitHub của mình.
