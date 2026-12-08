"""Dictionary attack vào form đăng nhập – Nhung phụ trách. Xem GIAO_VIEC.md mục 2.

CHỈ chạy trong mạng nội bộ của nhóm (localhost / host-only).

Ví dụ:
    python brute_force.py --url http://localhost:3000/vulnerable/login --user admin \
        --wordlist wordlists/sample-1000.txt --threads 1
"""

# TODO: đọc tham số --url, --user, --wordlist, --threads (argparse)
# TODO: gửi POST JSON {"username": ..., "password": ...} cho từng mật khẩu
# TODO: 200 = đúng, 401 = sai, 429 = bị chặn (đọc header Retry-After)
# TODO: in ra mật khẩu tìm được, số lần thử, thời gian, số lần bị 429
