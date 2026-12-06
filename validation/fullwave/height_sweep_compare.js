const fs=require('fs'); const E=(new Function(fs.readFileSync('../../engine.js','utf8')+';return TA_ENGINE;'))();
const c=JSON.parse(fs.readFileSync('../cases/lp1h-la-escondida-az40-80m-caso.json')); const f=+process.argv[2]; const m=JSON.parse(fs.readFileSync(`mom_${f}.json`)); const A=m.angles; const lam=299.792458/f;
const pts=[...c.profile.back.slice().reverse(),...c.profile.forward]; const X=pts.map(p=>p[0]),Zs=pts.map(p=>p[1]), i0=X.indexOf(0);
const pec={eps:1,sigma:1e7}; const db=v=>20*Math.log10(Math.max(v,1e-4));
const avg=arr=>arr.map((_,i)=>{let s=0,n=0;for(let j=i-2;j<=i+2;j++) if(j>=0&&j<arr.length){s+=arr[j]**2;n++;} return Math.sqrt(s/n);});
for(const tol of process.argv.slice(3).map(Number)){ const ks=new Set(E.simplify(X,Zs,tol)); ks.add(i0); const kk=[...ks].sort((a,b)=>a-b); const xs=[X[0]-50000,...kk.map(i=>X[i]),X[X.length-1]+200000], zs=[Zs[0],...kk.map(i=>Zs[i]),Zs[Zs.length-1]];
  let prevE=null,prevM=null,tot=0,cnt=0,bad=0,worst=0;
  for(const h of Object.keys(m.field).map(Number)){ const e=avg(E.elevationPattern({xs,zs,h,fMHz:f,pol:'h',grounds:pec,angles:A,pattern:()=>1}).field), mm=avg(m.field[h]);
    A.forEach((a,i)=>{ if(a<2) return; const d=db(e[i])-db(mm[i]); if(mm[i]>0.3){tot+=d*d; cnt++;} if(prevE){ const je=Math.abs(db(e[i])-db(prevE[i])), jm=Math.abs(db(mm[i])-db(prevM[i])); if(je>2&&jm<0.7){bad++; worst=Math.max(worst,je);} } }); prevE=e; prevM=mm; }
  console.log(`f ${f} tol ${tol} (${(tol/lam).toFixed(2)} λ) bends ${kk.length} rms ${Math.sqrt(tot/cnt).toFixed(2)} dB  false jumps ${bad} worst ${worst.toFixed(1)}`); }
