"""Builds src/data/olathe-geo.json and olathe-streets.json from Overture downloads.
Usage: python build_olathe.py <download-dir> <output-dir>    (needs shapely)

REAL:         city limits, roads, rail, water, parks, schools, hospitals (Overture / OpenStreetMap, ODbL).
ILLUSTRATIVE: the 8 areas, 4 wards and the precincts. Areas are cut along real section-line roads and
              precincts by a population-weighted median split. They are NOT the official Olathe wards or
              Johnson County precincts.
ESTIMATED:    population share of every polygon, weighted by residential street length inside it.
"""
import json, sys, os, collections
from shapely.geometry import shape, box, Point, MultiPolygon
from shapely.ops import unary_union, linemerge
from shapely.strtree import STRtree
src, out = sys.argv[1], sys.argv[2]
CITY = '67c5d987-34d5-4657-aa26-68eee8c62c55'
D = lambda t: json.load(open(os.path.join(src, t + '.geojson')))['features']
name = lambda f: (f['properties'].get('names') or {}).get('primary')
raw = [shape(f['geometry']) for f in D('division_area') if f['id'] == CITY][0]
city = raw.simplify(0.00015).buffer(0)

PARKER, RIDGEVIEW, MURLEN = -94.8345, -94.7970, -94.7795
N119, SANTAFE, S151 = 38.9126, 38.8836, 38.8547
W, E, S, N = -95.0, -94.6, 38.7, 39.1
AREAS = [
 ('k10-north', 'K-10 North', 1, box(W, N119, E, N), 'North of 119th Street'),
 ('northgate', 'Northgate', 3, box(PARKER, SANTAFE, RIDGEVIEW, N119), 'Parker to Ridgeview, Santa Fe to 119th'),
 ('lake-olathe', 'Lake Olathe West', 2, box(W, S151, PARKER, N119), 'West of Parker, 151st to 119th'),
 ('original-town', 'Original Town', 3, box(PARKER, S151, RIDGEVIEW, SANTAFE), 'Parker to Ridgeview, 151st to Santa Fe'),
 ('indian-creek', 'Indian Creek', 3, box(RIDGEVIEW, SANTAFE, E, N119), 'East of Ridgeview, Santa Fe to 119th'),
 ('black-bob', 'Black Bob', 4, box(RIDGEVIEW, S151, E, SANTAFE), 'East of Ridgeview, 151st to Santa Fe'),
 ('heritage', 'Heritage East', 4, box(MURLEN, S, E, S151), 'East of Mur-Len, south of 151st'),
 ('lone-elm', 'Lone Elm South', 2, box(W, S, MURLEN, S151), 'West of Mur-Len, south of 151st'),
]
seg = D('segment')
pts = []  # (x, y, weight): residential street midpoints weighted by length
for f in seg:
    if f['properties']['class'] == 'residential':
        g = shape(f['geometry'])
        c = g.interpolate(.5, normalized=True)
        if city.contains(c): pts.append((c.x, c.y, g.length))
total = sum(p[2] for p in pts)

def rnd(g, n=5):
    def r(c): return [round(c[0], n), round(c[1], n)] if isinstance(c[0], (int, float)) else [r(x) for x in c]
    from shapely.geometry import mapping
    m = mapping(g); return {'type': m['type'], 'coordinates': r(m['coordinates'])}
def polys(g):
    ps = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and p.area > 1e-7]
    return ps[0] if len(ps) == 1 else MultiPolygon(ps)
def split(bx, ps, k):
    if k == 1: return [(bx, ps)]
    x0, y0, x1, y1 = bx
    px = [p[0] for p in ps]; py = [p[1] for p in ps]
    horiz = (max(px) - min(px)) * .78 > (max(py) - min(py))
    i = 0 if horiz else 1
    ps = sorted(ps, key=lambda p: p[i]); a = k // 2; target = sum(p[2] for p in ps) * a / k
    acc = 0
    for j, p in enumerate(ps):
        acc += p[2]
        if acc >= target: break
    cut = (ps[j][i] + ps[min(j + 1, len(ps) - 1)][i]) / 2
    A, B = ps[:j + 1], ps[j + 1:]
    if horiz: return split((x0, y0, cut, y1), A, a) + split((cut, y0, x1, y1), B, k - a)
    return split((x0, y0, x1, cut), A, a) + split((x0, cut, x1, y1), B, k - a)

areas, precincts = [], []
for aid, label, ward, bx, desc in AREAS:
    g = polys(city.intersection(bx)); ps = [p for p in pts if bx.contains(Point(p[0], p[1]))]
    share = sum(p[2] for p in ps) / total; c = g.representative_point()
    if ps:
        cx = sum(p[0]*p[2] for p in ps)/sum(p[2] for p in ps); cy = sum(p[1]*p[2] for p in ps)/sum(p[2] for p in ps)
        if g.contains(Point(cx, cy)): c = Point(cx, cy)
    areas.append(dict(id=aid, name=label, ward=ward, bounds=desc, popShare=round(share, 5), center=[round(c.x, 5), round(c.y, 5)], geometry=rnd(g)))
    k = max(3, round(share * 40))
    for n, (b, q) in enumerate(split(bx.bounds, ps, k)):
        pg = polys(city.intersection(box(*b)))
        precincts.append(dict(id=f'{aid}-{n+1}', area=aid, popShare=round(sum(p[2] for p in q) / total, 5), geometry=rnd(pg)))
adj = {a[0]: [b[0] for b in AREAS if a is not b and shape(areas[[x['id'] for x in areas].index(a[0])]['geometry']).buffer(1e-5).intersection(shape(areas[[x['id'] for x in areas].index(b[0])]['geometry']).buffer(1e-5)).length > 1e-3] for a in AREAS}
for a in areas: a['adjacent'] = adj[a['id']]

view = city.buffer(0.006).envelope
def merged(classes, tol, minlen=0):
    g = [shape(f['geometry']).intersection(view) for f in seg if f['properties']['class'] in classes and shape(f['geometry']).intersects(view)]
    lines = []
    for x in g:
        lines += [y for y in getattr(x, 'geoms', [x]) if y.geom_type == 'LineString']
    m = linemerge(lines)
    ls = [l.simplify(tol) for l in getattr(m, 'geoms', [m])]
    return [[[round(x, 5), round(y, 5)] for x, y in l.coords] for l in ls if l.length > minlen]
roads = dict(highway=merged({'motorway', 'trunk'}, .0001, .0008), major=merged({'primary', 'secondary'}, .0001, .0008))
rail = merged({'standard_gauge'}, .0001, .002)
def area_layer(layer, classes, minarea):
    r = []
    for f in D(layer):
        p = f['properties']; g = shape(f['geometry'])
        if (classes is None or p['class'] in classes) and g.geom_type.endswith('Polygon') and g.area > minarea and g.intersects(city):
            g = g.simplify(.0001).buffer(0)
            if not g.is_empty: r.append(dict(id=f['id'], name=name(f), geometry=rnd(g)))
    return r
water = area_layer('water', None, 1.5e-6); parks = area_layer('land_use', {'park', 'golf_course', 'nature_reserve'}, 4e-6)
points = []
for f in D('land_use'):
    k = {'school': 'school', 'hospital': 'hospital', 'university': 'college', 'college': 'college'}.get(f['properties']['class'])
    g = shape(f['geometry'])
    if k and name(f) and city.contains(g.centroid): points.append(dict(id=f['id'], kind=k, name=name(f), at=[round(g.centroid.x, 5), round(g.centroid.y, 5)]))
meta = dict(source='Overture Maps Foundation, release 2026-12-16.0, using OpenStreetMap data', license='ODbL-1.0', attribution='© OpenStreetMap contributors, Overture Maps Foundation', cityId=CITY,
  real=['city limits', 'roads', 'rail', 'water', 'parks', 'schools', 'hospitals'], illustrative=['areas', 'wards', 'precincts'], estimated=['population shares'],
  transform='Clipped, simplified to about 10 m, rounded to 5 decimals. Areas cut along section-line roads. Population shares weighted by residential street length.')
b = view.bounds
json.dump(dict(meta=meta, bbox=[round(x, 5) for x in b], city=rnd(city), areas=areas, precincts=precincts, roads=roads, rail=rail, water=water, parks=parks, points=points), open(os.path.join(out, 'olathe-geo.json'), 'w'), separators=(',', ':'))
json.dump(dict(meta=meta, streets=merged({'residential', 'tertiary'}, .00015, .0006)), open(os.path.join(out, 'olathe-streets.json'), 'w'), separators=(',', ':'))
for a in areas: print(a['id'], a['ward'], a['popShare'], a['adjacent'])
w = collections.Counter()
for a in areas: w[a['ward']] += a['popShare']
print(w, len(precincts), min(p['popShare'] for p in precincts), max(p['popShare'] for p in precincts), len(water), len(parks), len(points))
