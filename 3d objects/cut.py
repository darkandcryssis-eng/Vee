"""Режет Objects.png (3D-объекты на прозрачном фоне) на отдельные PNG.
Связные компоненты по альфа-каналу на уменьшенной маске (numpy + Pillow, без scipy).
Кроп исходника по bbox каждой компоненты."""
import os
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None  # источник ~253 Мп — снимаем защиту

SRC = "Objects.png"
OUT_DIR = "cut"
ALPHA_THR = 24        # alpha > этого => непрозрачный
MIN_FRAC = 0.0008     # мин. доля площади уменьшенной маски, чтобы отсеять мусор
PAD = 20              # поле вокруг объекта (пикс исходника)
SCALE = 8             # даунскейл маски
DILATE = 2            # раздувание на уменьшенной маске (склеить части объекта)

os.makedirs(OUT_DIR, exist_ok=True)

img = Image.open(SRC)
W, H = img.size
print(f"source {W}x{H}")

# --- только альфа-канал, сразу уменьшаем (экономим память) ---
alpha = img.getchannel("A") if img.mode in ("RGBA", "LA") else img.convert("RGBA").getchannel("A")
sm_w, sm_h = W // SCALE, H // SCALE
small = alpha.resize((sm_w, sm_h), Image.BOX)
m = np.array(small) > ALPHA_THR

def dilate(a):
    out = a.copy()
    out[1:, :] |= a[:-1, :]
    out[:-1, :] |= a[1:, :]
    out[:, 1:] |= a[:, :-1]
    out[:, :-1] |= a[:, 1:]
    return out

for _ in range(DILATE):
    m = dilate(m)

grid = m.tolist()  # списки питона — быстрый скалярный доступ
H2, W2 = len(grid), len(grid[0])
labels = [[0] * W2 for _ in range(H2)]
cur = 0
neigh = [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
bbox = {}  # lab -> [minx,miny,maxx,maxy,area]
for y in range(H2):
    row = grid[y]
    lrow = labels[y]
    for x in range(W2):
        if row[x] and lrow[x] == 0:
            cur += 1
            stack = [(y, x)]
            lrow[x] = cur
            minx = maxx = x
            miny = maxy = y
            area = 0
            while stack:
                cy, cx = stack.pop()
                area += 1
                if cx < minx: minx = cx
                if cx > maxx: maxx = cx
                if cy < miny: miny = cy
                if cy > maxy: maxy = cy
                for dy, dx in neigh:
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < H2 and 0 <= nx < W2 and grid[ny][nx] and labels[ny][nx] == 0:
                        labels[ny][nx] = cur
                        stack.append((ny, nx))
            bbox[cur] = [minx, miny, maxx, maxy, area]

min_area = MIN_FRAC * W2 * H2
comps = [b for b in bbox.values() if b[4] >= min_area]
comps.sort(key=lambda b: -b[4])
print(f"components: {cur}, kept: {len(comps)}")

for i, (minx, miny, maxx, maxy, area) in enumerate(comps, 1):
    x0 = max(0, minx * SCALE - PAD)
    y0 = max(0, miny * SCALE - PAD)
    x1 = min(W, (maxx + 1) * SCALE + PAD)
    y1 = min(H, (maxy + 1) * SCALE + PAD)
    crop = img.crop((x0, y0, x1, y1)).convert("RGBA")
    bb = crop.getbbox()
    if bb:
        crop = crop.crop((max(0, bb[0]-6), max(0, bb[1]-6),
                          min(crop.width, bb[2]+6), min(crop.height, bb[3]+6)))
    name = f"obj{i:02d}_{crop.width}x{crop.height}.png"
    crop.save(os.path.join(OUT_DIR, name))
    print(f"  {name}  area~{int(area*SCALE*SCALE)}")

print("done")
