"""The four independent cases against the referee (see four_cases.js). Source without directivity for the error; the curve of
the 5-element Yagi, as the page draws it, for the teeth and the peak. Everything from 36 to 89.5 degrees unless it says otherwise.
    python four_report.py > results_four.txt"""
import json, os, numpy as np
os.chdir(os.path.dirname(os.path.abspath(__file__)))
def avg(x, v, deg):
    p = 10 ** (np.array(v) / 10); n = int(round(deg / (x[1] - x[0]))) // 2; return 10 * np.log10(np.array([p[max(0, i - n):i + n + 1].mean() for i in range(len(p))]))
def tooth(v, ok):          # a point against the mean of its two neighbours, 0.25 degrees apart
    return np.abs(v[1:-1] - (v[:-2] + v[2:]) / 2)[ok[1:-1]].max()
C = json.load(open('cases_four.json')); R = json.load(open('ref_four.json')); ra = np.array(R['ang'])
a = np.arange(1, 361) / 4; s = (a >= 36) & (a <= 89.5); names = (('whole', 'whole profile (before)'), ('variant', 'near fine, far d/200'), ('cut', 'cut at the near limit'))
for c, mom in zip(C, R['mom']):
    ref = np.interp(a, ra, avg(ra, mom, 1.25)); w = 10 ** (ref[s] / 10); ok = ref[s] > ref[s].max() - 15
    print('%s, 5-element Yagi %d m up, %.2f MHz (near limit %d m; forward points kept: %d, %d, %d)' % (c['name'], c['h'], c['f'], c['nearLimit'], *[len(c['kept'][k]) for k, _ in names]))
    if 'below35' in c: print('  the exported case reproduces below 35 deg within %.3f dB' % c['below35'])
    print('  referee itself: largest tooth of its 1.25 deg average %.2f dB' % tooth(ref[s], ok))
    for k, label in names:
        p = np.array(c['plain'][k]); y = np.array(c['yagi'][k]); d = p[s] - ref[s]; oy = y[s] > y[s].max() - 15; i = int(np.argmax(y)); j = int(np.argmax(np.where(s, y, -99)))
        print('  %-24s error rms %.2f largest %.2f dB | tooth %.2f (Yagi curve) %.2f (plain source) | peak %.1f dBi at %.2f deg | highest above 36: %.1f dBi at %.2f deg, where the plain source is %+.1f dB from the referee'
              % (label, np.sqrt((w * d * d).sum() / w.sum()), np.abs(d[ok]).max(), tooth(y[s], oy), tooth(p[s], ok), y[i], a[i], y[j], a[j], p[j] - ref[j]))
    print()
