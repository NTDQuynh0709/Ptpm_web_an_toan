#!/usr/bin/env bash
# Chạy SecureLogin ghi log vào đúng nơi fail2ban đọc.
set -e

# Thư mục log mà jail.local đang trỏ tới
sudo mkdir -p /var/log/securelogin
sudo chown "$USER" /var/log/securelogin

cd "$(dirname "$0")/../app"

# Chạy sau Nginx nên bật trust proxy = 1
export TRUST_PROXY=1
# Ghi log vào đúng file fail2ban theo dõi
export LOG_FILE=/var/log/securelogin/app.log

npm start