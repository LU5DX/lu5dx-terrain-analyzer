// Real profiles, whole length (up to 10 km), source without directivity: rays over the ground cut at 300 m to 3 km and whole.
//   node real_cases.js && python referee.py real && node scan.js && python scan_report.py
const fs=require('fs'),path=require('path'),E=require('../../../engine.js');
const V=path.join(__dirname,'..','..'),ang=[];for(let a=0.25;a<=90.001;a+=0.25)ang.push(+a.toFixed(2));const db=v=>20*Math.log10(Math.max(v,1e-9)),prof=(file,L)=>{const c=JSON.parse(fs.readFileSync(file)).profile,F=c.forward.filter(q=>q[0]<=L),B=(c.back||[]).slice().sort((p,q)=>p[0]-q[0]);return{F,B}},pro=f=>{const L=fs.readFileSync(path.join(V,'profiles',f),'utf8').split(/\r?\n/).slice(1).map(l=>l.trim().split(/\s+/).map(Number)).filter(v=>v.length===2&&isFinite(v[1]));return{F:L,B:[]}};
const cut=(P,L)=>({F:P.F.filter(q=>q[0]<=L),B:P.B});
const G=[['LP1H az 300',prof(V+'/cases/lp1h-la-escondida-az300-caso.json',10000)],['La Escondida az 40',prof(V+'/cases/lp1h-la-escondida-az40-80m-caso.json',10000)],['El Junco az 24',prof(V+'/cases/hd8r-el-junco-az24-20m-caso.json',10000)],['El Junco az 355',prof(V+'/cases/hd8r-el-junco-az355-caso.json',10000)],['GF05 pampa az 64',prof(V+'/cases/gf05-pampa-llana-az64-80m-caso.json',10000)],['PR1T az 30',pro('PR1T-torre1-30.00.PRO')],['PR1T az 270',pro('PR1T-torre1-270.00.PRO')]];
const out=[];
for(const [name,P0] of G)for(const [f,h] of [[14.15,16],[14.15,45],[7.1,20]]){const lam=299.792458/f,A=E.ANTENNAS.dip,rays={};let full=null;
  for(const L of [300,500,1000,2000,3000,99999]){const P=cut(P0,L);let X=[...P.B.map(q=>q[0]),...P.F.map(q=>q[0])],Z=[...P.B.map(q=>q[1]),...P.F.map(q=>q[1])];if(!P.B.length){X.unshift(-600);Z.unshift(Z[0]);}
    if(L===99999)full={X:[...X,X[X.length-1]+1500],Z:[...Z,Z[Z.length-1]]};
    const XR=[X[0]-50000,...X,X[X.length-1]+200000],ZR=[Z[0],...Z,Z[Z.length-1]],keep=E.simplify(XR,ZR,lam/16);
    rays[L]=E.elevationPattern({h,fMHz:f,pol:'h',pattern:A.pattern,xs:keep.map(i=>XR[i]),zs:keep.map(i=>ZR[i]),angles:ang}).field.map(v=>+db(v).toFixed(3));}
  out.push({name,f,h,len:P0.F[P0.F.length-1][0],...full,rays});}
fs.writeFileSync(path.join(__dirname,'cases_real.json'),JSON.stringify(out));console.log(out.length,'cases',out.map(o=>Math.round(o.len)).filter((v,i)=>i%3===0).join(' '));
