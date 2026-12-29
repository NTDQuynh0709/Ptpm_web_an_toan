"""Vẽ biểu đồ so sánh hai phiên bản từ số liệu đo trong results/.

Cần thêm thư viện: pip install matplotlib
Chạy (trong thư mục attack/): python plot_results.py
"""

import csv
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parent / "docs" / "anh-minh-hoa" / "bieu-do-truoc-sau.png"
COLORS = {"vulnerable": "#f47230", "secure": "#257de0"}
NAMES = {"vulnerable": "Vulnerable", "secure": "Secure"}
INK, MUTED, AXIS = "#191919", "#666666", "#c2c2c2"


def load(name):
    with open(HERE / "results" / name, encoding="utf-8-sig", newline="") as f:
        return {row["endpoint"]: row for row in csv.DictReader(f)}


def vn(value, digits=0):
    return f"{value:.{digits}f}".replace(".", ",")


def bars(ax, title, names, values, labels, colors):
    ax.bar(names, values, width=0.5, color=colors)
    for i, (value, label) in enumerate(zip(values, labels)):
        ax.annotate(label, (i, value), xytext=(0, 5), textcoords="offset points",
                    ha="center", fontsize=13, fontweight="bold", color=INK)
    ax.set_title(title, fontsize=12, color=INK, loc="left", pad=14)
    ax.set_ylim(0, max(values) * 1.15)
    ax.set_xlim(-0.6, len(names) - 0.4)
    ax.set_yticks([])
    ax.tick_params(axis="x", length=0, labelsize=11, labelcolor=MUTED)
    for side in ("top", "right", "left"):
        ax.spines[side].set_visible(False)
    ax.spines["bottom"].set_color(AXIS)


def main():
    one, many = load("ket-qua.csv"), load("ket-qua-16-luong.csv")
    keys = ["vulnerable", "secure"]
    names, colors = [NAMES[k] for k in keys], [COLORS[k] for k in keys]

    plt.rcParams["font.family"] = ["Segoe UI", "DejaVu Sans"]
    fig, axes = plt.subplots(1, 3, figsize=(12, 4.6))

    checked = [int(one[k]["passwords_checked"]) for k in keys]
    bars(axes[0], "Số mật khẩu được kiểm tra", names, checked, [vn(v) for v in checked], colors)

    blocked = [float(one[k]["blocked_rate"]) * 100 for k in keys]
    bars(axes[1], "Tỉ lệ request bị chặn (429)", names, blocked, [f"{vn(v, 1)}%" for v in blocked], colors)

    times = [float(r["vulnerable"]["elapsed_seconds"]) for r in (one, many)]
    bars(axes[2], "Thời gian dò ra mật khẩu, bản Vulnerable", ["1 luồng", "16 luồng"], times,
         [f"{vn(v, 2)} giây" for v in times], [COLORS["vulnerable"]] * 2)

    fig.suptitle("Bản Secure chặn gần hết request và không bị dò ra mật khẩu",
                 x=0.02, ha="left", fontsize=15, fontweight="bold", color=INK)
    fig.text(0.02, 0.02, "Danh sách 1.000 mật khẩu, mật khẩu đúng ở dòng 800. Hai biểu đồ đầu: đo với 1 luồng. "
             "Đo khi chưa bật CAPTCHA.", fontsize=10, color=MUTED)
    fig.tight_layout(rect=(0, 0.06, 1, 0.95), w_pad=4)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUTPUT, dpi=200, facecolor="white")
    print(f"Đã lưu {OUTPUT}")


if __name__ == "__main__":
    main()
