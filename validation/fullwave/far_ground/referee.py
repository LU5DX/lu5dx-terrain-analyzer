"""Referee for the cases of this folder: the method of moments of ../mom_v.py over the whole profile, every 0.05 degrees from
30 to 89.75 (the far ground puts a ripple of a fraction of a degree on the field; the reports average it over 1.25 degrees).
    python referee.py hill | real | four        reads cases_<set>.json, writes ref_<set>.json"""
import json, os, sys, time
import numpy as np
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, '..'))
from mom_v import solve
name = sys.argv[1]; C = json.load(open(os.path.join(here, 'cases_%s.json' % name))); ang = np.arange(30, 89.76, 0.05); out = []
for c in C:
    t = time.time(); F, N = solve(np.array(c['X']), np.array(c['Z']), c['h'], c['f'], ang, taper=20 * 299.792458 / c['f'], pol='h', ground=tuple(c.get('ground', (13, 0.005))))
    out.append((20 * np.log10(np.maximum(F, 1e-9))).round(3).tolist()); print(c['name'], c['f'], c['h'], N, '%.0f s' % (time.time() - t), flush=True)
json.dump(dict(ang=ang.round(2).tolist(), mom=out), open(os.path.join(here, 'ref_%s.json' % ('hill_all' if name == 'hill' else name)), 'w'))
