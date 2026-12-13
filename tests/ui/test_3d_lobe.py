"""3D tab: lobe, table by bearing, charts, layouts and camera controls."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, wait_text, Checks

with sync_playwright() as pw:
    br, pg, errors, srv = open_app(pw, expose=('V3',)); T = Checks()
    set_site(pg); set_antenna(pg, 'y3', '20', '20'); tab(pg, 'v3', 2500)
    lay = lambda: pg.get_attribute('#v3Split', 'data-lay')
    box = lambda q: pg.locator(q).bounding_box()
    cam = lambda: pg.evaluate("[V3.th, V3.ph, V3.dist, V3.tx, V3.tz, V3.ty || 0].map(x => +x.toFixed(3))")
    T.ok('lobe off: table hidden, stacked, no layout switcher', pg.locator('#v3Tab').is_hidden() and lay() == 'stack' and pg.locator('#v3Lay').is_hidden())

    # camera: ctrl + drag lifts the view and nothing else; plain drag turns; right drag moves over the ground
    b = box('#v3C'); cx, cy = b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
    def drag(dx, dy, key=None, button='left'):
        if key: pg.keyboard.down(key)
        pg.mouse.move(cx, cy); pg.mouse.down(button=button); pg.mouse.move(cx + dx, cy + dy, steps=5); pg.mouse.up(button=button)
        if key: pg.keyboard.up(key)
    c0 = cam(); drag(0, 150, 'Control'); c1 = cam()
    T.ok('ctrl + drag changes only the lift', c1[:5] == c0[:5] and c1[5] > c0[5], c1)
    drag(80, 40); c2 = cam(); T.ok('drag turns, lift kept', c2[0] != c1[0] and c2[5] == c1[5])
    drag(80, 40, button='right'); c3 = cam(); T.ok('right drag moves the centre', (c3[3], c3[4]) != (c2[3], c2[4]) and c3[:3] == c2[:3])
    pg.mouse.dblclick(cx, cy); pg.wait_for_timeout(200); T.ok('double click: back home', cam()[5] == 0)

    # the lobe: first pass every 10 degrees, then every 5
    pg.click('#v3LobeBtn'); seen36 = False
    for _ in range(900):
        pg.wait_for_timeout(100)
        if pg.locator('#v3TabBody tbody tr').count() == 36: seen36 = True
        if 'rojo' in pg.inner_text('#v3LobeInfo'): break
    rows = pg.locator('#v3TabBody tbody tr').count()
    T.ok('table: 36 rows after the first pass, 72 at the end', seen36 and rows == 72, rows)
    T.ok('summary line', 'Mejor rumbo' in pg.inner_text('#v3TabSum'), pg.inner_text('#v3TabSum'))
    T.ok('1500 px wide: side by side by default', lay() == 'side')
    pg.locator('#v3TabBody tbody tr').nth(60).click(); pg.wait_for_timeout(1500)
    r, L = box('#v3TabBody tr.now'), box('#v3TabList')
    T.ok('click on a row aims the antenna and keeps the row in sight', pg.input_value('#az') == '300' and L['y'] <= r['y'] <= L['y'] + L['height'], pg.input_value('#az'))

    # charts: cross hair, reading, click
    pg.locator('#v3Lay input[value=stack]').check(force=True); pg.wait_for_timeout(500)
    T.ok('stacked: chart as wide as the card', abs(box('#v3Chart')['width'] - box('#v3Split')['width']) < 3)
    pg.locator('#v3Chart').scroll_into_view_if_needed(); cb = box('#v3Chart')
    pg.mouse.move(cb['x'] + 50 + (cb['width'] - 116) * 0.25, cb['y'] + 250); pg.wait_for_timeout(200)
    T.ok('cross hair over the unrolled lobe', pg.evaluate("[document.querySelectorAll('.chx:not([hidden])').length, document.querySelectorAll('.chy:not([hidden])').length]") == [1, 1])
    T.ok('reading under the chart', 'Rumbo 90°' in pg.inner_text('#v3ChartRead'), pg.inner_text('#v3ChartRead'))
    pg.mouse.click(cb['x'] + 50 + (cb['width'] - 116) * 0.75, cb['y'] + 250); pg.wait_for_timeout(1200)
    T.ok('click on the chart aims the antenna', pg.input_value('#az') == '270', pg.input_value('#az'))

    # layouts
    for v in ['only3', 'data', 'side', 'stack']:
        pg.locator('#v3Lay input[value=%s]' % v).check(force=True); pg.wait_for_timeout(400)
        T.ok('layout ' + v, lay() == v and pg.locator('#v3C').is_visible() == (v != 'data') and pg.locator('#v3Chart').is_visible() == (v != 'only3'))
    pg.locator('#v3Lay input[value=side]').check(force=True); pg.set_viewport_size({'width': 900, 'height': 950}); pg.wait_for_timeout(500)
    T.ok('900 px wide: side by side falls back to stacked', lay() == 'stack')
    pg.set_viewport_size({'width': 1500, 'height': 950}); pg.wait_for_timeout(500)
    pg.click('#v3LobeBtn'); pg.wait_for_timeout(400); T.ok('lobe off again: table hidden', pg.locator('#v3Tab').is_hidden() and lay() == 'stack')
    br.close(); srv.shutdown(); T.done(errors)
