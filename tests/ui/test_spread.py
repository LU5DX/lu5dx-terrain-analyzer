"""The band of the Terrain chart, "variation between neighbouring angles": for each curve, the lowest and the highest of the five
samples (one every 0.25 degrees) that each point is the average of.

  - it holds the curve at every point, and it is those five samples (worked out again here from the phasors the page keeps)
  - one band per curve with one or two antennas in view; with more, none until the pointer is over the chart, and then one
  - the box switches it off, and the line under the chart says what it is in both views
  - the curves themselves do not change with it"""
import math
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, tab, column_tile, profile_shape, SITE, Checks

def ready(pg, n):
    for _ in range(600):
        pg.wait_for_timeout(200)
        if pg.evaluate("(n) => !!pat && !document.querySelector('#patStatus').textContent && pat.all.length === n && !!pat.all[n - 1].span", n): return

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, watch=('pat',), terrain=column_tile(profile_shape('lp1h300'), *SITE)); set_site(pg); set_antenna(pg, 'y5', '20', '20'); ready(pg, 1)
    d = pg.evaluate("() => ({ c: pat.all[0].real90, lo: pat.all[0].span.lo, hi: pat.all[0].span.hi, n: document.querySelectorAll('#pchart path.pband').length, note: document.querySelector('#lgSpread').textContent, hidden: document.querySelector('#lgSpread').hidden, on: document.querySelector('#patSpread').checked })")
    T.ok('one antenna: the box is on, one band, and the line under the chart says what it is', d['on'] and d['n'] == 1 and not d['hidden'] and '0,25' in d['note'] and 'envolvente' in d['note'], d['note'][:80])
    T.ok('the band holds the curve at each of its 360 points', len(d['lo']) == 360 and all(l - 1e-9 <= c <= h + 1e-9 for c, l, h in zip(d['c'], d['lo'], d['hi'])))
    # the five samples again, from the phasors the page keeps
    w = pg.evaluate("""() => { const q = pat.all[0], A = TA_ENGINE.ANTENNAS[q.ant.type], f = [], n = q.lo.length; for (const v of q.lo) f.push(Math.hypot(v[0], v[1]));
      // below the passage from one method to the other the samples of the curve are those of the full wave as they are
      let worst = 0, k = 0; for (let i = 0; i < 135; i++) { const five = f.slice(i, i + 5).map(x => 20 * Math.log10(Math.max(x, 1e-5)) + A.gain); worst = Math.max(worst, Math.abs(Math.min(...five) - q.span.lo[i]), Math.abs(Math.max(...five) - q.span.hi[i])); k++; } return { worst, k, n }; }""")
    T.ok('up to 34 degrees it is the lowest and the highest of the five samples of the full wave behind each point', w['worst'] < 1e-6, 'largest difference %.2e dB over %d points' % (w['worst'], w['k']))
    wid = [h - l for l, h in zip(d['lo'], d['hi'])]; T.ok('it has a width (mountains from 4 km on): somewhere more than 1 dB', max(wid) > 1, 'widest %.1f dB at %.2f degrees; median %.2f dB' % (max(wid), 0.25 * (wid.index(max(wid)) + 1), sorted(wid)[180]))
    before = d['c']
    pg.select_option('#patTop', '90'); pg.wait_for_timeout(600)
    T.ok('in the view up to 90 degrees too', pg.evaluate("() => document.querySelectorAll('#pchart path.pband').length") == 1 and not pg.evaluate("() => document.querySelector('#lgSpread').hidden"))
    pg.uncheck('#patSpread'); pg.wait_for_timeout(500)
    off = pg.evaluate("() => ({ n: document.querySelectorAll('#pchart path.pband').length, hidden: document.querySelector('#lgSpread').hidden, c: pat.all[0].real90, lines: document.querySelectorAll('#pchart path').length })")
    T.ok('the box switches it off: no band, no line, the same curve', off['n'] == 0 and off['hidden'] and off['c'] == before and off['lines'] >= 2)
    pg.check('#patSpread'); pg.wait_for_timeout(500); pg.select_option('#patTop', '35'); pg.wait_for_timeout(500)
    # two antennas: two bands; three: none until the pointer is over the chart, then that of the nearest curve
    add_antennas(pg, ['12']); ready(pg, 2)
    T.ok('two antennas in view: a band for each', pg.evaluate("() => document.querySelectorAll('#pchart path.pband').length") == 2)
    add_antennas(pg, ['12', '30']); ready(pg, 3)
    three = pg.evaluate("() => ({ n: document.querySelectorAll('#pchart path.pband').length, d: document.querySelector('#pbandH') ? document.querySelector('#pbandH').getAttribute('d') : null, note: document.querySelector('#lgSpread').textContent })")
    T.ok('three antennas: nothing drawn until the pointer comes, and the line says so', three['n'] == 1 and three['d'] == '' and 'puntero' in three['note'], three['note'][-70:])
    pg.locator('#pchart').scroll_into_view_if_needed(); pg.wait_for_timeout(300); box = pg.locator('#pchart').bounding_box(); fills = set()
    for fy in (0.12, 0.3, 0.5, 0.7):
        pg.mouse.move(box['x'] + box['width'] * 0.45, box['y'] + box['height'] * fy); pg.wait_for_timeout(150); fills.add(pg.evaluate("() => document.querySelector('#pbandH').getAttribute('fill')"))
    got = pg.evaluate("() => document.querySelector('#pbandH').getAttribute('d').length")
    T.ok('with the pointer over the chart: one band, that of the nearest curve (it changes as the pointer goes down the chart)', got > 100 and 'none' not in fills and len(fills) >= 2, sorted(fills))
    pg.mouse.move(box['x'] - 40, box['y'] - 40); pg.wait_for_timeout(200)
    T.ok('and it goes when the pointer leaves', pg.evaluate("() => document.querySelector('#pbandH').getAttribute('d')") == '')
    T.done(errors); br.close(); srv.shutdown()
