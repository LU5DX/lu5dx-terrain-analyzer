"""Charts up to 90 degrees: the view of the Terrain tab (0 to 35 by default, 0 to 90 with the selector or on its own when the
statistics have time above 35 degrees), the mark where the two methods meet and the line that names them, the peaks looked for
over the whole range, and the same in the charts of the guided report.
"""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, tab, wait_empty, column_tile, profile_shape, SITE, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']


def prn(origin, code, spec, rows=90):
    out = ['%s to %s - invented numbers for the tests' % (origin, code), 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, rows + 1): out.append('%4d ' % a + ' '.join('%6.1f' % spec.get(a, 0.0) for _ in BANDS))
    return {'name': '%s-%s.PRN' % (origin, code), 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


FAR = prn('XX00', 'FAR', {3: 30, 5: 40, 8: 30}, rows=35)
NEAR = prn('XX00', 'NEAR', {50: 30, 60: 40, 70: 30})
MID = prn('XX00', 'MID', {10: 20, 20: 20, 30: 20, 45: 20, 60: 20})
settle = lambda pg: (pg.wait_for_timeout(400), wait_empty(pg, '#patStatus', 900), pg.wait_for_timeout(300))
ticks = lambda pg: pg.evaluate("[...document.querySelectorAll('#pchart text')].map(e => e.textContent).filter(x => /^\\d+$/.test(x)).map(Number)")
npts = lambda pg: pg.evaluate("Math.max(...[...document.querySelectorAll('#pchart path:not(.pband)')].map(p => p.getAttribute('d').split('L').length))")

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S',), watch=('pat',), terrain=column_tile(profile_shape('escondida'), *SITE)); set_site(pg)
    set_antenna(pg, 'y2', '80', '12'); settle(pg)
    T.ok('no statistics: the chart goes to 35 degrees, with its 140 points, no mark and no line about methods',
         pg.input_value('#patTop') == '35' and max(ticks(pg)) == 35 and npts(pg) == 140 and pg.locator('#pjoin').count() == 0 and not pg.is_visible('#lgMeth'), [pg.input_value('#patTop'), npts(pg)])
    pk = pg.evaluate("(() => { const i = pat.real90.indexOf(Math.max(...pat.real90)); return [(i + 1) / 4, pat.real90[i], Math.max(...pat.real)]; })()")
    tile = pg.inner_text('#vPk') + ' ' + pg.inner_text('#vPkS')
    T.ok('"Ganancia máxima" looks over the whole range: this antenna peaks above 35 degrees and the tile says where', pk[0] > 35 and pk[1] > pk[2] + 0.05 and ('%.1f' % pk[1]).replace('.', ',') in tile and ('a %s' % ('%.1f' % pk[0]).replace('.', ',')) in tile, [pk, tile])
    T.ok('...and that the angle is out of the view', 'fuera de la vista' in tile and 'fuera de la vista' in pg.inner_text('#vPkFS'), tile)
    pg.click('#vPkS'); pg.wait_for_timeout(300)
    T.ok('...a click on it takes the chart to 90 degrees, and the words go', pg.input_value('#patTop') == '90' and 'fuera de la vista' not in pg.inner_text('#vPkS') and npts(pg) == 360)
    pg.select_option('#patTop', '35'); pg.wait_for_timeout(200)
    pg.select_option('#patTop', '90'); pg.wait_for_timeout(300)
    T.ok('selector to 90: 360 points, ticks up to 90, the mark between 35.5 and 40 degrees and the line that names the methods',
         max(ticks(pg)) == 90 and npts(pg) == 360 and pg.locator('#pjoin').count() == 1 and 'onda completa' in pg.inner_text('#lgMeth') and 'rayos' in pg.inner_text('#lgMeth'), pg.inner_text('#lgMeth'))
    box = pg.evaluate("(() => { const r = document.querySelector('#pjoin'), x = +r.getAttribute('x'), w = +r.getAttribute('width'), l = 62, W = +document.querySelector('#pchart').getAttribute('viewBox').split(' ')[2] - 62 - 16; return [(x - l) / W * 90, (x + w - l) / W * 90]; })()")
    T.ok('...the mark covers 35.5 to 40 degrees', abs(box[0] - 35.5) < 0.01 and abs(box[1] - 40) < 0.01, box)
    pg.locator('#pchart').scroll_into_view_if_needed(); b = pg.locator('#pchart').bounding_box(); pg.mouse.move(b['x'] + b['width'] * 0.75, b['y'] + b['height'] / 2); pg.wait_for_timeout(200)
    rd = pg.inner_text('#patRead'); T.ok('...and the reading under the chart follows the pointer above 35 degrees', rd and float(rd.split('°')[0].replace(',', '.')) > 50, rd[:60])
    pg.mouse.move(5, 5)
    pg.set_input_files('#aoaFile', [FAR]); settle(pg)
    T.ok('statistics all under 35 degrees: back to 35 on its own (the choice by hand ends when the statistics change)', pg.input_value('#patTop') == '35' and npts(pg) == 140)
    pg.set_input_files('#aoaFile', [MID]); settle(pg)
    T.ok('statistics with time above 35 degrees: to 90 on its own, bars above 35 included', pg.input_value('#patTop') == '90' and npts(pg) == 360 and pg.evaluate("document.querySelectorAll('#pchart rect:not(#pjoin)').length") == 5)
    pg.select_option('#patTop', '35'); pg.wait_for_timeout(300); set_antenna(pg, 'y2', '80', '25'); settle(pg)
    T.ok('...back to 35 by hand, and it stays there while the statistics are the same', pg.input_value('#patTop') == '35' and npts(pg) == 140 and pg.evaluate("document.querySelectorAll('#pchart rect').length") == 3)
    pg.select_option('#patTop', '90'); pg.wait_for_timeout(200); pg.select_option('#elMeth', 'ray'); settle(pg)
    T.ok('ray method: no mark, and the line says rays all the way', pg.locator('#pjoin').count() == 0 and 'rayos en todo el rango' in pg.inner_text('#lgMeth').lower(), pg.inner_text('#lgMeth'))
    pg.select_option('#elMeth', 'pe'); settle(pg)
    add_antennas(pg, ['35']); settle(pg)
    h = pg.eval_on_selector_all('#cmpTable thead th', 'a => a.map(e => e.textContent.trim())'); cells = pg.eval_on_selector_all('#cmpTable tbody tr', "a => a.map(r => [...r.cells].map(c => c.textContent.trim()))")
    want = pg.evaluate("pat.all.map(q => { const i = q.real90.indexOf(Math.max(...q.real90)); return [q.real90[i], (i + 1) / 4]; })")
    k = [i for i, c in enumerate(cells[0]) if 'dBi ·' in c][0]
    T.ok('table of antennas: the peak of each one over the whole range', all(('%.1f' % want[i][0]).replace('.', ',') + ' dBi' in cells[i][k] and ('%.1f' % want[i][1]).replace('.', ',') + '°' in cells[i][k] for i in range(2)), [cells[0][k], want[0]])
    pg.select_option('#patTop', '35'); pg.wait_for_timeout(300)
    set_antenna(pg, 'y2', '80', '12'); settle(pg); oc = pg.locator('#cmpTable td.outv')
    T.ok('table of antennas at 35 degrees: a peak above the view is marked', oc.count() >= 1 and '↗' in oc.first.inner_text() and 'fuera de la vista' in oc.first.get_attribute('title'), oc.count())
    oc.first.click(); pg.wait_for_timeout(300); T.ok('...and a click on it takes the chart to 90 degrees', pg.input_value('#patTop') == '90' and pg.locator('#cmpTable td.outv').count() == 0)
    set_antenna(pg, 'sq', '40', '3'); settle(pg)
    T.ok('4 Square: the note under the pattern says its result is approximate above 65 degrees', 'Por encima de 65° el resultado del 4 Square es aproximado' in pg.inner_text('#patNote'))

    # guided report: each chart goes as far as its destination needs
    set_antenna(pg, 'y3', '20', '24'); settle(pg)
    tab(pg, 'dest', 800); pg.set_input_files('#dFileIn', [FAR, NEAR]); pg.wait_for_timeout(800)
    pg.evaluate("() => { S.sweep.bands = ['40']; S.sweep.h0 = 10; S.sweep.h1 = 30; S.sweep.hs = 5; S.inv = { bands: ['40'], ants: [{ id: 'a1', band: '40', type: 'y2', tw: '', h: 18 }, { id: 'a2', band: '40', type: 'dip', tw: '', h: 12 }], combos: [] }; }")
    tab(pg, 'terrain', 300); tab(pg, 'guide', 800); pg.locator('#gOut button.btn.on').last.click()
    for _ in range(1500):
        pg.wait_for_timeout(100)
        if pg.is_visible('#report'): break
    ch = pg.evaluate("[...document.querySelectorAll('#report .rdest')].filter(b => b.querySelector('svg path[stroke-linejoin]') && b.querySelector('table')).map(b => { const s = b.querySelector('svg'), tx = [...s.querySelectorAll('text')].map(e => e.textContent).filter(x => /^\\d+°$/.test(x)).map(x => parseInt(x)); return { h: b.querySelector('h3').textContent, top: Math.max(...tx), join: s.querySelectorAll('rect.gjoin').length, pts: Math.max(...[...s.querySelectorAll('path')].map(p => p.getAttribute('d').split('L').length)), meth: b.querySelectorAll('p.gmeth').length, low: b.querySelectorAll('p.lowh').length }; })")
    far = [c for c in ch if 'FAR' in c['h']]; near = [c for c in ch if 'NEAR' in c['h']]
    T.ok('report: the far destination has its chart up to 35 degrees, without mark', len(far) == 1 and far[0]['top'] == 35 and far[0]['pts'] == 140 and far[0]['join'] == 0 and far[0]['meth'] == 0, far)
    T.ok('report: the near one up to 90, with the mark and the line about the methods', len(near) == 1 and near[0]['top'] == 90 and near[0]['pts'] == 360 and near[0]['join'] == 1 and near[0]['meth'] == 1, near)
    T.ok('report: antennas under half a wavelength (40 m, 18 and 12 m): the line under each table', all(c['low'] == 1 for c in ch) and 'media onda' in pg.inner_text('#report p.lowh >> nth=0'))
    T.done(errors); br.close(); srv.shutdown()
