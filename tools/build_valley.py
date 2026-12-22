"""Bake the Bow Valley from Sentinel-2 bands and elevations saved by tools/get_valley.py.
Usage: python3 tools/build_valley.py <folder with rgb.npy and dem.npy> public/banff"""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, out = sys.argv[1:3]
rgb = np.load(f"{src}/rgb.npy").astype("f4"); dem = np.load(f"{src}/dem.npy")      # 10 m photo, 25 m heights
H, W = rgb.shape[:2]
x = np.clip(rgb + 70, 0, None) / 10000
l = x @ np.array([.3,.59,.11], "f4")
# early sun, low in the east-south-east; shadows are cast by the measured mountains
az, el = np.radians(112), np.radians(11)
dx, dy = np.sin(az), -np.cos(az)
gy, gx = np.gradient(ndi.gaussian_filter(dem, 1), 25)
n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
S = np.array([dx*np.cos(el), dy*np.cos(el), np.sin(el)])
ndl = np.clip(n @ S, 0, 1)
excess = np.full(dem.shape, -1e4, "f4"); h, w = dem.shape
for k in list(range(1, 60)) + list(range(60, 420, 3)):
    ox, oy = int(round(dx*k)), int(round(dy*k)); d = np.hypot(ox, oy) * 25
    a = np.full(dem.shape, -1e4, "f4")
    ys, yd = (slice(max(oy,0), h+min(oy,0)), slice(max(-oy,0), h+min(-oy,0)))
    xs, xd = (slice(max(ox,0), w+min(ox,0)), slice(max(-ox,0), w+min(-ox,0)))
    a[yd, xd] = (dem[ys, xs] - dem[yd, xd] - d*np.tan(el)) / (8 + d*.012)
    excess = np.maximum(excess, a)
lit = 1 - np.clip(excess*.5 + .5, 0, 1)
sky = np.clip(ndi.gaussian_filter(dem, 30) - dem, 0, 500) / 500                    # hollows see less sky
up = lambda a: ndi.zoom(a.astype("f4"), (H/h, W/w), order=1)
sun = up(ndl * lit)[..., None] * np.array([3.5, 2.35, 1.5], "f4")
amb = up(.62 - .22*sky)[..., None] * np.array([.70, .85, 1.08], "f4")
# take back some of the midday shading already in the photo
flat = ndi.gaussian_filter(l, 6); x = x * np.clip((.09 / (flat + .03)), .75, 1.7)[..., None] ** .55
c = x * (sun + amb) * 2.5
t = (c*(2.51*c + .03)) / (c*(2.43*c + .59) + .14)
g = t @ np.array([.3,.59,.11], "f4"); t = g[..., None] + (t - g[..., None]) * .82  # quieter greens
o = np.clip(t, 0, 1) ** (1/2.2)
o = np.clip(o + (np.random.default_rng(1).normal(0, .008, o.shape[:2])[..., None]), 0, 1)
im = Image.fromarray((o*255).astype("u1"))
im.save(f"{out}/valley.webp", quality=80, method=5); im.resize((W//2, H//2), Image.LANCZOS).save(f"{out}/valley-small.webp", quality=80)
m = dem[::2, ::2]; q = np.round(m*10).astype("u2")                                 # 50 m mesh, 10 cm steps
Image.fromarray(np.stack([q >> 8, q & 255, np.zeros_like(q)], -1).astype("u1")).save(f"{out}/height.png", optimize=True)
from rasterio.warp import transform
P = [("Mount Rundle",51.1240,-115.4710,900),("Cascade Mountain",51.2245,-115.5733,900),("Sulphur Mountain",51.1440,-115.5760,500),("Tunnel Mountain",51.1860,-115.5480,500),("Banff",51.1784,-115.5708,0),("Vermilion Lakes",51.1790,-115.6060,0),("Lake Minnewanka",51.2790,-115.4600,0),("Canmore",51.0890,-115.3590,0)]
E, N = transform("EPSG:4326", "EPSG:32611", [p[2] for p in P], [p[1] for p in P]); places = []
for p, e, nn in zip(P, E, N):
    c0, r0, k = int((e-581000)/25), int((5682000-nn)/25), p[3]//25
    if k:
        win = dem[r0-k:r0+k, c0-k:c0+k]; r1, c1 = np.unravel_index(win.argmax(), win.shape); r0 += r1-k; c0 += c1-k
    places.append(dict(name=p[0], x=round((581000+c0*25-600000)/100, 2), z=round((5670500-(5682000-r0*25))/100, 2), h=round(float(dem[r0, c0]))))
json.dump(dict(cols=m.shape[1], rows=m.shape[0], step=.5, x0=-190, z0=-115, places=places), open(f"{out}/valley.json", "w"))
print(places); im.resize((1520, 1280)).save(f"{src}/baked.jpg")
