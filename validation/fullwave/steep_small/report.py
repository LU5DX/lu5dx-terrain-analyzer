import json,sys,numpy as np
def avg(x,v,deg):
    p=10**(np.array(v)/10); n=int(round(deg/(x[1]-x[0])))//2; return 10*np.log10(np.array([p[max(0,i-n):i+n+1].mean() for i in range(len(p))]))
def tooth(v,ok): return np.abs(v[1:-1]-(v[:-2]+v[2:])/2)[ok[1:-1]].max()
def load_refs():
    refs={}; b=json.load(open('ref_four.json')); ra=np.array(b['ang'])
    for key,m in zip(['Ushuaia 29:20','LP1H 270:45','LP1H 270:20','LP1H 290:45','LP1H 290:20','LP1H 330:45','LP1H 330:20'],b['mom']): refs[key]=(ra,m)
    for fn in ['ref_mine_305h20.json','ref_mine_290h45_305h45_295h20_295h45_300h45_300h20.json']:
        d=json.load(open(fn))
        for k,m in d['mom'].items():
            n,h=k.split(':'); key='LP1H %s:%s'%(n,h)
            if key not in refs: refs[key]=(np.array(d['ang']),m)
    for fn in ['ref_hill_mine.json','ref_bands_mine.json']:
        d=json.load(open(fn))
        for k,m in d['mom'].items(): refs[k]=(np.array(d['ang']),m)
    return refs
if __name__=='__main__':
    refs=load_refs(); out=json.load(open(sys.argv[1])); a=np.arange(1,361)/4; lo=float(sys.argv[2]) if len(sys.argv)>2 else 36; s=(a>=lo)&(a<=89.5)
    cands=list(out[0]['cand'].keys()); table={c:[] for c in cands}
    quiet=len(sys.argv)>3
    for row in out:
        key='%s:%g'%(row['name'],row['h']); ra,mom=refs[key]; ref=np.interp(a,ra,avg(ra,mom,1.25)); w=10**(ref[s]/10); ok=ref[s]>ref[s].max()-10; rt=tooth(ref[s],ok)
        if not quiet: print('%s, antenna at %g m (referee tooth %.2f)'%(row['name'],row['h'],rt))
        for c in cands:
            p=np.array(row['cand'][c]['plain']); y=np.array(row['cand'][c]['yagi']); d=p[s]-ref[s]; oy=y[s]>y[s].max()-10; j=int(np.argmax(np.where(s,y,-99)))
            rms=np.sqrt((w*d*d).sum()/w.sum()); mx=np.abs(d[ok]).max(); ty=tooth(y[s],oy)-rt; table[c].append((rms,mx,ty,y[j]))
            if not quiet: print('   %-46s rms %.2f  largest %.2f  tooth excess (Yagi) %+.2f  highest above %g: %.1f dBi at %.2f  | far points kept %d'%(c,rms,mx,ty,lo,y[j],a[j],len(row['cand'][c]['far'])))
    print('\nSUMMARY over %d cases (rms: median / worst | largest error: worst | tooth excess: worst | cases worse than committed by more than 0.1 dB rms)'%len(out))
    base=np.array([t[0] for t in table['committed']])
    for c in cands:
        t=np.array(table[c]); print('   %-46s %.2f / %.2f | %.2f | %+.2f | %d'%(c,np.median(t[:,0]),t[:,0].max(),t[:,1].max(),t[:,2].max(),int((t[:,0]>base+0.1).sum())))
