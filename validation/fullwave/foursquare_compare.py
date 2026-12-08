"""4 Square over terrain: engine.js (one source at the centre with the array factor as its pattern) against mom_v.py with the
elements each on its own spot along the firing diagonal: rear (0 deg), the middle pair (-90 deg, twice the current), front (-180 deg).
Behind the array the ground is taken level. See README."""
import json, os, sys, time, numpy as np
from mom_v import solve
cs=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'foursquare_cases.json'))); sel=[int(v) for v in sys.argv[1:]] or range(len(cs))
for i in sel:
    c=cs[i]; lam=299.792458/c['f']; ang=np.array(c['ang'],float); xs=np.array(c['xs']); zs=np.array(c['zs']); d=lam*np.sqrt(2)/4
    back=max(40*lam,600); ext=max(60*lam, 1500)
    X=np.concatenate([[-back],xs,[xs[-1]+ext]]); Z=np.concatenate([[zs[0]],zs,[zs[-1]]])
    t=time.time(); kw=dict(far_from=c['far'],taper=20*lam,cplx=True)
    Fr,N=solve(X,Z,c['h'],c['f'],ang,src_x=-d/2,**kw); Fm,_=solve(X,Z,c['h'],c['f'],ang,src_x=0.0,**kw); Ff,_=solve(X,Z,c['h'],c['f'],ang,src_x=d/2,**kw)
    F=np.abs(Fr-2j*Fm-Ff)/(2*(1+np.sin(np.pi/(2*np.sqrt(2)))))
    m=20*np.log10(F); pe=20*np.log10(np.array(c['pe']))
    lo=ang>=5; P=F[lo]**2; wgt=P/P.sum(); e=pe[lo]-m[lo]
    print(f"{c['name']} · {c['f']} MHz · centre {c['h']} m · side {lam/4:.1f} m · N={N} · {time.time()-t:.0f}s   one source at the centre: rms {np.sqrt(np.mean(e**2)):.2f} max {np.max(np.abs(e)):.2f} weighted {np.sqrt(np.sum(wgt*e**2)):.2f}  (5..35 deg)")
    pick=[2,3,5,7,10,15,20,25,30,35]; ix=[list(ang).index(a) for a in pick]
    print('   ang  '+''.join(f'{a:6d}' for a in pick)); print('   MoM  '+''.join(f'{m[j]:6.1f}' for j in ix)); print('   tool '+''.join(f'{pe[j]:6.1f}' for j in ix)); sys.stdout.flush()
