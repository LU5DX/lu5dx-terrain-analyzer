#!/usr/bin/env python3
"""Three-way check: full-wave solution (mom.py) as the referee, against engine.js and against OpenHFTA.
Needs numpy, scipy, node, and ../openhfta_results.csv (made by ../dump_openhfta.py). Takes a few minutes.
The full-wave fields are cached in mom_cache.json."""
import numpy as np, json, csv, subprocess, sys, os
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here); V = os.path.dirname(here)
from mom import solve
A = np.arange(0.25, 35.01, 0.25); GA = np.maximum(np.arange(-0.25, 35.51, 0.25), 0.01)
def prof(name):
    L = open(f'{V}/profiles/{name}').read().split('\n')[1:]; p = np.array([[float(v) for v in l.split()] for l in L if l.strip()]); return p[:, 0], p[:, 1]
def simplify(x, z, tol):
    """Douglas-Peucker: keep only the points that deviate more than tol from the line through their neighbours"""
    keep = np.zeros(len(x), bool); keep[0] = keep[-1] = True; st = [(0, len(x) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        d = np.abs(z[a+1:b] - (z[a] + (z[b] - z[a]) * (x[a+1:b] - x[a]) / (x[b] - x[a]))) * np.cos(np.arctan2(z[b] - z[a], x[b] - x[a])); m = d.argmax()
        if d[m] > tol: keep[a + 1 + m] = True; st += [(a, a + 1 + m), (a + 1 + m, b)]
    return x[keep], z[keep]
names = ['flat.PRO', 'hill.PRO', 'cliff.PRO', 'bluff_loanco.PRO', 'slope_down3.PRO', 'slope_up2.PRO', 'rolling.PRO', 'PR1T-torre1-270.00.PRO', 'PR1T-torre1-30.00.PRO']
combos = [(14.2, 20.0), (14.2, 10.0), (7.1, 20.0)]
ext = lambda x, z: (np.concatenate([[-1500.0], x, [7000.0]]), np.concatenate([[z[0]], z, [z[-1]]]))   # flat ground behind and beyond
cache = os.path.join(here, 'mom_cache.json'); mom = json.load(open(cache)) if os.path.exists(cache) else {}
for n in names:
    for f, h in combos:
        key = f'{n}|{f}|{h}'
        if key not in mom: mom[key] = solve(*ext(*prof(n)), h, f, GA)[0].tolist(); json.dump(mom, open(cache, 'w')); print('full-wave solved:', key, flush=True)
hfta = {(r[0], float(r[1]), float(r[2]), r[3]): np.array([float(v) for v in r[4:]]) for r in list(csv.reader(open(f'{V}/openhfta_results.csv')))[1:]}
cases = []
for n in names:
    x, z = prof(n)
    for f, h in combos:
        for tag, tol in (('raw', 0), ('simp', 299.792458 / f / 8)):
            xs, zs = ext(*((x, z) if tol == 0 else simplify(x, z, tol))); cases.append(dict(id=f'{n}|{f}|{h}|{tag}', xs=xs.tolist(), zs=zs.tolist(), h=h, f=f, angles=GA.tolist()))
json.dump(cases, open(os.path.join(here, 'cases.json'), 'w')); subprocess.run(['node', os.path.join(here, 'dump_engine.js')], check=True); eng = json.load(open(os.path.join(here, 'engine_out.json')))
# everything is shown the way HFTA shows it (dipole pattern, 5-bin average), so the three are compared on equal terms
show = lambda F: 20 * np.log10(np.maximum(np.convolve(np.asarray(F) * 1.281 * np.cos(np.radians(GA) * 2 / 3), np.ones(5) / 5, 'valid'), 1e-6))
def rms(a, ref): m = (A >= 2) & (ref > ref.max() - 20); d = a[m] - ref[m]; return float(np.sqrt((d ** 2).mean()))
print('\nrms difference from the full-wave solution, dB (2 to 35 deg, points within 20 dB of the peak, mean of 3 cases)')
print(f"{'profile':26s} {'engine, raw profile':>20s} {'engine, simplified':>20s} {'OpenHFTA':>10s}"); tot = np.zeros(3)
for n in names:
    r = np.array([[rms(show(eng[f'{n}|{f}|{h}|raw']), show(mom[f'{n}|{f}|{h}'])), rms(show(eng[f'{n}|{f}|{h}|simp']), show(mom[f'{n}|{f}|{h}'])), rms(hfta[(n, f, h, '1')], show(mom[f'{n}|{f}|{h}']))] for f, h in combos])
    m = np.sqrt((r ** 2).mean(axis=0)); tot += m ** 2; print(f'{n:26s} {m[0]:20.2f} {m[1]:20.2f} {m[2]:10.2f}')
print(f"{'all profiles':26s} " + ' '.join(f'{v:{w}.2f}' for v, w in zip(np.sqrt(tot / len(names)), (20, 20, 10))))
