"""Destinations and the Station. A band can start from an antenna of the Station (its type and place; the result is compared
with what is installed) or from any other antenna, as before. A recommendation reaches the Station only through a button that
asks whether an antenna already there is changed, and which, or a new one is added, and shows the whole change first."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, wait_text, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']


def prn(code, spec):
    out = ['XX00 to %s - invented numbers for the tests' % code, 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, 36): out.append('%4d ' % a + ' '.join('%6.1f' % spec.get(a, 0.0) for _ in BANDS))
    return {'name': 'XX00-%s.PRN' % code, 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


inv = lambda pg: pg.evaluate("S.inv.ants.map(a => [a.id, a.band, a.type, a.tw, a.h])")
ANT, PLACE = '#dBands select[aria-label="Antena 20 m"]', '#dBands select[aria-label$=" 20 m"] >> nth=1'
box = lambda pg: pg.inner_text('.stbox[data-band="20"]')


def run(pg):
    pg.click('#dRun'); ok = wait_text(pg, '#dStatus', '2 destinos en'); pg.wait_for_timeout(400); return ok


with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S',), watch=('plan',))
    set_site(pg); set_antenna(pg, 'dip', '20', '15')
    pg.evaluate("plan.ants.push({ id: 't1', type: 'tw', band: '20', name: 'Torre uno', lat: S.lat + 0.0004, lon: S.lon + 0.0004, rot: 0 }, { id: 't2', type: 'tw', band: '20', name: 'Torre dos', lat: S.lat - 0.0008, lon: S.lon + 0.0020, rot: 0 });"
                " S.inv = { bands: ['20'], combos: [], ants: [{ id: 'a1', band: '20', type: 'y3', tw: 't1', h: 10 }] }")
    tab(pg, 'plan', 800); tab(pg, 'dest', 800)
    pg.set_input_files('#dFileIn', [prn('EU', {3: 30, 5: 40, 8: 30}), prn('JA', {2: 50, 6: 50})]); pg.wait_for_timeout(800)
    for q, v in (('#dH0', '10'), ('#dH1', '30'), ('#dHs', '5')): pg.fill(q, v); pg.dispatch_event(q, 'change'); pg.wait_for_timeout(150)

    groups = pg.eval_on_selector_all(ANT + ' optgroup', 'a => a.map(g => [g.label, g.children.length])'); first = pg.eval_on_selector(ANT + ' optgroup option', 'o => [o.value, o.textContent]')
    T.ok('the antenna list of 20 m: those of the Station first, then any other', [g[0] for g in groups] == ['De la Estación', 'Otra antena'] and groups[0][1] == 1 and first[0] == 'inv:a1' and 'Torre uno' in first[1] and '10,0 m' in first[1], [groups, first])
    T.ok('a band without antennas in the Station has the plain list', pg.locator('#dBands select[aria-label="Antena 40 m"] optgroup').count() == 0)
    T.ok('nothing chosen yet: the band starts with the type and the place of the Station', pg.input_value(ANT) == 'y3' and pg.input_value(PLACE) == 't1', [pg.input_value(ANT), pg.input_value(PLACE)])

    # starting from the antenna of the Station
    pg.select_option(ANT, 'inv:a1'); pg.wait_for_timeout(400)
    T.ok('antenna of the Station chosen as the starting point', pg.evaluate("S.sweep.ref['20']") == 'a1' and pg.input_value(ANT) == 'inv:a1' and pg.input_value(PLACE) == 't1')
    T.ok('sweep', run(pg)); b = box(pg); th = pg.eval_on_selector_all('#dOut table thead th', 'a => a.map(e => e.textContent.trim())')
    T.ok('the column of the current height is what is installed', 'Instalada (10,0 m)' in th, th)
    T.ok('the band says where it started, what it recommends and what is gained', 'Punto de partida, de la Estación: Yagi 3 elementos · Torre uno · 10,0 m' in b and 'Recomendación' in b and 'Torre uno' in b and 'dB de media' in b and 'Llevar a la Estación' in b, b)
    before = inv(pg)
    pg.locator('.stbox[data-band="20"] button', has_text='Llevar a la Estación').click(); pg.wait_for_timeout(400); b = box(pg)
    radios = pg.eval_on_selector_all('.stbox[data-band="20"] input[type=radio]', 'a => a.map(x => [x.value, x.checked])')
    T.ok('the button asks: change that antenna (already chosen, whole change shown) or add a new one', radios == [['a1', True], ['new', False]] and '→' in b and 'Agregar una antena nueva' in b and inv(pg) == before, [radios, b])
    pg.locator('.stbox[data-band="20"] button', has_text='Cancelar').click(); pg.wait_for_timeout(300)
    T.ok('cancel: the Station is as it was, the question is closed', inv(pg) == before and pg.locator('.stbox[data-band="20"] input[type=radio]').count() == 0)
    pg.locator('.stbox[data-band="20"] button', has_text='Llevar a la Estación').click(); pg.wait_for_timeout(300)
    pg.locator('.stbox[data-band="20"] button', has_text='Aplicar').click(); pg.wait_for_timeout(600); now = inv(pg)
    T.ok('apply: the same antenna, at the recommended height', len(now) == 1 and now[0][:4] == ['a1', '20', 'y3', 't1'] and now[0][4] > 10, now)
    T.ok('and the band says the Station already has it', 'ya tiene esta antena' in box(pg) and pg.locator('.stbox[data-band="20"] button').count() == 0, box(pg))

    # a free exploration: another antenna, no starting point
    pg.select_option(ANT, 'y5'); pg.wait_for_timeout(400)
    T.ok('another antenna chosen: no starting point', pg.evaluate("S.sweep.ref['20'] === undefined") and pg.input_value(ANT) == 'y5')
    run(pg); b = box(pg)
    T.ok('free exploration: a recommendation, with nothing to compare against', 'Punto de partida' not in b and 'Recomendación' in b and 'dB de media' not in b, b)
    pg.locator('.stbox[data-band="20"] button', has_text='Llevar a la Estación').click(); pg.wait_for_timeout(300)
    radios = pg.eval_on_selector_all('.stbox[data-band="20"] input[type=radio]', 'a => a.map(x => [x.value, x.checked])')
    ap = pg.locator('.stbox[data-band="20"] button', has_text='Aplicar')
    T.ok('the question does not guess: nothing chosen, "Apply" is off and not lit', radios == [['a1', False], ['new', False]] and ap.is_disabled() and 'on' not in ap.get_attribute('class').split(), [radios, ap.get_attribute('class')])
    pg.check('.stbox[data-band="20"] input[value=new]'); pg.wait_for_timeout(150)
    T.ok('an option chosen: "Apply" lights up', ap.is_enabled() and 'on' in ap.get_attribute('class').split())
    ap.click(); pg.wait_for_timeout(600); now2 = inv(pg)
    T.ok('added as a new antenna: the first one untouched', len(now2) == 2 and now2[0] == now[0] and now2[1][1:4] == ['20', 'y5', 't1'], now2)

    # the best place: asked from an antenna of the Station that is low on the other tower; the whole change is shown and applied
    pg.evaluate("S.inv.ants[0].h = 10; S.inv.ants[0].tw = 't2'"); pg.select_option(ANT, 'y3'); pg.wait_for_timeout(300); pg.select_option(ANT, 'inv:a1'); pg.wait_for_timeout(300)
    T.ok('the place of the band is the one of the antenna chosen', pg.input_value(PLACE) == 't2')
    pg.select_option(PLACE, 'best'); pg.wait_for_timeout(300); run(pg); b = box(pg)
    T.ok('best place from an antenna of the Station: towers ranked, a recommendation and the gain against what is installed', 'Punto de partida' in b and 'Torre dos · 10,0 m' in b and 'Recomendación' in b and 'dB de media' in b and pg.locator('#dOut h3.sub').count() >= 1, b)
    pg.locator('.stbox[data-band="20"] button', has_text='Llevar a la Estación').click(); pg.wait_for_timeout(300); q = box(pg)
    T.ok('the question shows the whole change, tower and height', 'Torre dos · 10,0 m → Yagi 3 elementos · Torre' in q and pg.is_checked('.stbox[data-band="20"] input[value=a1]'), q)
    pg.locator('.stbox[data-band="20"] button', has_text='Aplicar').click(); pg.wait_for_timeout(600)
    a1 = [a for a in inv(pg) if a[0] == 'a1'][0]
    T.ok('applied: the antenna of the Station has the tower and the height recommended', a1[3] in ('t1', 't2') and a1[4] > 10 and 'ya tiene' in box(pg) and len(inv(pg)) == 2, [a1, box(pg)])

    pg.reload(); pg.wait_for_timeout(2500); tab(pg, 'dest', 800)
    T.ok('after a reload: the starting point and the Station are kept', pg.evaluate("S.sweep.ref['20']") == 'a1' and pg.input_value(ANT) == 'inv:a1' and [a for a in inv(pg) if a[0] == 'a1'][0] == a1)
    T.done(errors); br.close(); srv.shutdown()
