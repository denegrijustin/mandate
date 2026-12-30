"""Cuts the 36 scenes out of the six reference boards.

Usage: python3 tools/art/cut_scenes.py <unzipped MANDATE-Claude folder>

Writes scenes the game uses to static/art/, the rest to art/concepts/, and the catalog to
src/data/scenes.json. The strip holding each printed reference number is cut off, never painted over.
The boards are the masters and are only read.
"""
import hashlib, json, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
X = [(8, 505), (519, 1016)]          # Inside the cream gutters, the same on every board.
Y = [(7, 505), (520, 1017), (1032, 1527)]
NUMBER = 46                          # Height of the strip with the printed number.
# Panel 12 has a colored Kansas election map painted on its screen. Results must come from live data, so
# the game uses only the crowd below it. The whole panel stays on the master board.
TOP = {12: 246}
# Which game scene each concept fills. Keep this in step with src/assets/registry.tsx.
USED = {1: 'office.home', 2: 'canvass', 3: 'office.campaign', 4: 'debate', 5: 'neighborhood', 6: 'council', 7: 'office.mayor', 8: 'crossing', 9: 'transit', 10: 'stadium',
        11: 'storm', 12: 'election-night', 13: 'capitol', 14: 'union-hall', 15: 'station', 16: 'orchard', 17: 'dam', 18: 'tv-debate', 19: 'governor', 20: 'statehouse',
        21: 'stockyard', 22: 'air-base', 23: 'housing', 25: 'union-station', 26: 'capitol-hill', 27: 'house-floor', 28: 'hearing', 29: 'lobby-lunch', 30: 'press-club',
        31: 'inauguration', 32: 'oval-office', 33: 'situation-room', 34: 'rose-garden', 35: 'state-dinner', 36: 'south-lawn'}
# The lower part of four Olathe scenes, starting below the view and the emblems, so nothing in it says which town it is.
ANY = {1: ('any.home', 285), 3: ('any.campaign', 278), 6: ('any.council', 262)}
# Finished art, delivered as its own file. Cutting the boards again must leave it alone.
FINISHED = {'scene.any.mayor'}

def main(src: Path) -> None:
    out = []
    for old in [*ROOT.glob('static/art/scene.*.webp'), *ROOT.glob('art/concepts/*.webp')]:
        if old.stem not in FINISHED:
            old.unlink()
    for i, loc in enumerate(json.loads((src / 'locations.json').read_text()), 1):
        (x0, x1), (y0, y1) = X[loc['column'] - 1], Y[loc['row'] - 1]
        im = Image.open(src / loc['board']).convert('RGB').crop((x0, y0 + TOP.get(i, NUMBER), x1, y1))
        asset = f'scene.{USED[i]}' if i in USED else None
        path = f'static/art/{asset}.webp' if asset else f'art/concepts/{loc["id"]}.webp'
        (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
        im.save(ROOT / path, 'WEBP', quality=84, method=6)
        if i in ANY:
            name, top = ANY[i]
            Image.open(src / loc['board']).convert('RGB').crop((x0, y0 + top, x1, y1)).save(ROOT / f'static/art/scene.{name}.webp', 'WEBP', quality=84, method=6)
        town, state = loc['setting'].rsplit(', ', 1)
        out.append({'id': loc['id'], 'title': loc['title'], 'town': town, 'state': state, 'purpose': loc['screenPurpose'], 'decision': loc['decision'], 'asset': asset, 'file': path,
                    'width': im.width, 'height': im.height, 'board': loc['board'], 'row': loc['row'], 'column': loc['column']})
    boards = {b.name: hashlib.sha256(b.read_bytes()).hexdigest() for b in sorted(src.glob('0?-*.png'))}
    (ROOT / 'src/data/scenes.json').write_text(json.dumps({'status': 'interim', 'boards': boards, 'scenes': out}, indent=1) + '\n')

main(Path(sys.argv[1]))
