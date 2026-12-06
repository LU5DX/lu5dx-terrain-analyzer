import json, numpy as np, sys
sys.path.insert(0,'.')
from scipy.special import hankel2
from scipy.linalg import lu_factor, lu_solve
from mom import resample, ETA
c=json.load(open('../cases/lp1h-la-escondida-az40-80m-caso.json')); fw=c['profile']['forward']; bk=c['profile']['back']
pts=sorted([(d,h) for d,h in fw]+[(d,h) for d,h in bk]); xs=np.array([p[0] for p in pts]); zs=np.array([p[1] for p in pts])
EXT=3000.; xs=np.concatenate([[xs[0]-EXT],xs,[xs[-1]+EXT]]); zs=np.concatenate([[zs[0]],zs,[zs[-1]]])
f=float(sys.argv[1]) if len(sys.argv)>1 else 3.65; lam=299.792458/f; k=2*np.pi/lam
mx,mz,dl=resample(xs,zs,lam/10); N=len(mx); print('N',N,file=sys.stderr)
R=np.hypot(mx[:,None]-mx[None,:],mz[:,None]-mz[None,:]); np.fill_diagonal(R,1.0)
Z=(k*ETA/4)*dl[None,:]*hankel2(0,k*R); idx=np.arange(N)
Z[idx,idx]=(k*ETA/4)*dl*(1-2j/np.pi*np.log(1.781072418*k*dl/(4*np.e)))
taper=2000.; t=np.clip((mx.min()+taper-mx)/taper,0,1)+np.clip((mx-(mx.max()-taper))/taper,0,1); Z[idx,idx]+=3000*t**2
lu=lu_factor(Z)
ang=np.arange(0.25,35.01,0.25); psi=np.radians(ang); ux=np.cos(psi); uz=np.sin(psi); z0=np.interp(0.,xs,zs)
out={}
for h in range(int(sys.argv[2]) if len(sys.argv)>2 else 40, (int(sys.argv[3]) if len(sys.argv)>3 else 70)+1):
    S=np.array([0.,z0+h]); V=-(k*ETA/4)*hankel2(0,k*np.hypot(mx-S[0],mz-S[1])); J=lu_solve(lu,V)
    ph=np.exp(1j*k*((mx[None,:]-S[0])*ux[:,None]+(mz[None,:]-S[1])*uz[:,None])); out[h]=np.abs(1+ph@(J*dl)).tolist()
json.dump({'angles':ang.tolist(),'field':out},open(f'mom_{f}.json','w'))
