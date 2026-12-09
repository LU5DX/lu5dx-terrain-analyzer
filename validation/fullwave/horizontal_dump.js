// Horizontal polarisation over real ground: full wave with the impedance boundary (pePattern, pol 'h'), the same over a perfect
// conductor (what the tool used up to v0.61) and rays, isotropic source, for horizontal_compare.py
// node horizontal_dump.js && python3 horizontal_compare.py
const fs=require('fs');const w={};const E=(new Function('self','window',fs.readFileSync(__dirname+'/../../engine.js','utf8')+';return self.TA_ENGINE||window.TA_ENGINE||TA_ENGINE'))(w,w);
const ang=[];for(let a=2;a<=35;a+=1)ang.push(a);
const L=E.GROUND.land,S=E.GROUND.sea;
const esc=JSON.parse(fs.readFileSync(__dirname+'/../cases/lp1h-la-escondida-az40-80m-caso.json')),jun=JSON.parse(fs.readFileSync(__dirname+'/../cases/hd8r-el-junco-az24-20m-caso.json'));
const prof=c=>{const P=c.profile.forward;return{xs:P.map(q=>q[0]),zs:P.map(q=>q[1])};};
const cases=[
 {name:'slope down 3 deg, 3 km',xs:[0,3000,6000],zs:[157,0,0],h:15,f:14.15,far:null},
 {name:'slope up 2 deg, 2 km',xs:[0,2000,6000],zs:[0,70,70],h:15,f:14.15,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:15,f:14.15,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:30,f:14.15,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:45,f:14.15,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:20,f:7.1,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:20,f:3.65,far:null},
 {name:'bluff 60 m, edge at 100 m, sea',xs:[0,100,130,5000],zs:[60,60,0,0],h:15,f:14.15,far:130},
 {name:'flat, shore at 300 m',xs:[0,300,5000],zs:[0,0,0],h:20,f:7.1,far:300},
 {name:'La Escondida az 40',...prof(esc),h:20,f:7.1,far:null},
 {name:'La Escondida az 40',...prof(esc),h:60,f:7.1,far:null},
 {name:'La Escondida az 40',...prof(esc),h:30,f:14.15,far:null},
 {name:'La Escondida az 40',...prof(esc),h:60,f:14.15,far:null},
 {name:'El Junco az 24',...prof(jun),h:15,f:14.15,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,3000],zs:[0,0,40,0,0],h:20,f:21.2,far:null},
 {name:'slope down 3 deg, 3 km',xs:[0,3000,4000],zs:[157,0,0],h:20,f:28.4,far:null},
 // very tall supports (a 240 m mast on 160 m, a balloon): above the 60 m of the cases before
 {name:'tall: hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:240,f:1.83,far:null},
 {name:'tall: La Escondida az 40',...prof(esc),h:240,f:1.83,far:null},
 {name:'tall: hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:240,f:3.65,far:null},
 {name:'tall: La Escondida az 40',...prof(esc),h:240,f:3.65,far:null},
 {name:'tall: ridge 120 m at 3 km',xs:[0,2000,3000,4000,8000],zs:[0,0,120,0,0],h:240,f:3.65,far:null},
 {name:'tall: hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:150,f:7.1,far:null},
 {name:'tall: La Escondida az 40',...prof(esc),h:120,f:7.1,far:null},
 {name:'tall: hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:120,f:14.15,far:null},
];
const out=[];
for(const c of cases){const base={xs:c.xs,zs:c.zs,h:c.h,fMHz:c.f,pattern:E.PATTERNS.iso,angles:ang};
 const t=Date.now();const P=E.pePattern({...base,pol:'h',farFrom:c.far});const ms=Date.now()-t;const Q=E.pePattern(base);
 out.push({...c,ang,pe:P.field,pec:Q.field,ms,info:P.info});}
fs.writeFileSync(__dirname+'/horizontal_cases.json',JSON.stringify(out));console.log(out.map(c=>c.name+' '+c.f+' h'+c.h+' '+c.ms+'ms '+c.info.cells).join('\n'));
