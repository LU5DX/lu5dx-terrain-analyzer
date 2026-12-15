"""One set of antennas per band: the band buttons of the Terrain tab and of the 3D tab keep, for each band, its antennas,
places, heights, shown or not, stack and phase; saved with the project and in its file; projects from before still open."""
import json, os
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, set_band, add_antennas, tab, Checks, HERE

ants = lambda pg: pg.evaluate("[S.ant.band, [S.ant, ...S.more].map(a => [a.type, a.h, a.tw || '', !!a.st, a.ph || 0, !!a.hide]), !!S.oop]")
marked = lambda pg, where='elBands': pg.eval_on_selector_all('#%s label.has input' % where, 'a => a.map(e => e.value)')
chosen = lambda pg, where='elBands': pg.eval_on_selector('#%s input:checked' % where, 'e => e.value')


def exported(pg):
    with pg.expect_download() as d: pg.click('#pExp')
    return json.load(open(d.value.path(), encoding='utf8'))['projects'][0]


with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S', 'LOBE'), watch=('plan', 'pat'))
    set_site(pg); pg.evaluate("plan.ants.push({ id: 't1', type: 'tw', band: '20', name: 'Torre uno', lat: S.lat + 0.0005, lon: S.lon + 0.0005, rot: 0 })"); tab(pg, 'plan', 500); tab(pg, 'terrain', 800)
    T.ok('nine band buttons, the band in view chosen, the select out of sight', pg.locator('#elBands input').count() == 9 and chosen(pg) == '20' and pg.locator('#elBand').is_hidden())

    # 20 m: two Yagis stacked on the tower, 30 degrees apart
    set_antenna(pg, 'y5', '20', '20'); add_antennas(pg, ['40'])
    pg.select_option('#elTw', 't1'); pg.locator('#elMore select').nth(1).select_option('t1'); pg.check('#elSt'); pg.locator('#elMore input[type=checkbox]').nth(1).check(); pg.wait_for_timeout(300)
    pg.fill('#elPh', '30'); pg.dispatch_event('#elPh', 'change'); pg.wait_for_timeout(1500); a20 = ants(pg)
    T.ok('20 m set as wanted', a20 == ['20', [['y5', 20, 't1', True, 30, False], ['y5', 40, 't1', True, 0, False]], False], a20)

    # a band never opened, nothing in the inventory: the antennas in view stay; then it is given its own
    set_band(pg, '80'); a = ants(pg)
    T.ok('first time on 80 m, empty inventory: same antennas, band 80', a[0] == '80' and a[1] == a20[1], a)
    pg.locator('#elMore button').first.click(); pg.wait_for_timeout(300); pg.select_option('#elType', 'sq'); pg.select_option('#elTw', ''); pg.uncheck('#elShow'); pg.wait_for_timeout(1500); a80 = ants(pg)
    T.ok('80 m: one 4 Square at the site, hidden', a80[0] == '80' and len(a80[1]) == 1 and a80[1][0][:3] == ['sq', 20, ''] and a80[1][0][5], a80)
    n80 = pg.evaluate("pat.all.length")

    set_band(pg, '20', 2000); a = ants(pg)
    T.ok('back on 20 m: its two Yagis, tower, stack and phase', a == a20, a)
    T.ok('the pattern is the one of 20 m again', n80 == 1 and pg.evaluate("pat.all.length") == 2 and pg.evaluate("!!pat.stack") and pg.input_value('#elPh') == '30' and pg.is_checked('#elSt'), [n80, pg.evaluate("pat.all.length")])
    set_band(pg, '80', 1500); T.ok('and 80 m has its 4 Square', ants(pg) == a80, ants(pg))
    T.ok('buttons of the bands with a set are marked', marked(pg) == ['80', '20'], marked(pg))

    # a band with antennas in the inventory starts with them (fixed places only)
    pg.evaluate("S.inv = { bands: ['40'], combos: [], ants: [{ id: 'a1', band: '40', type: 'y3', tw: 't1', h: 28 }, { id: 'a2', band: '40', type: 'dip', tw: '', h: null }, { id: 'a3', band: '40', type: 'y2', tw: 'best', h: 30 }, { id: 'a4', band: '15', type: 'y4', tw: '', h: 18 }] }")
    set_band(pg, '40', 1500); a = ants(pg)
    T.ok('first time on 40 m: the antennas of the inventory on 40 m', a == ['40', [['y3', 28, 't1', False, 0, False], ['dip', 20, '', False, 0, False]], False], a)
    T.ok('a line says where they came from', 'inventario' in pg.inner_text('#pMsg'), pg.inner_text('#pMsg'))

    # the 3D tab: band shown, and changed from there
    tab(pg, 'v3', 2500)
    T.ok('3D tab: the band in view is marked', chosen(pg, 'v3Bands') == '40' and marked(pg, 'v3Bands') == ['80', '40', '20'], [chosen(pg, 'v3Bands'), marked(pg, 'v3Bands')])
    set_band(pg, '20', 2500, 'v3Bands'); a = ants(pg)
    T.ok('band changed in the 3D tab: the set of 20 m, and the list of the lobe follows', a == a20 and pg.locator('#v3LobeAnt option').count() == 3 and chosen(pg, 'v3Bands') == '20', [a, pg.locator('#v3LobeAnt option').count()])
    pg.click('#v3LobeBtn'); pg.wait_for_timeout(2500)
    T.ok('the lobe asked for is on 20 m', json.loads(pg.evaluate("LOBE.key"))[4] == '20', pg.evaluate("LOBE.key"))
    pg.click('#v3LobeBtn'); tab(pg, 'terrain', 1500)
    T.ok('Terrain tab agrees', chosen(pg) == '20' and ants(pg) == a20)

    # saved: the file has every set, and a reload brings them back
    e = exported(pg); st = e['site']
    T.ok('file: the band in view where it always was, and the three sets', st['ant']['band'] == '20' and st['ant']['type'] == 'y5' and len(st['more']) == 1 and sorted(st['sets']) == ['20', '40', '80'] and st['sets']['80']['ant']['type'] == 'sq' and st['sets']['40']['more'][0]['type'] == 'dip', sorted(st['sets']))
    pg.reload(); pg.wait_for_timeout(2500)
    T.ok('after a reload: 20 m in view with its set', ants(pg) == a20 and marked(pg) == ['80', '40', '20'], [ants(pg), marked(pg)])
    set_band(pg, '80', 1500); T.ok('after a reload: 80 m still has its 4 Square', ants(pg) == a80, ants(pg))

    # a project from before (v0.89) opens as it was, with its band, and other bands start from its antennas
    pg.set_input_files('#pFile', os.path.join(HERE, 'fixtures_v089', 'project.json')); pg.wait_for_timeout(2500); a = ants(pg)
    old = json.load(open(os.path.join(HERE, 'fixtures_v089', 'project.json'), encoding='utf8'))['projects'][0]['site']
    T.ok('project of v0.89: same band and antennas as in its file', a[0] == old['ant']['band'] and a[1][0][:2] == [old['ant']['type'], old['ant']['h']] and len(a[1]) == 1 + len(old['more']) and marked(pg) == [a[0]], a)
    other = '15' if a[0] != '15' else '10'; set_band(pg, other, 1500); b = ants(pg); set_band(pg, a[0], 1500)
    T.ok('its other bands start from those antennas, and its own band keeps them', b[0] == other and ants(pg) == a, b)

    # "reset to defaults" forgets the sets of the project in view
    pg.click('#btnReset'); pg.wait_for_timeout(1500)
    T.ok('reset: one dipole on 20 m and no other set', ants(pg) == ['20', [['dip', 15, '', False, 0, False]], False] and marked(pg) == ['20'], [ants(pg), marked(pg)])
    T.done(errors); br.close(); srv.shutdown()
