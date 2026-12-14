// Candidates for the rays above 35.5 degrees, on every case that has a referee. Plain source (no directivity) and 5-element Yagi.
const fs=require('fs'),E=require('../../../engine.js');
const R=6371000*4/3,drop=d=>d*d/(2*R);
const PANG=[];for(let i=1;i<=360;i++)PANG.push(i/4);
const G90=[0.01,0.01,...PANG,90,90],J=E.JOIN,HI0=G90.findIndex(a=>a>=J.from),G_PE=G90.slice(0,G90.findIndex(a=>a>J.to)),G_HI=G90.slice(HI0);
const avg=(fld,gain)=>PANG.map((_,i)=>{let q=0;for(let j=i;j<i+5;j++)q+=fld[j]*fld[j];return +(10*Math.log10(Math.max(q/5,1e-10))+gain).toFixed(3);});
const join=(low,high)=>G90.map((a,k)=>(k<HI0?low[k]:k>=low.length?high[k-HI0]:E.joinField(a,low[k],high[k-HI0])));
// far stretches too small to act as mirrors are merged: beyond the near limit a stretch must show the antenna at least c Fresnel radii
function fresnelMerge(X,Z,keep,h,lam,c){
  const L=E.nearLimit(X,Z,h),S=[0,Z[0]+h];let k=keep.slice();
  const width=(a,b)=>{const mx=(X[a]+X[b])/2,mz=(Z[a]+Z[b])/2,dx=mx-S[0],dz=mz-S[1],d=Math.hypot(dx,dz);return [Math.abs((X[b]-X[a])*dz-(Z[b]-Z[a])*dx)/d,d];};
  for(;;){let worst=-1,wr=1;
    for(let i=0;i<k.length-1;i++){if(X[k[i+1]]<=L)continue;const [w,d]=width(k[i],k[i+1]),r=w/(c*Math.sqrt(lam*d));if(r<wr){wr=r;worst=i;}}
    if(worst<0)break;
    // remove the end of that stretch whose removal moves the profile least (never the first far point's anchor at the near limit, never the last point)
    const cand=[];for(const j of [worst,worst+1]){if(j<=0||j>=k.length-1||X[k[j]]<L)continue;const a=k[j-1],b=k[j+1],m=k[j];cand.push([Math.abs((X[m]-X[a])*(Z[b]-Z[a])-(Z[m]-Z[a])*(X[b]-X[a]))/Math.hypot(X[b]-X[a],Z[b]-Z[a]),j]);}
    if(!cand.length)break;cand.sort((p,q)=>p[0]-q[0]);k.splice(cand[0][1],1);}
  return k;}

function steepSmall(X,Z,keep,h,lam,c,minOut){
  // a run: consecutive far stretches that all face the antenna steeply enough to throw their reflection above minOut degrees.
  // A run narrower than c Fresnel radii, as seen from the antenna, cannot act as a mirror: it is taken out as a whole.
  const L=E.nearLimit(X,Z,h),S=[0,Z[0]+h];let k=keep.slice();
  const steep=(a,b)=>{if(X[a]<L)return false;const slope=Math.atan2(Z[b]-Z[a],X[b]-X[a]),inc=Math.atan2((Z[a]+Z[b])/2-S[1],(X[a]+X[b])/2-S[0]),o=2*slope-inc;return o>=minOut*Math.PI/180&&o<Math.PI;};
  for(let guard=0;guard<10000;guard++){let hit=null;
    for(let i=0;i<k.length-1&&!hit;i++){if(!steep(k[i],k[i+1]))continue;let j=i+1;while(j<k.length-1&&steep(k[j],k[j+1]))j++;
      const a=k[i],b=k[j],mx=(X[a]+X[b])/2,mz=(Z[a]+Z[b])/2,dx=mx-S[0],dz=mz-S[1],d=Math.hypot(dx,dz),w=Math.abs((X[b]-X[a])*dz-(Z[b]-Z[a])*dx)/d;
      if(w<c*Math.sqrt(lam*d))hit=[i,j];else i=j-1;}
    if(!hit)break;const [i,j]=hit;
    // take out the inner points of the run and the end whose removal moves the profile least
    const inner=k.slice(i+1,j);k=k.filter(p=>!inner.includes(p));const cand=[];
    for(const q of [i,i+1]){if(q<=0||q>=k.length-1)continue;const a=k[q-1],b=k[q+1],m=k[q];cand.push([Math.abs((X[m]-X[a])*(Z[b]-Z[a])-(Z[m]-Z[a])*(X[b]-X[a]))/Math.hypot(X[b]-X[a],Z[b]-Z[a]),q]);}
    if(!cand.length)break;cand.sort((p,q)=>p[0]-q[0]);k.splice(cand[0][1],1);}
  return k;}
function ground(P,PB,h,lam,mode){
  let lvl=false;const side=(pts,sign)=>{const X=pts.map(q=>Math.abs(q[0])),Z=pts.map(q=>q[1]);let keep=E.simplify(X,Z,E.highTol(X,Z,h,lam));
    if(mode&&mode.fz)keep=fresnelMerge(X,Z,keep,h,lam,mode.fz);if(mode&&mode.ss)keep=steepSmall(X,Z,keep,h,lam,mode.ss,mode.out||30);
    if(mode&&mode.cap){const D=mode.cap*lam,last=keep[keep.length-1];keep=keep.filter(i=>X[i]<=D);if(mode.level){lvl=true;}else if(keep[keep.length-1]!==last)keep.push(last);}
    return keep.map(i=>[sign*X[i],Z[i]]);};
  const f=side(P,1),b=PB.length?side([P[0],...PB],-1).slice(1).reverse():[],all=b.concat(f);
  return {xs:[all[0][0]-50000,...all.map(q=>q[0]),all[all.length-1][0]+200000],zs:[all[0][1],...all.map(q=>q[1]),all[all.length-1][1]],kept:f.map(q=>Math.round(q[0]))};}
const CAND={
  'committed':[null,{}],
  'small steep far runs out, 0.20':[{ss:0.2},{}],
  'small steep far runs out, 0.25':[{ss:0.25},{}],
  'small steep far runs out, 0.30':[{ss:0.3},{}],
  'small steep far runs out, 0.40':[{ss:0.4},{}],
  'small steep far runs out, 0.50':[{ss:0.5},{}],
  'small steep far runs out, 0.70':[{ss:0.7},{}],
};
const cases=JSON.parse(fs.readFileSync(process.argv[2])),out=[];
for(const c of cases){const lam=299.792458/c.f,t0=Date.now();
  const row={name:c.name,f:c.f,h:c.h,cand:{}};
  let lowP=null,lowY=null;
  if(c.pe){const o={ground:{eps:13,sigma:0.005},xs:c.pe.xs,zs:c.pe.zs,sea:[],farFrom:null,h:c.h,fMHz:c.f,angles:G_PE,pol:'h'};lowP=E.pePattern({...o,pattern:E.ANTENNAS.dip.pattern}).field;lowY=E.pePattern({...o,pattern:E.ANTENNAS.y5.pattern}).field;}
  for(const name in CAND){const [mode,opt]=CAND[name],G=ground(c.P,c.PB,c.h,lam,mode);
    const hp=E.elevationPattern({xs:G.xs,zs:G.zs,h:c.h,fMHz:c.f,pol:'h',pattern:E.ANTENNAS.dip.high,angles:G_HI,...opt}).field,hy=E.elevationPattern({xs:G.xs,zs:G.zs,h:c.h,fMHz:c.f,pol:'h',pattern:E.ANTENNAS.y5.high,angles:G_HI,...opt}).field;
    const full=(low,hi)=>low?join(low,hi):[...new Array(HI0).fill(1e-5),...hi];
    row.cand[name]={plain:avg(full(lowP,hp),0),yagi:avg(full(lowY,hy),E.ANTENNAS.y5.gain),kept:G.kept.length,far:G.kept.filter(x=>x>E.nearLimit(c.P.map(q=>q[0]),c.P.map(q=>q[1]),c.h))};}
  out.push(row);console.error(c.name,c.h,'m',((Date.now()-t0)/1000).toFixed(1),'s');}
fs.writeFileSync(process.argv[3],JSON.stringify(out));
