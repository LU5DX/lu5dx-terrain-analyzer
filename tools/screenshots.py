"""Screenshots for the LU5DX Terrain Analyzer manual.

Declarative capture list + one command to regenerate them all. Reuses the UI test harness
(tests/ui/harness.py) for the local server and the helpers, but serves REAL elevation tiles
(AWS Terrain Tiles) and real fonts, so the images show what a user actually sees.

Usage:
    python tools/screenshots.py                      # every shot, both languages
    python tools/screenshots.py --lang en            # English only
    python tools/screenshots.py --only terrain-profile-coastal
    python tools/screenshots.py --out /tmp/shots     # elsewhere (default manual/assets/screenshots)
"""

import argparse
import functools
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
sys.path.insert(0, os.path.join(ROOT, "tests", "ui"))

from playwright.sync_api import sync_playwright  # noqa: E402
import harness  # noqa: E402
from PIL import Image  # noqa: E402


# ---------------------------------------------------------------------------
# The three example stations (fictional, neutral public places)
# ---------------------------------------------------------------------------
SITES = {
    # flat pampas (Junín, Buenos Aires)
    "flat": dict(lat=-34.5833, lon=-60.9500, az=90, dist=20),
    # sierra front of the Comechingones range (San Luis)
    "hilly": dict(lat=-32.3400, lon=-64.9700, az=90, dist=20),
    # coastal slope down to the Pacific (Valparaíso); az 270 looks at the sea
    "coastal": dict(lat=-33.0450, lon=-71.6400, az=270, dist=20),
}


# ---------------------------------------------------------------------------
# Real elevation tiles, cached in memory across the run
# ---------------------------------------------------------------------------
@functools.lru_cache(maxsize=8192)
def _elev_tile(z, x, y):
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    with urllib.request.urlopen(url, timeout=30) as r:
        return r.read()


def _open(pw, lang="en", width=1500, height=950):
    """Opens the tool with real terrain, real fonts and the local Leaflet."""
    srv, base = harness.serve()
    br = pw.chromium.launch()
    pg = br.new_page(viewport={"width": width, "height": height}, color_scheme="light")
    pg.add_init_script(harness.PICKERS_OFF)
    leaflet = harness.LEAFLET

    def route(r):
        u = r.request.url
        if "elevation-tiles-prod" in u:
            z, x, y = (int(v) for v in u.split("?")[0].rsplit(".", 1)[0].split("/")[-3:])
            body = _elev_tile(z, x, y)
            r.fulfill(body=body, content_type="image/png", headers={"Access-Control-Allow-Origin": "*"})
        elif "leaflet.js" in u:
            r.fulfill(path=os.path.join(leaflet, "leaflet.js"), content_type="text/javascript")
        elif "leaflet.css" in u:
            r.fulfill(path=os.path.join(leaflet, "leaflet.css"), content_type="text/css")
        else:
            r.continue_()  # fonts, OSM basemap, everything else: real network

    pg.route("**/*", route)
    pg.goto(base + "/index.html")
    pg.wait_for_timeout(1500)
    pg.locator('input[name=lang][value="%s"]' % lang).check(force=True)
    pg.wait_for_timeout(600)
    return br, pg, srv


def _set_site(pg, lat, lon, az=90, dist=20):
    """Moves the site to real coordinates and waits for the elevation to load."""
    for fid, val in (("#lat", lat), ("#lon", lon), ("#az", az), ("#dist", dist)):
        pg.fill(fid, str(val))
        pg.dispatch_event(fid, "change")
    pg.wait_for_timeout(4000)


def _settle(pg, ms):
    """Waits for the map tiles and fonts to finish loading (falls back to a fixed wait)."""
    try:
        pg.wait_for_load_state("networkidle", timeout=ms)
    except Exception:
        pg.wait_for_timeout(ms)


def _add_ground(pg, kind):
    """Adds a tower / mast / vertical on the Station tab map (switches to it first)."""
    harness.tab(pg, "plan")
    pg.select_option("#antType", kind)
    pg.click("#bAdd")
    pg.wait_for_timeout(1200)


def _lobe(pg, **kw):
    """Turns the 3D lobe on and waits for it to compute (first pass, then refine)."""
    harness.tab(pg, "v3", wait=1500)
    pg.click("#v3LobeBtn")
    pg.wait_for_timeout(kw.get("wait", 45000))


# ---------------------------------------------------------------------------
# Declarative capture list. Each entry: what site, what state, what tab, what
# card (element) to capture. `sel` is a card container; the screenshots are
# taken of the element, never the whole page.
# ---------------------------------------------------------------------------
SHOTS = [
    # Terrain tab, coastal (the richest example)
    {"name": "terrain-map-coastal", "site": "coastal", "tab": "terrain",
     "setup": [("antenna", dict(kind="y3", band="20", height="20"))], "wait": 15000,
     "sel": "section.card:has(#map)"},
    {"name": "terrain-rose-coastal", "site": "coastal", "tab": "terrain",
     "setup": [], "wait": 7000,
     "sel": "section.card:has(#rose)"},
    {"name": "terrain-profile-coastal", "site": "coastal", "tab": "terrain",
     "setup": [], "sel": "section.card:has(#chart)"},
    {"name": "terrain-pattern-coastal", "site": "coastal", "tab": "terrain",
     "setup": [("antenna", dict(kind="y3", band="20", height="20")),
               ("add_antennas", dict(heights=["30"]))],
     "sel": "section.card:has(#pchart)"},
    # Terrain profile on the other two grounds, for contrast
    {"name": "terrain-profile-flat", "site": "flat", "tab": "terrain",
     "setup": [], "sel": "section.card:has(#chart)"},
    {"name": "terrain-profile-flat5", "site": "flat", "tab": "terrain",
     "setup": [], "dist": 5, "sel": "section.card:has(#chart)"},
    {"name": "terrain-profile-hilly", "site": "hilly", "tab": "terrain",
     "setup": [], "sel": "section.card:has(#chart)"},
    # 3D lobe
    {"name": "v3-coastal", "site": "coastal", "tab": "v3",
     "setup": [("antenna", dict(kind="y3", band="20", height="20"))], "wait": 6000,
     "sel": "#tab3d > section.card"},
    {"name": "v3-lobe-coastal", "site": "coastal", "tab": "v3",
     "setup": [("antenna", dict(kind="y3", band="20", height="20")),
               ("lobe", dict(wait=45000))],
     "sel": "#tab3d > section.card"},
    # Station tab (the inventory: lot, towers, antennas). Option values are the
    # bare keys ('tw', 'vg', ...); the label is t('ty_' + key).
    {"name": "plan-map-coastal", "site": "coastal", "tab": "plan",
     "setup": [("ground", dict(kind="tw"))], "wait": 15000,
     "sel": "section.card:has(#pmap)"},
    {"name": "plan-antennas-coastal", "site": "coastal", "tab": "plan",
     "setup": [("ground", dict(kind="tw")), ("ground", dict(kind="vg"))],
     "sel": "section.card:has(#antTable)"},
    {"name": "plan-inventory-coastal", "site": "coastal", "tab": "plan",
     "setup": [("ground", dict(kind="tw"))],
     "sel": "section.card:has(#stInv)"},
]

ACTIONS = {
    "antenna": lambda pg, **kw: harness.set_antenna(pg, **kw),
    "add_antennas": lambda pg, **kw: harness.add_antennas(pg, kw["heights"]),
    "ground": lambda pg, **kw: _add_ground(pg, kw["kind"]),
    "lobe": lambda pg, **kw: _lobe(pg, **kw),
}


def _optimize_png(path):
    """Re-save a screenshot smaller. Charts are flat colours, so a 256-colour adaptive
    palette is lossless there; map tiles get a little dithering but stay readable. This
    keeps the repo from growing by ~1 MB a capture (the maps were the main offender)."""
    try:
        im = Image.open(path)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGB")
        im = im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
        im.save(path, format="PNG", optimize=True, compress_level=9)
    except Exception:  # noqa: BLE001 — never fail a capture over an optimization
        pass


def shoot(shot, lang, outdir):
    name = f"{shot['name']}.png"
    langdir = os.path.join(outdir, lang)  # en/ and es/ folders: the i18n plugin would
    os.makedirs(langdir, exist_ok=True)   # otherwise strip .en/.es from filenames and collide
    with sync_playwright() as pw:
        br, pg, srv = _open(pw, lang=lang)
        try:
            site = SITES[shot["site"]]
            _set_site(pg, site["lat"], site["lon"], site["az"], shot.get("dist", site["dist"]))
            for action, kw in shot["setup"]:
                ACTIONS[action](pg, **kw)
            harness.tab(pg, shot["tab"])
            _settle(pg, shot.get("wait", 2500))
            el = pg.locator(shot["sel"]).first
            el.scroll_into_view_if_needed()
            el.screenshot(path=os.path.join(langdir, name))
            _optimize_png(os.path.join(langdir, name))
            return name, None
        except Exception as e:  # noqa: BLE001
            return name, str(e)
        finally:
            br.close()
            srv.shutdown()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--lang", default="all", choices=["all", "en", "es"])
    ap.add_argument("--only", default=None, help="shot name prefix, e.g. terrain-profile")
    ap.add_argument("--out", default=os.path.join(ROOT, "manual", "assets", "screenshots"))
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    langs = ["en", "es"] if args.lang == "all" else [args.lang]
    shots = [s for s in SHOTS if args.only is None or s["name"].startswith(args.only)]
    if not shots:
        raise SystemExit("no shots match --only %r" % args.only)

    ok = fail = 0
    for shot in shots:
        for lang in langs:
            name, err = shoot(shot, lang, args.out)
            if err:
                fail += 1
                print("FAIL %-36s %s" % (name, err))
            else:
                ok += 1
                print("ok   %s" % name)
    print("\n%d screenshots written to %s (%d ok, %d failed)" % (ok, args.out, ok, fail))
    raise SystemExit(1 if fail else 0)


if __name__ == "__main__":
    main()
