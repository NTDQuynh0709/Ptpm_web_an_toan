#!/usr/bin/env python3
"""So sánh endpoint vulnerable/secure trong lab; xuất CSV kết quả đo."""
import argparse
import concurrent.futures
import csv
import ipaddress
import json
import socket
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlparse


def validate_lab_url(url):
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise ValueError(f"URL không hợp lệ: {url}")
    if p.hostname.lower() == "localhost":
        return
    try:
        ips = {ipaddress.ip_address(x[4][0]) for x in
               socket.getaddrinfo(p.hostname, p.port or (443 if p.scheme == "https" else 80))}
    except socket.gaierror as exc:
        raise ValueError(str(exc)) from exc
    if not ips or not all(x.is_private or x.is_loopback for x in ips):
        raise ValueError("Chỉ được đo trên localhost/IP private của lab.")


def read_words(path):
    words = [x.strip() for x in Path(path).read_text(encoding="utf-8").splitlines()
             if x.strip() and not x.lstrip().startswith("#")]
    if not words:
        raise ValueError("Wordlist rỗng.")
    return words


def request(url, username, password, timeout):
    body = json.dumps({"username": username, "password": password}).encode()
    req = urllib.request.Request(url, data=body,
        headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, res.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read().decode("utf-8", "replace")
    except (urllib.error.URLError, TimeoutError):
        return 0, ""


def run_endpoint(name, url, username, passwords, timeout, threads):
    start = time.perf_counter()
    statuses, bodies, found_at = [], [], None

    if threads == 1:
        for index, password in enumerate(passwords, 1):
            status, body = request(url, username, password, timeout)
            statuses.append(status)
            bodies.append(body)
            if status == 200:
                found_at = index
                break
            if status in (429, 0):
                break
    else:
        # Chạy theo từng lô tối đa N request để không tạo 1.000 future cùng lúc.
        # Kết thúc sau lô chứa kết quả đúng hoặc phản hồi rate-limit.
        with concurrent.futures.ThreadPoolExecutor(max_workers=threads) as pool:
            for offset in range(0, len(passwords), threads):
                batch = passwords[offset:offset + threads]
                futures = {
                    pool.submit(request, url, username, pwd, timeout): offset + i + 1
                    for i, pwd in enumerate(batch)
                }
                batch_results = []
                for future in concurrent.futures.as_completed(futures):
                    index = futures[future]
                    status, body = future.result()
                    batch_results.append((index, status, body))
                batch_results.sort(key=lambda item: item[0])
                for index, status, body in batch_results:
                    statuses.append(status)
                    bodies.append(body)
                    if status == 200 and (found_at is None or index < found_at):
                        found_at = index
                if found_at is not None or any(x[1] in (429, 0) for x in batch_results):
                    break

    elapsed = time.perf_counter() - start
    processed = len(statuses)
    blocked = sum(1 for x in statuses if x == 429)

    # Kiểm tra phân biệt username bằng cùng một mật khẩu sai:
    # so sánh phản hồi của username đang kiểm thử và username chắc chắn không tồn tại.
    valid_user_status, valid_user_body = request(
        url, username, "Invalid-User-Enumeration-Check-Only", timeout
    )
    fake_user_status, fake_user_body = request(
        url, "user_that_should_not_exist_987654", "Invalid-User-Enumeration-Check-Only", timeout
    )
    if valid_user_status == 429 or fake_user_status == 429:
        enumeration = "Không đủ dữ liệu (429)"
    elif valid_user_status == 401 and fake_user_status == 401:
        enumeration = "Có dấu hiệu" if valid_user_body.strip() != fake_user_body.strip() else "Chưa thấy"
    else:
        enumeration = "Không đủ dữ liệu"

    return {
        "endpoint": name, "url": url, "threads": threads,
        "requests_processed": processed,
        "found_at_attempt": found_at or "",
        "elapsed_seconds": round(elapsed, 4),
        "http_429": blocked,
        "blocked_rate": round(blocked / processed, 4) if processed else 0,
        "username_enumeration": enumeration,
        "result": "Tìm thấy" if found_at else ("Bị chặn" if blocked else "Không tìm thấy")
    }


def main():
    ap = argparse.ArgumentParser(description="Đo so sánh endpoint đăng nhập trên lab nội bộ.")
    ap.add_argument("--vulnerable", default="http://localhost:3000/vulnerable/login")
    ap.add_argument("--secure", default="http://localhost:3000/secure/login")
    ap.add_argument("--user", default="admin")
    ap.add_argument("--wordlist", default="wordlists/sample-1000.txt")
    ap.add_argument("--threads", type=int, default=1, help="Số luồng đồng thời: 1 hoặc 16.")
    ap.add_argument("--timeout", type=float, default=5)
    ap.add_argument("--output", default="results/ket-qua.csv")
    args = ap.parse_args()
    if args.threads not in (1, 16):
        ap.error("--threads chỉ nhận 1 hoặc 16 theo yêu cầu bài.")
    try:
        validate_lab_url(args.vulnerable)
        validate_lab_url(args.secure)
        passwords = read_words(args.wordlist)
    except (ValueError, OSError) as exc:
        ap.error(str(exc))

    results = [
        run_endpoint("vulnerable", args.vulnerable, args.user, passwords, args.timeout, args.threads),
        run_endpoint("secure", args.secure, args.user, passwords, args.timeout, args.threads)
    ]
    headers = list(results[0].keys())
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=headers)
        writer.writeheader()
        writer.writerows(results)

    print(f"{'Endpoint':<14} {'Request':>8} {'Lần tìm thấy':>14} {'Thời gian(s)':>14} {'429':>6} {'Tỷ lệ 429':>11} {'Dò username'}")
    for r in results:
        print(f"{r['endpoint']:<14} {r['requests_processed']:>8} {str(r['found_at_attempt']):>14} "
              f"{r['elapsed_seconds']:>14.4f} {r['http_429']:>6} {r['blocked_rate']:>11.2%} "
              f"{r['username_enumeration']}")
    print(f"\nĐã lưu CSV: {output}")


if __name__ == "__main__":
    main()
