"""Avatars: little generated pictures to pick from, and the photo someone uploads.

A generated avatar is just a short name like "clover-6b9bd2-faf7f2" (shape, background, drawing
colour). The server draws it as an SVG at /avatar/gen/<name>.svg, so the saved profile, the
leaderboard and Connect only carry that short text, never an image.

An uploaded photo is cropped square, shrunk and saved as a small JPEG (store.save_avatar_photo);
/avatar/<user id>.jpg serves it.
"""

from __future__ import annotations

import io
import math
import random
import re

# Soft backgrounds that look good with both a dark and a cream drawing.
BACKGROUNDS = (
    "6b9bd2", "c5e3d9", "e0735f", "f0cbb8", "e4cfe1", "f0ad4e", "659e88", "cf6b87", "c5d3e0", "8584bf",
    "d9a066", "7aa6a0", "b9b4e0", "e9a8a0",
)
INK = ("1f1f1f", "faf7f2")
SPEC = re.compile(r"^[a-z]{3,12}-[0-9a-f]{6}-[0-9a-f]{6}$")
PHOTO_PIXELS = 256  # the saved photo is a square this big
MAX_UPLOAD_BYTES = 8_000_000


def _clover(c: str, bg: str) -> str:
    dots = "".join(f'<circle cx="{x}" cy="{y}" r="17" fill="#{c}"/>'
                   for x, y in ((37, 37), (63, 37), (37, 63), (63, 63)))
    return dots + f'<rect x="45" y="45" width="10" height="10" rx="2" fill="#{bg}" transform="rotate(45 50 50)"/>'


def _stairs(c: str, bg: str) -> str:
    return f'<polygon fill="#{c}" points="30,74 30,56 46,56 46,41 61,41 61,26 72,26 72,74"/>'


def _asterisk(c: str, bg: str) -> str:
    spokes = []
    for i in range(8):
        angle = math.radians(i * 45)
        x, y = 50 + math.sin(angle) * 29, 50 - math.cos(angle) * 29
        spokes.append(f'<line x1="50" y1="50" x2="{x:.1f}" y2="{y:.1f}" stroke="#{c}" stroke-width="3.2" '
                      f'stroke-linecap="round"/><circle cx="{x:.1f}" cy="{y:.1f}" r="5" fill="#{c}"/>')
    return "".join(spokes) + f'<circle cx="50" cy="50" r="6" fill="#{c}"/>'


def _plus(c: str, bg: str) -> str:
    return (f'<polygon fill="#{c}" points="38,22 62,22 62,38 78,38 78,62 62,62 62,78 38,78 38,62 22,62 22,38 38,38"/>'
            f'<rect x="46" y="46" width="8" height="8" fill="#{bg}"/>')


def _lattice(c: str, bg: str) -> str:
    out = []
    for x in (36, 64):
        out.append(f'<line x1="{x}" y1="28" x2="{x}" y2="72" stroke="#{c}" stroke-width="3.2"/>')
    for y in (28, 50, 72):
        out.append(f'<line x1="36" y1="{y}" x2="64" y2="{y}" stroke="#{c}" stroke-width="3.2"/>')
        out += [f'<circle cx="{x}" cy="{y}" r="5.5" fill="#{c}"/>' for x in (36, 64)]
    return "".join(out)


def _hourglass(c: str, bg: str) -> str:
    return f'<polygon fill="#{c}" points="28,26 72,26 72,38 58,50 72,62 72,74 28,74 28,62 42,50 28,38"/>'


def _burst(c: str, bg: str) -> str:
    return (f'<rect x="29" y="29" width="42" height="42" rx="5" fill="#{c}"/>'
            f'<rect x="29" y="29" width="42" height="42" rx="5" fill="#{c}" transform="rotate(45 50 50)"/>'
            + "".join(f'<circle cx="{x}" cy="{y}" r="3.2" fill="#{bg}"/>'
                      for x, y in ((50, 30), (50, 70), (30, 50), (70, 50))))


def _squares(c: str, bg: str) -> str:
    return "".join(f'<rect x="{x}" y="{y}" width="22" height="22" rx="9" fill="#{c}"/>'
                   for x, y in ((26, 26), (52, 26), (26, 52), (52, 52)))


SHAPES = {"clover": _clover, "stairs": _stairs, "asterisk": _asterisk, "plus": _plus, "lattice": _lattice,
          "hourglass": _hourglass, "burst": _burst, "squares": _squares}


def valid(spec: str) -> bool:
    shape = spec.split("-", 1)[0]
    return bool(SPEC.match(spec)) and shape in SHAPES


def svg(spec: str) -> str | None:
    """The picture for a spec, or None when the spec is not one of ours."""
    if not valid(spec):
        return None
    shape, bg, ink = spec.split("-")
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">'
            f'<rect width="100" height="100" fill="#{bg}"/>{SHAPES[shape](ink, bg)}</svg>')


def url(spec: str) -> str:
    return f"/avatar/gen/{spec}.svg"


def spec_of(address: str) -> str:
    """The spec inside a generated avatar's address ('' for anything else)."""
    match = re.fullmatch(r"/avatar/gen/([a-z0-9-]+)\.svg", address or "")
    return match.group(1) if match and valid(match.group(1)) else ""


def _ink_for(bg: str, rng: random.Random) -> str:
    r, g, b = (int(bg[i:i + 2], 16) for i in (0, 2, 4))
    light = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    if light > 0.72:
        return INK[0]
    if light < 0.45:
        return INK[1]
    return rng.choice(INK)


def random_specs(count: int, seed: int | None = None) -> list[str]:
    """`count` different avatars; the same seed gives the same set."""
    rng = random.Random(seed)
    specs: list[str] = []
    while len(specs) < count:
        bg = rng.choice(BACKGROUNDS)
        spec = f"{rng.choice(list(SHAPES))}-{bg}-{_ink_for(bg, rng)}"
        if spec not in specs:
            specs.append(spec)
    return specs


def process_photo(data: bytes) -> bytes:
    """An uploaded picture as a small square JPEG. Raises ValueError when it is not a usable image."""
    from PIL import Image, ImageOps, UnidentifiedImageError

    if not data or len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("too big")
    Image.MAX_IMAGE_PIXELS = 40_000_000
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
        image = ImageOps.exif_transpose(image)
        if image.mode in ("RGBA", "LA", "P"):
            image = image.convert("RGBA")
            flat = Image.new("RGB", image.size, "white")
            flat.paste(image, mask=image.getchannel("A"))
            image = flat
        else:
            image = image.convert("RGB")
        image = ImageOps.fit(image, (PHOTO_PIXELS, PHOTO_PIXELS), Image.Resampling.LANCZOS)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError) as error:
        raise ValueError("not an image") from error
    out = io.BytesIO()
    image.save(out, "JPEG", quality=84, optimize=True)
    return out.getvalue()
