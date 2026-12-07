# Hướng dẫn làm việc với Git cho nhóm

Repo: https://github.com/NTDQuynh0709/Ptpm_web_an_toan

Mỗi người **tự commit phần việc của mình bằng tài khoản GitHub của mình**,
để lịch sử commit thể hiện đúng ai làm phần nào.

## 1. Chuẩn bị (làm một lần)

1. Chấp nhận lời mời collaborator trong email hoặc tại https://github.com/notifications
2. Cài Git: https://git-scm.com/downloads
3. Cấu hình tên và email **trùng với email tài khoản GitHub**:

```bash
git config --global user.name "Họ tên của bạn"
git config --global user.email "email-github-cua-ban@example.com"
```

4. Tải repo về máy:

```bash
git clone https://github.com/NTDQuynh0709/Ptpm_web_an_toan.git
cd Ptpm_web_an_toan
```

## 2. Mỗi lần làm một việc mới

```bash
git checkout dev
git pull                                  # lấy code mới nhất của nhóm
git checkout -b feature/<ten-viec>        # vd: feature/fail2ban, feature/attack-script
```

Làm việc, rồi commit **thường xuyên, mỗi lần một thay đổi nhỏ**:

```bash
git add <file vừa sửa>
git commit -m "Mô tả ngắn việc đã làm"
git push -u origin feature/<ten-viec>     # lần đầu; các lần sau chỉ cần: git push
```

## 3. Gộp vào nhánh dev

1. Lên GitHub, bấm **Compare & pull request**, chọn `base: dev` ← `compare: feature/<ten-viec>`.
2. Ghi rõ đã làm gì, cách kiểm tra.
3. Người review: Linh review của Quỳnh; Quỳnh review của Linh và Nhung.
4. Quỳnh merge sau khi review xong.

## Phân chia nhánh gợi ý

| Người | Nhánh |
|---|---|
| Linh | `feature/middleware`, `docs/bao-cao` |
| Quỳnh | `feature/app-vulnerable`, `feature/fail2ban` |
| Nhung | `feature/logger`, `feature/attack-script`, `feature/readme` |

## Lưu ý

- **Không** commit mật khẩu, file `.env`, wordlist lớn, thư mục `node_modules/`.
- Trước khi bắt đầu làm, luôn `git pull` để tránh xung đột.
- Bị xung đột (conflict) mà không chắc cách sửa: báo nhóm, đừng xóa code của người khác.
