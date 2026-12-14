"""The 3D lobe and the Terrain tab are the same calculation: on the bearing the antenna points at, every elevation of the
lobe (whole degrees, 1 to 90) is the value of the Terrain curve at that angle, 1.25 degree average included."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, column_tile, profile_shape, SITE, Checks

with sync_playwright() as pw:
    T = Checks()
    # ground of LP1H towards azimuth 300 (mountains from 4 km on), laid out towards the east: the profile at azimuth 90
    br, pg, errors, srv = open_app(pw, expose=('LOBE',), watch=('pat',), terrain=column_tile(profile_shape('lp1h300'), *SITE)); set_site(pg)
    for kind, band, h in (('y5', '20', '20'), ('y3', '10', '30')):
        set_antenna(pg, kind, band, h)
        for _ in range(400):
            pg.wait_for_timeout(200)
            if pg.evaluate("() => !!pat && !document.querySelector('#patStatus').textContent && !!pat.all[0].real90 && String(pat.all[0].ant.h) === '%s' && pat.all[0].ant.type === '%s'" % (h, kind)): break
        curve = pg.evaluate("() => pat.all[0].real90")
        tab(pg, 'v3', 2500); pg.click('#v3LobeBtn')
        for _ in range(3000):
            pg.wait_for_timeout(200)
            if pg.evaluate("() => !!(LOBE.data && LOBE.data.done)"): break
        row = pg.evaluate("() => LOBE.data.G[LOBE.data.az.indexOf(90)]"); other = pg.evaluate("() => LOBE.data.G[LOBE.data.az.indexOf(270)]")
        d = [abs(row[a - 1] - curve[a * 4 - 1]) for a in range(1, 91)]; worst = max(range(90), key=lambda i: d[i])
        T.ok('%s on %s m, %s m up: the lobe on the bearing of the path is the Terrain curve at every whole degree (within 0.01 dB)' % (kind, band, h), len(curve) == 360 and len(row) == 90 and max(d) < 0.01, 'largest difference %.4f dB at %d degrees' % (d[worst], worst + 1))
        T.ok('...and it is that bearing, not any: the opposite one is another curve', max(abs(other[a - 1] - curve[a * 4 - 1]) for a in range(1, 91)) > 1)
        pg.click('#v3LobeBtn'); pg.wait_for_timeout(300); tab(pg, 'terrain', 800)
    T.done(errors); br.close(); srv.shutdown()
