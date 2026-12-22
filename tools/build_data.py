"""Build the site's data files from the NASDAQ repo and the solar demo notebook.
Usage: python3 tools/build_data.py <nasdaq repo> <solar repo> public/data"""
import sys, json, base64, io
import numpy as np, pandas as pd
from PIL import Image
from scipy import ndimage as ndi
nas, sol, out = sys.argv[1:4]

df = pd.read_csv(f"{nas}/cleaned_stock_data.csv", usecols=["Company","Date","Adj_Close","Return"], parse_dates=["Date"])
ret = df.pivot(index="Date", columns="Company", values="Return")
px = df.pivot(index="Date", columns="Company", values="Adj_Close")
order = ret.apply(pd.Series.first_valid_index).sort_values(kind="stable").index   # oldest listing first
vol = ret.rolling(60, min_periods=40).std() * np.sqrt(252)
STEP = 10
rows = vol.iloc[60::STEP][order]
# lanes: oldest companies in the middle, newest at the edges
slot = [0]*len(order)
for i in range(len(order)): slot[i] = len(order)//2 + ((i+1)//2 if i%2 else -(i//2))
lane = np.argsort(slot); names = [order[i] for i in lane]
V = rows.values[:, lane]
VMAX = 2.0
listed = ~np.isnan(V)
q = np.where(listed, 1 + np.clip(np.nan_to_num(V)/VMAX,0,1)*254, 0).round().astype(np.uint8)  # 0 = not listed yet
q.tofile(f"{out}/terrain.bin")

avg = ret.mean(axis=1)
topo = pd.read_csv(f"{nas}/topology_features.csv", parse_dates=["date"]).set_index("date")
rings = topo["H1_sum_pers"].groupby(topo.index.year).mean()
crash=[]
for a,b in [("1987-10-01","1987-10-31"),("2000-03-01","2001-12-31"),("2008-09-01","2008-12-31"),("2020-03-01","2020-03-31"),("2025-04-01","2025-04-30")]:
    s=avg[a:b]; d=s.idxmin(); crash.append(dict(date=str(d.date()), drop=round(float(s.min())*100,1), n=int(ret.loc[d].notna().sum())))

# guessing game: 40 past days, then who won the next 5 days (same label as the notebook: Close vs equal-weight index)
rng=np.random.default_rng(7); fwd=px.pct_change(5, fill_method=None).shift(-5); m=fwd.mean(axis=1)
days=px.index[(px.index>="2020-01-01")&(px.index<=px.index[-10])]; games=[]
want=[1,0]*8
for w in want:
    while True:
        d=rng.choice(days); d=pd.Timestamp(d); c=rng.choice(px.columns); i=px.index.get_loc(d); h=px[c].iloc[i-39:i+1]
        f=fwd.loc[d,c]
        if h.isna().any() or np.isnan(f) or abs(f-m[d])<.01 or int(f>m[d])!=w: continue
        games.append(dict(t=c,d=str(d.date()),p=[round(float(x/h.iloc[0]),4) for x in h],stock=round(float(f)*100,1),avg=round(float(m[d])*100,1))); break
json.dump(dict(lanes=names, dates=[str(d.date()) for d in rows.index], vmax=VMAX,
  rings={int(k):round(float(v),3) for k,v in rings.items()}, crashes=crash, games=games), open(f"{out}/market.json","w"))

nb=json.load(open(f"{sol}/notebooks/05_demo.ipynb"))
png=[o["data"]["image/png"] for o in nb["cells"][4]["outputs"] if "image/png" in o.get("data",{})][0]
im=np.array(Image.open(io.BytesIO(base64.b64decode("".join(png)))).convert("RGB")).astype(int)
A=im[32:579,11:502]; B=im[32:579,665:1156]
r,g,b=B[...,0],B[...,1],B[...,2]
edge=(r>200)&(g>200)&(b<120)
mask=ndi.binary_fill_holes(edge); mask=mask&~edge | ((r-g>50)&(r>120))
mask=ndi.binary_dilation(mask,iterations=2)&(mask|edge)
Image.fromarray(A.astype(np.uint8)).convert("L").save(f"{out}/filament.png")
Image.fromarray((mask*255).astype(np.uint8)).save(f"{out}/filament-mask.png")
print(q.shape, names[45:57], crash, rings.loc[2004:2013].to_dict(), "mask px",mask.sum(), np.percentile(V[listed],[5,50,95,99]), len(names), px.shape)
