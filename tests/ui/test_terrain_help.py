"""Terrain tab: the destination whose statistics are in view is named over the antennas with the azimuth towards it, a file
loaded there points the path at its destination, and the line says when the path no longer points there. The long
explanations (ground, curvature, stacks) open in a box from a question mark; the ground is chosen in the side panel."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, tab, wait_text, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']


def prn(name, title, spec={3: 30, 5: 40, 8: 30}):
    out = [title, 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, 36): out.append('%4d ' % a + ' '.join('%6.1f' % spec.get(a, 0.0) for _ in BANDS))
    return {'name': name, 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


Z14 = prn('GF05-Z14.PRN', 'GF05 to Z14, Western Europe (Lorraine) (1 point) - invented numbers')
ODD = prn('whatever.PRN', 'Some statistics of unknown origin')
bar = lambda pg: pg.inner_text('#aoaBar') if pg.locator('#aoaBar').is_visible() else None

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S', 'GEO', 'destPoint'))
    set_site(pg, az='200'); set_antenna(pg, 'y3', '20', '20')
    T.ok('no statistics: no line about a destination', bar(pg) is None)
    want = pg.evaluate("(() => { const q = destPoint('Z14'); return Math.round(GEO.bearing(S.lat, S.lon, q[0], q[1])) % 360; })()")

    pg.set_input_files('#aoaFile', [Z14]); pg.wait_for_timeout(1500); b = bar(pg)
    T.ok('a file loaded in Terrain points the path at its destination', pg.evaluate("S.az") == want and pg.input_value('#az') == str(want), [pg.evaluate("S.az"), want])
    T.ok('the line names the destination and its azimuth, and says the path points there', b and 'Destino en evaluación' in b and 'Z14 · Western Europe (Lorraine)' in b and ('azimut al destino %d°' % want) in b and 'apunta ahí' in b and pg.locator('#aoaPoint').count() == 0 and 'off' not in pg.get_attribute('#aoaBar', 'class'), b)
    pg.fill('#az', '10'); pg.dispatch_event('#az', 'input'); pg.wait_for_timeout(700); b = bar(pg)
    T.ok('the azimuth moved away: the line says where the path is and offers to point back', 'el trayecto está en 10°' in b and pg.locator('#aoaPoint').is_visible() and 'off' in pg.get_attribute('#aoaBar', 'class'), b)
    pg.click('#aoaPoint'); pg.wait_for_timeout(700)
    T.ok('"Point at the destination" brings the azimuth back', pg.evaluate("S.az") == want and 'apunta ahí' in bar(pg))
    pg.set_input_files('#aoaFile', [ODD]); pg.wait_for_timeout(1200); b = bar(pg)
    T.ok('a file with no known destination: named, no azimuth, the path is left alone', 'Some statistics of unknown origin' in b and 'sin azimut conocido' in b and pg.evaluate("S.az") == want, b)

    # from Destinations: the azimuth typed there is the one used
    tab(pg, 'dest', 600); pg.set_input_files('#dFileIn', [Z14, prn('GF05-JA.PRN', 'GF05 to JA, Japan (Tokyo) (1 point) - invented numbers')]); pg.wait_for_timeout(800)
    inp = pg.locator('#dOut table tbody tr', has_text='Z14').locator('input[type=number]').first; inp.fill('77'); inp.dispatch_event('change'); pg.wait_for_timeout(400)
    for q, v in (('#dH0', '10'), ('#dH1', '20'), ('#dHs', '5')): pg.fill(q, v); pg.dispatch_event(q, 'change')
    pg.click('#dRun'); wait_text(pg, '#dStatus', '2 destinos en'); pg.wait_for_timeout(400)
    pg.locator('#dOut table tbody tr', has_text='Z14').last.locator('button').click(); pg.wait_for_timeout(1500); b = bar(pg)
    T.ok('"view" from Destinations: Terrain opens on that destination, with the azimuth of its row', pg.locator('#tabTerrain').is_visible() and pg.evaluate("S.az") == 77 and 'Z14' in b and 'azimut al destino 77°' in b and 'apunta ahí' in b, b)
    pg.click('#aoaClr'); pg.wait_for_timeout(500)
    T.ok('statistics removed: the line goes', bar(pg) is None)

    # the long explanations are in a box
    card = pg.locator('#elBands').locator('xpath=ancestor::section')
    T.ok('the pattern card no longer carries the long texts', 'atlas de la UIT' not in card.inner_text() and 'radio efectivo' not in card.inner_text() and 'Tildá «Stack»' not in card.inner_text() and card.inner_text().count('Curvatura de la Tierra') == 1)
    T.ok('the ground is chosen in the side panel', pg.locator('aside.params #elGnd').is_visible() and 'suelo del lugar' in pg.locator('aside.params').first.inner_text().lower())
    for key, title, inside in (('gnd', 'Suelo del lugar', 'Brewster'), ('curv', 'Curvatura de la Tierra', 'radio efectivo 4/3'), ('stack', 'Stacks y torres', 'Tildá «Stack»')):
        pg.click('button[data-help=%s]' % key); pg.wait_for_timeout(300); txt = pg.inner_text('#helpDlg')
        T.ok('question mark "%s": the box opens with its text' % key, pg.locator('#helpDlg[open]').count() == 1 and title.lower() in txt.lower() and inside in txt, txt[:160])
        pg.click('#helpX'); pg.wait_for_timeout(200)
        T.ok('and closes', pg.locator('#helpDlg[open]').count() == 0)
    c0 = pg.is_checked('#elCurv'); pg.click('button[data-help=curv]'); pg.wait_for_timeout(200); pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    T.ok('the question mark beside the curvature box does not tick it', pg.is_checked('#elCurv') == c0 and pg.locator('#helpDlg[open]').count() == 0)
    pg.select_option('#elGnd', 'custom') if pg.locator('#elGnd option[value=custom]').count() else None; pg.wait_for_timeout(600)
    T.ok('ground chosen there still works', pg.evaluate("!!S.gnd"), pg.evaluate("S.gnd"))
    T.done(errors); br.close(); srv.shutdown()
