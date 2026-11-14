"""Draw the app icons (PNG + favicon.ico) with the standard library only.

The mark is a target: an orange ring and dot on a dark zinc square.
Run from the repo root:  python scripts/make_icons.py
"""

from __future__ import annotations

import math
import struct
import zlib
from pathlib import Path

ASSETS = Path(__file__).resolve().parent.parent / "assets"
BG = (24, 24, 27)  # #18181B
ACCENT = (238, 106, 53)  # #EE6A35, the dark-mode accent reads best on zinc
SAMPLES = 4  # 4x4 supersampling for smooth edges


def coverage(x: float, y: float, size: int, rounded: bool, scale: float) -> tuple[float, float]:
    """For one point: (inside background?, inside orange mark?) as 0/1."""
    c = size / 2
    r = size * 0.5
    inside_bg = 1.0
    if rounded:  # rounded square, 22% corner radius like a phone icon
        k = size * 0.22
        dx = max(abs(x - c) - (r - k), 0)
        dy = max(abs(y - c) - (r - k), 0)
        inside_bg = 1.0 if dx * dx + dy * dy <= k * k else 0.0
    d = math.hypot(x - c, y - c) / (size * scale)
    ring = 0.22 <= d <= 0.31
    dot = d <= 0.10
    return inside_bg, 1.0 if (ring or dot) and inside_bg else 0.0


def draw(size: int, rounded: bool, scale: float) -> bytes:
    rows = []
    for py in range(size):
        row = bytearray([0])  # PNG filter byte: none
        for px in range(size):
            bg_sum = mark_sum = 0.0
            for sy in range(SAMPLES):
                for sx in range(SAMPLES):
                    b, m = coverage(px + (sx + 0.5) / SAMPLES, py + (sy + 0.5) / SAMPLES, size, rounded, scale)
                    bg_sum += b
                    mark_sum += m
            n = SAMPLES * SAMPLES
            alpha, mark = bg_sum / n, mark_sum / n
            t = mark / alpha if alpha else 0
            color = [round(BG[i] * (1 - t) + ACCENT[i] * t) for i in range(3)]
            row += bytes(color + [round(alpha * 255)])
        rows.append(bytes(row))
    raw = zlib.compress(b"".join(rows), 9)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)  # 8-bit RGBA
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", raw) + chunk(b"IEND", b"")


def ico(png: bytes, size: int) -> bytes:
    """A .ico file that simply wraps one PNG (supported by all browsers)."""
    header = struct.pack("<HHH", 0, 1, 1)
    entry = struct.pack("<BBBBHHII", size, size, 0, 0, 1, 32, len(png), 6 + 16)
    return header + entry + png


def main() -> None:
    (ASSETS / "icon-192.png").write_bytes(draw(192, rounded=True, scale=1.0))
    (ASSETS / "icon-512.png").write_bytes(draw(512, rounded=True, scale=1.0))
    # Maskable: full bleed, mark kept inside the 80% safe zone.
    (ASSETS / "icon-maskable-512.png").write_bytes(draw(512, rounded=False, scale=0.8))
    (ASSETS / "apple-touch-icon.png").write_bytes(draw(180, rounded=False, scale=0.9))
    (ASSETS / "favicon.ico").write_bytes(ico(draw(32, rounded=True, scale=1.0), 32))
    print("Icons written to", ASSETS)


if __name__ == "__main__":
    main()
