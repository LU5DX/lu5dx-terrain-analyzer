"""3D lobe up to 90 degrees: every bearing has its 90 elevations over its own terrain, the peak is looked for over all of them,
and the unrolled lobe goes to 35 degrees by default and to 90 with the selector."""
import json
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, column_tile, profile_shape, SITE, Checks


def lobe(pg):
    pg.click('#v3LobeBtn')
    for _ in range(1500):
        pg.wait_for_timeout(100)
        if 'rojo' in pg.inner_text('#v3LobeInfo'): return True
    return False


with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S', 'LOBE', 'LOBE_REV'), terrain=column_tile(profile_shape('flat'), *SITE)); set_site(pg)
    set_antenna(pg, 'y2', '80', '12'); tab(pg, 'v3', 2500)
    T.ok('lobe of a 2-element Yagi on 80 m at 12 m, flat ground', lobe(pg))
    d = pg.evaluate("({ n: LOBE.data.az.length, len: LOBE.data.G.map(g => g.length), fin: LOBE.data.G.every(g => g.every(Number.isFinite)), flat: 'flat' in LOBE.data, rev: LOBE_REV, key: LOBE.key })")
    T.ok('72 bearings with 90 elevations each, all numbers; the revision (6 or later) starts the key of the store', d['n'] == 72 and set(d['len']) == {90} and d['fin'] and not d['flat'] and d['rev'] >= 6 and d['key'].startswith('[%d,' % d['rev']), [d['n'], d['rev']])
    off = pg.evaluate("""(() => { const A = TA_ENGINE.ANTENNAS.y2, an = []; for (let a = 1; a <= 89; a++) an.push(a);
      const f = TA_ENGINE.elevationPattern({ xs: [-50000, 0, 200000], zs: [0, 0, 0], h: 12, fMHz: 3.65, pol: 'h', pattern: A.high, angles: an }).field.map(v => 20 * Math.log10(v) + A.gain), pk = Math.max(...f);
      let w = 0; for (const g of LOBE.data.G) f.forEach((v, i) => { if (v > pk - 20) w = Math.max(w, Math.abs(g[i] - v)); }); return w; })()""")
    T.ok('flat ground: every bearing is the flat-ground pattern from 1 to 89 degrees, within 0.3 dB (floor included)', off < 0.3, round(off, 3))
    s = pg.inner_text('#v3TabSum'); ang = pg.eval_on_selector_all('#v3TabBody tbody tr', "a => a.map(r => r.cells[2].textContent)")
    T.ok('the peak of each bearing is looked for up to 90 degrees: here it is above 35, and no "≥" mark is left', all(float(x.replace('°', '').replace(',', '.')) > 35 for x in ang) and '≥' not in s + ''.join(ang), [s[:80], ang[0]])
    # the drawing: one value at the zenith, the shape in azimuth fading towards it, and the numbers of the table left alone
    m = pg.evaluate("(() => { const M = LOBE.mesh, col = j => M.map(g => g[j]), sp = j => Math.max(...col(j)) - Math.min(...col(j)); return { zen: sp(89), low: sp(9), mid: sp(59), raw: Math.max(...LOBE.data.G.map(g => g[89])) - Math.min(...LOBE.data.G.map(g => g[89])), same: LOBE.data.G.every(g => g.length === 90) }; })()")
    T.ok('3D mesh: every bearing gives the same gain straight up (under 0.05 dB), and the front-to-back of the horizon is still there low down', m['zen'] < 0.05 and m['low'] > 10 and m['low'] > m['mid'] > m['zen'], m)
    pg.locator('#v3Lay input[value=stack]').check(force=True); pg.wait_for_timeout(500)
    T.ok('unrolled lobe: up to 35 degrees by default', pg.input_value('#v3Top') == '35')
    box = pg.evaluate("(() => { const r = document.querySelector('#v3TopRow'), c = document.querySelector('#v3Chart').getBoundingClientRect(), b = r.getBoundingClientRect(); return [b.top - c.top, c.bottom - b.bottom, r.textContent]; })()")
    T.ok('the selector sits inside the chart, between the curve of the peaks and the unrolled lobe, and says what it is for', 100 < box[0] < 140 and box[1] > 100 and 'Vista del lóbulo desenrollado' in box[2], box)
    pg.locator('#v3Chart').scroll_into_view_if_needed(); cb = pg.locator('#v3Chart').bounding_box(); x = cb['x'] + 50 + (cb['width'] - 116) * 0.25
    read = lambda y: (pg.mouse.move(x, cb['y'] + y), pg.wait_for_timeout(150), pg.inner_text('#v3ChartRead'))[2]
    el = lambda txt: float(txt.split(' · a ')[1].split('°')[0].replace(',', '.'))
    r35 = read(140); T.ok('...near its top edge the reading is at about 35 degrees', 33 <= el(r35) <= 35, r35)
    pg.select_option('#v3Top', '90'); pg.wait_for_timeout(300); r90 = read(140)
    T.ok('selector to 90: the same place of the chart is now about 90 degrees, with its gain', 86 <= el(r90) <= 90 and 'dBi' in r90, r90)
    pg.mouse.move(5, 5); pg.click('#v3LobeBtn'); pg.wait_for_timeout(300)
    # statistics with time above 35 degrees on this band: the unrolled lobe opens at 90 on its own
    BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']; out = ['XX00 to NEAR - test', 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, 91): out.append('%4d ' % a + ' '.join('%6.1f' % (50.0 if a in (50, 60) else 0.0) for _ in BANDS))
    tab(pg, 'terrain', 500); pg.set_input_files('#aoaFile', [{'name': 'XX00-NEAR.PRN', 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}]); pg.wait_for_timeout(1500)
    tab(pg, 'v3', 1500); pg.click('#v3LobeBtn'); pg.wait_for_timeout(1500)
    T.ok('...and on its own with statistics above 35 degrees (lobe taken from the store, not calculated again)', pg.input_value('#v3Top') == '90' and 'rojo' in pg.inner_text('#v3LobeInfo'), pg.input_value('#v3Top'))
    # the stored lobe depends on the length of the ground behind the antenna too: another length is another lobe
    done = "() => !!(LOBE.data && LOBE.data.done) && !!LOBE.key"
    def with_back(v):
        pg.click('#v3LobeBtn'); pg.wait_for_timeout(300); tab(pg, 'terrain', 500); pg.select_option('#back', v); pg.wait_for_timeout(1500); tab(pg, 'v3', 1500); pg.click('#v3LobeBtn')
        for _ in range(600):
            pg.wait_for_timeout(200)
            if pg.evaluate(done): break
        return pg.evaluate("() => LOBE.key")
    k0 = pg.evaluate("() => LOBE.key"); k1 = with_back('1000'); k2 = with_back('250')
    T.ok('the key of the stored lobe carries the length of the ground behind: 1 km behind is another lobe, back to 250 m is the first one again', k1 != k0 and k2 == k0 and 1000 in json.loads(k1) and 250 in json.loads(k0), [k0[-40:], k1[-40:]])
    T.done(errors); br.close(); srv.shutdown()
