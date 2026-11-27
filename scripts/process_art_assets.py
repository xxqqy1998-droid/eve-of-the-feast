"""
Standardized Dessert Defense art asset processor.

Converts raw GPT / ComfyUI native RGBA or pure-white (#FFFFFF) PNG outputs into game-ready WebP / PNG:
- Standing portraits (E1 / E2 / Skin): tight-cropped native resolution (<=1536px height), WebP q96.
- Batched skill/item icon sheets (2x1, 2x2, 3x2): optional outer white keying, split by grid cells,
  tight-cropped with ZERO margin, 256x256 WebP q96.
- 2x2 expression head sheets (happy, focus, hurt, blink): aligned pixel-for-pixel to ref head.png size.
- Square avatar: composited or resized at 128x128 WebP q92.
"""

import argparse
from collections import deque
import os
import numpy as np
from PIL import Image


def floodfill_white_bg(im: Image.Image, white_thresh: int = 238) -> Image.Image:
    """Clear outer near-white pixels connected to borders while preserving enclosed cream highlights."""
    arr = np.array(im.convert("RGBA"))
    h, w, _ = arr.shape
    is_white = (
        (arr[:, :, 0] >= white_thresh)
        & (arr[:, :, 1] >= white_thresh)
        & (arr[:, :, 2] >= white_thresh)
    )
    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        for y in (0, h - 1):
            if is_white[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if is_white[y, x] and not visited[y, x]:
                visited[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        arr[cy, cx, 3] = 0
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_white[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    return Image.fromarray(arr, "RGBA")


def alpha_bbox(im: Image.Image, alpha_threshold: int = 12) -> tuple[int, int, int, int] | None:
    arr = np.array(im.convert("RGBA"))
    ys, xs = np.where(arr[:, :, 3] > alpha_threshold)
    if len(xs) == 0 or len(ys) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def process_portrait(src: str, dst: str, pad: int = 12, max_h: int = 1536, remove_white: bool = False) -> None:
    im = Image.open(src).convert("RGBA")
    if remove_white:
        im = floodfill_white_bg(im)
    bb = alpha_bbox(im, alpha_threshold=4)
    if bb:
        im = im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))
    if im.height > max_h:
        sc = max_h / im.height
        im = im.resize((int(round(im.width * sc)), max_h), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    im.save(dst, "WEBP", quality=96, method=6)
    print(f"[portrait] {dst}: {im.size}, {os.path.getsize(dst)} bytes")


def process_icon_grid(
    src: str,
    out_dir: str,
    cols: int,
    rows: int,
    names: list[str],
    size: int = 256,
    remove_white: bool = False,
) -> None:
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
            if remove_white:
                cell = floodfill_white_bg(cell)
            bb = alpha_bbox(cell, alpha_threshold=12)
            if bb:
                cell = cell.crop(bb)
            # Flush resize with zero outer transparent margin so rounded icons sit tightly in UI slots
            icon = cell.resize((size, size), Image.Resampling.LANCZOS)
            dst = os.path.join(out_dir, names[idx])
            icon.save(dst, "WEBP", quality=96, method=6)
            print(f"[icon] {dst}: {icon.size}, src_crop={cell.size}, {os.path.getsize(dst)} bytes")
            idx += 1


def process_expressions_grid(
    src: str,
    out_dir: str,
    ref_head: str | None = None,
    names: list[str] | None = None,
    remove_white: bool = True,
) -> None:
    """Slice 2x2 expression sheet into aligned RGBA head_*.png files matching ref_head dimensions."""
    labels = names or ["head_happy.png", "head_focus.png", "head_hurt.png", "head_blink.png"]
    sheet = Image.open(src).convert("RGBA")
    cw = sheet.width / 2.0
    ch = sheet.height / 2.0
    target_size = Image.open(ref_head).size if ref_head else None
    os.makedirs(out_dir, exist_ok=True)

    idx = 0
    for r in range(2):
        for c in range(2):
            if idx >= len(labels):
                break
            box = (int(round(c * cw)), int(round(r * ch)), int(round((c + 1) * cw)), int(round((r + 1) * ch)))
            cell = sheet.crop(box)
            if remove_white:
                cell = floodfill_white_bg(cell)
            bb = alpha_bbox(cell, alpha_threshold=12)
            if bb:
                cell = cell.crop(bb)
            if target_size:
                tw, th = target_size
                sc = min(tw / max(1, cell.width), th / max(1, cell.height))
                rw = max(1, int(round(cell.width * sc)))
                rh = max(1, int(round(cell.height * sc)))
                resized = cell.resize((rw, rh), Image.Resampling.LANCZOS)
                canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
                canvas.paste(resized, ((tw - rw) // 2, (th - rh) // 2), resized)
                out_im = canvas
            else:
                out_im = cell
            dst = os.path.join(out_dir, labels[idx])
            out_im.save(dst, "PNG")
            print(f"[expr] {dst}: {out_im.size}, {os.path.getsize(dst)} bytes")
            idx += 1


def main() -> None:
    parser = argparse.ArgumentParser(description="Process Dessert Defense art assets")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_port = sub.add_parser("portrait", help="Process native RGBA or white-bg portrait to WebP")
    p_port.add_argument("--src", required=True)
    p_port.add_argument("--dst", required=True)
    p_port.add_argument("--remove-white", action="store_true")

    p_grid = sub.add_parser("icons", help="Split batched icon sheet into flush 256x256 WebP files")
    p_grid.add_argument("--src", required=True)
    p_grid.add_argument("--out-dir", required=True)
    p_grid.add_argument("--cols", type=int, default=2)
    p_grid.add_argument("--rows", type=int, default=1)
    p_grid.add_argument("--names", nargs="+", required=True)
    p_grid.add_argument("--remove-white", action="store_true")

    p_expr = sub.add_parser("expressions", help="Split 2x2 expression head sheet into aligned RGBA PNGs")
    p_expr.add_argument("--src", required=True)
    p_expr.add_argument("--out-dir", required=True)
    p_expr.add_argument("--ref-head", default=None, help="Path to base head.png for exact size alignment")
    p_expr.add_argument("--keep-white", action="store_true")

    args = parser.parse_args()
    if args.cmd == "portrait":
        process_portrait(args.src, args.dst, remove_white=args.remove_white)
    elif args.cmd == "icons":
        process_icon_grid(args.src, args.out_dir, args.cols, args.rows, args.names, remove_white=args.remove_white)
    elif args.cmd == "expressions":
        process_expressions_grid(
            args.src,
            args.out_dir,
            ref_head=args.ref_head,
            remove_white=not args.keep_white,
        )


if __name__ == "__main__":
    main()
