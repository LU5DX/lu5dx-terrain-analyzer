"""What the page draws in the 3D lobe (LOBE.mesh) for the antennas of lobe3d_models.py over flat ground, taken from the page
itself with the harness of tests/ui. Writes lobe3d_tool.json.      python lobe3d_grab.py"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'tests', 'ui'))
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, column_tile, profile_shape, SITE
CASES = [('y5 0.75', 'y5', '20', '15.9'), ('y5 2.12', 'y5', '20', '44.9'), ('sq 0.05', 'sq', '80', '4.1')]
out = {}
with sync_playwright() as pw:
    for name, kind, band, h in CASES:
        br, pg, errors, srv = open_app(pw, expose=('S', 'LOBE'), terrain=column_tile(profile_shape('flat'), *SITE)); set_site(pg, az='60'); set_antenna(pg, kind, band, h)
        tab(pg, 'v3', 2500); pg.click('#v3LobeBtn')
        for _ in range(3000):
            pg.wait_for_timeout(100)
            if 'rojo' in pg.inner_text('#v3LobeInfo'): break
        out[name] = pg.evaluate("({ az: LOBE.data.az.map(a => (a - S.az + 360) % 360), mesh: LOBE.mesh.map(g => Array.from(g)), raw: LOBE.data.G, info: document.querySelector('#v3LobeInfo').textContent })")
        print(name, out[name]['info'], errors[:1], flush=True); br.close(); srv.shutdown()
json.dump(out, open(os.path.join(HERE, 'lobe3d_tool.json'), 'w'))
