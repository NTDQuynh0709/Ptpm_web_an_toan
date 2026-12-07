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

## 2. Làm việc – cả nhóm dùng chung một nhánh `main`

Không chia nhánh, không tạo Pull Request. Mỗi lần làm:

```bash
git checkout main
git pull                                  # lấy code mới nhất của nhóm TRƯỚC khi làm
```

Làm xong file nào thì commit file đó (**mỗi file một commit**), rồi đẩy lên:

```bash
git add <file vừa làm>
git commit -m "Mô tả ngắn việc đã làm"
git pull                                  # lấy thay đổi người khác vừa đẩy
git push
```

Nếu `git push` báo lỗi `rejected`: chạy `git pull` rồi `git push` lại.

## Lưu ý

- **Không** commit mật khẩu, file `.env`, wordlist lớn, thư mục `node_modules/`.
- Trước khi bắt đầu làm, luôn `git pull` để tránh xung đột.
- Bị xung đột (conflict) mà không chắc cách sửa: báo nhóm, đừng xóa code của người khác.
