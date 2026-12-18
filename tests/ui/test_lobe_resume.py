"""A lobe left half way is taken up again, and the lobe of another antenna does not stay on screen.

  - while the lobe is being refined the first pass (every 10 degrees) is already kept in the browser
  - changing the height of the antenna takes the lobe away from the 3D view, the table and the chart, and the notice says a
    first pass is under way
  - back to the first height: its lobe of every 10 degrees is there at once, and the refining goes on from it to the 72
    bearings without a first pass again
  - a lobe that cannot be kept, or a store that cannot be read, leaves a line under the 3D view"""
import time
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, column_tile, profile_shape, SITE, Checks

DB = """() => new Promise(ok => { const q = indexedDB.open('ta-lobes'); q.onerror = () => ok([]); q.onsuccess = () => { try { const r = q.result.transaction('lobes').objectStore('lobes').getAll(); r.onsuccess = () => ok(r.result.map(v => [JSON.parse(v.k)[3][0][1], v.d.az.length])); r.onerror = () => ok([]); } catch (e) { ok([]); } }; })"""
STATE = "() => ({ n: LOBE.data ? LOBE.data.az.length : -1, mesh: LOBE.mesh ? LOBE.mesh.length : 0, bufs: !!LOBE.bufs, info: document.querySelector('#v3LobeInfo').textContent, tab: !document.querySelector('#v3Tab').hidden, h: LOBE.key ? JSON.parse(LOBE.key)[3][0][1] : null })"
def until(pg, cond, secs=300):
    t = time.time()
    while time.time() - t < secs:
        if pg.evaluate(cond): return time.time() - t
        pg.wait_for_timeout(50)
    return None
def height(pg, h, wait): tab(pg, 'terrain', 300); set_antenna(pg, 'y5', '20', h); tab(pg, 'v3', wait)

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('LOBE',), terrain=column_tile(profile_shape('lp1h300'), *SITE), worker_delay=200); set_site(pg); set_antenna(pg, 'y5', '20', '20'); tab(pg, 'v3', 3000)
    pg.evaluate("() => { window.__P = []; const el = document.querySelector('#v3LobeInfo'); new MutationObserver(() => window.__P.push([el.textContent, LOBE.key ? JSON.parse(LOBE.key)[3][0][1] : 0])).observe(el, { childList: true, characterData: true, subtree: true }); }")
    pg.click('#v3LobeBtn'); until(pg, "() => /afinando/.test(document.querySelector('#v3LobeInfo').textContent)"); pg.wait_for_timeout(700)
    s = pg.evaluate(STATE); db = pg.evaluate(DB)
    T.ok('refining: the lobe of every 10 degrees is on screen and already kept in the browser', s['n'] == 36 and s['mesh'] == 36 and s['bufs'] and s['tab'] and db == [[20, 36]], '%s | store %s' % (s['info'][:34], db))
    # another height: the lobe of 20 m must not stay as if it were that of 25 m
    height(pg, '25', 700); s = pg.evaluate(STATE)
    T.ok('another height: nothing of the old lobe in the 3D view, table and chart away, and the notice says first pass', s['h'] == 25 and s['n'] == 0 and s['mesh'] == 0 and not s['bufs'] and not s['tab'] and 'primera pasada' in s['info'], s)
    # back: at once, from the store of this session, and it goes on refining
    pg.evaluate("() => { window.__P.length = 0; }"); t0 = time.time(); height(pg, '20', 0); dt = until(pg, "() => !!LOBE.data && LOBE.data.az.length >= 36 && !!LOBE.bufs && JSON.parse(LOBE.key)[3][0][1] === 20", 60); s = pg.evaluate(STATE)
    T.ok('back to the first height: its lobe of every 10 degrees is on screen at once (under a second)', dt is not None and dt < 1 and s['mesh'] == 36 and s['tab'] and 'afinando' in s['info'], 'after %s s: %s' % ('%.2f' % dt if dt is not None else '-', s['info'][:34]))
    until(pg, "() => !!LOBE.data && LOBE.data.done && /rojo/.test(document.querySelector('#v3LobeInfo').textContent)"); P = pg.evaluate("() => window.__P"); s = pg.evaluate(STATE); db = pg.evaluate(DB)
    T.ok('...and it goes on from there to the 72 bearings, with no first pass again', s['n'] == 72 and not any('primera pasada' in p[0] and p[1] == 20 for p in P) and sum(1 for p in P if 'afinando' in p[0] and p[1] == 20) > 20 and [20, 72] in db, 'notices of the lobe at 20 m: %d refining, %d first pass | store %s' % (sum(1 for p in P if 'afinando' in p[0] and p[1] == 20), sum(1 for p in P if 'primera pasada' in p[0] and p[1] == 20), db))
    # a lobe that cannot be kept: said under the 3D view
    T.ok('no line about the store so far', pg.evaluate("() => document.querySelector('#v3Store').hidden"))
    pg.evaluate("() => { window.__put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('no room', 'QuotaExceededError'); }; }")
    height(pg, '30', 500); until(pg, "() => !document.querySelector('#v3Store').hidden", 240); w = pg.evaluate("() => ({ hidden: document.querySelector('#v3Store').hidden, text: document.querySelector('#v3Store').textContent, n: LOBE.data ? LOBE.data.az.length : -1 })")
    T.ok('a lobe that cannot be kept leaves a line under the 3D view, and the lobe is still shown', not w['hidden'] and 'No se pudo guardar' in w['text'] and 'QuotaExceededError' in w['text'] and w['n'] >= 36, w['text'][:90])
    pg.evaluate("() => { IDBObjectStore.prototype.put = window.__put; window.__get = IDBObjectStore.prototype.get; IDBObjectStore.prototype.get = function () { throw new DOMException('broken', 'UnknownError'); }; }")
    height(pg, '35', 1500); w = pg.evaluate("() => ({ hidden: document.querySelector('#v3Store').hidden, text: document.querySelector('#v3Store').textContent, info: document.querySelector('#v3LobeInfo').textContent })")
    T.ok('a store that cannot be read: said too, and the lobe is calculated', not w['hidden'] and 'No se pudieron leer' in w['text'] and 'primera pasada' in w['info'], w['text'][:90])
    pg.evaluate("() => { IDBObjectStore.prototype.get = window.__get; }")
    T.done([e for e in errors if 'ta-lobes' not in e]); br.close(); srv.shutdown()
