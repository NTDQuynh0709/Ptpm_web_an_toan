#!/usr/bin/env python3
"""Kiểm thử wordlist cho máy chủ lab nội bộ do nhóm quản lý.

Chỉ chấp nhận localhost hoặc địa chỉ IP private. Mặc định chạy tuần tự.
"""
import argparse
import sys
import ipaddress
import json
import socket
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import urlparse


def validate_lab_url(url):
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("URL phải có dạng http(s)://host:port/path")
    host = parsed.hostname.lower()
    if host == "localhost":
        return
    try:
        addresses = {ipaddress.ip_address(item[4][0]) for item in
                     socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))}
    except socket.gaierror as exc:
        raise ValueError(f"Không phân giải được host: {exc}") from exc
    if not addresses or not all(ip.is_private or ip.is_loopback for ip in addresses):
        raise ValueError("Chỉ được kiểm thử localhost hoặc IP private trong lab.")


def read_wordlist(filename):
    words = [line.strip() for line in Path(filename).read_text(encoding="utf-8").splitlines()
             if line.strip() and not line.lstrip().startswith("#")]
    if not words:
        raise ValueError("Wordlist không có mật khẩu.")
    return words


def send_attempt(url, username, password, timeout):
    payload = json.dumps({"username": username, "password": password}).encode("utf-8")
    request = urllib.request.Request(
        url, data=payload, headers={"Content-Type": "application/json"}, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.status, response.headers.get("Retry-After"), response.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        return exc.code, exc.headers.get("Retry-After"), body
    except (urllib.error.URLError, TimeoutError) as exc:
        return 0, None, str(exc)


def main():
    # Cửa sổ dòng lệnh Windows mặc định không in được tiếng Việt khi chuyển hướng đầu ra
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Kiểm thử đăng nhập bằng wordlist trên lab nội bộ.")
    parser.add_argument("--url", required=True)
    parser.add_argument("--user", required=True)
    parser.add_argument("--wordlist", required=True)
    parser.add_argument("--threads", type=int, default=1)
    parser.add_argument("--timeout", type=float, default=5)
    args = parser.parse_args()

    if not 1 <= args.threads <= 16:
        parser.error("--threads phải nằm trong khoảng 1..16.")
    try:
        validate_lab_url(args.url)
        passwords = read_wordlist(args.wordlist)
    except (ValueError, OSError) as exc:
        parser.error(str(exc))

    start = time.perf_counter()
    attempts = 0
    blocked = 0
    found = None

    # Chạy tuần tự để kết quả lần thử chính xác; đa luồng chỉ phục vụ đo tải.
    if args.threads == 1:
        for password in passwords:
            status, retry_after, body = send_attempt(args.url, args.user, password, args.timeout)
            attempts += 1
            if status == 429:
                blocked += 1
                print(f"[429] Bị giới hạn; Retry-After={retry_after or 'không cung cấp'}")
                break
            if status == 200:
                found = password
                break
            # 403 = bản secure đòi CAPTCHA (phòng thủ hoạt động), không phải lỗi.
            if status not in (401, 403):
                print(f"[!] HTTP {status}: {body[:200]}")
                if status == 0:
                    break
    else:
        with ThreadPoolExecutor(max_workers=args.threads) as pool:
            futures = {pool.submit(send_attempt, args.url, args.user, pwd, args.timeout): pwd
                       for pwd in passwords}
            for future in as_completed(futures):
                password = futures[future]
                status, retry_after, body = future.result()
                attempts += 1
                if status == 429:
                    blocked += 1
                elif status == 200 and found is None:
                    found = password
                elif status not in (200, 401, 403):
                    print(f"[!] HTTP {status}: {body[:200]}")
        # Đa luồng có thể gửi nhiều yêu cầu trước khi nhận được kết quả.
    elapsed = time.perf_counter() - start
    print("\n===== KẾT QUẢ =====")
    print(f"URL: {args.url}")
    print(f"Tài khoản: {args.user}")
    print(f"Số request đã xử lý: {attempts}")
    print(f"Số lần HTTP 429: {blocked}")
    print(f"Thời gian: {elapsed:.3f} giây")
    print(f"Mật khẩu tìm được: {found if found is not None else 'Không tìm thấy'}")


if __name__ == "__main__":
    main()
