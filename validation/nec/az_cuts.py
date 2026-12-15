"""Azimuth cuts of the 3D lobe against whole antennas in NEC-2 over flat average ground: front, side and back at 5, 10, 20, 40
and 60 degrees of elevation, in dB under the maximum of each lobe. The page side is what the 3D lobe draws (LOBE.mesh),
taken from the page with the harness of tests/ui.

The Yagis here are designs made for this comparison: forward gain and front-to-back in free space as the page takes them
(found by a simplex search on lengths and spacings; tube 0.0085 wavelengths thick). The 2-element one is the plain design
of high_angle_models.py: no 2-element Yagi has the 5.5 dBi of the page. The back half of each one in free space, in the
plane of the boom across the elements, is the LOBE_BACK table of index.html (printed with --back).

      python az_cuts.py > az_cuts_results.txt        writes az_cuts.json (whole spheres) and az_cuts_nec.json (the cuts, for tests/ui)
"""
import sys, os, json, numpy as np, PyNEC as N
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', '..', 'tests', 'ui'))
C = 299.792458
# lengths in wavelengths, reflector first; positions along the boom in wavelengths; driven element: the second
YAGI = {
    'y2': ([0.500, 0.470], [0, 0.15]),
    'y3': ([0.4967, 0.4396, 0.3989], [0, 0.2528, 0.4036]),
    'y4': ([0.498, 0.4842, 0.4325, 0.3842], [0, 0.1321, 0.2376, 0.4228]),
    'y5': ([0.4781, 0.4576, 0.4548, 0.445, 0.414], [0, 0.1486, 0.2298, 0.3584, 0.5824]),
    'y6': ([0.4874, 0.4742, 0.4512, 0.4416, 0.436, 0.4149], [0, 0.1537, 0.2728, 0.4722, 0.7195, 0.9692]),
    'y8': ([0.4867, 0.468, 0.4458, 0.4371, 0.4344, 0.4309, 0.4295, 0.4178], [0, 0.1558, 0.274, 0.4742, 0.7219, 0.9733, 1.2247, 1.4751]),
    'dip': ([0.48], [0]),
}
# name, type in the page, band, MHz, heights (more than one: a stack fed in phase)
CASES = [('2-element Yagi, 80 m, 30 m up', 'y2', '80', 3.65, [30]), ('3-element Yagi, 20 m, 20 m up', 'y3', '20', 14.15, [20]), ('3-element Yagi, 20 m, 45 m up', 'y3', '20', 14.15, [45]),
         ('4-element Yagi, 20 m, 20 m up', 'y4', '20', 14.15, [20]), ('4-element Yagi, 20 m, 45 m up', 'y4', '20', 14.15, [45]), ('5-element Yagi, 20 m, 20 m up', 'y5', '20', 14.15, [20]),
         ('5-element Yagi, 20 m, 45 m up', 'y5', '20', 14.15, [45]), ('6-element Yagi, 20 m, 20 m up', 'y6', '20', 14.15, [20]), ('6-element Yagi, 20 m, 45 m up', 'y6', '20', 14.15, [45]),
         ('8-element Yagi, 20 m, 20 m up', 'y8', '20', 14.15, [20]), ('8-element Yagi, 20 m, 45 m up', 'y8', '20', 14.15, [45]), ('Stack of two 5-element Yagis, 20 m, 20 and 40 m up', 'y5', '20', 14.15, [20, 40]),
         ('Dipole, 20 m, 20 m up', 'dip', '20', 14.15, [20]), ('Dipole, 80 m, 30 m up', 'dip', '80', 3.65, [30])]
ELS = (5, 10, 20, 40, 60); DIRS = (('front', 0), ('side', 90), ('back', 180))


def model(kind, f, hs=None):
    """The antenna (or the stack) over flat average ground at the heights hs, or in free space without them. It fires along +y."""
    L, P = YAGI[kind]; lam = C / f; ctx = N.nec_context(); g = ctx.get_geometry(); mid = (P[0] + P[-1]) / 2; n = len(L); drv = 2 if n > 1 else 1
    for q, h in enumerate(hs or [0.0]):
        for i, (l, p) in enumerate(zip(L, P)): g.wire(q * n + i + 1, 21, -l * lam / 2, (p - mid) * lam, h, l * lam / 2, (p - mid) * lam, h, 0.00425 * lam, 1, 1)
    ctx.geometry_complete(1 if hs else 0)
    if hs: ctx.gn_card(2, 0, 13, 0.005, 0, 0, 0, 0)
    ctx.fr_card(0, 1, f, 0)
    for q in range(len(hs or [0])): ctx.ex_card(0, q * n + drv, 11, 0, 1, 0, 0, 0, 0, 0)
    return ctx


def sphere(ctx):
    ctx.rp_card(0, 89, 72, 0, 5, 0, 0, 1.0, 90.0, 1.0, 5.0, 0, 0)
    return np.array(ctx.get_radiation_pattern(0).get_gain()).reshape(89, 72)[::-1]   # el 1..89 by rows, azimuth off the front 0, 5, ... by columns


def boom_plane(kind, f=14.15):
    """Free space, plane of the boom across the elements: gain in dBi every degree of the angle to the boom, 0 to 180."""
    ctx = model(kind, f); ctx.rp_card(0, 181, 1, 0, 5, 0, 0, 90.0, 90.0, -1.0, 0, 0, 0); return np.array(ctx.get_radiation_pattern(0).get_gain()).ravel()


if '--back' in sys.argv:
    for k in YAGI:
        if k != 'dip': g = boom_plane(k); print('%s: %.2f dBi, front to back %.1f dB | %s' % (k, g[0], g[0] - g[180], json.dumps([round(float(g[a] - g[0]), 1) for a in range(90, 181, 5)])))
    sys.exit()

from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, tab, column_tile, profile_shape, SITE


def page_lobe(pw, kind, band, hs):
    br, pg, errors, srv = open_app(pw, expose=('S', 'LOBE'), terrain=column_tile(profile_shape('flat'), *SITE)); set_site(pg, az='60'); set_antenna(pg, kind, band, '%g' % hs[0])
    if len(hs) > 1:
        add_antennas(pg, ['%g' % h for h in hs[1:]]); pg.check('#elSt'); pg.wait_for_timeout(300)
        for k in range(len(hs) - 1): pg.locator('#elMore label.stk input').nth(2 * k + 1).check(); pg.wait_for_timeout(300)
    tab(pg, 'v3', 2500); pg.click('#v3LobeBtn'); pg.wait_for_timeout(500)
    if len(hs) > 1: pg.select_option('#v3LobeAnt', 'st')
    for _ in range(9000):
        pg.wait_for_timeout(100)
        if pg.evaluate("(n) => !!(LOBE.data && LOBE.data.done && LOBE.mesh && (n < 2 || LOBE.i === 'st'))", len(hs)): break
    pg.wait_for_timeout(500); t = pg.evaluate("({ az: LOBE.data.az.map(a => (a - S.az + 360) % 360), mesh: LOBE.mesh.map(g => Array.from(g)), i: String(LOBE.i) })"); br.close(); srv.shutdown()
    assert len(hs) == 1 or t['i'] == 'st'; return np.array(t['mesh'])[np.argsort(t['az'])].T[:89]


if __name__ == '__main__':
    out = {}; cuts = {}; only = [a for a in sys.argv[1:] if not a.startswith('-')]
    print('dB under the maximum of each lobe, page / NEC (difference). * : NEC more than 30 dB under its maximum there; left out of the rms and of the worst point\n')
    with sync_playwright() as pw:
        for label, kind, band, f, hs in CASES:
            if only and not any(o in label for o in only): continue
            nec = sphere(model(kind, f, hs)); tool = page_lobe(pw, kind, band, hs)
            print(label); print('   maximum: page %.1f dBi, NEC %.1f dBi' % (tool.max(), nec.max())); cuts[label] = dict(kind=kind, band=band, heights=hs, max=float(nec.max()))
            for n, az in DIRS:
                a = tool[[e - 1 for e in ELS], az // 5] - tool.max(); b = nec[[e - 1 for e in ELS], az // 5] - nec.max(); d = a - b; w = b > -30; cuts[label][n] = [round(float(x), 2) for x in b]
                print('   %-5s ' % n + '  '.join('%6.1f / %6.1f (%+5.1f)%s' % (x, y, x - y, ' ' if ww else '*') for x, y, ww in zip(a, b, w)) + '   rms %.2f, worst %.1f' % (np.sqrt(np.mean(d[w] ** 2)) if w.any() else 0, np.abs(d[w]).max() if w.any() else 0))
            w = (nec > nec.max() - 20); d = (tool - tool.max()) - (nec - nec.max()); el = np.arange(1, 90)[:, None]
            print('   whole lobe where NEC is within 20 dB of its maximum, rms / worst: ' + ' | '.join('%d-%d: %.1f / %.1f' % (lo, hi, np.sqrt(np.mean(d[w & (el >= lo) & (el <= hi)] ** 2)), np.abs(d[w & (el >= lo) & (el <= hi)]).max()) for lo, hi in ((1, 35), (36, 65), (66, 89))) + ' | spread over azimuth at 89 degrees: %.2f dB (NEC %.2f)\n' % (tool[88].max() - tool[88].min(), nec[88].max() - nec[88].min()), flush=True)
            out[label] = dict(tool=np.round(tool, 3).tolist(), nec=np.round(nec, 3).tolist())
    if not only: json.dump(out, open(os.path.join(HERE, 'az_cuts.json'), 'w')); json.dump(cuts, open(os.path.join(HERE, 'az_cuts_nec.json'), 'w'), indent=0)
