#!/usr/bin/env bash
# Chạy SecureLogin sau Nginx trên Ubuntu, ghi log vào /var/log/securelogin.
set -e

# Tạo thư mục log
sudo mkdir -p /var/log/securelogin
sudo chown "$USER" /var/log/securelogin

cd "$(dirname "$0")/../app"

# Chạy sau Nginx nên bật trust proxy = 1
export TRUST_PROXY=1
# File ghi log sự kiện đăng nhập
export LOG_FILE=/var/log/securelogin/app.log

npm start