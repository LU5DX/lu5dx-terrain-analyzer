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

# A copy of pe-worker.js that delays every answer by __DELAY__ ms. open_app(worker_delay=...)
# serves this instead of the real worker, so the page's worker pool answers slowly. Tests that
# need to observe a transient in-between state of a long computation (for example the first pass
# of the 3D lobe before it is refined) use it to make that state reliably visible: on a fast
# machine the real workers finish before a fixed wait, so the state is missed.
THROTTLED_WORKER = """importScripts('engine.js' + self.location.search);
const __delay = __DELAY__;
self.onmessage = e => {
  const { id, o, type } = e.data;
  const send = m => setTimeout(() => self.postMessage(m), __delay);
  try {
    const A = TA_ENGINE.ANTENNAS[type], r = o.ray ? TA_ENGINE.elevationPattern({ ...o, pattern: A.high }) : TA_ENGINE.pePattern({ ...o, pattern: A.pattern }), n = r.phasor.length, re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) { re[i] = r.phasor[i][0]; im[i] = r.phasor[i][1]; }
    send({ id, re, im });
  } catch (err) { send({ id, error: String(err && err.message || err) }); }
};
"""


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


PICKERS_OFF = "delete window.showSaveFilePicker; delete window.showOpenFilePicker;"
# The file dialogs of the system cannot be driven from a test. These stand in for them and hand out real file handles of the private
# file system of the page (OPFS), which can be written, read back and kept in IndexedDB like those of the disk:
#   window.__pickName  name of the file "Save as" gives (default: the name the page suggests); window.__pickCancel = true cancels the dialog
#   window.__openName  name of the file "Open file" gives; window.__suggested: the names the page suggested, in order
#   window.__perm      what queryPermission answers ('granted' by default; 'prompt' is a file that needs "Reconnect"); requestPermission grants it
PICKERS_OPFS = """
window.__suggested = [];
const __abort = () => { const e = new Error('The user aborted a request.'); e.name = 'AbortError'; return e; };
window.showSaveFilePicker = async o => { window.__suggested.push(o && o.suggestedName); if (window.__pickCancel) throw __abort(); return (await navigator.storage.getDirectory()).getFileHandle(window.__pickName || o.suggestedName, { create: true }); };
window.showOpenFilePicker = async () => { if (window.__pickCancel) throw __abort(); return [await (await navigator.storage.getDirectory()).getFileHandle(window.__openName)]; };
FileSystemFileHandle.prototype.queryPermission = async function () { return localStorage.getItem('__perm') || 'granted'; };
FileSystemFileHandle.prototype.requestPermission = async function () { localStorage.removeItem('__perm'); return 'granted'; };
window.__read = async n => (await (await (await navigator.storage.getDirectory()).getFileHandle(n)).getFile()).text();
window.__write = async (n, txt) => { const w = await (await (await navigator.storage.getDirectory()).getFileHandle(n, { create: true })).createWritable(); await w.write(txt); await w.close(); };
"""


def _inject(s, expose, watch):
    """Publish the names a test asks for on window, inside a JS module source.

    A module's top-level const/let is not on window, so a test that reads
    window.LOBE needs the module to set it: `const LOBE = ...` becomes
    `const LOBE = window.LOBE = ...`, and `let pat = ...` is wrapped in a getter."""
    for name in expose:
        marker = 'const %s = ' % name
        if marker in s:
            s = s.replace(marker, 'const %s = window.%s = ' % (name, name), 1)
    for name in watch:
        marker = 'let %s = ' % name
        if marker in s:
            s = s.replace(marker, "Object.defineProperty(window, '%s', { get: () => %s, configurable: true }); let %s = " % (name, name, name), 1)
    return s


def open_app(pw, width=1500, height=950, scheme='dark', expose=(), watch=(), terrain=None, files=False, worker_delay=0):
    """Opens the tool. Returns (browser, page, errors, server).

    expose: names of top-level constants of the page script to publish on window,
    so a test can read them with page.evaluate (for example expose=('V3', 'LOBE')).
    watch: names of top-level variables declared as "let NAME = ..." (first of its line) whose current value a test
    needs to read (for example watch=('pat',)); each one is published on window under the same name.
    terrain: a function (z, x, y) -> PNG bytes of a Terrarium tile, to give a test its own ground;
    without it every tile is the synthetic one.
    files: True gives the page stand-ins for the file dialogs of the system (see PICKERS_OPFS); by default the page has none,
    like a browser that cannot write to a file of the disk, and "Export" is a download.
    worker_delay: milliseconds to delay every worker answer (a throttled pe-worker.js). Makes a fast machine slow enough
    for a test to observe the in-between states of a worker computation.
    Only the copy served to the test is changed.
    """
    if not os.path.isfile(os.path.join(LEAFLET, 'leaflet.js')):
        raise SystemExit('Leaflet not found in %s: run "npm install" in tests/ui first.' % LEAFLET)
    tile = synthetic_tile(); srv, base = serve()
    br = pw.chromium.launch(); pg = br.new_page(viewport={'width': width, 'height': height}, color_scheme=scheme)
    pg.add_init_script(PICKERS_OPFS if files else PICKERS_OFF)
    errors = []
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERR ' + str(e)))

    def route(r):
        u = r.request.url
        if 'elevation-tiles-prod' in u:
            body = tile
            if terrain:
                z, x, y = (int(v) for v in u.split('?')[0].rsplit('.', 1)[0].split('/')[-3:]); body = terrain(z, x, y)
            r.fulfill(body=body, content_type='image/png', headers={
                'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'x-amz-meta-x-imagery-sources',
                'x-amz-meta-x-imagery-sources': 'srtm/S38W060.tif, gmted/x.tif'})
        elif 'leaflet.js' in u: r.fulfill(path=os.path.join(LEAFLET, 'leaflet.js'), content_type='text/javascript')
        elif 'leaflet.css' in u: r.fulfill(path=os.path.join(LEAFLET, 'leaflet.css'), content_type='text/css')
        elif (expose or watch) and u.split('?')[0].endswith('/app.js'):
            s = open(os.path.join(ROOT, 'app.js'), encoding='utf8').read()
            r.fulfill(body=_inject(s, expose, watch), content_type='text/javascript')
        elif (expose or watch) and u.split('?')[0].endswith('/geo.js'):
            s = open(os.path.join(ROOT, 'geo.js'), encoding='utf8').read()
            r.fulfill(body=_inject(s, expose, watch), content_type='text/javascript')
        elif worker_delay and u.split('?')[0].endswith('/pe-worker.js'):
            r.fulfill(body=THROTTLED_WORKER.replace('__DELAY__', str(worker_delay)), content_type='text/javascript')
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
    set_band(pg, band, 0); pg.select_option('#elType', kind); pg.fill('#elH', height); pg.dispatch_event('#elH', 'change'); pg.wait_for_timeout(1200)


def new_project(pg, name, place, wait=1200, button='#nwSave'):
    """A new project through its box: name, place (locator or coordinates), and the button that creates it
    ('#nwSave': with its file where the page has file dialogs, plain otherwise; '#nwSkip': without a file)."""
    pg.click('#pNew'); pg.fill('#nwName', name); pg.fill('#nwPlace', place); pg.click(button); pg.wait_for_timeout(wait)


def set_band(pg, band, wait=1200, where='elBands'):
    """Chooses the band with its button: where='elBands' in the Terrain tab, 'v3Bands' in the 3D tab."""
    pg.locator('#%s input[value="%s"]' % (where, band)).check(force=True); pg.wait_for_timeout(wait)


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


def column_tile(height_at, lat0, lon0):
    """A terrain for open_app(terrain=...): the ground depends only on the distance east of the meridian lon0,
    height_at(metres east) -> metres, so a profile from (lat0, lon0) towards azimuth 90 follows that shape.
    Returns the function (z, x, y) -> PNG bytes."""
    import math
    cache = {}
    def tile(z, x, y):
        if (z, x) not in cache:
            row = []
            for c in range(256):
                lon = (x + (c + 0.5) / 256) / 2 ** z * 360 - 180
                v = height_at((lon - lon0) * math.pi / 180 * 6371008.8 * math.cos(math.radians(lat0))) + 32768
                row.append((int(v) // 256, int(v) % 256, int((v % 1) * 256)))
            im = Image.new('RGB', (256, 1)); im.putdata(row); b = io.BytesIO(); im.resize((256, 256), Image.NEAREST).save(b, 'PNG'); cache[(z, x)] = b.getvalue()
        return cache[(z, x)]
    return tile


SITE = (-37.3217, -59.09)          # where set_site() leaves the antenna: latitude, longitude


def profile_shape(name):
    """Height (m) against distance (m) of a ground of validation/: 'flat', 'escondida', 'junco', 'lp1h300' (mountains from 4 km on) or 'pr1t30'. For column_tile."""
    import json
    if name == 'flat': return lambda d: 50.0
    if name == 'pr1t30':
        rows = [l.split() for l in open(os.path.join(ROOT, 'validation', 'profiles', 'PR1T-torre1-30.00.PRO')).read().splitlines()[1:] if len(l.split()) == 2]
        pts = [(float(a), float(b)) for a, b in rows]
    else:
        f = {'escondida': 'lp1h-la-escondida-az40-80m-caso.json', 'junco': 'hd8r-el-junco-az24-20m-caso.json', 'lp1h300': 'lp1h-la-escondida-az300-caso.json'}[name]
        pts = [(q[0], q[1]) for q in json.load(open(os.path.join(ROOT, 'validation', 'cases', f)))['profile']['forward']]
    def at(d):
        if d <= pts[0][0]: return pts[0][1]
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            if d <= x1: return z0 + (z1 - z0) * (d - x0) / (x1 - x0)
        return pts[-1][1]
    return at


class Checks:
    """Collects named checks and prints one line for each."""
    def __init__(self): self.failed = 0
    def ok(self, name, cond, detail=''):
        if not cond: self.failed += 1
        print(('ok   ' if cond else 'FAIL ') + name + (' | ' + str(detail) if detail != '' else ''))
    def done(self, errors):
        errs = real_errors(errors); self.ok('no console errors', not errs, errs if errs else '')
        print('all passed' if not self.failed else '%d failed' % self.failed); raise SystemExit(1 if self.failed else 0)
