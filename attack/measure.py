"""Đo đạc so sánh bản vulnerable và secure – Nhung phụ trách.

Chạy cùng wordlist vào /vulnerable/login và /secure/login, xuất bảng và CSV.
"""

# TODO: các chỉ số theo đề cương:
#   - số request được xử lý
#   - thời gian tìm ra mật khẩu
#   - tỉ lệ request bị chặn (429)
#   - có dò được username không (so sánh thông báo lỗi)
# TODO: thử thêm với --threads 16 để kiểm tra request song song
# TODO: lưu kết quả vào attack/results/ket-qua.csv
