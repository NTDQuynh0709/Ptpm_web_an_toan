# SecureLogin – Phát hiện và ngăn chặn tấn công brute-force

Đề tài 8 – demo tấn công brute-force vào form đăng nhập và cách ngăn chặn bằng
**custom middleware (Express.js)** và **fail2ban**.

> Hướng dẫn cài đặt và chạy demo đầy đủ sẽ do Nhung bổ sung khi các phần code hoàn thiện.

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
