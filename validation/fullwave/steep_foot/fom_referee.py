"""Referee for fom_cases.js: one factorisation per ground and band (mom_many.py), then the four heights.

    python fom_referee.py              everything not done yet, smallest first; results are kept in ref_fom.json as they come
    python fom_referee.py 9000         only the grounds with up to 9000 unknowns
"""
import json, os, sys, time
import numpy as np
from mom_many import Ground
here = os.path.dirname(os.path.abspath(__file__)); cases = json.load(open(os.path.join(here, 'cases_fom.json')))
path = os.path.join(here, 'ref_fom.json'); done = json.load(open(path)) if os.path.exists(path) else {}
limit = int(sys.argv[1]) if len(sys.argv) > 1 else 10 ** 9
groups = {}; g = None
for c in cases: groups.setdefault(c['ground'] + ' ' + c['band'], []).append(c)
size = lambda cs: (np.hypot(np.diff(cs[0]['X']), np.diff(cs[0]['Z'])).sum()) / (299.792458 / cs[0]['f'] / 10)
for key in sorted(groups, key=lambda k: size(groups[k])):
    cs = groups[key]
    if all('%s %s' % (key, c['hw']) in done for c in cs) or size(cs) > limit: continue
    g = None          # let go of the previous matrix before building the next
    lam = 299.792458 / cs[0]['f']; t = time.time(); g = Ground(cs[0]['X'], cs[0]['Z'], cs[0]['f'], taper=20 * lam, pol='h')
    for c in cs: done['%s %s' % (key, c['hw'])] = dict(N=int(g.N), mom=[round(float(v), 3) for v in 20 * np.log10(np.maximum(g.array(c['h'], c['all']), 1e-9))])
    json.dump(done, open(path, 'w')); print(key, 'N', g.N, '%.0f s' % (time.time() - t)); sys.stdout.flush()
