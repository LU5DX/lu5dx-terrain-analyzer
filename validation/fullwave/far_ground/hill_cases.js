// A steep hillside that rises in front of the antenna: level ground, then a slope of 20, 30 or 45 degrees up to a plateau 150 m
// higher, starting 300, 600 or 1000 m away, sampled every 30 m like the elevation data. Source without directivity, 45 and 16 m up
// on 20 m, 23 and 41 m on 80 m. Rays over the whole profile, over the ground cut by the 5 degree rule, and over flat ground.
//   node hill_cases.js && python referee.py hill && node scan.js && python scan_report.py
const fs=require('fs'),E=require('../../../engine.js');
const ang=[];for(let a=0.25;a<=90.001;a+=0.25)ang.push(+a.toFixed(2));const db=v=>20*Math.log10(Math.max(v,1e-9));
const cutAt=(X,Z,h,D0,min)=>{const i0=X.findIndex(x=>x>=0),z0=Z[i0];let L=0;for(let i=i0+1;i<X.length;i++){if(Math.atan2(z0+h-Z[i],X[i])*180/Math.PI>=D0)L=X[i];}return Math.max(min,L)};
const out=[];
for(const [f,h] of [[14.15,45],[14.15,16],[3.65,23],[3.65,41]])for(const s of [20,30,45])for(const d of [300,600,1000]){const lam=299.792458/f,run=150/Math.tan(s*Math.PI/180);
  // sampled every 30 m like the elevation data
  const X=[],Z=[];for(let x=(f<5?-3600:-600);x<=d+run+1500;x+=30){X.push(x);Z.push(x<=d?0:x>=d+run?150:(x-d)*Math.tan(s*Math.PI/180));}
  const ray=(Xc,Zc)=>{const XR=[Xc[0]-50000,...Xc,Xc[Xc.length-1]+200000],ZR=[Zc[0],...Zc,Zc[Zc.length-1]],keep=E.simplify(XR,ZR,lam/16);return E.elevationPattern({h,fMHz:f,pol:'h',pattern:E.ANTENNAS.dip.pattern,xs:keep.map(i=>XR[i]),zs:keep.map(i=>ZR[i]),angles:ang}).field.map(v=>+db(v).toFixed(3))};
  const L=cutAt(X,Z,h,5,200),k=X.map((x,i)=>i).filter(i=>X[i]<=L);
  out.push({name:`slope of ${s} deg up, starting ${d} m away`,f,h,s,d,X,Z,L,whole:ray(X,Z),cut:ray(k.map(i=>X[i]),k.map(i=>Z[i])),flat:ray([f<5?-3600:-600,0,1000],[0,0,0])});}
fs.writeFileSync(require('path').join(__dirname,'cases_hill.json'),JSON.stringify(out));console.log(out.length);
