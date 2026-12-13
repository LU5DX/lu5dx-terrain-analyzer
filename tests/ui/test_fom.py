"""The two figures of merit: the tool ranks by the one of the whole range (1 to 90 degrees) and shows the one of
HFTA (1 to 35) beside it only where they differ. And what a version before 0.90 left behind still opens:
a project export and an exported report page made with v0.89 (fixtures_v089/).
"""
import os
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, tab, wait_text, wait_empty, column_tile, profile_shape, SITE, Checks, HERE

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']
FIX = os.path.join(HERE, 'fixtures_v089')


def prn(origin, code, spec, rows=90):
    """spec: {angle: percent}, the same on every band."""
    out = ['%s to %s - invented numbers for the tests' % (origin, code), 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, rows + 1): out.append('%4d ' % a + ' '.join('%6.1f' % spec.get(a, 0.0) for _ in BANDS))
    return {'name': '%s-%s.PRN' % (origin, code), 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


EU = prn('XX00', 'EU', {3: 30, 5: 40, 8: 30}, rows=35)                      # all of it under 35 degrees, a file of 35 rows
MID = prn('XX00', 'MID', {10: 20, 20: 20, 30: 20, 45: 20, 60: 20})          # 40 % of the time above 35
NEAR = prn('XX00', 'NEAR', {50: 30, 60: 40, 70: 30})                        # nothing under 50 degrees
settle = lambda pg: (pg.wait_for_timeout(400), wait_empty(pg, '#patStatus', 900), pg.wait_for_timeout(300))
head = lambda pg, q: pg.eval_on_selector_all(q + ' thead th', 'a => a.map(e => e.textContent.trim())')

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S', 'GEO'), watch=('pat',), terrain=column_tile(profile_shape('escondida'), *SITE)); set_site(pg)
    T.ok('figureOfMerit: 1 to 35 unless told otherwise; the same number when nothing is above 35',
         pg.evaluate("(() => { const g = a => 10 - a / 10, lo = [], hi = []; for (let a = 0; a <= 90; a++) { lo[a] = a === 5 ? 100 : 0; hi[a] = a === 5 ? 50 : a === 60 ? 50 : 0; } const f = GEO.figureOfMerit; return f(g, lo) === f(g, lo, 90) && Math.abs(f(g, lo) - 9.5) < 1e-9 && Math.abs(f(g, hi) - (9.5 - 3.0103)) < 1e-3 && f(g, hi, 90) > f(g, hi) + 1 && f(g, [], 90) === null; })()"))

    # Terrain: two antennas and statistics with time above 35 degrees
    set_antenna(pg, 'y3', '20', '24'); add_antennas(pg, ['12']); settle(pg)
    pg.set_input_files('#aoaFile', [MID]); settle(pg)
    h = head(pg, '#cmpTable'); T.ok('Terrain, time above 35: the column of HFTA beside the figure', 'FOM' in h and 'FOM 1–35°' in h and h.index('FOM 1–35°') == h.index('FOM') + 1, h)
    v = pg.evaluate("pat.all.map(q => [GEO.figureOfMerit(a => q.real90[a * 4 - 1], S.aoa.bands['20'], 90), GEO.figureOfMerit(a => q.real[a * 4 - 1], S.aoa.bands['20'])])")
    cells = pg.eval_on_selector_all('#cmpTable tbody tr', "a => a.map(r => [...r.cells].map(c => c.textContent.trim()))"); k = h.index('FOM')
    fmt = lambda x: ('%.1f' % x).replace('.', ',') + ' dBi'
    T.ok('...the first is the one of 1 to 90 degrees, the second the one of 1 to 35', all(cells[i][k] == fmt(v[i][0]) and cells[i][k + 1] == fmt(v[i][1]) for i in range(2)) and abs(v[0][0] - v[0][1]) > 0.05, [cells[0][k:k + 2], v[0]])
    T.ok('...the note says there are two, and the reading under the pattern gives both', 'FOM 1–35°' in pg.inner_text('#cmpNote') and '1–35° (HFTA)' in pg.inner_text('#vFomS'), pg.inner_text('#vFomS'))
    win = [c[h.index('Mejor')] for c in cells]; T.ok('"best" shares count the whole range: they add up to 100 %', sum(int(x.split()[0]) for x in win) == 100, win)
    pg.set_input_files('#aoaFile', [EU]); settle(pg)
    h = head(pg, '#cmpTable'); T.ok('Terrain, nothing above 35: one column, and a line that says it is the figure of HFTA', 'FOM 1–35°' not in h and 'coincide con la de HFTA' in pg.inner_text('#cmpNote') and '1–35°' not in pg.inner_text('#vFomS'), h)

    # Destinations: the sweep ranks by the whole range
    tab(pg, 'dest', 800); pg.set_input_files('#dFileIn', [EU, MID, NEAR]); pg.wait_for_timeout(800)
    pg.evaluate("() => { S.sweep.bands = ['20']; S.sweep.h0 = 10; S.sweep.h1 = 30; S.sweep.hs = 5; }"); tab(pg, 'terrain', 300); tab(pg, 'dest', 500)
    pg.click('#dRun'); T.ok('sweep with three destinations', wait_text(pg, '#dStatus', '3 destinos en'))
    q = '#dOut section:nth-of-type(2)'; h = head(pg, q); rows = pg.eval_on_selector_all(q + ' tbody tr', "a => a.map(r => [...r.cells].map(c => c.textContent.trim()))")
    by = {r[0].split(' ')[0]: r for r in rows}; kf = h.index('Figura de mérito')
    T.ok('Destinations: the column of HFTA shows because two destinations differ', h[kf + 1] == 'FOM 1–35°', h)
    T.ok('...the destination with nothing under 50 degrees has a figure now, and none of HFTA', 'dBi' in by['NEAR'][kf] and by['NEAR'][kf + 1] == '—', by['NEAR'])
    T.ok('...the one all under 35 degrees has the same number in both', by['EU'][kf] == by['EU'][kf + 1], by['EU'][kf:kf + 2])
    T.ok('...the middle one differs', by['MID'][kf] != by['MID'][kf + 1], by['MID'][kf:kf + 2])
    T.ok('...and the line under the table explains the two', 'FOM 1–35°' in pg.inner_text(q))
    pg.set_input_files('#dFileIn', [EU, prn('XX00', 'US', {12: 50, 14: 50}, rows=35)]); pg.wait_for_timeout(800); pg.click('#dRun'); wait_text(pg, '#dStatus', '2 destinos en')
    T.ok('Destinations, nothing above 35: one column and the line about HFTA', 'FOM 1–35°' not in head(pg, q) and 'coincide con la de HFTA' in pg.inner_text(q))

    # guided report: generated now, it has the two figures where they differ and no warning about its age
    pg.set_input_files('#dFileIn', [EU, MID, NEAR]); pg.wait_for_timeout(800)
    pg.evaluate("() => { S.inv = { bands: ['20'], ants: [{ id: 'a1', band: '20', type: 'y3', tw: '', h: 24 }, { id: 'a2', band: '20', type: 'y3', tw: '', h: 12 }], combos: [] }; }")
    tab(pg, 'terrain', 300); tab(pg, 'guide', 800); pg.locator('#gOut button.btn.on').last.click()
    for _ in range(1500):
        pg.wait_for_timeout(100)
        if pg.is_visible('#report'): break
    heads = pg.eval_on_selector_all('#report table', "a => a.map(t => [...t.rows[0].cells].map(c => c.textContent.trim()))")
    opt = [x for x in heads if x and x[0] == 'Opción']
    T.ok('report: one table of options per destination; HFTA column on the two that differ', len(opt) == 3 and sum('FOM 1–35°' in x for x in opt) == 2, [len(x) for x in opt])
    T.ok('report made now: no note about an older version', pg.locator('#report .repold').count() == 0)
    pg.locator('#report .rbar button').last.click(); pg.wait_for_timeout(300)

    # files of v0.89
    pg.evaluate('window.showSaveFilePicker = undefined'); n0 = pg.locator('#gSaved tbody tr').count()
    pg.locator('#gOut input[type=file][accept*=html]').set_input_files(os.path.join(FIX, 'report-page.html')); pg.wait_for_timeout(1200)
    rows = pg.eval_on_selector_all('#gSaved tbody tr', "a => a.map(r => r.cells[2].textContent)")
    T.ok('a report page exported with v0.89 loads into the saved reports', len(rows) == n0 + 1 and any('v0.89' in r for r in rows), rows)
    k = [i for i, r in enumerate(rows) if 'v0.89' in r][0]; pg.locator('#gSaved tbody tr').nth(k).locator('button').first.click(); pg.wait_for_timeout(600)
    note = pg.inner_text('#report .repold') if pg.locator('#report .repold').count() else ''
    T.ok('...and opens with its figures labelled as the ones of 1 to 35 degrees', 'v0.89' in note and '1° a 35°' in note and 'HFTA' in note, note[:120])
    T.ok('...with its tables as they were', pg.locator('#report table').count() >= 3 and 'FOM 1–35°' not in pg.inner_text('#report'))
    with pg.expect_download() as d: pg.locator('#report .rbar button').nth(1).click()
    page = open(d.value.path(), encoding='utf8').read()
    T.ok('...and exported again, the page carries the label once', page.count('class="note repold"') == 1 and '"version":"v0.89"' in page)
    pg.locator('#report .rbar button').last.click(); pg.wait_for_timeout(300)
    pg.locator('#pFile').set_input_files(os.path.join(FIX, 'project.json')); pg.wait_for_timeout(2500); tab(pg, 'terrain', 1500); settle(pg)
    T.ok('a project exported with v0.89 opens: its destinations, and a pattern up to 90 degrees', pg.evaluate("S.dests.map(d => d.code).join()") == 'EU,MID,NEAR' and pg.evaluate('pat && pat.real90.length') == 360, pg.evaluate("S.dests.map(d => d.code).join()"))
    br.close(); srv.shutdown(); T.done(errors)
