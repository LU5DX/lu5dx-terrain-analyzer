"""Whole spheres in NEC-2 over flat average ground, for the 3D lobe: gain in dBi at elevations 1 to 89 and every 5 degrees of
azimuth off the front. Writes lobe3d_nec.json.      python lobe3d_models.py"""
import sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from high_angle_models import C, yagi, four_square
def sphere(ctx):
    ctx.rp_card(0, 89, 72, 0, 5, 0, 0, 1.0, 90.0, 1.0, 5.0, 0, 0)
    g = np.array(ctx.get_radiation_pattern(0).get_gain()).reshape(89, 72)   # theta 1..89 (el 89..1), phi 90 + 5k
    return g[::-1]            # el 1..89 by rows, azimuth off the front 0, 5, ... by columns
out = {}
f = 14.15; lam = C / f
for n in ('3m', '5m'):
    for hw in (0.75, 2.12):
        out['y%s %.2f' % (n, hw)] = sphere(yagi(n, f, hw * lam)).tolist()
f = 3.65; lam = C / f
out['sq 0.05'] = sphere(four_square(f, 0.05 * lam)).tolist()
json.dump(out, open(os.path.join(HERE, 'lobe3d_nec.json'), 'w'))
for k, g in out.items():
    g = np.array(g); i = np.unravel_index(g.argmax(), g.shape); print(k, 'peak %.1f dBi at el %d az %d' % (g.max(), i[0] + 1, i[1] * 5), '| zenith-ish (el 89) over azimuth: min %.1f max %.1f' % (g[88].min(), g[88].max()), '| front/back at el of peak %.1f' % (g[i[0], 0] - g[i[0], 36]))
