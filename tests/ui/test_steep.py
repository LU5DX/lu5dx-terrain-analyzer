"""The warning for ground that falls steeply from the foot of the antenna (10 degrees or more on average over the first 100 m):
in the Terrain tab, under the height sweep, in the 3D lobe and in the guided report. Falling ground only."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, wait_text, wait_empty, column_tile, profile_shape, SITE, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']


def prn(code, spec, rows=35):
    out = ['XX00 to %s - invented numbers for the tests' % code, 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, rows + 1): out.append('%4d ' % a + ' '.join('%6.1f' % spec.get(a, 0.0) for _ in BANDS))
    return {'name': 'XX00-%s.PRN' % code, 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


FAR = prn('FAR', {3: 30, 5: 40, 8: 30}); MID = prn('MID', {10: 50, 14: 50})
settle = lambda pg: (pg.wait_for_timeout(400), wait_empty(pg, '#patStatus', 900), pg.wait_for_timeout(300))
WORDS = ['10° o más', 'primeros 100 m', 'entre 1 y 3 dB', 'comparación entre alturas']

with sync_playwright() as pw:
    T = Checks()
    for name, shape, want in (('flat ground', profile_shape('flat'), False), ('gentle real ground (La Escondida)', profile_shape('escondida'), False),
                              ('ground that rises 17 degrees from the foot', lambda d: 50.0 + max(0.0, d) * 0.3, False), ('ground that falls 9 degrees', lambda d: 900.0 - min(max(0.0, d), 3000) * 0.158, False),
                              ('ground that falls 11 degrees', lambda d: 900.0 - min(max(0.0, d), 3000) * 0.194, True)):
        br, pg, errors, srv = open_app(pw, expose=('S', 'footFall'), watch=('profile',), terrain=column_tile(shape, *SITE)); set_site(pg); set_antenna(pg, 'y3', '20', '20'); settle(pg)
        fall = pg.evaluate("footFall(profile)"); T.ok('%s: %s (%.1f degrees down)' % (name, 'warning in the Terrain tab' if want else 'no warning', fall), pg.is_visible('#patSteep') == want, fall); br.close(); srv.shutdown()

    br, pg, errors, srv = open_app(pw, expose=('S', 'LOBE'), terrain=column_tile(profile_shape('pr1t30'), *SITE)); set_site(pg); set_antenna(pg, 'y3', '20', '20'); settle(pg)
    w = pg.inner_text('#patSteep'); T.ok('PR1T: the warning in the Terrain tab says the four things', pg.is_visible('#patSteep') and all(x in w for x in WORDS), w)
    tab(pg, 'dest', 800); pg.set_input_files('#dFileIn', [FAR, MID]); pg.wait_for_timeout(800)
    pg.evaluate("() => { S.dests.forEach(d => { d.az = 90; }); S.sweep.bands = ['20']; S.sweep.h0 = 10; S.sweep.h1 = 30; S.sweep.hs = 5; S.inv = { bands: ['20'], ants: [{ id: 'a1', band: '20', type: 'y3', tw: '', h: 24 }, { id: 'a2', band: '20', type: 'y3', tw: '', h: 12 }], combos: [] }; }"); tab(pg, 'terrain', 300); tab(pg, 'dest', 500)
    pg.click('#dRun'); T.ok('sweep', wait_text(pg, '#dStatus', '2 destinos en'))
    w = pg.inner_text('#dOut p.steepw') if pg.locator('#dOut p.steepw').count() else ''
    T.ok('sweep: the warning under the table, naming the destinations, far ones included', pg.locator('#dOut p.steepw').count() == 1 and all(x in w for x in WORDS) and 'hacia FAR, MID' in w, w)
    tab(pg, 'guide', 800); pg.locator('#gOut button.btn.on').last.click()
    for _ in range(1500):
        pg.wait_for_timeout(100)
        if pg.is_visible('#report'): break
    n = pg.evaluate("[...document.querySelectorAll('#report .rdest')].filter(b => b.querySelector('table') && b.querySelector('svg')).map(b => b.querySelectorAll('p.steepw').length)")
    T.ok('guided report: the warning in the block of each destination', len(n) == 2 and all(x == 1 for x in n) and all(x in pg.inner_text('#report p.steepw >> nth=0') for x in WORDS), n)
    br.close(); srv.shutdown()
    br, pg, errors, srv = open_app(pw, expose=('S', 'LOBE'), terrain=column_tile(profile_shape('pr1t30'), *SITE)); set_site(pg); set_antenna(pg, 'y3', '20', '20'); settle(pg)
    tab(pg, 'v3', 2500); pg.click('#v3LobeBtn')
    for _ in range(1500):
        pg.wait_for_timeout(100)
        if 'rojo' in pg.inner_text('#v3LobeInfo'): break
    st = pg.evaluate("LOBE.data.steep.slice().sort((a, b) => a - b)"); w = pg.inner_text('#v3Steep')
    T.ok('3D lobe: the bearings with a steep foot are kept with the lobe (east side of this tile only) and named as a range', len(st) > 3 and 90 in st and all(0 < a < 180 for a in st) and pg.is_visible('#v3Steep') and ('en los rumbos %d° a %d°' % (st[0], st[-1])) in w and all(x in w for x in WORDS), [st, w[:90]])
    T.ok('antenna under a wavelength: no line about several lobes', not pg.is_visible('#v3Lobes'))
    T.done(errors); br.close(); srv.shutdown()
