// Sea followed by land (a bay, an island, the far shore): full wave with the sea only on its stretch (o.sea), and what the tool
// did up to v0.65 (sea from the first shore on, flat for ever), for both polarisations, for sea_land_compare.py
const fs=require('fs');const w={};const E=(new Function('self','window',fs.readFileSync(__dirname+'/../../engine.js','utf8')+';return self.TA_ENGINE||window.TA_ENGINE||TA_ENGINE'))(w,w);
const ang=[];for(let a=2;a<=35;a+=1)ang.push(a);
const cases=[
 {name:'flat: land 300 m, sea to 1500 m, land',xs:[0,300,1500,5000],zs:[0,0,0,0],sea:[[300,1500]],h:7,f:7.1,pol:'v'},
 {name:'flat: land 300 m, sea to 1500 m, land',xs:[0,300,1500,5000],zs:[0,0,0,0],sea:[[300,1500]],h:11,f:3.65,pol:'v'},
 {name:'flat: land 100 m, sea to 400 m, land',xs:[0,100,400,5000],zs:[0,0,0,0],sea:[[100,400]],h:7,f:7.1,pol:'v'},
 {name:'bay 200..1000 m, then a hill of 80 m at 2 km',xs:[0,200,1000,2000,3000,5000],zs:[10,0,0,80,20,20],sea:[[200,1000]],h:7,f:7.1,pol:'v'},
 {name:'bay 200..1000 m, then a hill of 80 m at 2 km',xs:[0,200,1000,2000,3000,5000],zs:[10,0,0,80,20,20],sea:[[200,1000]],h:5,f:14.15,pol:'v'},
 {name:'bluff 40 m, sea 150..2500 m, far shore rising',xs:[0,120,150,2500,4000,5000],zs:[40,40,0,0,60,60],sea:[[150,2500]],h:11,f:3.65,pol:'v'},
 {name:'flat: land 300 m, sea to 1500 m, land',xs:[0,300,1500,5000],zs:[0,0,0,0],sea:[[300,1500]],h:20,f:14.15,pol:'h'},
 {name:'bay 200..1000 m, then a hill of 80 m at 2 km',xs:[0,200,1000,2000,3000,5000],zs:[10,0,0,80,20,20],sea:[[200,1000]],h:20,f:14.15,pol:'h'},
];
const out=[];
for(const c of cases){const base={xs:c.xs,zs:c.zs,h:c.h,fMHz:c.f,pol:c.pol,pattern:E.PATTERNS.iso,angles:ang};
 const P=E.pePattern({...base,sea:c.sea});
 // before: the profile stopped at the first shore and the sea went on for ever
 const k=c.xs.findIndex(x=>x>=c.sea[0][0]);const Q=E.pePattern({...base,xs:c.xs.slice(0,k+1),zs:c.zs.slice(0,k+1),farFrom:c.sea[0][0]});
 out.push({...c,ang,pe:P.field,old:Q.field});}
fs.writeFileSync(__dirname+'/sea_land_cases.json',JSON.stringify(out));console.log(out.length,'cases');
