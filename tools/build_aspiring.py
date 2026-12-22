"""Turns survey photos and measured heights of Mount Aspiring into the files the flight uses.
usage: python tools/build_aspiring.py <folder with the .npy files> <output folder>
Inputs (from LINZ on AWS, see README): q0..q3 (aerial photos, 6 km quarters), far (48 km, 12 m), lid/con (heights, 8 m), demfar (heights, 40 m),
s2 (Sentinel-2, 48 km, 12 m), which fills the corner the aerial survey did not reach."""
import sys, json, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt, map_coordinates, gaussian_filter
SRC, OUT = sys.argv[1] + '/', sys.argv[2] + '/'
load = lambda n: np.load(SRC + n + '.npy')

def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)

# ---- photos
far, s2 = load('far').astype('f4'), load('s2').astype('f4')
edge = 420; s2[:, :, :edge] = s2[:, :, edge:2 * edge][:, :, ::-1]        # the satellite tile ends 5 km short in the west; mirror it, deep in the haze
seen = (far.sum(0) > 0)
hole = edt(~seen) > 0
both = seen & (s2.sum(0) > 0)
lut = []
for k in range(3):                                   # match satellite colours to the aerial photos, by quantile
    q = np.linspace(0, 1, 256); lut.append((np.quantile(s2[k][both][::7], q), np.quantile(far[k][both][::7], q)))
match = lambda a: np.stack([np.interp(a[k], lut[k][0], lut[k][1]) for k in range(3)])
s2m = match(s2)
w = smooth(edt(seen) / 40)                           # 480 m wide seam
far = far * w + s2m * (1 - w)

def grade(a):                                        # open the deep shadows a little, keep the snow from burning out
    a = np.clip(a, 0, 255) / 255
    l = (a * np.array([.3, .59, .11], 'f4')[:, None, None]).sum(0)
    g = np.where(l > 0, (l ** .80 * (1 - .10 * l)) / np.maximum(l, 1e-4), 1)
    a = a * g; l2 = a.mean(0)
    a = l2 + (a - l2) * 1.10
    dark = np.clip(1 - l * 3.2, 0, 1)
    return np.clip(a + dark * np.array([.012, .022, .045], 'f4')[:, None, None], 0, 1)

def save(a, name, q): Image.fromarray((grade(a) * 255 + .5).astype('u1').transpose(1, 2, 0)).save(OUT + name, quality=q, method=5)

core = np.concatenate([np.concatenate([load('q0'), load('q1')], 2), np.concatenate([load('q2'), load('q3')], 2)], 1)  # 12288 square
gap = core.sum(0) == 0
gw = np.ones(gap.shape, 'f4')
small = gap[::8, ::8]; ws = smooth((edt(~small) * 8 * .9766 - 10) / 300).astype('f4')
N = core.shape[1]; per = 1024
def chunk(r, c):
    y, x = r * per, c * per; a = core[:, y:y + per, x:x + per].astype('f4')
    cw = np.asarray(Image.fromarray(ws).resize((per, per), Image.BILINEAR, box=(x / 8, y / 8, (x + per) / 8, (y + per) / 8)))
    cw = cw * (a.sum(0) > 0)
    if cw.min() < 1:
        px = lambda t: 1500 + (t + .5) * (12000 / N) / 12 - .5
        yy, xx = np.meshgrid(px(y + np.arange(per)), px(x + np.arange(per)), indexing='ij')
        f = np.stack([map_coordinates(far[k], [yy, xx], order=1) for k in range(3)])
        a = a * cw + f * (1 - cw)
    save(a, f't{r}_{c}.webp', 74)
    return r, c, a.reshape(3, per // 4, 4, per // 4, 4).mean((2, 4))
base = np.zeros((3, N // 4, N // 4), 'f4')
with ThreadPoolExecutor(8) as ex:
    fs = [ex.submit(chunk, r, c) for r in range(12) for c in range(12)]
    ex.submit(save, far, 'far.webp', 80)
    for f in fs: r, c, m = f.result(); base[:, r * 256:r * 256 + 256, c * 256:c * 256 + 256] = m
save(base, 'near.webp', 82)

# ---- heights
lid, con, df = load('lid'), load('con'), load('demfar')
ok = lid > -100
z = con + np.where(ok, lid - con, 0) * smooth(edt(ok) * 8 / 350)
g = np.arange(1537) * 7.8125 - 6000                      # west to east; the same list runs north to south
i = (g + 6400 - 4) / 8
H = map_coordinates(z, np.meshgrid(i, i, indexing='ij'), order=1)
G = np.arange(1201) * 40. - 24000; j = (G + 24000 - 20) / 40
F = map_coordinates(df, np.meshgrid(j, j, indexing='ij'), order=1, mode='nearest')
inner = (np.arange(301) * 40.) / 7.8125
F[450:751, 450:751] = map_coordinates(H, np.meshgrid(inner, inner, indexing='ij'), order=1, mode='nearest')
def png(a, n): v = np.round(a * 10).astype('u2'); Image.fromarray(np.dstack([v >> 8, v & 255, v * 0]).astype('u1')).save(OUT + n, optimize=True)
png(H, 'near.png'); png(F, 'far.png')
r, c = np.unravel_index(H.argmax(), H.shape); print('summit', g[c], g[r], H.max())
np.save(SRC + 'H.npy', H)

# ---- places to fly to: latitude and longitude from Wikidata (CC0), the hut from OpenStreetMap (ODbL)
from pyproj import Transformer
to = Transformer.from_crs(4326, 2193, always_xy=True).transform
places = []
for name, lat, lon in [('Mount Aspiring', -44.384, 168.728), ('Popes Nose', -44.391, 168.746), ('Volta Glacier', -44.363, 168.766), ('Mount Avalanche', -44.422, 168.741), ('Colin Todd Hut', -44.37205, 168.69457)]:
    e, n = to(lon, lat); x, z = e - 1259706, 5076594 - n
    c, r = int(round((x + 6000) / 7.8125)), int(round((z + 6000) / 7.8125))
    if name.startswith('Mount') or name == 'Popes Nose':   # map coordinates are rounded, so step to the top nearby
        w = H[r - 30:r + 31, c - 30:c + 31]; a, b = np.unravel_index(w.argmax(), w.shape); r, c = r - 30 + a, c - 30 + b
    places.append(dict(name=name, x=round(c * .078125 - 60, 2), z=round(r * .078125 - 60, 2), h=round(float(H[r, c]))))
json.dump(places, open(OUT + 'places.json', 'w'), indent=1); print(places)
