// The far tolerance of the ground of the rays above 35.5 degrees (engine.js, highTol): distance / N for several N, on the two sets.
const fs=require('fs'),E=require('../../../engine.js');
const ang=[];for(let a=0.25;a<=90.001;a+=0.25)ang.push(+a.toFixed(2));const db=v=>20*Math.log10(Math.max(v,1e-9));
function ground(F,B,h,lam){const side=(pts,sign)=>{const X=pts.map(q=>Math.abs(q[0])),Z=pts.map(q=>q[1]);return E.simplify(X,Z,E.highTol(X,Z,h,lam)).map(i=>[sign*X[i],Z[i]])};
  const f=side(F,1),b=B.length?side([F[0],...B],-1).slice(1).reverse():[],all=b.concat(f);return{xs:[all[0][0]-50000,...all.map(q=>q[0]),all[all.length-1][0]+200000],zs:[all[0][1],...all.map(q=>q[1]),all[all.length-1][1]]};}
const NS=[50,100,150,200,300,400,600,1000];
for(const [file,isHill,outf] of [['cases_hill.json',1,'scan_hill.json'],['cases_real.json',0,'scan_real.json']]){const C=JSON.parse(fs.readFileSync(require('path').join(__dirname,file))),out=[];
  for(const c of C){const X=c.X.slice(0,isHill?c.X.length:c.X.length-1),Z=c.Z.slice(0,X.length),lam=299.792458/c.f,i0=X.findIndex(x=>x>=0),F=X.slice(i0).map((x,i)=>[x,Z[i0+i]]),B=X.slice(0,i0).map((x,i)=>[x,Z[i]]).reverse(),row={};
    for(const N of NS){E.HIGH.far=N;const g=ground(F,B,c.h,lam);row['d/'+N]=E.elevationPattern({...g,h:c.h,fMHz:c.f,pol:'h',pattern:E.ANTENNAS.dip.pattern,angles:ang}).field.map(v=>+db(v).toFixed(3));row['n d/'+N]=g.xs.length;}
    out.push(row);}
  fs.writeFileSync(require('path').join(__dirname,outf),JSON.stringify(out));}
