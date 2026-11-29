"""Procedurally drawn placeholder profile pictures for seed_demo.

Everything is generated here from shapes and colours, so no photo of a real
person is ever involved. Each picture comes from a seeded random generator,
so the same member gets the same picture on every run. (The leading
underscore keeps Django from treating this file as a management command.)
"""
import colorsys
import io
import math
import random

from PIL import Image, ImageDraw, ImageFilter

SIZE = 512

SKIN_TONES = ["#F2D3B3", "#E6BC98", "#D19F7B", "#B98563", "#9C6B4C", "#7A5038"]
HAIR_COLOURS = ["#1E1A18", "#2E2420", "#3B2A21", "#4A3426", "#5A4636", "#2B2B33"]


def _hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb(h % 1.0, l, s)
    return (round(r * 255), round(g * 255), round(b * 255))


def _gradient(top, bottom):
    img = Image.new("RGB", (SIZE, SIZE))
    draw = ImageDraw.Draw(img)
    for y in range(SIZE):
        t = y / (SIZE - 1)
        draw.line([(0, y), (SIZE, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    return img


def _overlay(base, painter):
    """Draw on a transparent layer and composite it, so shapes can be translucent."""
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    painter(ImageDraw.Draw(layer))
    return Image.alpha_composite(base.convert("RGBA"), layer)


def _figure(rng, hue):
    """A simple faceless illustrated person: shoulders, neck, head, hair."""
    img = _gradient(_hsl(hue, 0.45, 0.86), _hsl(hue + 0.04, 0.40, 0.76))
    # A soft halo behind the head.
    img = _overlay(img, lambda d: d.ellipse([96, 40, 416, 360], fill=(*_hsl(hue, 0.5, 0.93), 150)))

    skin = rng.choice(SKIN_TONES)
    hair = rng.choice(HAIR_COLOURS)
    shirt = _hsl(hue + rng.choice([0.33, 0.5, 0.58, 0.08]), rng.uniform(0.35, 0.55), rng.uniform(0.32, 0.48))
    style = rng.choice(["short", "long", "bun", "covered", "curly"])
    d = ImageDraw.Draw(img)

    cx, head_cy, r = 256, 214, 82
    # Shoulders and body.
    d.ellipse([86, 352, 426, 640], fill=shirt)
    collar = _hsl(hue, 0.15, 0.92) if rng.random() < 0.5 else None
    d.rectangle([226, 280, 286, 372], fill=skin)  # neck
    if collar:
        d.polygon([(216, 352), (256, 404), (296, 352)], fill=collar)

    if style == "long":
        d.rounded_rectangle([cx - r - 16, head_cy - r - 10, cx + r + 16, head_cy + r + 70], radius=70, fill=hair)
    if style == "covered":
        # A headscarf: a larger rounded shape around the face, draping to the shoulders.
        scarf = _hsl(hue + rng.uniform(0.1, 0.9), rng.uniform(0.3, 0.5), rng.uniform(0.35, 0.55))
        d.rounded_rectangle([cx - r - 30, head_cy - r - 30, cx + r + 30, head_cy + r + 110], radius=110, fill=scarf)
        d.ellipse([cx - r + 6, head_cy - r + 14, cx + r - 6, head_cy + r + 4], fill=skin)
    else:
        d.ellipse([cx - r, head_cy - r, cx + r, head_cy + r], fill=skin)

    if style in ("short", "long", "bun"):
        d.chord([cx - r - 4, head_cy - r - 12, cx + r + 4, head_cy + r - 30], 180, 360, fill=hair)
        d.pieslice([cx - r - 4, head_cy - r - 8, cx + 10, head_cy + 20], 180, 270, fill=hair)
    if style == "bun":
        d.ellipse([cx - 36, head_cy - r - 62, cx + 36, head_cy - r + 6], fill=hair)
    if style == "curly":
        for i in range(9):
            a = math.pi * (1.05 + i * 0.11)
            x, y = cx + math.cos(a) * (r - 6), head_cy + math.sin(a) * (r - 6)
            d.ellipse([x - 30, y - 30, x + 30, y + 30], fill=hair)

    # Optional glasses - just two thin rings, still no facial features.
    if style != "covered" and rng.random() < 0.3:
        frame = _hsl(hue, 0.2, 0.2)
        for ox in (-34, 34):
            d.ellipse([cx + ox - 24, head_cy - 6, cx + ox + 24, head_cy + 36], outline=frame, width=5)
        d.line([(cx - 10, head_cy + 12), (cx + 10, head_cy + 12)], fill=frame, width=5)
    return img


def _orbs(rng, hue):
    img = _gradient(_hsl(hue, 0.5, 0.9), _hsl(hue + 0.08, 0.45, 0.8))

    def paint(d):
        for _ in range(rng.randint(4, 6)):
            rad = rng.randint(90, 200)
            x, y = rng.randint(40, 472), rng.randint(40, 472)
            colour = _hsl(hue + rng.uniform(-0.12, 0.2), rng.uniform(0.45, 0.65), rng.uniform(0.5, 0.7))
            d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=(*colour, rng.randint(110, 170)))

    return _overlay(img, paint).filter(ImageFilter.GaussianBlur(2))


def _hills(rng, hue):
    img = _gradient(_hsl(hue + 0.55, 0.45, 0.9), _hsl(hue + 0.5, 0.35, 0.82))
    d = ImageDraw.Draw(img)
    sun = _hsl(hue + 0.1, 0.7, 0.72)
    sx, sy = rng.randint(140, 380), rng.randint(120, 220)
    d.ellipse([sx - 64, sy - 64, sx + 64, sy + 64], fill=sun)
    for layer in range(4):
        base = 280 + layer * 60
        amp, freq, phase = rng.randint(18, 40), rng.uniform(1.0, 2.2), rng.uniform(0, math.tau)
        points = [(x, base + amp * math.sin(phase + freq * x / SIZE * math.tau)) for x in range(0, SIZE + 8, 8)]
        d.polygon(points + [(SIZE, SIZE), (0, SIZE)], fill=_hsl(hue, 0.35 + layer * 0.05, 0.62 - layer * 0.1))
    return img


def _mosaic(rng, hue):
    img = Image.new("RGB", (SIZE, SIZE))
    d = ImageDraw.Draw(img)
    shades = [_hsl(hue + rng.uniform(-0.05, 0.08), rng.uniform(0.35, 0.55), l) for l in (0.86, 0.76, 0.66, 0.56)]
    step = 128
    for gy in range(0, SIZE, step):
        for gx in range(0, SIZE, step):
            a, b = rng.sample(shades, 2)
            corners = [(gx, gy), (gx + step, gy), (gx + step, gy + step), (gx, gy + step)]
            if rng.random() < 0.5:
                d.polygon([corners[0], corners[1], corners[2]], fill=a)
                d.polygon([corners[0], corners[2], corners[3]], fill=b)
            else:
                d.polygon([corners[0], corners[1], corners[3]], fill=a)
                d.polygon([corners[1], corners[2], corners[3]], fill=b)
    return img


def _rings(rng, hue):
    img = _gradient(_hsl(hue, 0.4, 0.92), _hsl(hue, 0.4, 0.84))
    d = ImageDraw.Draw(img)
    cx, cy = rng.choice([(0, SIZE), (SIZE, SIZE), (SIZE // 2, SIZE + 60), (0, 0)])
    for i in range(9, 0, -1):
        rad = i * 72
        d.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=_hsl(hue + i * 0.015, 0.42, 0.9 - i * 0.045))
    return img


# Weighted towards the illustrated figure, which reads most like a profile photo.
STYLES = [_figure, _figure, _figure, _orbs, _hills, _mosaic, _rings]


def avatar_png(seed):
    """PNG bytes of a 512x512 picture that's unique to `seed`."""
    rng = random.Random(seed)
    image = rng.choice(STYLES)(rng, rng.random()).convert("RGB")
    buffer = io.BytesIO()
    image.save(buffer, "PNG")
    return buffer.getvalue()
