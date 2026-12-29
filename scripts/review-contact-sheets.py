"""Build labeled, reasonably sized contact sheets for visual review evidence."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse

parser = argparse.ArgumentParser()
parser.add_argument("output")
parser.add_argument("images", nargs="+")
parser.add_argument("--cols", type=int, default=3)
parser.add_argument("--width", type=int, default=480)
parser.add_argument("--height", type=int, default=300)
args = parser.parse_args()
paths = [Path(p) for p in args.images]
label_h = 42
pad = 12
cell_w = args.width + pad * 2
cell_h = args.height + label_h + pad * 2
rows = (len(paths) + args.cols - 1) // args.cols
sheet = Image.new("RGB", (cell_w * args.cols, cell_h * rows + 12), "#242033")
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 18)
except OSError:
    font = ImageFont.load_default()
for i, path in enumerate(paths):
    image = Image.open(path).convert("RGB")
    image.thumbnail((args.width, args.height), Image.Resampling.LANCZOS)
    col, row = i % args.cols, i // args.cols
    x = col * cell_w + pad + (args.width - image.width) // 2
    y = row * cell_h + pad + label_h + (args.height - image.height) // 2
    label = path.stem.replace("review-ui/", "")
    draw.text((col * cell_w + pad, row * cell_h + pad), label, fill="white", font=font)
    sheet.paste(image, (x, y))
out = Path(args.output)
out.parent.mkdir(parents=True, exist_ok=True)
sheet.save(out, optimize=True)
print(f"{out} {sheet.width}x{sheet.height} {out.stat().st_size / 1024:.0f} KiB")
