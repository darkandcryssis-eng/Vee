"""Анализ вырезанных объектов + оптимизированный экспорт + контактный лист.
- считает средний цвет непрозрачных пикселей, покрытие (solidity), пропорции
- ресайзит до <=800px, сохраняет webp с альфой в out/
- делает contact_sheet.png с номерами и цветовыми метриками
"""
import os, glob, colorsys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

Image.MAX_IMAGE_PIXELS = None
SRC_DIR = "cut"
OUT_DIR = "out"
MAX_SIDE = 800
os.makedirs(OUT_DIR, exist_ok=True)

def hue_name(r, g, b):
    h, s, v = colorsys.rgb_to_hsv(r/255, g/255, b/255)
    if s < 0.12:
        return "clear/white" if v > 0.6 else "smoke/gray"
    hd = h * 360
    if hd < 20 or hd >= 335: return "red/pink"
    if hd < 45: return "amber/gold"
    if hd < 70: return "yellow"
    if hd < 160: return "green"
    if hd < 200: return "cyan/teal"
    if hd < 255: return "blue"
    if hd < 290: return "violet"
    return "magenta/pink"

files = sorted(glob.glob(os.path.join(SRC_DIR, "*.png")))
info = []
for f in files:
    im = Image.open(f).convert("RGBA")
    w, h = im.size
    # отбрасываем ложный «во весь холст» объект
    if w > 8000 or h > 8000:
        continue
    a = np.array(im)
    alpha = a[:, :, 3]
    opaque = alpha > 40
    cov = opaque.mean()
    if opaque.sum() < 500:
        continue
    rgb = a[:, :, :3][opaque]
    mean = rgb.mean(axis=0)
    # ресайз
    scale = min(1.0, MAX_SIDE / max(w, h))
    if scale < 1.0:
        im = im.resize((max(1, int(w*scale)), max(1, int(h*scale))), Image.LANCZOS)
    info.append({
        "src": os.path.basename(f),
        "w": w, "h": h, "cov": cov,
        "mean": mean, "hue": hue_name(*mean),
        "img": im,
    })

# сортируем: сначала on-brand (amber/gold, clear/white), потом остальные
brand_pri = {"amber/gold": 0, "yellow": 1, "clear/white": 2, "smoke/gray": 3}
info.sort(key=lambda d: (brand_pri.get(d["hue"], 5), -d["cov"]))

print(f"objects: {len(info)}")
manifest = []
for i, d in enumerate(info, 1):
    name = f"glass{i:02d}.webp"
    d["img"].save(os.path.join(OUT_DIR, name), "WEBP", quality=84, method=6)
    r, g, b = d["mean"].astype(int)
    manifest.append((name, d["hue"], f"#{r:02x}{g:02x}{b:02x}", d["img"].width, d["img"].height, round(d["cov"],2)))
    print(f"  {name:14s} {d['hue']:12s} #{r:02x}{g:02x}{b:02x}  {d['img'].width}x{d['img'].height} cov{d['cov']:.2f}  <- {d['src']}")

# --- контактный лист ---
cols = 5
cell = 240
pad = 14
rows = (len(info) + cols - 1) // cols
CW = cols * cell + pad
CH = rows * (cell + 30) + pad
sheet = Image.new("RGBA", (CW, CH), (24, 24, 28, 255))
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("arial.ttf", 18)
except Exception:
    font = ImageFont.load_default()
for idx, d in enumerate(info):
    cx = pad + (idx % cols) * cell
    cy = pad + (idx // cols) * (cell + 30)
    thumb = d["img"].copy()
    thumb.thumbnail((cell - 20, cell - 20), Image.LANCZOS)
    ox = cx + (cell - 20 - thumb.width)//2 + 10
    oy = cy + (cell - 20 - thumb.height)//2 + 10
    sheet.alpha_composite(thumb, (ox, oy))
    draw.text((cx + 8, cy + cell), f"glass{idx+1:02d}  {d['hue']}", fill=(230,230,235,255), font=font)
sheet.convert("RGB").save("contact_sheet.png", quality=90)
print("contact_sheet.png saved")

import json
with open("manifest.json", "w", encoding="utf-8") as fp:
    json.dump(manifest, fp, ensure_ascii=False, indent=2)
print("done")
