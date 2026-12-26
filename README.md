# SecureLogin – Phát hiện và ngăn chặn tấn công brute-force

Đề tài 8 – demo tấn công brute-force vào form đăng nhập và cách ngăn chặn bằng
**custom middleware (Express.js)** và **fail2ban**.

## Yêu cầu

| Phần mềm | Phiên bản | Dùng cho |
|---|---|---|
| Node.js | 22.5 trở lên (khuyên dùng 22 LTS hoặc 24) | Chạy ứng dụng và kiểm thử; dùng `node:sqlite` có sẵn, không cần cài thêm SQLite |
| Python | 3.10 trở lên | Script tấn công, đo đạc (`attack/`); chỉ dùng thư viện chuẩn |
| Git | bất kỳ | Tải mã nguồn |
| Ubuntu Server 22.04 (máy ảo) | – | Nginx, fail2ban, SSH (phần mở rộng) |

## Cài đặt

```bash
git clone https://github.com/NTDQuynh0709/Ptpm_web_an_toan.git
cd Ptpm_web_an_toan/app
npm install
cp .env.example .env      # rồi điền SESSION_SECRET
npm run seed              # tạo tài khoản admin cho cả hai phiên bản
```

Mật khẩu của `admin` lấy từ dòng 800 của `attack/wordlists/sample-1000.txt`.
Đổi mật khẩu mẫu thì xóa `app/db/database.sqlite` rồi chạy lại `npm run seed`.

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
| `test/secure.test.js` | Đăng ký với mật khẩu mạnh, băm bcrypt, thông báo lỗi chung, 20 request song song chỉ 5 request được xử lý, chống chèn dòng log giả, đổi session ID sau khi đăng nhập |
| `test/logger.test.js` | Định dạng dòng log |

## Chạy ứng dụng

```bash
cd app
npm start
```

Ứng dụng chạy tại http://localhost:3000. Biến môi trường (đặt trong `app/.env`, xem `app/.env.example`):

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `PORT` | Cổng chạy ứng dụng | `3000` |
| `HOST` | Địa chỉ lắng nghe; demo trực tiếp từ máy Kali thì đặt `0.0.0.0` | `127.0.0.1` |
| `SESSION_SECRET` | Khóa ký session (bắt buộc đặt khi demo) | – |
| `TRUST_PROXY` | Đặt `1` **chỉ khi** chạy sau Nginx | `0` |
| `LOG_FILE` | File log cho fail2ban đọc | `logs/app.log` |

> **Vì sao có `TRUST_PROXY`:** ứng dụng lấy IP client từ header `X-Forwarded-For` chỉ khi tin proxy.
> Nếu luôn tin header này mà request đi thẳng tới ứng dụng, kẻ tấn công gửi `X-Forwarded-For` giả
> cho mỗi request là đổi được “IP” và vượt qua giới hạn 5 lần/IP. Nginx trong `config/nginx/`
> ghi đè header này bằng IP thật, nên chỉ bật `TRUST_PROXY=1` khi chạy sau Nginx.

## Hai phiên bản để so sánh

| Đường dẫn | Phiên bản | Đặc điểm |
|---|---|---|
| `POST /vulnerable/login` | Có lỗ hổng | Không giới hạn số lần thử, báo riêng “User không tồn tại” / “Sai mật khẩu”, mật khẩu plaintext |
| `POST /secure/login` | An toàn | Middleware `bruteGuard` (5 lần/IP, 10 lần/tài khoản trong 15 phút, trả 429 + `Retry-After`), bcrypt, thông báo lỗi chung |

Thử nhanh bằng `curl`:

```bash
curl -X POST http://127.0.0.1:3000/secure/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"sai\"}"
```

Gửi lệnh trên 6 lần liên tiếp: 5 lần đầu trả `401`, lần thứ 6 trả `429 Too Many Requests`.

## Chạy demo tấn công

Chạy ứng dụng (`npm start`) ở một cửa sổ, rồi mở cửa sổ khác:

```bash
cd attack
# So sánh hai phiên bản, lưu kết quả vào results/ket-qua.csv
python measure.py
# Tấn công từng phiên bản
python brute_force.py --url http://127.0.0.1:3000/vulnerable/login --user admin --wordlist wordlists/sample-1000.txt
python brute_force.py --url http://127.0.0.1:3000/secure/login --user admin --wordlist wordlists/sample-1000.txt
```

Dùng `127.0.0.1` thay vì `localhost`: trên Windows, `localhost` thử IPv6 (`::1`) trước,
mà ứng dụng chỉ nghe ở `127.0.0.1`, nên mỗi request chậm thêm khoảng 2 giây và làm sai số liệu thời gian.

Bản secure chặn theo IP trong 15 phút: đo lại ngay sẽ bị `429` từ đầu,
khởi động lại ứng dụng (bộ đếm lưu trong bộ nhớ) hoặc chờ hết 15 phút.

Lệnh Hydra: xem `attack/HYDRA.md`. Nginx, fail2ban, SSH: xem `config/`.

## Kiểm chứng fail2ban đã chặn

Sau khi tấn công vào bản an toàn, kiểm tra IP có bị ban chưa:

```bash
sudo fail2ban-client status nodejs-login
```

IP tấn công sẽ xuất hiện trong mục `Banned IP list`.

Gỡ chặn một IP khi demo xong:

```bash
sudo fail2ban-client set nodejs-login unbanip <IP>
```

Lưu ý: file `jail.local` đang bỏ qua `127.0.0.1` bằng `ignoreip`, nên muốn thấy IP bị ban
phải tấn công từ một máy khác trong mạng LAN, hoặc tạm bỏ dòng `ignoreip` để thử.

## Ví dụ password spraying

Repo đã có script `attack/spray.py` để thử từng mật khẩu phổ biến trên nhiều tài khoản:

```bash
cd attack
python spray.py --url http://127.0.0.1:3000/secure/login --users users.txt --passwords common.txt
```

Trong đó `users.txt` có một tên đăng nhập trên mỗi dòng, còn `common.txt` có một mật khẩu phổ biến trên mỗi dòng.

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
