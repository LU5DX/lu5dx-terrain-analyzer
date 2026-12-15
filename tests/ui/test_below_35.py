"""Nothing changes from 1 to 35 degrees: patterns, figures of merit, the height sweep and the 3D lobe table
give the numbers of v0.89, kept in baseline_v089.json.

    python test_below_35.py            compares the page with the baseline
    python test_below_35.py --save     writes the baseline again (only to be done on purpose, from a version taken as good)

Four grounds, each laid east of the site from a profile of validation/ (flat, La Escondida, El Junco, PR1T az 30), and on
each one a Yagi, a stack of two in phase and 90 degrees apart, an elevated vertical, a dipole on 80 m and the Yagi with
the ray method. The patterns are compared number by number (1e-9 dB) and the sweep as the text shown. The lobe table is
compared with a tolerance: the lobe is averaged over 1.25 degrees since v0.90, like the Terrain curves, and v0.89 took one
sample per degree (that the lobe is the Terrain curve is the business of test_lobe_terrain.py).
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, tab, wait_text, wait_empty, column_tile, profile_shape as shape, SITE, Checks, HERE

BASE = os.path.join(HERE, 'baseline_v089.json'); SAVE = '--save' in sys.argv
LAT, LON = SITE


# what is read from the page: curves of 140 points (0.25 to 35 degrees) and the figure of merit with two sets of weights
READ = """() => { const W = { low: a => (a >= 2 && a <= 8 ? 14 : 0), mid: a => (a >= 10 && a <= 30 ? 4.5 : 0) }, o = {};
  const put = (k, c) => { if (!c) return; o[k] = c.slice(0, 140); for (const w in W) { const pct = []; for (let a = 0; a <= 90; a++) pct[a] = W[w](a); o[k + ' fom ' + w] = GEO.figureOfMerit(a => c[a * 4 - 1], pct); } };
  put('real', pat.real); put('flat', pat.flat); if (pat.stack) { put('stack', pat.stack.real); put('stack flat', pat.stack.flat); if (pat.stack.oop) put('stack in phase', pat.stack.oop.real); }
  pat.all.forEach((q, i) => { if (i) put('antenna ' + (i + 1), q.real); if (q.alt) put('rays ' + (i + 1), q.alt); }); return o; }"""


def settle(pg): pg.wait_for_timeout(400); wait_empty(pg, '#patStatus', 900); pg.wait_for_timeout(300)


def prn(origin, code, peak):
    out = ['%s to %s - invented numbers for the tests' % (origin, code), 'Elev ' + ' '.join('%6s' % b for b in ['80m', '40m', '30m', '20m', '17m', '15m', '12m', '10m'])]
    for a in range(1, 36): out.append('%4d ' % a + ' '.join('%6.1f' % (20.0 if abs(a - peak) <= 2 else 0.0) for _ in range(8)))
    return {'name': '%s-%s.PRN' % (origin, code), 'mimeType': 'text/plain', 'buffer': ('\r\n'.join(out) + '\r\n').encode()}


got = {}
with sync_playwright() as pw:
    T = Checks(); all_errors = []
    for ground in ('flat', 'escondida', 'junco', 'pr1t30'):
        br, pg, errors, srv = open_app(pw, expose=('S', 'GEO'), watch=('pat',), terrain=column_tile(shape(ground), LAT, LON))
        set_site(pg)
        set_antenna(pg, 'y3', '20', '20'); settle(pg); got[ground + ' | Yagi 20 m at 20 m'] = pg.evaluate(READ)
        add_antennas(pg, ['12']); pg.evaluate("() => { S.ant.st = true; S.more.forEach(m => m.st = true); }"); pg.dispatch_event('#elH', 'change'); settle(pg)
        got[ground + ' | stack 20 + 12 m, in phase'] = pg.evaluate(READ)
        pg.evaluate("() => { S.more[0].ph = 90; S.oop = true; }"); pg.dispatch_event('#elH', 'change'); settle(pg)
        got[ground + ' | stack 20 + 12 m, 90 degrees'] = pg.evaluate(READ)
        pg.evaluate("() => { S.more = []; S.ant.st = false; S.oop = false; }"); pg.dispatch_event('#elH', 'change'); settle(pg)
        set_antenna(pg, 've', '40', '7'); settle(pg); got[ground + ' | elevated vertical 40 m, base at 7 m'] = pg.evaluate(READ)
        set_antenna(pg, 'dip', '80', '20'); settle(pg); got[ground + ' | dipole 80 m at 20 m'] = pg.evaluate(READ)
        set_antenna(pg, 'y3', '20', '20'); pg.select_option('#elMeth', 'ray'); settle(pg); got[ground + ' | Yagi 20 m at 20 m, rays'] = pg.evaluate(READ)
        pg.select_option('#elMeth', 'pe'); settle(pg)
        if ground == 'escondida':
            # the height sweep of the Destinations tab, as shown
            tab(pg, 'dest', 800); pg.set_input_files('#dFileIn', [prn('XX00', 'EU', 5), prn('XX00', 'US', 12), prn('XX00', 'JA', 24)]); pg.wait_for_timeout(800)
            pg.evaluate("() => { S.sweep.bands = ['20']; S.sweep.h0 = 10; S.sweep.h1 = 30; S.sweep.hs = 5; }"); tab(pg, 'terrain', 300); tab(pg, 'dest', 500)
            pg.click('#dRun'); wait_text(pg, '#dStatus', 'destinos en')
            got['escondida | height sweep, 20 m, 10 to 30 m'] = pg.eval_on_selector_all('#dOut section:not(:first-of-type) td', "a => a.map(c => c.textContent.trim())")
            # the 3D lobe table
            tab(pg, 'terrain', 500); tab(pg, 'v3', 2500); pg.click('#v3LobeBtn')
            for _ in range(3000):
                pg.wait_for_timeout(100)
                if 'rojo' in pg.inner_text('#v3LobeInfo'): break
            got['escondida | 3D lobe table'] = pg.eval_on_selector_all('#v3TabBody tbody tr', "a => a.map(r => r.innerText.replace(/\\s+/g, ' ').trim())") + [pg.inner_text('#v3TabSum')]
        all_errors += errors; br.close(); srv.shutdown()

    if SAVE:
        json.dump(got, open(BASE, 'w')); print('baseline written: %d cases, %d curves' % (len(got), sum(1 for c in got.values() if isinstance(c, dict) for v in c.values() if isinstance(v, list))))
        T.done(all_errors)
    base = json.load(open(BASE))
    T.ok('same cases as the baseline', sorted(got) == sorted(base), sorted(set(got) ^ set(base)))
    for name in sorted(base):
        b, g = base[name], got.get(name)
        if isinstance(b, list) and name.endswith('3D lobe table'):
            # the lobe is the 1.25 degree average since v0.90 (the Terrain curve at whole degrees; v0.89 took one sample per degree),
            # so its table is no longer the text of v0.89: every bearing within 0.3 dB and 2 degrees of it, and the same rows
            nums = lambda t: [float(x.replace(',', '.')) for x in re.findall(r'-?\d+(?:,\d+)?', t)]
            rows = [(nums(x), nums(y)) for x, y in zip(b[:-1], (g or [])[:-1])]; bad = [(x, y) for (x, y), (p, q) in zip(zip(b, g or []), rows) if len(p) != 3 or len(q) != 3 or p[0] != q[0] or abs(p[1] - q[1]) > 0.3 or abs(p[2] - q[2]) > 2]
            T.ok(name + ': the bearings of v0.89, each peak within 0.3 dB and 2 degrees (the lobe is averaged over 1.25 degrees now)', len(g or []) == len(b) and not bad, bad[:4] or 'largest change %.1f dB, %g degrees' % (max(abs(p[1] - q[1]) for p, q in rows), max(abs(p[2] - q[2]) for p, q in rows)))
            # the summary under the table, with the same tolerance. Best and worst bearing: the one of v0.89, or another that was within
            # 0.3 dB of it there (on this ground several bearings tie); its peak within 0.3 dB and 2 degrees of what v0.89 had on that
            # bearing; the difference made by the terrain within 0.6 dB (two peaks); the same count of bearings
            sb, sg = nums(b[-1]), nums((g or [''])[-1]); old = {p[0]: p for p, _ in rows}
            near = lambda i: sg[i] in old and abs(old[sg[i]][1] - sb[i + 1]) <= 0.3 and abs(sg[i + 1] - old[sg[i]][1]) <= 0.3 and abs(sg[i + 2] - old[sg[i]][2]) <= 2
            T.ok(name + ': the summary line, with the same tolerance', len(sb) == 8 and len(sg) == 8 and near(0) and near(3) and abs(sg[6] - sb[6]) <= 0.6 and sg[7] == sb[7], '%s | v0.89: %s' % ((g or [''])[-1], b[-1])); continue
        if isinstance(b, list): T.ok(name + ': the same text', g == b, '' if g == b else [(x, y) for x, y in zip(b, g or []) if x != y][:4]); continue
        worst, where = 0.0, ''
        for k, v in b.items():
            w = g.get(k) if g else None
            if isinstance(v, list): d = max(abs(x - y) for x, y in zip(v, w)) if w and len(w) == len(v) else 999.0
            else: d = 0.0 if v == w else abs(v - w) if (v is not None and w is not None) else 999.0
            if d > worst: worst, where = d, k
        T.ok('%s: %d curves and figures within 1e-9 dB' % (name, len(b)), worst <= 1e-9, '' if worst <= 1e-9 else '%s differs by %.3g dB' % (where, worst))
    T.done(all_errors)
