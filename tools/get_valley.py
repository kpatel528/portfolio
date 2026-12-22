import os,rasterio,numpy as np,math,io,requests
from rasterio.windows import from_bounds
from rasterio.warp import reproject,Resampling,transform_bounds
from rasterio.transform import from_origin
from rasterio.io import MemoryFile
from concurrent.futures import ThreadPoolExecutor
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CURL_CA_BUNDLE='/root/.ccr/ca-bundle.crt',GDAL_HTTP_TIMEOUT='60')
X0,Y0,X1,Y1=581000,5650000,619000,5682000; W,H=3800,3200
dst=from_origin(X0,Y1,10,10)
def band(a):
    t,b=a
    u=f"https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/11/U/{t}/2024/10/S2A_11U{t}_20241007_0_L2A/{b}.tif"
    with rasterio.open(u) as r: return r.read(1,window=from_bounds(X0,Y0,X1,Y1,r.transform),boundless=True,fill_value=0,out_shape=(H,W))
def tile(a):
    x,y=a; r=requests.get(f"https://s3.amazonaws.com/elevation-tiles-prod/geotiff/12/{x}/{y}.tif",timeout=60); r.raise_for_status()
    with MemoryFile(r.content) as m, m.open() as s: return s.read(1).astype('f4'),s.transform,s.crs
jobs=[(t,b) for t in('NS','PS') for b in('B04','B03','B02')]
w,s,e,n=transform_bounds('EPSG:32611','EPSG:4326',X0-500,Y0-500,X1+500,Y1+500)
k=2**12; tx=lambda l:int((l+180)/360*k); ty=lambda l:int((1-math.asinh(math.tan(math.radians(l)))/math.pi)/2*k)
tiles=[(x,y) for x in range(tx(w),tx(e)+1) for y in range(ty(n),ty(s)+1)]; print(len(tiles),'tiles')
with ThreadPoolExecutor(12) as p:
    fb=p.map(band,jobs); ft=p.map(tile,tiles); B=list(fb); T=list(ft)
rgb=np.stack([np.where(B[i]>0,B[i],B[i+3]) for i in range(3)],-1)
dem=np.full((1280,1520),np.nan,'f4')
for a,tr,crs in T:
    o=np.full(dem.shape,np.nan,'f4'); reproject(a,o,src_transform=tr,src_crs=crs,dst_transform=from_origin(X0,Y1,25,25),dst_crs='EPSG:32611',resampling=Resampling.bilinear,dst_nodata=np.nan); dem=np.where(np.isnan(o),dem,o)
np.save('rgb.npy',rgb); np.save('dem.npy',dem)
print(rgb.shape,(rgb==0).mean(),np.percentile(rgb,[1,10,50,90,99]),dem.min(),dem.max(),np.isnan(dem).sum())
