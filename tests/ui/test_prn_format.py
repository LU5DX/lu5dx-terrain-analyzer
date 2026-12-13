"""Elevation-angle statistics: what the parser and the figure of merit do with a file in the
90-row layout of lu5dx-prn-generator (rows 1 to 90, then the "Modes" and "Added" rows).

The file is made here with invented numbers; no real statistics are stored in the repository.
"""
from playwright.sync_api import sync_playwright
from harness import open_app, Checks

BANDS = ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m']

def sample():
    """80 m: 25 % of the time between 1 and 35 degrees, 75 % between 36 and 70. 10 m: never open. The rest: all at 5 degrees."""
    rows = ['GF05 to LU-COR, Cordoba (1 point) - invented numbers for the tests', 'Elev ' + ' '.join('%6s' % b for b in BANDS)]
    for a in range(1, 91):
        v = [0.0] * 8
        if a in (10, 20, 30, 35, 34): v[0] = 5.0
        if a in (40, 50, 60): v[0] = 25.0
        for k in range(1, 7): v[k] = 100.0 if a == 5 else 0.0
        rows.append('%4d ' % a + ' '.join('%6.1f' % x for x in v))
    rows.append('Modes ' + ' '.join('%6.1f' % x for x in [278.1, 2474.5, 2796.1, 2720.2, 2614.9, 2155.1, 1406.8, 0]))
    rows.append('Added ' + ' '.join('%6s' % x for x in [110.5, 0, 0, 0, 0, 0, 0, 0]))
    return '\r\n'.join(rows) + '\r\n'

with sync_playwright() as pw:
    br, pg, errors, srv = open_app(pw, expose=('GEO',)); T = Checks()
    r = pg.evaluate("t => GEO.parsePRN(t)", sample())
    T.ok('parsed', r is not None)
    T.ok('eight bands, 80 to 10 m, 91 values each (0 to 90 degrees)', sorted(r['bands'], key=int) == ['10', '12', '15', '17', '20', '30', '40', '80'] and all(len(v) == 91 for v in r['bands'].values()))
    T.ok('rows above 35 degrees are read', r['bands']['80'][40] == 25 and r['bands']['80'][60] == 25)
    T.ok('the Modes and Added rows are not taken for angles', abs(sum(r['bands']['80']) - 100) < 1e-6 and sum(r['bands']['10']) == 0, sum(r['bands']['80']))
    fom = pg.evaluate("t => { const b = GEO.parsePRN(t).bands; return [GEO.figureOfMerit(() => 0, b['80']), GEO.figureOfMerit(() => 0, b['20']), GEO.figureOfMerit(() => 0, b['10'])]; }", sample())
    T.ok('figure of merit of a flat 0 dBi antenna: sums 1 to 35 degrees only (-6.0 dB with a quarter of the time there)', abs(fom[0] + 6.02) < 0.01 and abs(fom[1]) < 1e-9, fom)
    T.ok('...and none when the band never opens', fom[2] is None)
    br.close(); srv.shutdown(); T.done(errors)
