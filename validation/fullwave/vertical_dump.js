// Vertical polarisation: full wave (pePattern, pol 'v') and rays on a set of cases, isotropic source, for vertical_compare.py
// node vertical_dump.js && python3 vertical_compare.py
const fs=require('fs');const w={};const E=(new Function('self','window',fs.readFileSync(__dirname+'/../../engine.js','utf8')+';return self.TA_ENGINE||window.TA_ENGINE||TA_ENGINE'))(w,w);
const ang=[];for(let a=2;a<=35;a+=1)ang.push(a);
const L=E.GROUND.land,S=E.GROUND.sea;
const esc=JSON.parse(fs.readFileSync(__dirname+'/../cases/lp1h-la-escondida-az40-80m-caso.json')),jun=JSON.parse(fs.readFileSync(__dirname+'/../cases/hd8r-el-junco-az24-20m-caso.json'));
const prof=c=>{const P=c.profile.forward;return{xs:P.map(q=>q[0]),zs:P.map(q=>q[1])};};
const cases=[
 {name:'flat, shore at 300 m',xs:[0,300,5000],zs:[0,0,0],h:5,f:14.15,far:300},
 {name:'flat, shore at 300 m',xs:[0,300,5000],zs:[0,0,0],h:11,f:3.65,far:300},
 {name:'flat, shore at 100 m',xs:[0,100,5000],zs:[0,0,0],h:7,f:7.1,far:100},
 {name:'bluff 60 m, edge at 100 m, sea',xs:[0,100,130,5000],zs:[60,60,0,0],h:7,f:7.1,far:130},
 {name:'bluff 60 m, edge at 100 m, sea',xs:[0,100,130,5000],zs:[60,60,0,0],h:11,f:3.65,far:130},
 {name:'slope down 3 deg, 3 km',xs:[0,3000,6000],zs:[157,0,0],h:7,f:7.1,far:null},
 {name:'slope up 2 deg, 2 km',xs:[0,2000,6000],zs:[0,70,70],h:7,f:7.1,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:7,f:7.1,far:null},
 {name:'La Escondida az 40',...prof(esc),h:11,f:3.65,far:null},
 {name:'La Escondida az 40',...prof(esc),h:7,f:7.1,far:null},
 {name:'El Junco az 24',...prof(jun),h:11,f:3.65,far:null},
 {name:'low source, shore at 100 m',xs:[0,100,5000],zs:[0,0,0],h:2.1,f:7.1,far:100},
 {name:'low source, hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:2.1,f:7.1,far:null},
 {name:'low source, La Escondida az 40',...prof(esc),h:4.1,f:3.65,far:null},
 // base at 10 m (the most the tool allows): radiating centre at 10 m + 0.1 wavelength
 {name:'high base, hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:26.4,f:1.83,far:null},
 {name:'high base, shore at 300 m',xs:[0,300,5000],zs:[0,0,0],h:26.4,f:1.83,far:300},
 {name:'high base, La Escondida az 40',...prof(esc),h:26.4,f:1.83,far:null},
 {name:'high base, La Escondida az 40',...prof(esc),h:18.2,f:3.65,far:null},
 {name:'high base, hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:18.2,f:3.65,far:null},
 {name:'high base, slope down 3 deg, 3 km',xs:[0,3000,6000],zs:[157,0,0],h:14.2,f:7.1,far:null},
 {name:'high base, shore at 100 m',xs:[0,100,5000],zs:[0,0,0],h:14.2,f:7.1,far:100},
 {name:'high base, hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:12.1,f:14.15,far:null},
];
const out=[];
for(const c of cases){const base={xs:c.xs,zs:c.zs,h:c.h,fMHz:c.f,pol:'v',pattern:E.PATTERNS.iso,angles:ang};
 const t=Date.now();const P=E.pePattern({...base,farFrom:c.far});const ms=Date.now()-t;
 const n=c.xs.length,gr=[L];for(let i=0;i<n;i++)gr.push(c.far!=null&&c.xs[i]>=c.far?S:L);
 const tol=Math.max(c.f<8?20:10,Math.round(299.79/c.f/4));const keep=E.simplify(c.xs,c.zs,tol);
 const rx=[-50000,...keep.map(i=>c.xs[i]),c.xs[n-1]+200000],rz=[c.zs[0],...keep.map(i=>c.zs[i]),c.zs[n-1]];const rg=[L];for(let i=0;i<keep.length;i++)rg.push(c.far!=null&&c.xs[keep[i]]>=c.far?S:L);
 const R=E.elevationPattern({...base,xs:rx,zs:rz,grounds:rg});
 out.push({...c,ang,pe:P.field,ray:R.field,ms,info:P.info});}
fs.writeFileSync(__dirname+'/vertical_cases.json',JSON.stringify(out));console.log(out.map(c=>c.name+' '+c.f+' '+c.ms+'ms '+c.info.cells).join('\n'));
