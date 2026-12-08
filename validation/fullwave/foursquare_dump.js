// 4 Square over terrain: the tool treats the array as one source at its centre, with the array factor of a quarter-wave square
// fired along the diagonal as its elevation pattern. Dumped here with an isotropic element, for foursquare_compare.py, which adds
// up the fields of the elements standing each on its own spot.
const fs=require('fs');const w={};const E=(new Function('self','window',fs.readFileSync(__dirname+'/../../engine.js','utf8')+';return self.TA_ENGINE||window.TA_ENGINE||TA_ENGINE'))(w,w);
const ang=[];for(let a=2;a<=35;a+=1)ang.push(a);
const esc=JSON.parse(fs.readFileSync(__dirname+'/../cases/lp1h-la-escondida-az40-80m-caso.json'));
const prof=c=>{const P=c.profile.forward;return{xs:P.map(q=>q[0]),zs:P.map(q=>q[1])};};
const kd=Math.PI/(2*Math.SQRT2),AF=a=>(1+Math.sin(kd*Math.cos(a)))/(1+Math.sin(kd));
const cases=[
 {name:'flat land',xs:[0,5000],zs:[0,0],h:11.2,f:3.65,far:null},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:11.2,f:3.65,far:null},
 {name:'slope down 3 deg from the array',xs:[0,3000,6000],zs:[157,0,0],h:11.2,f:3.65,far:null},
 {name:'shore at 100 m',xs:[0,100,5000],zs:[0,0,0],h:11.2,f:3.65,far:100},
 {name:'bluff 60 m, edge at 100 m, sea',xs:[0,100,130,5000],zs:[60,60,0,0],h:11.2,f:3.65,far:130},
 {name:'La Escondida az 40',...prof(esc),h:11.2,f:3.65,far:null},
 {name:'La Escondida az 40',...prof(esc),h:7.2,f:7.1,far:null},
 {name:'shore at 100 m',xs:[0,100,5000],zs:[0,0,0],h:7.2,f:7.1,far:100},
 {name:'hill 40 m at 600 m',xs:[0,300,600,900,5000],zs:[0,0,40,0,0],h:19.4,f:1.83,far:null},
];
const out=cases.map(c=>({...c,ang,pe:E.pePattern({xs:c.xs,zs:c.zs,h:c.h,fMHz:c.f,pol:'v',pattern:AF,angles:ang,farFrom:c.far}).field}));
fs.writeFileSync(__dirname+'/foursquare_cases.json',JSON.stringify(out));console.log(out.length,'cases');
