const fs=require('fs'); const E=require('../../engine.js');
const A=[]; for(let a=0.25;a<=35;a+=0.25) A.push(a); const db=v=>20*Math.log10(Math.max(v,1e-4));
// 1. flat ground: closed form, and phasor against the ray engine
for(const [f,h] of [[7.1,10],[7.1,40],[21.2,25]]){ const k=2*Math.PI*f/299.792458; const t=Date.now(); const r=E.pePattern({xs:[0,14000],zs:[0,0],h,fMHz:f,angles:A}); const ms=Date.now()-t;
  const ref=A.map(a=>2*Math.abs(Math.sin(k*h*Math.sin(a*Math.PI/180)))); let me=0,pe=0; const ray=E.elevationPattern({xs:[-1000,0,300000],zs:[0,0,0],h,fMHz:f,pol:'h',grounds:{eps:1,sigma:1e7},angles:A});
  A.forEach((a,i)=>{ me=Math.max(me,Math.abs(r.field[i]-ref[i])); pe=Math.max(pe,Math.hypot(r.phasor[i][0]-ray.phasor[i][0], r.phasor[i][1]-ray.phasor[i][1])); });
  console.log('flat',f,h,r.info,ms+' ms','max |field-ref|',me.toFixed(4),'max |phasor-ray phasor|',pe.toFixed(4)); }
// 2. the Cordoba profile against the full-wave MoM
const c=JSON.parse(fs.readFileSync('../cases/lp1h-la-escondida-az40-80m-caso.json')); const xs=c.profile.forward.map(p=>p[0]), zs=c.profile.forward.map(p=>p[1]);
const avg=arr=>arr.map((_,i)=>{let s=0,n=0;for(let j=i-2;j<=i+2;j++) if(j>=0&&j<arr.length){s+=arr[j]**2;n++;} return Math.sqrt(s/n);});
for(const f of [1.83,3.65,7.1,10.1]){ const m=JSON.parse(fs.readFileSync(`mom_${f}.json`)); const hs=Object.keys(m.field).map(Number); let tot=0,cnt=0,lo=0,lc=0,bad=0,prevE=null,prevM=null,ms=0,info;
  for(const h of hs){ const t=Date.now(); const r=E.pePattern({xs,zs,h,fMHz:f,angles:A}); ms+=Date.now()-t; info=r.info; const e=avg(r.field), mm=avg(m.field[h]);
    A.forEach((a,i)=>{ const d=db(e[i])-db(mm[i]); if(a>=2&&mm[i]>0.3){tot+=d*d;cnt++;} if(a>=1&&a<=3){lo+=d*d;lc++;} if(a>=2&&prevE){ const je=Math.abs(db(e[i])-db(prevE[i])), jm=Math.abs(db(mm[i])-db(prevM[i])); if(je>2&&jm<0.7) bad++; } }); prevE=e; prevM=mm; }
  console.log(`f ${f}: ${hs.length} heights, cells ${info.cells} steps ${info.steps}, ${(ms/hs.length).toFixed(0)} ms each | rms 2-35° ${Math.sqrt(tot/cnt).toFixed(2)} dB, 1-3° ${Math.sqrt(lo/lc).toFixed(2)} dB, false jumps ${bad}`); }
