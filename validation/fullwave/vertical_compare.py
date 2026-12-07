"""Vertical polarisation: engine.js (full wave and rays) against the boundary-integral reference mom_v.py. See README."""
import json, os, sys, time, numpy as np
from mom_v import solve
cs=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vertical_cases.json'))); sel=[int(v) for v in sys.argv[1:]] or range(len(cs))
for i in sel:
    c=cs[i]; lam=299.79/c['f']; ang=np.array(c['ang'],float); xs=np.array(c['xs']); zs=np.array(c['zs'])
    back=max(40*lam,1000); ext=max(60*lam, 2500)
    X=np.concatenate([[-back],xs,[xs[-1]+ext]]); Z=np.concatenate([[zs[0]],zs,[zs[-1]]])
    t=time.time(); F,N=solve(X,Z,c['h'],c['f'],ang,far_from=c['far'],taper=20*lam)
    m=20*np.log10(F); pe=20*np.log10(np.array(c['pe'])); ray=20*np.log10(np.maximum(np.array(c['ray']),1e-9))
    lo=ang>=5
    r=lambda a: (np.sqrt(np.mean((a[lo]-m[lo])**2)), np.max(np.abs(a[lo]-m[lo])))
    print(f"{c['name']} · {c['f']} MHz · h {c['h']} m · N={N} · {time.time()-t:.0f}s   PE rms {r(pe)[0]:.2f} max {r(pe)[1]:.2f} | rays rms {r(ray)[0]:.2f} max {r(ray)[1]:.2f}  (5..35 deg)")
    pick=[2,3,5,7,10,15,20,25,30,35]; ix=[list(ang).index(a) for a in pick]
    print('   ang  '+''.join(f'{a:6d}' for a in pick)); print('   MoM  '+''.join(f'{m[j]:6.1f}' for j in ix)); print('   PE   '+''.join(f'{pe[j]:6.1f}' for j in ix)); print('   rays '+''.join(f'{ray[j]:6.1f}' for j in ix)); sys.stdout.flush()
