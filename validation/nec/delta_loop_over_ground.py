import numpy as np, json, subprocess, sys
sys.path.insert(0, __import__('os').path.dirname(__import__('os').path.abspath(__file__))); from delta_loop_free_space import delta, c
out=[]
for f,hb in [(14.15,3),(14.15,6),(14.15,12),(14.15,21),(7.1,10),(3.65,10),(3.65,40),(1.83,10),(1.83,60),(1.83,190)]:
    ctx,s,H,lam=delta(f,hb,ground=(13,0.005))
    ctx.rp_card(0,35,1,0,5,0,0,89.0,90.0,-1.0,0,0,0); rp=ctx.get_radiation_pattern(0)   # elevation 1..35
    g=np.array(rp.get_gain()).ravel(); out.append(dict(f=f,hb=hb,H=H,lam=lam,nec=list(map(float,g))))
json.dump(out,open('nec_ground.json','w'))
