"""A new project starts empty: nothing of the project that was open goes into it, only the place on the map.
The same when the last project is deleted."""
import json
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, new_project, tab, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']


def prn(code):
    out = ['XX00 to %s - invented numbers for the tests' % code, 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, 36): out.append('%4d ' % a + ' '.join('%6.1f' % (50.0 if a in (4, 9) else 0.0) for _ in BANDS))
    return {'name': 'XX00-%s.PRN' % code, 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


now = lambda pg: pg.evaluate("({ lat: S.lat, lon: S.lon, az: S.az, dist: S.dist, ant: [S.ant.type, S.ant.band, S.ant.h, S.ant.tw, S.ant.st], more: S.more.length, dests: S.dests.length, aoa: !!S.aoa,"
                             " rays: (S.rays || []).length, inv: S.inv.ants.length + S.inv.bands.length, sweep: S.sweep.bands.length + Object.keys(S.sweep.ants).length, gnd: S.gnd && S.gnd.k, plan: plan.ants.length + plan.lot.length })")
EMPTY = {'az': 0, 'dist': 5, 'ant': ['dip', '20', 15, '', False], 'more': 0, 'dests': 0, 'aoa': False, 'rays': 0, 'inv': 0, 'sweep': 0, 'plan': 0}
empty = lambda s: all(s[k] == v for k, v in EMPTY.items()) and s['gnd'] in (None, 'avg')


def exported(pg):
    with pg.expect_download() as d: pg.click('#pExp')
    return json.load(open(d.value.path(), encoding='utf8'))['projects'][0]


with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S',), watch=('plan',))
    # a project with a bit of everything
    set_site(pg, az='100'); pg.fill('#dist', '8'); pg.dispatch_event('#dist', 'change'); set_antenna(pg, 'y3', '40', '25'); add_antennas(pg, ['40'])
    pg.evaluate("plan.ants.push({ id: 't1', type: 'tw', band: '20', name: 'Torre uno', lat: S.lat + 0.0005, lon: S.lon + 0.0005, rot: 0 }); S.ant.tw = 't1'; S.ant.st = true;"
                " S.rays = [{ az: 100, a: -5, type: 'y3', h: 25, tw: '', band: '40' }]; S.inv = { bands: ['40'], ants: [{ id: 'a1', band: '40', type: 'y3', tw: 't1', h: 25 }], combos: [] }; S.sweep.bands = ['40']; S.sweep.ants = { 40: 'y3' };"
                " S.gnd = { k: 'rich', eps: 20, sigma: 0.03 }")
    tab(pg, 'dest', 800); pg.set_input_files('#dFileIn', [prn('EU'), prn('JA')]); pg.wait_for_timeout(1000); tab(pg, 'plan', 600); tab(pg, 'terrain', 1500)
    full = now(pg); first = pg.eval_on_selector('#proj', 'e => e.value')
    T.ok('the first project has antennas, destinations, a tower, rays and an inventory', not empty(full) and full['more'] == 1 and full['dests'] == 2 and full['plan'] == 1 and full['rays'] == 1 and full['inv'] == 2, full)

    new_project(pg, 'Nuevo de prueba', '%.6f, %.6f' % (full['lat'], full['lon']), 1500); s = now(pg)
    T.ok('new project: empty', empty(s), s)
    T.ok('new project: same place on the map', s['lat'] == full['lat'] and s['lon'] == full['lon'], [s['lat'], s['lon']])
    T.ok('it is another project, and it is the one chosen', pg.eval_on_selector('#proj', 'e => e.value') != first and pg.locator('#proj option').count() == 2)
    e = exported(pg); st = e['site']
    T.ok('exported at once: nothing of the first project in the file', e['ants'] == [] and e['lot'] == [] and st['more'] == [] and st['dests'] == [] and st['rays'] == [] and st['inv']['ants'] == [] and st['ant']['type'] == 'dip' and st['ant']['tw'] == '' and not st.get('aoa'), {k: st[k] for k in ('ant', 'more', 'rays')})
    T.ok('the file has the place', abs(st['lat'] - full['lat']) < 1e-9 and abs(st['lon'] - full['lon']) < 1e-9)

    pg.select_option('#proj', first); pg.wait_for_timeout(1500)
    T.ok('the first project is as it was', now(pg) == full, now(pg))

    # deleting every project leaves an empty one, not a copy of the last
    for _ in range(2): pg.click('#pDel'); pg.wait_for_timeout(200); pg.click('#pDel'); pg.wait_for_timeout(1200)
    s = now(pg)
    T.ok('last project deleted: one empty project left', pg.locator('#proj option').count() == 1 and empty(s), s)
    T.done(errors); br.close(); srv.shutdown()
