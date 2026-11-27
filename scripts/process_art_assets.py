"""
Standardized Dessert Defense art asset processor.

Converts raw GPT / ComfyUI native RGBA PNG outputs into game-ready transparent WebP:
- Standing portraits (E1 / E2 / Skin): tight-cropped native resolution (no downscale <=1536px), WebP q96.
- Batched skill/item icon sheets (2x1, 2x2, 3x2): split by grid cells, tight-cropped with ZERO margin, 256x256 WebP q96.
- Square avatar: composited or cropped at 128x128 WebP q92.
"""

import argparse
import os
import numpy as np
from PIL import Image


def alpha_bbox(im: Image.Image, alpha_threshold: int = 12) -> tuple[int, int, int, int] | None:
    arr = np.array(im.convert("RGBA"))
    ys, xs = np.where(arr[:, :, 3] > alpha_threshold)
    if len(xs) == 0 or len(ys) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def process_portrait(src: str, dst: str, pad: int = 12, max_h: int = 1536) -> None:
    im = Image.open(src).convert("RGBA")
    bb = alpha_bbox(im, alpha_threshold=4)
    if bb:
        im = im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
    if im.height > max_h:
        sc = max_h / im.height
        im = im.resize((int(round(im.width * sc)), max_h), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, "WEBP", quality=96, method=6)
    print(f"[portrait] {dst}: {im.size}, {os.path.getsize(dst)} bytes")


def process_icon_grid(src: str, out_dir: str, cols: int, rows: int, names: list[str], size: int = 256) -> None:
    sheet = Image.open(src).convert("RGBA")
    cw = sheet.width / cols
    ch = sheet.height / rows
    os.makedirs(out_dir, exist_ok=True)

    idx = 0
    for r in range(rows):
        for c in range(cols):
            if idx >= len(names):
                break
            box = (int(round(c * cw)), int(round(r * ch)), int(round((c + 1) * cw)), int(round((r + 1) * ch)))
            cell = sheet.crop(box)
            bb = alpha_bbox(cell, alpha_threshold=12)
            if bb:
                cell = cell.crop(bb)
            # Flush resize with zero outer transparent margin so rounded icons sit tightly in UI slots
            icon = cell.resize((size, size), Image.Resampling.LANCZOS)
            dst = os.path.join(out_dir, names[idx])
            icon.save(dst, "WEBP", quality=96, method=6)
            print(f"[icon] {dst}: {icon.size}, src_crop={cell.size}, {os.path.getsize(dst)} bytes")
            idx += 1


def main() -> None:
    parser = argparse.ArgumentParser(description="Process Dessert Defense art assets")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_port = sub.add_parser("portrait", help="Process native RGBA portrait to WebP")
    p_port.add_argument("--src", required=True)
    p_port.add_argument("--dst", required=True)

    p_grid = sub.add_parser("icons", help="Split batched icon sheet into flush 256x256 WebP files")
    p_grid.add_argument("--src", required=True)
    p_grid.add_argument("--out-dir", required=True)
    p_grid.add_argument("--cols", type=int, default=2)
    p_grid.add_argument("--rows", type=int, default=1)
    p_grid.add_argument("--names", nargs="+", required=True)

    args = parser.parse_args()
    if args.cmd == "portrait":
        process_portrait(args.src, args.dst)
    elif args.cmd == "icons":
        process_icon_grid(args.src, args.out_dir, args.cols, args.rows, args.names)


if __name__ == "__main__":
    main()
