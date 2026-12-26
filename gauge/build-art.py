"""Cuts art/source.webp into the layers gauge.js animates.

  pip install opencv-python-headless numpy pillow
  python build-art.py
"""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ART = Path(__file__).parent / 'art'
src = np.asarray(Image.open(ART / 'source.webp').convert('RGB'))
H, W = src.shape[:2]
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, s):
    return cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)


def save(name, array, **options):
    Image.fromarray(np.clip(array, 0, 255).astype(np.uint8)).save(ART / name, method=6, **options)


# --- the skull, traced by hand and then snapped to the picture's own edges
OUTLINE = [(628, 72), (660, 74), (687, 84), (711, 99), (736, 119), (760, 142), (777, 165), (790, 187), (798, 210),
           (802, 235), (804, 262), (802, 290), (797, 310), (786, 321), (770, 325), (757, 327), (748, 335), (735, 347),
           (722, 360), (712, 375), (710, 387), (712, 402), (705, 411), (692, 409), (678, 408), (674, 414), (663, 414),
           (657, 412), (640, 414), (628, 411), (615, 414), (597, 414), (592, 411), (575, 414), (571, 408), (545, 409),
           (538, 402), (539, 390), (541, 378), (534, 362), (520, 350), (505, 338), (497, 329), (480, 326), (456, 326),
           (453, 318), (457, 305), (455, 297), (458, 290), (468, 285), (470, 272), (463, 255), (456, 230), (454, 205),
           (455, 185), (464, 165), (478, 145), (498, 125), (529, 103), (554, 88), (577, 78), (600, 72)]
traced = np.zeros((H, W), np.uint8)
cv2.fillPoly(traced, [np.array(OUTLINE, np.int32)], 1)
disc = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * n + 1, 2 * n + 1))
labels = np.full((H, W), cv2.GC_BGD, np.uint8)
labels[cv2.dilate(traced, disc(4)) > 0] = cv2.GC_PR_BGD
labels[traced > 0] = cv2.GC_PR_FGD
labels[cv2.erode(traced, disc(5)) > 0] = cv2.GC_FGD
x0, y0, x1, y1 = 400, 40, 860, 450
part = labels[y0:y1, x0:x1].copy()
cv2.grabCut(cv2.cvtColor(src, cv2.COLOR_RGB2BGR)[y0:y1, x0:x1].copy(), part, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
cut = np.zeros((H, W), np.uint8)
cut[y0:y1, x0:x1] = np.isin(part, (cv2.GC_FGD, cv2.GC_PR_FGD))
cut = (blur(cut, 2.2) > 0.5).astype(np.uint8)                      # smooth, no crumbs
alpha = step(0.35, 0.95, blur(cut, 1.1))

# spread the bone colour outwards so the soft edge never shows the old background
solid = cv2.erode(cut, disc(2))
_, near = cv2.distanceTransformWithLabels(1 - solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
lookup = np.zeros((near.max() + 1, 3), np.uint8)
lookup[near[solid > 0]] = src[solid > 0]
bone = np.where(solid[..., None] > 0, src, lookup[near])
BOX = (428, 48, 828, 438)                                          # x0, y0, x1, y1: also in gauge.js
crop = lambda a: a[BOX[1]:BOX[3], BOX[0]:BOX[2]]
save('skull.webp', np.dstack([crop(bone), crop(alpha * 255)]), quality=93, exact=True)

# --- the machinery behind it: mirror what is just outside the skull inwards
cx, cy = 628, 250
dx, dy = X - cx, Y - cy
r = np.hypot(dx, dy) + 1e-3
wide = cv2.dilate(cut, disc(4))
turn = ((np.arctan2(dy, dx) / (2 * np.pi)) % 1 * 720).astype(int) % 720
edge = np.zeros(720)
np.maximum.at(edge, turn[wide > 0], r[wide > 0])
edge = cv2.GaussianBlur(np.tile(edge, 3).reshape(1, -1).astype(np.float32), (0, 0), 1.2)[0, 720:1440]
reach = edge[turn]
far = 2 * reach - r + 3
mirrored = cv2.remap(src, cx + dx / r * far, cy + dy / r * far, cv2.INTER_LINEAR)
fade = step(70, 10, reach - r)[..., None] * 0.75
soft = blur(wide, 1.2)[..., None]
plate = src * (1 - soft) + mirrored * fade * soft

# --- masks: red = cyan lamps, green = copper pipes
f = src.astype(np.float32) / 255
R, G, B = f[..., 0], f[..., 1], f[..., 2]
lamps = np.zeros((H, W), np.uint8)
for box in [(238, 238, 338, 330), (918, 238, 1016, 330), (522, 1176, 734, 1222)]:
    lamps[box[1]:box[3], box[0]:box[2]] = 1
lit = ((G > 0.3) & (G > R + 0.1) & (B > R + 0.15) & (lamps > 0)).astype(np.uint8)
lit = np.clip(blur(cv2.dilate(lit, disc(2)), 1.6) * 1.15, 0, 1)
hsv = cv2.cvtColor(cv2.GaussianBlur(src, (0, 0), 1.6), cv2.COLOR_RGB2HSV)     # copper is redder than brass
copper = ((hsv[..., 0] <= 11) & (hsv[..., 1] > 95) & (hsv[..., 2] > 45) & (wide == 0) & (Y > 380)).astype(np.uint8)
copper = cv2.morphologyEx(copper, cv2.MORPH_CLOSE, disc(5))
copper = cv2.morphologyEx(copper, cv2.MORPH_OPEN, disc(2))
count, island, stats, _ = cv2.connectedComponentsWithStats(copper)
copper = np.isin(island, [i for i in range(1, count) if stats[i, cv2.CC_STAT_AREA] > 260])
copper = blur(copper, 1.8)
save('plate.webp', plate, quality=90)
save('masks.webp', np.dstack([lit, copper, np.zeros_like(lit)]) * 255, quality=85)

# --- depth: how far each part of the skull sticks out, for turning it
bump = lambda x, y, rx, ry, p=1.0: np.clip(1 - ((X - x) / rx) ** 2 - ((Y - y) / ry) ** 2, 0, None) ** p
depth = 0.72 * bump(628, 225, 182, 172, 0.75)
depth = np.maximum(depth, 0.78 * bump(628, 350, 112, 120, 0.6))    # muzzle and teeth
depth -= 0.3 * bump(537, 270, 48, 40) + 0.24 * bump(628, 308, 36, 46)   # socket and nose
depth = blur(depth, 7)
rigid = step(100, 74, np.hypot(X - 730, Y - 270))                   # the lens is hard metal: it moves but never bends
depth = np.clip(blur(depth * (1 - rigid) + 0.62 * rigid, 5), 0, 1)
small = cv2.resize(crop(depth), (200, 195), interpolation=cv2.INTER_AREA)
save('depth.webp', np.dstack([small * 255] * 3), lossless=True)

# --- materials for the 3D skull: the painted light is taken out, so real lights can replace it
f = bone.astype(np.float32) / 255
lum = f @ np.array([0.3, 0.59, 0.11], np.float32)
inside = blur(cut, 14) + 1e-3
light = blur(lum * cut, 14) / inside
eyes = step(76, 62, np.hypot(X - 727, Y - 270)) + step(46, 36, np.hypot(X - 538, Y - 270))
blue = step(-0.04, 0.12, (f[..., 1] + f[..., 2]) / 2 - f[..., 0]) * (1 - np.clip(eyes, 0, 1))
f = f * (1 - blue[..., None]) + (lum[..., None] * np.array([1.18, 0.98, 0.72], np.float32)) * blue[..., None]   # blue glow back to bone
flat = f * (0.56 / np.maximum(light, 0.12))[..., None] ** 0.42          # keep some painted shadow: it is good shadow
flat = np.where(eyes[..., None] > 0.5, bone / 255, flat)
save('bone.webp', cv2.resize(np.dstack([crop(flat) * 255, crop(alpha * 255)]).clip(0, 255).astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_LANCZOS4), quality=90, exact=True)


def relief(height, strength):
    gx, gy = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3)
    return np.dstack([0.5 - gx * strength, 0.5 + gy * strength, np.ones_like(height)]) * 255


detail = blur(lum, 0.8) - blur(lum, 5)
save('bone-relief.webp', crop(relief(detail, 0.75)), quality=92)
patch = flat[92:204, 572:700].astype(np.float32)                    # a clean piece of forehead, made to repeat
patch = patch / cv2.GaussianBlur(patch, (0, 0), 22) * patch.mean((0, 1))
ph, pw = patch.shape[:2]
wx = np.abs(np.linspace(-1, 1, pw))[None, :, None] ** 3
wy = np.abs(np.linspace(-1, 1, ph))[:, None, None] ** 3
patch = patch * (1 - wx) + np.roll(patch, pw // 2, 1) * wx
patch = patch * (1 - wy) + np.roll(patch, ph // 2, 0) * wy
save('bone-tile.webp', cv2.resize(patch, (256, 224), interpolation=cv2.INTER_CUBIC) * 255, quality=90)

# --- the whole machine with its painted light evened out, for the 3D version
whole = src.astype(np.float32) / 255
glare = blur(whole @ np.array([0.3, 0.59, 0.11], np.float32), 16)
save('machine.webp', whole * (0.30 / np.maximum(glare, 0.09))[..., None] ** 0.4 * 255, quality=86)

if __name__ == '__main__':
    print({p.name: p.stat().st_size // 1024 for p in sorted(ART.iterdir())}, 'KB')
