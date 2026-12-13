"""NEC-2 models of the antennas of the tool, for their patterns at high angles (pip install PyNEC).

The patterns of ANTENNAS in engine.js were set with low angles in mind; since v0.90 they are used up to 89 degrees.
This file builds one plain model of each kind and writes high_angles_nec.json with, for each one:
  fs       free space: gain in dBi against elevation, 0 to 90 degrees, in the vertical plane the tool works in
  ground   over flat average ground (Sommerfeld-Norton, eps 13, sigma 0.005 S/m): gain in dBi from 1 to 89 degrees, at a few heights
high_angles_compare.js sets the tool beside it.

Yagis: reflector, driven element and directors of round tube 0.0085 wavelengths thick, lengths and spacings after NBS
Technical Note 688 (booms of 0.4, 0.8 and 1.2 wavelengths) and plain steps between and beyond them. They are ordinary
designs, not the ones any one maker sells: another design of the same number of elements has a somewhat different pattern.
"""
import json, os
import numpy as np, PyNEC as N
C = 299.792458; GROUND = (13, 0.005)
# number of elements: (lengths in wavelengths, reflector first; positions along the boom in wavelengths)
YAGI = {
    2: ([0.500, 0.470], [0, 0.15]),
    3: ([0.482, 0.466, 0.442], [0, 0.2, 0.4]),
    4: ([0.482, 0.466, 0.432, 0.428], [0, 0.2, 0.4, 0.6]),
    5: ([0.482, 0.466, 0.428, 0.424, 0.428], [0, 0.2, 0.4, 0.6, 0.8]),
    6: ([0.482, 0.466, 0.428, 0.420, 0.420, 0.428], [0, 0.2, 0.45, 0.7, 0.95, 1.2]),
    8: ([0.482, 0.466, 0.428, 0.420, 0.420, 0.420, 0.420, 0.428], [0, 0.2, 0.45, 0.7, 0.95, 1.2, 1.45, 1.7]),
}

# The same elements on a shorter (2 elements: longer) boom, scaled so that the forward gain in free space is the one the tool
# takes for that antenna (5.5, 7.0, 8.5, 9.5, 11.0 and 12.0 dBi): "m" designs. The NBS ones above give 6.3 to 13.0 dBi.
MATCH = {2: 1.2, 3: 0.3, 4: 0.5, 5: 0.5, 6: 0.6, 8: 0.7}
for n, sc in MATCH.items(): YAGI['%dm' % n] = (YAGI[n][0], [p * sc for p in YAGI[n][1]])


def ctx_done(ctx, f, ground):
    ctx.geometry_complete(1 if ground else 0)
    if ground: ctx.gn_card(2, 0, ground[0], ground[1], 0, 0, 0, 0)
    ctx.fr_card(0, 1, f, 0)


def gains(ctx, el):
    """Total gain in dBi at the elevations el (degrees), looking along +y."""
    out = []
    for e in el:
        ctx.rp_card(0, 1, 1, 0, 5, 0, 0, 90.0 - e, 90.0, 0, 0, 0, 0); out.append(float(np.array(ctx.get_radiation_pattern(len(out)).get_gain()).ravel()[0]))
    return out


def yagi(n, f, h=None):
    lam = C / f; L, P = YAGI[n]; ctx = N.nec_context(); g = ctx.get_geometry(); z = h if h is not None else 0.0
    mid = (P[0] + P[-1]) / 2          # the height and the place of the antenna are those of the middle of its boom
    for i, (l, p) in enumerate(zip(L, P)): g.wire(i + 1, 21, -l * lam / 2, (p - mid) * lam, z, l * lam / 2, (p - mid) * lam, z, 0.00425 * lam, 1, 1)
    ctx_done(ctx, f, GROUND if h is not None else None); ctx.ex_card(0, 2, 11, 0, 1, 0, 0, 0, 0, 0); return ctx


def dipole(f, h=None):
    lam = C / f; ctx = N.nec_context(); g = ctx.get_geometry(); z = h if h is not None else 0.0
    g.wire(1, 21, -0.24 * lam, 0, z, 0.24 * lam, 0, z, 0.001, 1, 1); ctx_done(ctx, f, GROUND if h is not None else None); ctx.ex_card(0, 1, 11, 0, 1, 0, 0, 0, 0, 0); return ctx


def delta(f, base=None, perim=1.05):
    lam = C / f; s = perim * lam / 3; H = s * np.sqrt(3) / 2; ctx = N.nec_context(); g = ctx.get_geometry(); z = base if base is not None else 0.0
    A = (-s / 2, 0, z); B = (s / 2, 0, z); T = (0, 0, z + H)
    g.wire(1, 21, *A, *B, 0.001, 1, 1); g.wire(2, 21, *B, *T, 0.001, 1, 1); g.wire(3, 21, *T, *A, 0.001, 1, 1)
    ctx_done(ctx, f, GROUND if base is not None else None); ctx.ex_card(0, 1, 11, 0, 1, 0, 0, 0, 0, 0); return ctx


def vertical(g, tag, x, y, base, lam, nrad=4):
    """A quarter-wave vertical with quarter-wave radials at the height of its base. Returns the tag of the vertical wire; fed at its first segment."""
    q = lam / 4 * 0.97; g.wire(tag, 11, x, y, base, x, y, base + q, 0.001, 1, 1)
    for k in range(nrad): a = 2 * np.pi * (k + 0.5) / nrad; g.wire(tag + 1 + k, 11, x, y, base, x + q * np.cos(a), y + q * np.sin(a), base, 0.001, 1, 1)
    return tag


def elevated_vertical(f, base):
    lam = C / f; ctx = N.nec_context(); g = ctx.get_geometry(); vertical(g, 1, 0, 0, base, lam); ctx_done(ctx, f, GROUND); ctx.ex_card(0, 1, 1, 0, 1, 0, 0, 0, 0, 0); return ctx


def ground_vertical(f, nrad=32):
    """Quarter-wave vertical at ground level. NEC-2 cannot bury wires: the radials lie 5 cm above the ground."""
    lam = C / f; ctx = N.nec_context(); g = ctx.get_geometry(); vertical(g, 1, 0, 0, 0.05, lam, nrad); ctx_done(ctx, f, GROUND); ctx.ex_card(0, 1, 1, 0, 1, 0, 0, 0, 0, 0); return ctx


def four_square(f, base):
    """Four of the elevated verticals on a quarter-wave square, firing along +y (a diagonal), with currents of equal size at
    0, -90, -90 and -180 degrees. The currents are forced: the admittance matrix of the four feeds is found first.
    The radials of neighbours cross, so each element stands 0.25 m higher than the one before: the wires do not touch."""
    lam = C / f; pos = [(0, -lam / 4 / np.sqrt(2)), (-lam / 4 / np.sqrt(2), 0), (lam / 4 / np.sqrt(2), 0), (0, lam / 4 / np.sqrt(2))]
    want = np.array([1, np.exp(-1j * np.pi / 2), np.exp(-1j * np.pi / 2), np.exp(-1j * np.pi)])                                    # the back element leads
    def build(volts):
        ctx = N.nec_context(); g = ctx.get_geometry()
        for i, (x, y) in enumerate(pos): vertical(g, 10 * i + 1, x, y, base + 0.25 * i, lam)
        ctx_done(ctx, f, GROUND)
        for i, v in enumerate(volts):
            if abs(v) > 0: ctx.ex_card(0, 10 * i + 1, 1, 0, v.real, v.imag, 0, 0, 0, 0)
        return ctx
    Y = np.zeros((4, 4), complex)
    for j in range(4):
        v = np.zeros(4, complex); v[j] = 1; ctx = build(v); ctx.xq_card(0); sc = ctx.get_structure_currents(0)
        tags = np.array(sc.get_current_segment_tag()); segs = np.array(sc.get_current_segment_number()); cur = np.array(sc.get_current())
        for i in range(4): Y[i, j] = cur[tags == 10 * i + 1][0]          # first segment of each vertical: its feed
    return build(np.linalg.solve(Y, want))


if __name__ == '__main__':
    out = {}; el_fs = list(range(0, 91)); el_g = list(range(1, 90)); f = 14.15; lam = C / f
    for n in YAGI:
        out['y%s' % n] = dict(fs=gains(yagi(n, f), el_fs), ground={'%.1f' % hw: gains(yagi(n, f, hw * lam), el_g) for hw in (0.5, 1.0, 2.0)}, f=f)
    out['dip'] = dict(fs=gains(dipole(f), el_fs), ground={'%.1f' % hw: gains(dipole(f, hw * lam), el_g) for hw in (0.5, 1.0, 2.0)}, f=f)
    out['dl'] = dict(fs=gains(delta(f), el_fs), ground={'%.2f' % hw: gains(delta(f, hw * lam), el_g) for hw in (0.14, 0.5, 1.0)}, f=f)          # heights of the base
    fv = 7.1; lv = C / fv
    out['ve'] = dict(ground={'%.2f' % hw: gains(elevated_vertical(fv, hw * lv), el_g) for hw in (0.05, 0.12, 0.24)}, f=fv)                      # base at 2, 5 and 10 m on 40 m
    out['vg'] = dict(ground={'0.00': gains(ground_vertical(fv), el_g)}, f=fv)
    out['sq'] = dict(ground={'%.2f' % hw: gains(four_square(fv, hw * lv), el_g) for hw in (0.05, 0.12)}, f=fv)
    json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'high_angles_nec.json'), 'w'))
    for k, v in out.items(): print(k, 'free space, forward: %.2f dBi' % v['fs'][0] if 'fs' in v else '', {h: round(max(g), 2) for h, g in v['ground'].items()})
