"""Sea followed by land: engine.js with the sea on its own stretch (and the older "sea for ever from the first shore") against mom_v.py. See README."""
import json, os, sys, time, numpy as np
from mom_v import solve
cs=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sea_land_cases.json'))); sel=[int(v) for v in sys.argv[1:]] or range(len(cs))
for i in sel:
    c=cs[i]; lam=299.79/c['f']; ang=np.array(c['ang'],float); xs=np.array(c['xs']); zs=np.array(c['zs'])
    back=max(40*lam,600); ext=max(60*lam, 1500)
    X=np.concatenate([[-back],xs,[xs[-1]+ext]]); Z=np.concatenate([[zs[0]],zs,[zs[-1]]])
    t=time.time(); F,N=solve(X,Z,c['h'],c['f'],ang,sea=[tuple(q) for q in c['sea']],taper=20*lam,pol=c['pol'])
    m=20*np.log10(F); pe=20*np.log10(np.array(c['pe'])); old=20*np.log10(np.maximum(np.array(c['old']),1e-9))
    lo=ang>=5; P=F[lo]**2; wgt=P/P.sum()
    r=lambda a: (np.sqrt(np.mean((a[lo]-m[lo])**2)), np.max(np.abs(a[lo]-m[lo])), np.sqrt(np.sum(wgt*(a[lo]-m[lo])**2)))
    print(f"{c['name']} · {c['pol']} · {c['f']} MHz · h {c['h']} m · N={N} · {time.time()-t:.0f}s   sea on its stretch rms {r(pe)[0]:.2f} max {r(pe)[1]:.2f} weighted {r(pe)[2]:.2f} | sea for ever rms {r(old)[0]:.2f} max {r(old)[1]:.2f} weighted {r(old)[2]:.2f}  (5..35 deg)")
    pick=[2,3,5,7,10,15,20,25,30,35]; ix=[list(ang).index(a) for a in pick]
    print('   ang  '+''.join(f'{a:6d}' for a in pick)); print('   MoM  '+''.join(f'{m[j]:6.1f}' for j in ix)); print('   new  '+''.join(f'{pe[j]:6.1f}' for j in ix)); print('   old  '+''.join(f'{old[j]:6.1f}' for j in ix)); sys.stdout.flush()
