"""Destinations: the 146 destination codes of the lu5dx-prn-generator files, choosing which ones to use
when a folder holds more than fit, and the share of "added" hours on 80 m next to each destination.

The files are made here with invented numbers; no real statistics are stored in the repository.
"""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, tab, wait_text, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']
NAMES = {'Z14': 'Western Europe (Lorraine) (4 points)', 'Z15': 'Central Europe (Vienna) (2 points)', 'Z25': 'Japan and Korea (Tokyo) (3 points)',
         'US-AL': 'Alabama (1 point)', 'LU-COR': 'Argentina, Cordoba (1 point)', 'LU-ANT-NORTH': 'Argentine Antarctica, north (Marambio) (1 point)',
         'CX': 'Uruguay, centre (Durazno) (1 point)', 'VE3': 'Canada, Ontario (Toronto) (1 point)', 'BY1': 'China, BY1 (Beijing) (1 point)', 'VK3': 'Australia, Victoria (Melbourne) (1 point)'}
STATES = 'AZ AR CA CO CT DE FL GA ID IL IN IA KS KY LA ME MD MA MI MN'.split()
ADDED = {'LU-COR': 62.0, 'Z14': 40.0, 'CX': None}        # percent of the 80 m modes; None: no "Added" row


def prn(origin, code, rows=90, extra=True):
    """One file: 80 m spread over 5 to 30 degrees, the other bands all at 5 degrees."""
    out = ['%s to %s, %s - invented numbers for the tests' % (origin, code, NAMES.get(code, 'State of %s (1 point)' % code)), 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, rows + 1):
        v = [0.0] * 8
        if a in (5, 10, 20, 30): v[0] = 25.0
        for k in range(1, 8): v[k] = 100.0 if a == 5 else 0.0
        out.append('%4d ' % a + ' '.join('%6.1f' % x for x in v))
    if extra:
        out.append('Modes ' + ' '.join('%6.1f' % x for x in [200.0, 2474.5, 2796.1, 2720.2, 2614.9, 2155.1, 1406.8, 818.8]))
        add = ADDED.get(code, 0.0)
        if add is not None: out.append('Added ' + ' '.join('%6s' % x for x in [2 * add, 0, 0, 0, 0, 0, 0, 0]))
    return {'name': '%s-%s.PRN' % (origin, code.replace('-', '_')), 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


CODES = list(NAMES) + ['US-' + s for s in STATES]          # 30 destinations: more than the 24 that fit
dests = "S.dests.map(d => d.code)"

with sync_playwright() as pw:
    br, pg, errors, srv = open_app(pw, expose=('S', 'GEO', 'destPoint')); T = Checks()
    set_site(pg); tab(pg, 'dest', 800)
    T.ok('24 destinations fit in a project', pg.evaluate('GEO.DEST_MAX') == 24)

    # a folder with more files than fit: nothing is taken silently, the dialog opens
    pg.set_input_files('#dFileIn', [prn('GF05', c) for c in CODES]); pg.wait_for_selector('#dPickDlg[open]')
    T.ok('30 files: the dialog opens and no destination is taken yet', pg.evaluate(dests) == [])
    T.ok('title and count', '30' in pg.inner_text('#dPickDlg h2') and pg.inner_text('#dPickN').startswith('0 de 24'), pg.inner_text('#dPickN'))
    T.ok('grouped: CQ zones, United States, Canada, South America, the rest', pg.eval_on_selector_all('#dPickDlg h3', 'a => a.map(e => e.textContent)') == ['Zonas CQ', 'Estados Unidos', 'Canadá', 'Sudamérica', 'Asia, Rusia y Oceanía'])
    T.ok('nothing chosen: the button is off', pg.is_disabled('#dPickOk'))
    pg.fill('#dPickQ', 'alab'); vis = pg.eval_on_selector_all('#dPickDlg label', 'a => a.filter(e => !e.hidden).map(e => e.textContent)')
    T.ok('search by name', vis == ['US-AL · Alabama'], vis)
    pg.fill('#dPickQ', 'lu ant'); vis = pg.eval_on_selector_all('#dPickDlg label', 'a => a.filter(e => !e.hidden).length')
    T.ok('search by code, with a space for the dash', vis == 1, vis)
    pg.fill('#dPickQ', '')
    for k in range(24): pg.locator('#dPickDlg input[type=checkbox]').nth(k).check()
    T.ok('24 chosen: the others cannot be ticked', pg.inner_text('#dPickN').startswith('24 de 24') and pg.eval_on_selector_all('#dPickDlg input[type=checkbox]', 'a => a.filter(e => e.disabled).length') == 6)
    pg.click('#dPickNone')
    T.ok('"none" clears the choice', pg.inner_text('#dPickN').startswith('0 de 24'))
    for c in ['Z14', 'US_AL', 'LU_COR', 'LU_ANT_NORTH', 'CX']: pg.check('#dPickDlg input[value=%s]' % c)
    pg.click('#dPickOk'); pg.wait_for_timeout(600)
    got = pg.evaluate(dests)
    T.ok('the five chosen are the destinations, codes whole (underscore, 12 characters)', got == ['CX', 'LU_ANT_NORTH', 'LU_COR', 'US_AL', 'Z14'], got)

    # azimuths from the table of the 146 destinations
    az = pg.evaluate("S.dests.map(d => [d.code, d.az, (p => p && Math.round(GEO.bearing(S.lat, S.lon, p[0], p[1])) % 360)(destPoint(d.code))])")
    T.ok('every one has the azimuth to its reference point', all(a[2] is not None and a[1] == a[2] for a in az) and len({a[1] for a in az}) > 3, az)
    T.ok('codes as saved up to v0.88 (USAL, LUCOR, LUANTN) and the old regions (EU) still find their point',
         pg.evaluate("[destPoint('USAL'), destPoint('LUCOR'), destPoint('LUANTN'), destPoint('US-AL')].every((p, i) => p && p === destPoint(['US_AL', 'LU_COR', 'LU_ANT_NORTH', 'US_AL'][i])) && destPoint('EU')[0] === 50 && destPoint('XX9') === null"))

    # the list: names, and the 80 m "added" share next to each destination
    rows = pg.eval_on_selector_all('#dOut section:first-of-type tbody tr', "a => a.map(r => [...r.cells].map(c => c.textContent.trim() + (c.classList.contains('addw') ? ' !' : '')))")
    col = {r[0].split(' ')[0]: r[3] for r in rows}
    T.ok('short names in the list', [r[0] for r in rows][3] == 'US-AL · Alabama', [r[0] for r in rows])
    T.ok('80 m added: always shown, marked above 50 %, a dash without the row', col == {'CX': '—', 'LU-ANT-NORTH': '0 %', 'LU-COR': '62 % !', 'US-AL': '0 %', 'Z14': '40 %'}, col)
    T.ok('warning names the destination above the threshold only', pg.locator('#dAddWarn').count() == 1 and 'LU-COR' in pg.inner_text('#dAddWarn') and 'Z14' not in pg.inner_text('#dAddWarn'))
    T.ok('the list says how many files are loaded, and the choice can be reopened', '30' in pg.inner_text('#dFilesInfo') and pg.is_visible('#dPick'), pg.inner_text('#dFilesInfo'))
    pg.click('#dPick'); pg.wait_for_selector('#dPickDlg[open]')
    T.ok('reopened: the five are ticked', pg.eval_on_selector_all('#dPickDlg input[type=checkbox]', 'a => a.filter(e => e.checked).map(e => e.value).sort()') == ['CX', 'LU_ANT_NORTH', 'LU_COR', 'US_AL', 'Z14'])
    pg.click('#dPickNo'); pg.wait_for_timeout(300)
    T.ok('cancel leaves the list as it was', pg.evaluate(dests) == got)

    # a weight and a typed azimuth stay when the choice changes
    pg.evaluate("() => { const d = S.dests.find(x => x.code === 'Z14'); d.w = 5; d.az = 33; d.edited = true; }")
    pg.click('#dPick'); pg.wait_for_selector('#dPickDlg[open]'); pg.check('#dPickDlg input[value=VE3]'); pg.click('#dPickOk'); pg.wait_for_timeout(500)
    T.ok('a destination that stays keeps its weight and its typed azimuth', pg.evaluate("(d => [d.w, d.az, d.edited])(S.dests.find(x => x.code === 'Z14'))") == [5, 33, True] and len(pg.evaluate(dests)) == 6)

    # 80 m results: the mark next to the destination
    pg.evaluate("() => { S.sweep.bands = ['80']; S.sweep.h0 = 10; S.sweep.h1 = 20; S.sweep.hs = 5; }"); tab(pg, 'terrain', 300); tab(pg, 'dest', 500)
    pg.click('#dRun'); done = wait_text(pg, '#dStatus', '6 destinos en')
    cells = pg.eval_on_selector_all('#dOut td', "a => a.map(c => c.textContent).filter(x => x.includes('·'))")
    T.ok('80 m results: mark on the destination above the threshold, none on the others', done and any(c == 'LU-COR · Argentina, Cordoba ⚠' for c in cells) and not any('Z14' in c and '⚠' in c for c in cells), cells[-6:])

    # saved and opened again
    pg.reload(); pg.wait_for_timeout(1500)
    back = pg.evaluate("S.dests.map(d => [d.code, d.modes && d.modes['80'], d.added ? d.added['80'] : null])")
    T.ok('project reopened: codes, Modes and Added kept', back == [['CX', 200, None], ['LU_ANT_NORTH', 200, 0], ['LU_COR', 200, 124], ['US_AL', 200, 0], ['VE3', 200, 0], ['Z14', 200, 80]], back)
    T.ok('...and the sanitiser turns a dash into an underscore', pg.evaluate("[GEO.destCode('us-al'), GEO.destCode('LU-ANT-NORTH'), GEO.destCode('eu'), GEO.destCode('a b;c<d>')]") == ['US_AL', 'LU_ANT_NORTH', 'EU', 'ABCD'])

    # files of the older kind: three regions, 35 rows, no Modes row -> loaded at once, as before
    tab(pg, 'dest', 500); pg.set_input_files('#dFileIn', [prn('HC8', c, rows=35, extra=False) for c in ['EU', 'US', 'JA']]); pg.wait_for_timeout(800)
    T.ok('three files: taken at once, no dialog', pg.evaluate(dests) == ['EU', 'JA', 'US'] and not pg.is_visible('#dPickDlg'))
    head = pg.eval_on_selector_all('#dOut section:first-of-type thead th', 'a => a.map(e => e.textContent)')
    T.ok('...with azimuths, and no "80 m added" column', len(head) == 4 and not any('80 m' in h for h in head) and len(set(pg.evaluate('S.dests.map(d => d.az)'))) == 3, head)
    br.close(); srv.shutdown(); T.done(errors)
