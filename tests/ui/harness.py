"""Headless browser harness for the UI tests of LU5DX Terrain Analyzer.

The page is served from the repository root by a local web server, and every
request that would leave the machine is answered locally:

  * elevation tiles (AWS Terrain Tiles, Terrarium format) -> one synthetic tile:
    sea on the west side, a slope rising to the east and a hill;
  * Leaflet -> the copy installed with npm in this folder;
  * anything else -> aborted.

So the tests run without network access and always see the same terrain.
"""
import functools, http.server, io, os, threading
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
LEAFLET = os.environ.get('LEAFLET_DIST', os.path.join(HERE, 'node_modules', 'leaflet', 'dist'))


def synthetic_tile():
    """A 256 x 256 Terrarium tile: height = R * 256 + G + B / 256 - 32768 (metres)."""
    im = Image.new('RGB', (256, 256)); px = im.load()
    for y in range(256):
        for x in range(256):
            h = -6 if x < 70 else (x - 70) * 0.9 + 2 + 40 * max(0, 1 - ((x - 170) ** 2 + (y - 160) ** 2) / 2500)
            v = h + 32768; px[x, y] = (int(v) // 256, int(v) % 256, int((v % 1) * 256))
    b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def serve():
    """Starts the web server on a free port; returns (server, base_url)."""
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(_Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, 'http://127.0.0.1:%d' % srv.server_address[1]


def open_app(pw, width=1500, height=950, scheme='dark', expose=()):
    """Opens the tool. Returns (browser, page, errors, server).

    expose: names of top-level constants of the page script to publish on window,
    so a test can read them with page.evaluate (for example expose=('V3', 'LOBE')).
    Only the copy served to the test is changed.
    """
    if not os.path.isfile(os.path.join(LEAFLET, 'leaflet.js')):
        raise SystemExit('Leaflet not found in %s: run "npm install" in tests/ui first.' % LEAFLET)
    tile = synthetic_tile(); srv, base = serve()
    br = pw.chromium.launch(); pg = br.new_page(viewport={'width': width, 'height': height}, color_scheme=scheme)
    errors = []
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERR ' + str(e)))

    def route(r):
        u = r.request.url
        if 'elevation-tiles-prod' in u:
            r.fulfill(body=tile, content_type='image/png', headers={
                'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'x-amz-meta-x-imagery-sources',
                'x-amz-meta-x-imagery-sources': 'srtm/S38W060.tif, gmted/x.tif'})
        elif 'leaflet.js' in u: r.fulfill(path=os.path.join(LEAFLET, 'leaflet.js'), content_type='text/javascript')
        elif 'leaflet.css' in u: r.fulfill(path=os.path.join(LEAFLET, 'leaflet.css'), content_type='text/css')
        elif expose and u.split('?')[0].endswith('/index.html'):
            s = open(os.path.join(ROOT, 'index.html'), encoding='utf8').read()
            for name in expose:
                assert ('const %s = ' % name) in s, 'no top-level const ' + name
                s = s.replace('const %s = ' % name, 'const %s = window.%s = ' % (name, name), 1)
            r.fulfill(body=s, content_type='text/html')
        elif u.startswith(base): r.continue_()
        else: r.abort()
    pg.route('**/*', route)
    pg.goto(base + '/index.html'); pg.wait_for_timeout(900)
    return br, pg, errors, srv


def real_errors(errors):
    """Console errors without the noise of the requests aborted on purpose."""
    return [e for e in errors if 'ERR_FAILED' not in e and 'Failed to load resource' not in e]


def set_site(pg, lon='-59.0900', az='90'):
    """Moves the site on the synthetic tile (land, with the sea to the west) and sets the azimuth."""
    pg.fill('#lon', lon); pg.dispatch_event('#lon', 'change'); pg.fill('#az', az); pg.dispatch_event('#az', 'change'); pg.wait_for_timeout(1500)


def set_antenna(pg, kind='y3', band='20', height='20'):
    pg.select_option('#elType', kind); pg.select_option('#elBand', band); pg.fill('#elH', height); pg.dispatch_event('#elH', 'change'); pg.wait_for_timeout(1200)


def add_antennas(pg, heights):
    """Adds antennas of the same type at the heights given (metres, as strings)."""
    for _ in heights: pg.click('#elAdd'); pg.wait_for_timeout(300)
    for k, h in enumerate(heights):
        r = pg.locator('#elMore input[type=number]').nth(2 * k); r.fill(h); r.dispatch_event('change'); pg.wait_for_timeout(300)


def tab(pg, name, wait=2000):
    """name: the value of the tab radio, for example 'terrain' or 'v3'."""
    pg.locator('input[name=tab][value=%s]' % name).check(force=True); pg.wait_for_timeout(wait)


def wait_text(pg, selector, text, tenths=1200):
    """Waits until the element contains the text (up to tenths / 10 seconds). True when it did."""
    for _ in range(tenths):
        if text in pg.inner_text(selector): return True
        pg.wait_for_timeout(100)
    return False


def wait_empty(pg, selector, tenths=1200):
    for _ in range(tenths):
        pg.wait_for_timeout(100)
        if pg.inner_text(selector).strip() == '': return True
    return False


class Checks:
    """Collects named checks and prints one line for each."""
    def __init__(self): self.failed = 0
    def ok(self, name, cond, detail=''):
        if not cond: self.failed += 1
        print(('ok   ' if cond else 'FAIL ') + name + (' | ' + str(detail) if detail != '' else ''))
    def done(self, errors):
        errs = real_errors(errors); self.ok('no console errors', not errs, errs if errs else '')
        print('all passed' if not self.failed else '%d failed' % self.failed); raise SystemExit(1 if self.failed else 0)
