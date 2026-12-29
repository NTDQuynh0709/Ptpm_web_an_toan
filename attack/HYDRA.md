# Hướng dẫn Hydra trong môi trường lab nội bộ

> Chỉ thực hiện trên máy ảo/ứng dụng do nhóm sở hữu và được phép kiểm thử. Không thay
> `127.0.0.1` hoặc IP private bằng máy chủ Internet hay hệ thống của bên thứ ba.
> Hydra có thể khóa tài khoản; dùng tài khoản demo và wordlist nhỏ.

## 1. Kiểm thử form đăng nhập web

Ví dụ minh họa cho form JSON cần được chuyển thành form POST mà Hydra hỗ trợ.
`http-post-form` thường gửi dữ liệu form URL-encoded; nếu ứng dụng chỉ nhận JSON,
Hydra có thể không tương thích trực tiếp. Hãy xác nhận request thực tế của ứng dụng.

```bash
hydra -l admin -P wordlists/sample-1000.txt 127.0.0.1 \
  -s 3000 http-post-form \
  "/vulnerable/login:username=^USER^&password=^PASS^:F=Invalid"
```

Để kiểm thử endpoint secure trong lab, thay đường dẫn:

```bash
hydra -l admin -P wordlists/sample-1000.txt 127.0.0.1 \
  -s 3000 http-post-form \
  "/secure/login:username=^USER^&password=^PASS^:F=Invalid"
```

`F=Invalid` chỉ là ví dụ: phải thay `Invalid` bằng chuỗi thông báo thất bại thật mà
ứng dụng trả về. Nếu ứng dụng dùng JSON, CSRF token hoặc cơ chế phản hồi khác, cần
điều chỉnh cấu hình hoặc dùng script Python của project.

> **Với bản secure có CAPTCHA:** sau 3 lần thử, ứng dụng trả HTTP `403` (đòi CAPTCHA)
> rồi `429` (chặn theo IP). Hydra sẽ dừng rất sớm — đây chính là dấu hiệu phòng thủ
> hoạt động, không phải lỗi cấu hình. Muốn đo brute-force "sạch" để so sánh, tắt
> CAPTCHA bằng `CAPTCHA_AFTER=0` khi chạy ứng dụng.

## 2. Kiểm thử SSH trên máy ảo Ubuntu của nhóm

Chỉ dùng tài khoản demo trên máy ảo Ubuntu host-only/private mà nhóm quản lý.
Ví dụ cú pháp (thay `192.168.56.10` bằng IP private của máy ảo lab):

```bash
hydra -l labuser -P wordlists/sample-1000.txt -t 1 -f \
  ssh://192.168.56.10
```

Không chạy trên SSH của máy chủ công cộng hoặc tài khoản không được ủy quyền.

## 3. Giải thích tham số

- `-l admin`: một username cố định.
- `-P wordlists/sample-1000.txt`: file mật khẩu, mỗi dòng một giá trị.
- `-s 3000`: cổng dịch vụ web; ví dụ trên dùng cổng 3000.
- `http-post-form`: module kiểm thử form POST của HTTP.
- `username=^USER^`: vị trí Hydra thay username.
- `password=^PASS^`: vị trí Hydra thay password.
- `F=Invalid`: chuỗi nhận diện phản hồi đăng nhập thất bại; phải khớp ứng dụng.
- `-t 1`: một tác vụ đồng thời, giảm tải và tránh khóa tài khoản ngoài ý muốn.
- `-f`: dừng sau khi tìm thấy thông tin đăng nhập hợp lệ.
- `ssh://...`: chọn module SSH và địa chỉ máy lab.

## 4. Ảnh minh chứng

Sau khi chạy trong lab, chụp terminal thể hiện:
1. Lệnh và địa chỉ IP private của máy ảo.
2. Kết quả thử nghiệm (ẩn mật khẩu thật nếu ảnh được chia sẻ rộng).
3. Log ứng dụng ghi nhận đăng nhập thất bại/thành công và phản hồi rate-limit.

Không điền ảnh giả vào báo cáo. Ảnh cần được chụp từ lần chạy thực tế của nhóm.
