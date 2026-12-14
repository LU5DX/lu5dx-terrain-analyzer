"""Page-like curves (rays, 1.25 degree average) with each far tolerance against the referee averaged over 1.25 degrees.
    python scan_report.py > results_scan.txt"""
import json, os, numpy as np
os.chdir(os.path.dirname(os.path.abspath(__file__)))
def avg(x, v, deg):
    p = 10 ** (np.array(v) / 10); n = int(round(deg / (x[1] - x[0]))) // 2; return 10 * np.log10(np.array([p[max(0, i - n):i + n + 1].mean() for i in range(len(p))]))
a = np.arange(0.25, 90.001, 0.25); s = (a >= 36) & (a <= 89.5)
for title, cf, ff, rf in (('hillside in front, 20 m (18 cases)', 'cases_hill.json', 'scan_hill.json', 'ref_hill_all.json'), ('hillside in front, 80 m (18 cases)', 'cases_hill.json', 'scan_hill.json', 'ref_hill_all.json'), ('real profiles, whole length (21 cases)', 'cases_real.json', 'scan_real.json', 'ref_real.json')):
    C = json.load(open(cf)); F = json.load(open(ff)); R = json.load(open(rf)); ra = np.array(R['ang']); T = {}
    for c, fz, mom in zip(C, F, R['mom']):
        if (title.startswith('hillside in front, 20') and c['f'] < 5) or (title.startswith('hillside in front, 80') and c['f'] > 5): continue
        ref = np.interp(a, ra, avg(ra, mom, 1.25)); w = 10 ** (ref[s] / 10); ok = ref[s] > ref[s].max() - 15
        base = {'whole profile': c['whole'], 'cut (5 deg rule)': c['cut'], 'flat ground': c['flat']} if 'whole' in c else {'whole profile': c['rays']['99999'], 'cut at 1 km': c['rays']['1000']}
        for k in list(base) + [x for x in fz if not x.startswith('n ')]:
            p = avg(a, base[k] if k in base else fz[k], 1.25); d = p[s] - ref[s]; vv = p[s]; j = np.abs(vv[1:-1] - (vv[:-2] + vv[2:]) / 2)[ok[1:-1]].max()
            T.setdefault(k, []).append((np.sqrt((w * d * d).sum() / w.sum()), np.abs(d[ok]).max(), j, 'PR1T' in c['name'], 'LP1H' in c['name'], fz.get('n ' + k, 0)))
    print(title + ': against the referee averaged over 1.25 deg, 36-89.5 deg')
    for k in T:
        v = np.array(T[k]); print('  %-17s rms median %.2f worst %.2f | largest median %.2f worst %.2f | points median %d' % (k if ' ' in k else 'far ' + k, np.median(v[:, 0]), v[:, 0].max(), np.median(v[:, 1]), v[:, 1].max(), np.median(v[:, 5])) + ('' if not v[:, 4].any() else ' | PR1T rms %.2f / %.2f | LP1H az 300: rms %.2f / %.2f, largest tooth %.2f dB' % (np.median(v[v[:, 3] == 1, 0]), v[v[:, 3] == 1, 0].max(), np.median(v[v[:, 4] == 1, 0]), v[v[:, 4] == 1, 0].max(), v[v[:, 4] == 1, 2].max())))
