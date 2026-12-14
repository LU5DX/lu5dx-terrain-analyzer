"""Labels of the 3D view: with many destinations only the one nearest to the azimuth chosen keeps its label and the others show
it under the pointer; with a few they all show."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']


def prn(code):
    out = ['XX00 to %s - invented numbers for the tests' % code, 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, 36): out.append('%4d ' % a + ' '.join('%6.1f' % (50.0 if a in (4, 9) else 0.0) for _ in BANDS))
    return {'name': 'XX00-%s.PRN' % code, 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


labels = lambda pg: pg.eval_on_selector_all('#v3Labels span', 'a => a.map(e => e.textContent)')
with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S', 'V3'), watch=('plan',)); set_site(pg, az='100'); set_antenna(pg, 'y3', '20', '20')
    tab(pg, 'dest', 800); pg.set_input_files('#dFileIn', [prn('D%02d' % k) for k in range(12)]); pg.wait_for_timeout(800)
    pg.evaluate("S.dests.forEach((d, k) => { d.az = 15 + 30 * k; })"); tab(pg, 'v3', 2500)
    L = labels(pg); d = [x for x in L if x.startswith('D')]
    T.ok('12 destinations: only the label of the one nearest to the azimuth chosen (100 degrees: D03 at 105)', d == ['D03 105°'] and 'N' in L and '100°' in L, L)
    h = pg.evaluate("V3.scr.filter(q => q.key === 'd:D07').map(q => [q.o[0] + (q.x - q.o[0]) * 0.5, q.o[1] + (q.y - q.o[1]) * 0.5])[0]"); b = pg.locator('#v3C').bounding_box()
    pg.mouse.move(b['x'] + h[0], b['y'] + h[1]); pg.wait_for_timeout(300); L = labels(pg)
    T.ok('pointer on the line of another one: its label shows, with code and azimuth, and the line is marked', 'D07 225°' in L and pg.evaluate("V3.hov") == 'd:D07' and pg.locator('#v3Labels span.hov').inner_text() == 'D07 225°', L)
    pg.mouse.move(b['x'] + 5, b['y'] + 5); pg.wait_for_timeout(300); L = labels(pg)
    T.ok('pointer away: back to one label', [x for x in L if x.startswith('D')] == ['D03 105°'] and pg.evaluate("V3.hov") is None, L)
    pg.evaluate("S.dests.length = 6"); tab(pg, 'terrain', 500); tab(pg, 'v3', 2000)
    T.ok('6 destinations: every label shows, as before', len([x for x in labels(pg) if x.startswith('D')]) == 6, labels(pg))
    # masts close together: their labels give way to one another, and each shows under the pointer
    pg.evaluate("plan.ants.push({ id: 't1', type: 'tw', name: 'Torre uno', lat: S.lat + 0.00005, lon: S.lon + 0.00005 }, { id: 't2', type: 'tw', name: 'Torre dos', lat: S.lat - 0.00005, lon: S.lon + 0.00008 })"); tab(pg, 'terrain', 500); tab(pg, 'v3', 2000)
    L = labels(pg); m = [x for x in L if x in ('Punto del sitio', 'Torre uno', 'Torre dos')]
    T.ok('three masts within a few metres: one label on screen', len(m) == 1, L)
    q = pg.evaluate("V3.scr.filter(q => q.key === 'm:t2').map(q => [q.x, q.y])[0]"); pg.mouse.move(b['x'] + q[0], b['y'] + q[1]); pg.wait_for_timeout(300)
    T.ok('pointer on the top of a mast: its label', 'Torre dos' in labels(pg) and pg.locator('#v3Labels span.hov').inner_text() in ('Torre dos', 'Torre uno', 'Punto del sitio'), labels(pg))
    T.done(errors); br.close(); srv.shutdown()
