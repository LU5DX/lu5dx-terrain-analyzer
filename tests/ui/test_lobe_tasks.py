"""The 3D lobe does its heavy work off the page: the full wave and the rays of every bearing run in the workers.

  - while a whole lobe is calculated no frame of the page takes more than 100 ms (long animation frames: script and rendering)
  - the notice names the stage (first pass, refining) and its percentage moves through each one, full wave and rays alike
  - "refining" only shows once the lobe of every 10 degrees is drawn and kept in the browser
Ground: LP1H towards azimuth 300 laid out to the east (mountains from 4 km on)."""
import re
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, column_tile, profile_shape, SITE, Checks

DB = """() => new Promise(ok => { const q = indexedDB.open('ta-lobes'); q.onerror = () => ok([]); q.onsuccess = () => { try { const r = q.result.transaction('lobes').objectStore('lobes').getAll(); r.onsuccess = () => ok(r.result.map(v => v.d.az.length)); r.onerror = () => ok([]); } catch (e) { ok([]); } }; })"""
with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('LOBE',), terrain=column_tile(profile_shape('lp1h300'), *SITE)); set_site(pg); set_antenna(pg, 'y5', '20', '20'); tab(pg, 'v3', 3000)
    pg.evaluate("""() => { window.__F = []; window.__L = []; window.__P = []; window.__S = null;
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__F.push([e.startTime, e.duration]); }).observe({ type: 'long-animation-frame' });
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__L.push([e.startTime, e.duration]); }).observe({ entryTypes: ['longtask'] });
      const el = document.querySelector('#v3LobeInfo'); new MutationObserver(() => window.__P.push([el.textContent, LOBE.data ? LOBE.data.az.length : -1, LOBE.mesh ? LOBE.mesh.length : 0])).observe(el, { childList: true, characterData: true, subtree: true }); window.__t0 = performance.now(); }""")
    pg.click('#v3LobeBtn'); kept = None
    for _ in range(6000):
        pg.wait_for_timeout(100)
        if kept is None and 'afinando' in pg.inner_text('#v3LobeInfo'): kept = pg.evaluate(DB)
        if pg.evaluate("() => !!(LOBE.data && LOBE.data.done) && /rojo/.test(document.querySelector('#v3LobeInfo').textContent)"): break
    pg.wait_for_timeout(400); o = pg.evaluate("() => ({ F: window.__F.filter(e => e[0] >= window.__t0), L: window.__L.filter(e => e[0] >= window.__t0), P: window.__P })")
    F = sorted(e[1] for e in o['F']); L = sorted(e[1] for e in o['L']); P = o['P']
    T.ok('no frame of the page over 100 ms while the lobe is calculated', not F or F[-1] <= 100, 'frames over 50 ms: %d, longest %.0f ms | long tasks as the browser counts them (over 50 ms): %s' % (len(F), F[-1] if F else 0, ', '.join('%.0f ms' % x for x in L) or 'none'))
    T.ok('...and by the count of long tasks, at most one over 100 ms for each pass that is drawn', sum(1 for x in L if x > 100) <= 2, ', '.join('%.0f ms' % x for x in L))
    first = [p for p in P if 'primera pasada' in p[0]]; ref = [p for p in P if 'afinando' in p[0]]; pct = lambda ps: [int(re.search(r'(\d+) %', p[0]).group(1)) for p in ps]
    T.ok('the notice goes through the two stages, first pass and then refining', bool(first) and bool(ref) and P.index(ref[0]) > P.index(first[-1]), [p[0][:30] for p in P[:2]])
    a, b = pct(first), pct(ref)
    T.ok('the percentage moves through each stage, from 0 to 100, never back', a == sorted(a) and b == sorted(b) and a[0] == 0 and a[-1] == 100 and b[0] == 0 and b[-1] == 100 and len(set(a)) >= 40 and len(set(b)) >= 40, 'first pass: %d values; refining: %d values' % (len(set(a)), len(set(b))))
    T.ok('"refining" only with the lobe of every 10 degrees drawn (36 bearings in the mesh) and kept in the browser', all(p[1] >= 36 and p[2] >= 36 for p in ref) and all(p[1] == 0 for p in first) and kept == [36], 'in the store when the notice first said refining: %s' % kept)
    T.done(errors); br.close(); srv.shutdown()
