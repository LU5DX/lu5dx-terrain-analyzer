"""The floor towards the zenith in the patterns of the Yagis and the 4 Square (rays above 35.5 degrees), the note about what a
"N-element Yagi" is, and the line that warns about horizontal antennas under half a wavelength.
"""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, tab, wait_text, wait_empty, column_tile, profile_shape, SITE, Checks
BANDS = ["80m", "40m", "30m", "20m", "17m", "15m", "12m", "10m"]


def prn(origin, code, spec, rows=90):
    out = ["%s to %s - invented numbers for the tests" % (origin, code), "Elev " + " ".join("%6s" % b for b in BANDS)]
    for a in range(1, rows + 1): out.append("%4d " % a + " ".join("%6.1f" % spec.get(a, 0.0) for _ in BANDS))
    return {"name": "%s-%s.PRN" % (origin, code), "mimeType": "text/plain", "buffer": ("\r\n".join(out) + "\r\n").encode()}


settle = lambda pg: (pg.wait_for_timeout(400), wait_empty(pg, '#patStatus', 900), pg.wait_for_timeout(300))
NEAR = prn('XX00', 'NEAR', {50: 30, 60: 40, 70: 30})
FAR = prn('XX00', 'FAR', {3: 30, 5: 40, 8: 30})
at = "(a => pat.all[0].real90[a * 4 - 1])"

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S', 'GEO'), watch=('pat',), terrain=column_tile(profile_shape('flat'), *SITE)); set_site(pg)
    set_antenna(pg, 'y2', '80', '23'); settle(pg)
    v = pg.evaluate("(() => { const q = pat.all[0], pk = Math.max(...q.real90); return [q.real90[89 * 4 - 1] - pk, q.flat90[89 * 4 - 1] - Math.max(...q.flat90)]; })()")
    T.ok('2-element Yagi on 80 m at 23 m: at 89 degrees it is a few dB under its peak, not in a null', -8 < v[0] < -1 and -8 < v[1] < -1, v)
    d = pg.evaluate("(() => { const A = TA_ENGINE.ANTENNAS.y2, o = { xs: [-50000, 0, 200000], zs: [0, 0, 0], h: 23, fMHz: 3.65, pol: 'h', angles: [88.5, 88.75, 89, 89.25, 89.5] }, p = q => { const f = TA_ENGINE.elevationPattern({ ...o, pattern: q }).field; return 10 * Math.log10(f.reduce((s, v) => s + v * v, 0) / 5) + A.gain; }; return [pat.all[0].flat90[89 * 4 - 1] - p(A.high), p(A.high) - p(A.pattern)]; })()")
    T.ok('...it is the pattern with the floor: without it the same point would be more than 10 dB lower', abs(d[0]) < 0.05 and d[1] > 10, d)
    set_antenna(pg, 'dip', '80', '23'); settle(pg); n0 = pg.inner_text('#patNote')
    set_antenna(pg, 'y2', '80', '23'); settle(pg); n1 = pg.inner_text('#patNote')
    T.ok('the note under the pattern says what a "Yagi" is, only with a Yagi', 'antena genérica de tamaño completo' in n1 and 'depende del diseño' in n1 and 'genérica' not in n0, n1[:160])
    add_antennas(pg, ['35']); settle(pg)
    pg.click('#cmpHq'); pg.wait_for_timeout(300); box = pg.inner_text('#helpB'); pg.click('#helpX')
    T.ok('two antennas under half a wavelength (80 m, 23 and 35 m): the "?" of the table is lit and its box says it', 'warn' in pg.get_attribute('#cmpHq', 'class') and '1,7 dB con dipolos' in box, box)
    set_antenna(pg, 'y2', '20', '23'); settle(pg)
    T.ok('the same heights on 20 m, more than half a wavelength: not lit', not pg.is_visible('#cmpHq') or 'warn' not in (pg.get_attribute('#cmpHq', 'class') or ''))
    # sweep: the line shows when a recommended height is under half a wavelength
    tab(pg, 'dest', 800); pg.set_input_files('#dFileIn', [NEAR, FAR]); pg.wait_for_timeout(800)
    pg.evaluate("() => { S.sweep.bands = ['80']; S.sweep.h0 = 10; S.sweep.h1 = 40; S.sweep.hs = 5; }"); tab(pg, 'terrain', 300); tab(pg, 'dest', 500)
    pg.click('#dRun'); T.ok('sweep on 80 m, 10 to 40 m', wait_text(pg, '#dStatus', '2 destinos en'))
    T.ok('...every height is under half a wavelength: the line under the table of the band', pg.locator('#dOut p.lowh').count() == 1 and 'media onda' in pg.inner_text('#dOut p.lowh'))
    pg.evaluate("() => { S.sweep.bands = ['10']; S.sweep.h0 = 10; S.sweep.h1 = 30; S.sweep.hs = 5; }"); tab(pg, 'terrain', 300); tab(pg, 'dest', 500)
    pg.click('#dRun'); wait_text(pg, '#dStatus', '2 destinos en'); pg.wait_for_timeout(300)
    T.ok('...on 10 m, 10 m and up is over half a wavelength: no line', pg.locator('#dOut p.lowh').count() == 0)
    T.done(errors); br.close(); srv.shutdown()
