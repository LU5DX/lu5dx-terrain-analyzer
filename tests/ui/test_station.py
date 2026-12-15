"""The Station tab: first tab, with the antennas of the station (band, type, place, height). The Terrain tab is the test
bench: its sets are copies, brought from the Station or taken to it with a button; a band whose set differs is marked.
The guided report shows a summary and sends to the Station; Destinations starts each band from the Station."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, set_band, add_antennas, tab, Checks

ants = lambda pg: pg.evaluate("[S.ant.band, [S.ant, ...S.more].map(a => [a.type, a.h, a.tw || ''])]")
inv = lambda pg: pg.evaluate("S.inv.ants.map(a => [a.band, a.type, a.tw, a.h])")
dif = lambda pg: pg.eval_on_selector_all('#elBands label.dif input', 'a => a.map(e => e.value)')
state = lambda pg: pg.inner_text('#setState')
rows = lambda pg: pg.locator('#stInv table tbody tr').count()

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S',), watch=('plan',))
    names = pg.eval_on_selector_all('input[name=tab]', 'a => a.map(e => e.value)')
    T.ok('tabs: Station first, then Terrain, Destinations, 3D, Guided report; Terrain is the one open', names == ['plan', 'terrain', 'dest', 'v3', 'guide'] and pg.locator('#tabTerrain').is_visible() and pg.inner_text('label:has(input[value=plan])').strip() == 'Estación', names)
    set_site(pg); set_antenna(pg, 'y3', '20', '20')
    T.ok('empty Station: no line about it in Terrain, nothing to bring, no mark', state(pg) == '' and pg.is_disabled('#setBring') and dif(pg) == [])

    # the Station tab: a tower and a 4 Square put on the map, antennas added in the table
    tab(pg, 'plan', 1200)
    pg.select_option('#antType', 'tw'); pg.click('#bAdd'); pg.wait_for_timeout(400)
    T.ok('a tower on the map is a place, not an antenna of the Station', rows(pg) == 0 and pg.evaluate("plan.ants.length") == 1, inv(pg))
    pg.select_option('#antType', 'sq'); pg.select_option('#antBand', '80'); pg.click('#bAdd'); pg.wait_for_timeout(400); tw, sq = pg.evaluate("plan.ants.map(a => a.id)")
    T.ok('a 4 Square on the map is added to the antennas of the Station, at its place', inv(pg) == [['80', 'sq', sq, 3]] and rows(pg) == 1, inv(pg))
    pg.locator('#stInv button', has_text='Agregar antena').click(); pg.wait_for_timeout(300)
    r = pg.locator('#stInv table tbody tr').nth(1); r.locator('select').nth(0).select_option('20'); pg.wait_for_timeout(200)
    r = pg.locator('#stInv table tbody tr').nth(1); r.locator('select').nth(1).select_option('y5'); pg.wait_for_timeout(200)
    r = pg.locator('#stInv table tbody tr').nth(1); r.locator('select').nth(2).select_option(tw); pg.wait_for_timeout(200)
    r = pg.locator('#stInv table tbody tr').nth(1); h = r.locator('input[type=number]'); h.fill('30'); h.dispatch_event('change'); pg.wait_for_timeout(300)
    T.ok('an antenna added and edited in the table of the Station', inv(pg) == [['80', 'sq', sq, 3], ['20', 'y5', tw, 30]], inv(pg))

    # Terrain: 20 m has its own set (a 3-element Yagi at 20 m), which is not what the Station says
    tab(pg, 'terrain', 1500)
    T.ok('Terrain is told that 20 m differs from the Station, and the band is marked', 'Distinto' in state(pg) and dif(pg) == ['20'] and pg.is_enabled('#setBring'), [state(pg), dif(pg)])
    pg.click('#setBring'); pg.wait_for_timeout(1500); a = ants(pg)
    T.ok('"Bring from the Station": the antenna of the Station on 20 m, on its tower', a == ['20', [['y5', 30, tw]]] and 'Igual' in state(pg) and dif(pg) == [], [a, state(pg)])
    before = inv(pg); pg.fill('#elH', '45'); pg.dispatch_event('#elH', 'change'); add_antennas(pg, ['60']); pg.wait_for_timeout(800)
    T.ok('trying heights in Terrain does not touch the Station; the band is marked again', inv(pg) == before and dif(pg) == ['20'] and 'Distinto' in state(pg), [inv(pg), dif(pg)])
    pg.click('#setTake'); pg.wait_for_timeout(300)
    T.ok('"Take to the Station" asks before replacing', inv(pg) == before and 'Reemplazar' in pg.inner_text('#setTake'), pg.inner_text('#setTake'))
    pg.click('#setTake'); pg.wait_for_timeout(800); now = inv(pg)
    T.ok('pressed again: the Station has the two antennas of Terrain on 20 m, and keeps 80 m', sorted(now) == sorted([['80', 'sq', sq, 3], ['20', 'y5', tw, 45], ['20', 'y5', tw, 60]]) and 'Igual' in state(pg) and dif(pg) == [], now)

    # a band never opened starts from the Station; a band with nothing there says so
    set_band(pg, '80', 1500); a = ants(pg)
    T.ok('80 m opened for the first time: the 4 Square of the Station at its place', a == ['80', [['sq', 3, sq]]] and 'Igual' in state(pg), [a, state(pg)])
    set_band(pg, '15', 1200)
    T.ok('15 m: the Station has nothing there, and nothing to bring', '15 m' in state(pg) and pg.is_disabled('#setBring'), state(pg))

    # guided report: a summary and the way to the Station
    tab(pg, 'guide', 1000); g = pg.inner_text('#gOut')
    T.ok('guided report: how many antennas on each band, no table', '3 antenas en la Estación' in g and '80 m: 1' in g and '20 m: 2' in g and pg.locator('#gOut table.gtab').count() == 0, g[:300])
    pg.locator('#gOut button', has_text='Ir a Estación').nth(1).click(); pg.wait_for_timeout(800)
    T.ok('its button opens the Station tab, with the three antennas in the table', pg.locator('#tabPlan').is_visible() and rows(pg) == 3, rows(pg))

    # Destinations: a band with nothing chosen starts with the antenna and the place of the Station
    tab(pg, 'dest', 800); d = pg.evaluate("[S.sweep.ants['20'], S.sweep.ants['80']]")
    T.ok('Destinations: 20 m starts with the 5-element Yagi of the Station', d[0] == 'y5', d)

    # a project of before the Station opens with its inventory, and a reload keeps everything
    pg.reload(); pg.wait_for_timeout(2500)
    T.ok('after a reload: the Station as it was', sorted(inv(pg)) == sorted(now), inv(pg))
    # room for a large station: 60 antennas are kept (the cap was 16)
    pg.evaluate("for (let k = 0; k < 57; k++) S.inv.ants.push({ id: 'x' + k, band: ['160', '80', '40', '20', '15', '10'][k % 6], type: 'y3', tw: '', h: 10 + k })"); tab(pg, 'plan', 600)
    pg.locator('#stInv table tbody tr').nth(0).locator('input[type=number]').dispatch_event('change'); pg.wait_for_timeout(500); pg.reload(); pg.wait_for_timeout(2500)
    T.ok('60 antennas in the Station are kept', len(inv(pg)) == 60, len(inv(pg)))
    T.done(errors); br.close(); srv.shutdown()
