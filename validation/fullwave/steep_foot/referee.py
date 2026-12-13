"""Referee for the cases of this folder: the method of moments of ../mom_v.py on the same ground.

    python referee.py foot | high | synthetic        reads cases_<set>.json, writes ref_<set>.json

The directive source is three line sources on a level boom, a quarter wave apart, weights 1 2 1 and 90 degrees
from one to the next: its field is the sum of three solutions, each referred to the same point.
"""
import json, os, sys, time
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, '..'))
from mom_v import solve

name = sys.argv[1]
cases = json.load(open(os.path.join(here, 'cases_%s.json' % name))); out = []
for q, c in enumerate(cases):
    lam = 299.792458 / c['f']; ang = np.array(c['ang'], float); X = np.array(c['X']); Z = np.array(c['Z']); t = time.time()
    if c['src'] == 'arr':
        F = 0; z0 = np.interp(0.0, X, Z)
        for m, w in ((-1, 1), (0, 2), (1, 1)):
            sx = m * lam / 4; dz = np.interp(sx, X, Z) - z0        # the boom is level: each source keeps the height above the foot
            Fi, N = solve(X, Z, c['h'] - dz, c['f'], ang, taper=20 * lam, pol='h', src_x=sx, cplx=True)
            F = F + w * np.exp(-1j * m * np.pi / 2) * Fi * np.exp(-1j * 2 * np.pi / lam * dz * np.sin(np.radians(ang)))
        F = np.abs(F) / 4
    else:
        F, N = solve(X, Z, c['h'], c['f'], ang, taper=20 * lam, pol=c['pol'])
    out.append(dict(mom=[round(float(v), 3) for v in 20 * np.log10(np.maximum(F, 1e-9))], N=int(N)))
    print(q, c['name'], c['f'], c['src'], c['back'], N, '%.0f s' % (time.time() - t)); sys.stdout.flush()
json.dump(out, open(os.path.join(here, 'ref_%s.json' % name), 'w'))
