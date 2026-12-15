"""Maps and the site point. A map whose view is set while its tab is hidden (another project chosen from the 3D tab) must
show the site when its tab opens, not the whole world. The site point can be locked: no click, drag, typed coordinate or
search moves it; the lock is saved with the project."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, new_project, tab, Checks

scale = lambda pg, m: pg.inner_text('#%s .leaflet-control-scale-line' % m).strip()
metres = lambda txt: float(txt.split()[0]) * (1000 if txt.endswith('km') else 1)
site = lambda pg: pg.evaluate("[S.lat, S.lon]")

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S',), watch=('map',))
    set_site(pg, '-59.0900'); set_antenna(pg, 'y3', '20', '20'); tab(pg, 'plan', 1200); tab(pg, 'terrain', 800)
    new_project(pg, 'Segundo', '-37.3217, -59.1000'); set_site(pg, '-59.1000'); tab(pg, 'plan', 800); tab(pg, 'terrain', 800)
    ids = pg.eval_on_selector_all('#proj option', 'a => a.map(o => o.value)')
    T.ok('with its tab in view each map is close in on the site', metres(scale(pg, 'map')) <= 5000 and metres(scale(pg, 'pmap')) <= 100, [scale(pg, 'map'), scale(pg, 'pmap')])

    # the other project chosen from the 3D tab, where both maps are hidden
    tab(pg, 'v3', 2000); pg.select_option('#proj', ids[0]); pg.wait_for_timeout(2000)
    tab(pg, 'terrain', 1200); c = pg.evaluate("[map.getCenter().lat, map.getCenter().lng, map.getZoom()]")
    T.ok('Terrain map after that: on the site of the project, not the whole world', metres(scale(pg, 'map')) <= 5000 and abs(c[0] + 37.32) < 0.2 and abs(c[1] + 59.09) < 0.2 and c[2] >= 10, [scale(pg, 'map'), c])
    tab(pg, 'plan', 1200)
    T.ok('Station map after that: close in on the site too', metres(scale(pg, 'pmap')) <= 100, scale(pg, 'pmap'))
    # a place typed in the search box from the 3D tab
    tab(pg, 'v3', 1500); pg.fill('#q', '-37.3217, -59.0800'); pg.press('#q', 'Enter'); pg.wait_for_timeout(1500); tab(pg, 'terrain', 1200); c = pg.evaluate("[map.getCenter().lng, map.getZoom()]")
    T.ok('place searched from the 3D tab: the Terrain map shows it', abs(c[0] + 59.08) < 0.2 and c[1] >= 10 and metres(scale(pg, 'map')) <= 5000, [c, scale(pg, 'map')])

    # the lock
    s0 = site(pg); b = pg.locator('#map').bounding_box()
    pg.check('#siteLock'); pg.wait_for_timeout(300)
    pg.mouse.click(b['x'] + b['width'] * 0.3, b['y'] + b['height'] * 0.3); pg.wait_for_timeout(600)
    T.ok('locked: a click on the map does not move the site, and a line says why', site(pg) == s0 and 'bloqueado' in pg.inner_text('#pMsg'), [site(pg), pg.inner_text('#pMsg')])
    T.ok('locked: latitude and longitude cannot be typed', pg.is_disabled('#lat') and pg.is_disabled('#lon'))
    pg.fill('#q', 'GF05hj'); pg.press('#q', 'Enter'); pg.wait_for_timeout(800)
    T.ok('locked: the search box does not move it either', site(pg) == s0, site(pg))
    tab(pg, 'plan', 1000); m = pg.locator('#pmap .sitem').bounding_box(); pg.mouse.move(m['x'], m['y']); pg.mouse.down(); pg.mouse.move(m['x'] + 80, m['y'] + 60, steps=6); pg.mouse.up(); pg.wait_for_timeout(600)
    T.ok('locked: the site point of the Station map cannot be dragged', site(pg) == s0, site(pg))
    tab(pg, 'terrain', 800); pg.fill('#az', '120'); pg.dispatch_event('#az', 'input'); pg.wait_for_timeout(600)
    T.ok('locked: the azimuth and the rest still change', pg.evaluate("S.az") == 120)
    pg.reload(); pg.wait_for_timeout(2500)
    T.ok('the lock is saved with the project', pg.is_checked('#siteLock') and pg.is_disabled('#lat') and site(pg) == s0)
    pg.select_option('#proj', ids[1]); pg.wait_for_timeout(1500)
    T.ok('another project is not locked by it', not pg.is_checked('#siteLock') and pg.is_enabled('#lat'))
    pg.select_option('#proj', ids[0]); pg.wait_for_timeout(1500); pg.uncheck('#siteLock'); pg.wait_for_timeout(300)
    b = pg.locator('#map').bounding_box(); pg.mouse.click(b['x'] + b['width'] * 0.3, b['y'] + b['height'] * 0.3); pg.wait_for_timeout(800)
    T.ok('unlocked: a click on the map moves the site again', site(pg) != s0 and pg.is_enabled('#lat'), site(pg))
    T.done(errors); br.close(); srv.shutdown()
