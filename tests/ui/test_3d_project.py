"""3D tab while the site changes under it: another project chosen, or a place typed in the search box of the header.
The terrain, the masts and the lobe have to follow, without leaving the tab and coming back."""
import json
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, new_project, tab, Checks

A, B, C = '-59.0900', '-59.1000', '-59.0800'      # three places on the synthetic tile, with different ground


def lobe_wait(pg):
    for _ in range(900):
        pg.wait_for_timeout(100)
        if pg.evaluate("!!(LOBE.data && LOBE.data.done && !LOBE.live)"): return True
    return False


state = lambda pg: pg.evaluate("({ site: [S.lat, S.lon].join(), view: V3.key.split(',').slice(0, 2).join(), mid: V3.grid ? V3.grid.h0 : null,"
                               " lobe: LOBE.key ? JSON.parse(LOBE.key).slice(1, 3).join() : '', rows: document.querySelectorAll('#v3TabBody tbody tr').length })")
with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S', 'V3', 'LOBE'))
    set_site(pg, A); set_antenna(pg, 'y3', '20', '20')
    new_project(pg, 'Segundo', '-37.3217, ' + B); set_site(pg, B)
    ids = pg.eval_on_selector_all('#proj option', 'a => a.map(o => o.value)')
    T.ok('two projects', len(ids) == 2, ids)

    tab(pg, 'v3', 2500); pg.click('#v3LobeBtn'); done = lobe_wait(pg); s2 = state(pg)
    T.ok('second project in 3D: terrain and lobe of its site', done and s2['view'] == s2['site'] == s2['lobe'] and s2['site'].endswith('-59.1') and s2['rows'] == 72, s2)

    # the other project, chosen with the 3D tab in view
    pg.select_option('#proj', ids[0]); pg.wait_for_timeout(2500); done = lobe_wait(pg); s1 = state(pg)
    T.ok('other project chosen: the site is the one of that project', s1['site'].endswith('-59.09'), s1['site'])
    T.ok('the terrain of the 3D view is the one of that site', s1['view'] == s1['site'] and s1['mid'] != s2['mid'], [s1['view'], s1['mid'], s2['mid']])
    T.ok('the lobe is the one of that site, whole', done and s1['lobe'] == s1['site'] and s1['rows'] == 72, [s1['lobe'], s1['rows']])
    T.ok('still in the 3D tab', pg.locator('#tab3d').is_visible() and pg.locator('#tabTerrain').is_hidden())

    # and back
    pg.select_option('#proj', ids[1]); pg.wait_for_timeout(2500); done = lobe_wait(pg); s = state(pg)
    T.ok('back to the second project: its terrain and its lobe again', done and s['view'] == s['site'] == s['lobe'] == s2['site'] and s['mid'] == s2['mid'], s)

    # a place typed in the search box of the header, which is in view on every tab
    pg.fill('#q', '-37.3217, ' + C); pg.press('#q', 'Enter'); pg.wait_for_timeout(2500); done = lobe_wait(pg); s = state(pg)
    T.ok('place typed in the header: terrain and lobe follow', done and s['site'].endswith('-59.08') and s['view'] == s['site'] == s['lobe'], s)

    # the azimuth wheel of the 3D view still turns the lobe without computing it again
    k = pg.evaluate("LOBE.key"); pg.evaluate("document.getElementById('az').value = 200; document.getElementById('az').dispatchEvent(new Event('input'))"); pg.wait_for_timeout(1200)
    T.ok('azimuth changed: same lobe, not computed again', pg.evaluate("LOBE.key") == k and pg.evaluate("!!(LOBE.data && LOBE.data.done && !LOBE.live)") and pg.evaluate("S.az") == 200)
    T.done(errors); br.close(); srv.shutdown()
