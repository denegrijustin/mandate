# Downloads one Overture Maps layer for the Olathe area.
# Usage: python download_overture.py <type> <output-dir>   (types: division_area segment water land_use)
# Requires: pip install pyarrow shapely
import sys,pyarrow.dataset as ds,pyarrow.compute as pc,pyarrow.fs as fs,json
from shapely import wkb
from shapely.geometry import mapping
t=sys.argv[1]; th={'division_area':'divisions','segment':'transportation','water':'base','land_use':'base','infrastructure':'base','place':'places'}[t]
s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=None)
import os
from urllib.parse import urlparse
p=os.environ.get('HTTPS_PROXY')
if p:s=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=p, tls_ca_file_path=os.path.expanduser('~/.ccr/ca-bundle.crt')) if True else s
d=ds.dataset(f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={t}/',filesystem=s,format='parquet')
x0,y0,x1,y1=-94.92,38.79,-94.70,38.97
f=(pc.field('bbox','xmin')<x1)&(pc.field('bbox','xmax')>x0)&(pc.field('bbox','ymin')<y1)&(pc.field('bbox','ymax')>y0)
cols=[c for c in ['id','geometry','names','subtype','class','country','region','sources','is_land','level'] if c in d.schema.names]
tb=d.to_table(filter=f,columns=cols)
out=[]
for r in tb.to_pylist():
  g=mapping(wkb.loads(r.pop('geometry')));out.append({'type':'Feature','id':r['id'],'properties':r,'geometry':g})
json.dump({'type':'FeatureCollection','features':out},open(os.path.join(sys.argv[2],f'{t}.geojson'),'w'),default=str);print(t,len(out))
