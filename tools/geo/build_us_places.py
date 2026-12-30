# Builds the list of U.S. towns the player can start in, with simplified town limits.
# Usage: python build_us_places.py <work-dir> <out.json>
#   Work dir must hold cities500.json from the geonamescache package (GeoNames, CC BY 4.0). Overture is read from its public bucket.
# Requires: pip install pyarrow shapely numpy
import json, math, os, re, sys, unicodedata
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import Polygon
from shapely.ops import transform
work, out = sys.argv[1], sys.argv[2]
RELEASE = '2026-12-16.0'
MIN_POP = 1000
DROP = {'US-PR', 'US-GU', 'US-VI', 'US-AS', 'US-MP', 'US-UM'}
# New York's boroughs have no mayor or council of their own.
BOROUGHS = {'Brooklyn', 'Queens', 'Manhattan', 'The Bronx', 'Staten Island'}

def table(kind, flt, cols, name=None):
    path = os.path.join(work, f'us-{name or kind}.parquet')
    if not os.path.exists(path):
        proxy = os.environ.get('HTTPS_PROXY')
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **({'proxy_options': proxy, 'tls_ca_file_path': os.path.expanduser('~/.ccr/ca-bundle.crt')} if proxy else {}))
        pq.write_table(ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=divisions/type={kind}/', filesystem=s3, format='parquet').to_table(filter=flt, columns=cols), path)
    return pq.read_table(path).to_pylist()

us = pc.field('country') == 'US'
divs = table('division', us & (pc.field('subtype') == 'locality'), ['id', 'geometry', 'names', 'class', 'region', 'population', 'hierarchies'])
areas = {a['division_id']: a for a in table('division_area', us & (pc.field('subtype') == 'locality'), ['division_id', 'geometry'])}

# Consolidated and independent cities (San Francisco, Denver, Baltimore, Virginia's cities) carry their limits on a county or
# district record of the same name. Borrow that outline when the point falls inside it.
twins = {}
for a in table('division_area', us & pc.field('subtype').isin(['county', 'macrohood']), ['region', 'names', 'geometry'], 'twin_area'):
    if a['names'] and a['names']['primary']: twins.setdefault((a['region'], re.sub(r'^City of | (City and Borough|Municipality|City)$', '', a['names']['primary'])), []).append(a)
def limits(d, at):
    if d['id'] in areas: return wkb.loads(areas[d['id']]['geometry'])
    n = d['names']['primary']
    for a in twins.get((d['region'], n), []) + twins.get((d['region'], re.sub(r' City$', '', n)), []):
        g = wkb.loads(a['geometry'])
        if g.buffer(0.02).contains(at): return g
    return None

plain = lambda s: re.sub(r'[^a-z]', '', unicodedata.normalize('NFKD', s.lower().replace('saint', 'st')).encode('ascii', 'ignore').decode())
gn = {}
for v in json.load(open(os.path.join(work, 'cities500.json'))).values():
    if v['countrycode'] == 'US': gn.setdefault((v['admin1code'], plain(v['name'])), []).append(v)

def encode(points):  # Google polyline format at 4 decimals, about 10 meters
    res, px, py = [], 0, 0
    for x, y in points:
        ix, iy = round(x * 1e4), round(y * 1e4)
        for d in (ix - px, iy - py):
            d = ~(d << 1) if d < 0 else d << 1
            while d >= 0x20: res.append(chr((0x20 | (d & 0x1f)) + 63)); d >>= 5
            res.append(chr(d + 63))
        px, py = ix, iy
    return ''.join(res)

def rings(geom, lat):
    k = math.cos(math.radians(lat))
    g = transform(lambda x, y: (x * k, y), geom)
    parts = sorted(g.geoms if g.geom_type == 'MultiPolygon' else [g], key=lambda p: -p.area)
    parts = [Polygon(p.exterior) for p in parts[:4] if p.area > parts[0].area * 0.04]
    size, tol = max(parts[0].bounds[2] - parts[0].bounds[0], parts[0].bounds[3] - parts[0].bounds[1]), 0
    for f in (0.004, 0.008, 0.014, 0.022, 0.035, 0.05):
        s = [p.simplify(size * f) for p in parts]
        s = [p for p in s if p.geom_type == 'Polygon' and p.is_valid and p.area > 0]
        if s and sum(len(p.exterior.coords) for p in s) <= 70: break
    return [encode([(x / k, y) for x, y in list(p.exterior.coords)[:-1]]) for p in s]

bare = []
best, stats = {}, {'overture': 0, 'geonames': 0, 'conflict': 0}
for d in divs:
    if d['region'] in DROP or d['region'] is None: continue
    st, name, at = d['region'][3:], d['names']['primary'], wkb.loads(d['geometry'])
    county = next((h['name'] for h in reversed(d['hierarchies'][0]) if h['subtype'] == 'county'), '')
    near = [g for g in gn.get((st, plain(name)), []) if math.hypot((g['longitude'] - at.x) * math.cos(math.radians(at.y)), g['latitude'] - at.y) < 0.2]
    g = max(near, key=lambda v: v['population'])['population'] if near else 0
    o = d['population'] or 0
    # The two sources usually agree. When they differ by more than double, the maintained GeoNames figure wins.
    pop = g if g and (not o or o > 2 * g or g > 2 * o) else o
    stats['conflict' if g and o and pop != o else 'geonames' if pop == g and not o else 'overture'] += pop >= MIN_POP
    if pop < MIN_POP or (st == 'NY' and not county and name in BOROUGHS): continue
    key = (st, county, name)
    if key in best and best[key]['pop'] >= pop: continue
    g = limits(d, at)
    # Places without limits are mostly unincorporated and elect no mayor, so they are left out. The few marked as cities
    # stay on the map, and the game draws a labeled schematic for them.
    if g is None and (d['class'] != 'city' or o < MIN_POP): continue
    shape = rings(g, at.y) if g is not None else []
    if not shape: bare.append((name, st, pop))
    best[key] = {'name': name, 'state': st, 'county': county, 'pop': pop, 'lon': round(at.x, 4), 'lat': round(at.y, 4), 'shape': shape}
rows = sorted(best.values(), key=lambda r: -r['pop'])
json.dump({'release': RELEASE, 'places': rows}, open(out, 'w'), ensure_ascii=False)
print(len(rows), stats, len({r['state'] for r in rows}), [(r['name'], r['state'], r['pop']) for r in rows[:12]])

print('no outline:', len(bare), sorted(bare, key=lambda b: -b[2])[:40])
