# SecureLogin – Phát hiện và ngăn chặn tấn công brute-force

Đề tài 8 – demo tấn công brute-force vào form đăng nhập và cách ngăn chặn bằng
**custom middleware (Express.js)**.

## Yêu cầu

| Phần mềm | Phiên bản | Dùng cho |
|---|---|---|
| Node.js | 22.5 trở lên (khuyên dùng 22 LTS hoặc 24) | Chạy ứng dụng và kiểm thử; dùng `node:sqlite` có sẵn, không cần cài thêm SQLite |
| Python | 3.10 trở lên | Script tấn công, đo đạc (`attack/`); chỉ dùng thư viện chuẩn, riêng `plot_results.py` cần `matplotlib` |
| Git | bất kỳ | Tải mã nguồn |
| Ubuntu Server 22.04 (máy ảo) | – | Nginx, SSH (phần mở rộng) |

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
| `test/securityHeaders.test.js` | Đặt đủ security header (CSP, X-Frame-Options...), bỏ `X-Powered-By` |
| `test/captcha.test.js` | CAPTCHA (dùng một lần, hết hạn, bắt buộc từ lần thứ 4), trang giám sát và giới hạn chỉ mở từ máy chủ |
| `test/errorHandler.test.js` | JSON sai định dạng trả 400, lỗi máy chủ trả 500 không lộ chi tiết |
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
| `CAPTCHA_AFTER` | Yêu cầu CAPTCHA sau bao nhiêu lần thử; `0` = tắt | `3` |
| `LOG_FILE` | File ghi log sự kiện đăng nhập | `logs/app.log` |

> **Vì sao có `TRUST_PROXY`:** ứng dụng lấy IP client từ header `X-Forwarded-For` chỉ khi tin proxy.
> Nếu luôn tin header này mà request đi thẳng tới ứng dụng, kẻ tấn công gửi `X-Forwarded-For` giả
> cho mỗi request là đổi được “IP” và vượt qua giới hạn 5 lần/IP. Nginx trong `config/nginx/`
> ghi đè header này bằng IP thật, nên chỉ bật `TRUST_PROXY=1` khi chạy sau Nginx.

## Hai phiên bản để so sánh

| Đường dẫn | Phiên bản | Đặc điểm |
|---|---|---|
| `POST /vulnerable/login` | Có lỗ hổng | Không giới hạn số lần thử, báo riêng “User không tồn tại” / “Sai mật khẩu”, mật khẩu plaintext |
| `POST /secure/login` | An toàn | Middleware `bruteGuard` (5 lần/IP, 10 lần/tài khoản trong 15 phút, trả 429 + `Retry-After`), CAPTCHA sau 3 lần thử, bcrypt, thông báo lỗi chung, security header (CSP, chống clickjacking) |

> **Về CSRF:** không thêm CSRF token cho `/secure/login` và `/vulnerable/login` vì các
> công cụ tấn công (Hydra, script Python) không gửi token/Origin — nếu chặn theo CSRF
> thì sẽ chặn luôn phần demo brute-force, làm sai mục tiêu đề tài. Form đăng nhập vốn
> ít rủi ro CSRF; app đã có cookie `sameSite=lax`, chỉ nhận JSON và đặt `frame-ancestors 'none'`.

Thử nhanh bằng `curl`:

```bash
curl -X POST http://127.0.0.1:3000/secure/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"sai\"}"
```

Gửi lệnh trên 6 lần liên tiếp: 3 lần đầu trả `401`, lần 4 và 5 trả `403` (thiếu CAPTCHA),
lần thứ 6 trả `429 Too Many Requests`.

## Trang giám sát tấn công

Mở http://127.0.0.1:3000/monitor.html để xem số lần đăng nhập sai, IP và tài khoản đang bị khóa,
các sự kiện gần nhất (tự cập nhật mỗi 2 giây). Dữ liệu lưu trong bộ nhớ, khởi động lại ứng dụng là đếm lại.

Dữ liệu chỉ xem được từ chính máy chạy ứng dụng, máy khác nhận `403`. Ứng dụng chạy trên máy ảo Ubuntu
thì mở qua SSH: `ssh -L 3000:127.0.0.1:3000 <user>@<IP máy ảo>` rồi vào địa chỉ trên.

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

Số liệu trong `results/` đo khi chưa có CAPTCHA. Muốn đo lại cùng điều kiện thì đặt `CAPTCHA_AFTER=0`.

Vẽ biểu đồ so sánh vào `docs/anh-minh-hoa/` (cần `pip install matplotlib`):

```bash
python plot_results.py
```

Bản secure chặn theo IP trong 15 phút: đo lại ngay sẽ bị `429` từ đầu,
khởi động lại ứng dụng (bộ đếm lưu trong bộ nhớ) hoặc chờ hết 15 phút.

Lệnh Hydra: xem `attack/HYDRA.md` (bản secure có CAPTCHA sẽ trả `403` rồi `429`,
nên Hydra dừng sớm; đặt `CAPTCHA_AFTER=0` nếu muốn đo brute-force không vướng CAPTCHA).
Nginx, SSH: xem `config/`.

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
| Nguyễn Thị Diễm Quỳnh | Phó nhóm – quản lý repo, ứng dụng nền, Nginx, SSH |
| Nguyễn Thị Hồng Nhung | Module ghi log, script tấn công và đo đạc, video |

## Cấu trúc thư mục

```
app/                 Ứng dụng Node.js/Express
  middleware/        bruteGuard – middleware chống brute-force        (Linh)
  middleware/captcha.js, localOnly.js  CAPTCHA; giới hạn trang giám sát
  store/             Bộ đếm số lần thử có thời hạn (TTL)              (Linh)
  routes/secure.js   Route đăng nhập/đăng ký bản secure              (Linh)
  routes/vulnerable.js, app.js, db/, views/  Ứng dụng nền            (Quỳnh)
  utils/logger.js    Ghi log LOGIN_FAILED / LOGIN_BLOCKED            (Nhung)
  utils/monitor.js, views/monitor.html  Trang giám sát tấn công
  test/              Kiểm thử tự động
attack/              Script tấn công, đo đạc                          (Nhung)
config/              Cấu hình Nginx, SSH                              (Quỳnh)
docs/                Báo cáo, slide, ảnh minh họa, hướng dẫn Git
```

## Quy ước Git

Xem [docs/HUONG_DAN_GIT.md](docs/HUONG_DAN_GIT.md).

- Cả nhóm làm chung trên nhánh `main`, không chia nhánh, không cần Pull Request.
- Luôn `git pull` trước khi làm và trước khi `git push`.
- Mỗi file một commit, mỗi người commit bằng tài khoản GitHub của mình.
