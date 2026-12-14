"""The pattern from 0.25 to 90 degrees: full wave up to 35.5, rays from 40, a gradual passage between them.

Checked on the numbers the page works out (the charts come in their own test): the first 140 points are the
curve of before, flat ground gives the flat-ground curve all the way up, and the passage adds no step.
"""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, wait_empty, column_tile, profile_shape as shape, SITE, Checks

LAT, LON = SITE

settle = lambda pg: (pg.wait_for_timeout(400), wait_empty(pg, '#patStatus', 900), pg.wait_for_timeout(300))
SAME = "(a, b) => a.length === 360 && b.length === 140 && b.every((v, i) => v === a[i])"
# largest difference from the flat-ground curve, in dB, between two angles, where that curve is within 20 dB of its peak
OFF = "(a, f, lo, hi) => { const pk = Math.max(...f); let w = 0; a.forEach((v, i) => { const d = (i + 1) / 4; if (d >= lo && d <= hi && f[i] > pk - 20) w = Math.max(w, Math.abs(v - f[i])); }); return w; }"
# largest change from one point to the next (0.25 degrees apart) between two angles
STEP = "(a, lo, hi) => { let w = 0; for (let i = 1; i < a.length; i++) { const d = (i + 1) / 4; if (d >= lo && d <= hi) w = Math.max(w, Math.abs(a[i] - a[i - 1])); } return w; }"

# The passage between 35.5 and 40 degrees, on the fields before the 1.25 degree average. From one point to the next the joined
# curve may change by what either method changes there, plus the share of the gap between them that the weight moves (0.09 per
# quarter of a degree at most). "over" is by how many dB it goes beyond that.
PASSAGE = """() => { const q = pat.all[0], m = v => Math.hypot(v[0], v[1]), db = v => 20 * Math.log10(Math.max(v, 1e-6)), J = TA_ENGINE.JOIN, o = { step: 0, gap: 0, over: 0 };
  const A = []; for (let a = J.from; a <= J.to + 1e-9; a += 0.25) A.push(a); const i0 = Math.round(J.from * 4) + 1;          // place of J.from in the grid: two leading points, then 0.25, 0.5, ...
  const lo = A.map((_, k) => m(q.lo[i0 + k])), hi = A.map((_, k) => m(q.hi[k])), mix = A.map((a, k) => TA_ENGINE.joinField(a, lo[k], hi[k]));
  for (let k = 1; k < A.length; k++) { const st = Math.abs(db(mix[k]) - db(mix[k - 1])), gap = Math.max(Math.abs(db(lo[k]) - db(hi[k])), Math.abs(db(lo[k - 1]) - db(hi[k - 1])));
    const allow = Math.max(Math.abs(db(lo[k]) - db(lo[k - 1])), Math.abs(db(hi[k]) - db(hi[k - 1]))) + 0.09 * gap;
    o.step = Math.max(o.step, st); o.gap = Math.max(o.gap, gap); o.over = Math.max(o.over, st - allow); } return o; }"""

with sync_playwright() as pw:
    T = Checks(); errs = []
    br, pg, errors, srv = open_app(pw, expose=('S',), watch=('pat',), terrain=column_tile(shape('flat'), LAT, LON)); set_site(pg)
    T.ok('the passage is the one of the engine', pg.evaluate('[TA_ENGINE.JOIN.from, TA_ENGINE.JOIN.to]') == [35.5, 40])
    for kind, band, h, name in (('y3', '20', '20', 'Yagi'), ('ve', '40', '7', 'elevated vertical'), ('dip', '80', '20', 'dipole on 80 m')):
        set_antenna(pg, kind, band, h); settle(pg)
        T.ok('%s: 360 points, the first 140 are the curve up to 35 degrees' % name, pg.evaluate('(%s)(pat.real90, pat.real) && (%s)(pat.flat90, pat.flat)' % (SAME, SAME)))
        off = pg.evaluate('(%s)(pat.real90, pat.flat90, 1, 89)' % OFF); T.ok('%s over flat ground: the flat-ground curve up to 89 degrees, within 0.3 dB' % name, off < 0.3, round(off, 3))
        T.ok('%s: every point is a number' % name, pg.evaluate('pat.real90.every(Number.isFinite) && pat.flat90.every(Number.isFinite)'))
    set_antenna(pg, 'y3', '20', '20'); add_antennas(pg, ['12']); pg.evaluate("() => { S.ant.st = true; S.more.forEach(m => m.st = true); S.more[0].ph = 90; S.oop = true; }"); pg.dispatch_event('#elH', 'change'); settle(pg)
    T.ok('stack: 360 points, the first 140 as before, with and without the phases', pg.evaluate('(%s)(pat.stack.real90, pat.stack.real) && (%s)(pat.stack.flat90, pat.stack.flat) && (%s)(pat.stack.oop.real90, pat.stack.oop.real) && (%s)(pat.all[1].real90, pat.all[1].real)' % (SAME, SAME, SAME, SAME)))
    off = pg.evaluate('(%s)(pat.stack.real90, pat.stack.flat90, 1, 89)' % OFF); T.ok('stack over flat ground: the flat-ground stack up to 89 degrees, within 0.3 dB', off < 0.3, round(off, 3))
    pg.evaluate("() => { S.more = []; S.ant.st = false; S.oop = false; }"); pg.select_option('#elMeth', 'ray'); settle(pg)
    off = pg.evaluate('(%s)(pat.real90, pat.flat90, 1, 89)' % OFF)
    T.ok('ray method: rays all the way, the first 140 points as before, the flat-ground curve within 0.3 dB', pg.evaluate('(%s)(pat.real90, pat.real)' % SAME) and off < 0.3, round(off, 3))
    pg.select_option('#elMeth', 'both'); settle(pg)
    T.ok('both methods: the ray curve goes up to 90 degrees too', pg.evaluate('(%s)(pat.all[0].alt90, pat.all[0].alt)' % SAME))
    errs += errors; br.close(); srv.shutdown()

    for ground in ('escondida', 'pr1t30'):
        br, pg, errors, srv = open_app(pw, expose=('S',), watch=('pat',), terrain=column_tile(shape(ground), LAT, LON)); set_site(pg)
        for kind, band, h in (('y3', '20', '20'), ('dip', '40', '20')):
            set_antenna(pg, kind, band, h); settle(pg)
            T.ok('%s, %s on %s m: the first 140 points as before' % (ground, kind, band), pg.evaluate('(%s)(pat.real90, pat.real)' % SAME))
            r = pg.evaluate(PASSAGE)
            T.ok('%s, %s on %s m: the passage adds no step of its own' % (ground, kind, band), r['over'] <= 1e-9, 'largest change per quarter of a degree %.2f dB; the two methods are up to %.1f dB apart there' % (r['step'], r['gap']))
        errs += errors; br.close(); srv.shutdown()
    # far ground: mountains from 4 km on must not put teeth on the curve above 35.5 degrees (the rays keep the far ground coarse)
    br, pg, errors, srv = open_app(pw, expose=('S',), watch=('pat',), terrain=column_tile(shape('lp1h300'), LAT, LON)); set_site(pg); pg.fill('#dist', '10'); pg.dispatch_event('#dist', 'change'); pg.wait_for_timeout(1800)
    for kind, band, h in (('y5', '20', '45'), ('y2', '80', '16')):
        set_antenna(pg, kind, band, h); settle(pg)
        t = pg.evaluate("(() => { const v = pat.real90, pk = Math.max(...v.slice(144)); let m = 0, w = 0; for (let i = 144; i < 358; i++) { const d = Math.abs(v[i] - (v[i - 1] + v[i + 1]) / 2); if (v[i] > pk - 12) m = Math.max(m, d); w = Math.max(w, d); } return [m, w]; })()")
        T.ok('mountains from 4 km on, %s on %s m at %s m: no teeth above 36 degrees (under 0.3 dB between neighbouring points, within 12 dB of the largest gain up there)' % (kind, band, h), t[0] < 0.3, 'largest %.2f dB; %.2f with the bottoms of the nulls' % (t[0], t[1]))
    errs += errors; br.close(); srv.shutdown()
    T.done(errs)
