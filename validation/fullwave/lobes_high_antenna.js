// A 5-element Yagi on 20 m at 16 to 90 m over the La Escondida profile (azimuth 40): the lobes one by one, real terrain against flat
// ground. With the antenna more than a wavelength up the lobes over flat ground are within 2 dB of one another, so the terrain decides
// which one is the peak.      node lobes_high_antenna.js
const fs=require('fs'),E=require('../../engine.js');
const c=JSON.parse(fs.readFileSync(require('path').join(__dirname, '..', 'cases', 'lp1h-la-escondida-az40-80m-caso.json')));
const F=c.profile.forward,A=E.ANTENNAS.y5,f=14.15,lam=299.792458/f,db=v=>20*Math.log10(Math.max(v,1e-9))+A.gain;
const ang=[];for(let a=0.25;a<=36;a+=0.25)ang.push(a);
const avg=v=>v.map((_,i)=>{let s=0,n=0;for(let k=i-2;k<=i+2;k++)if(k>=0&&k<v.length){s+=v[k]*v[k];n++}return Math.sqrt(s/n)});
const lobes=g=>{const o=[];for(let i=1;i<g.length-1;i++)if(g[i]>g[i-1]&&g[i]>=g[i+1]&&ang[i]<=30)o.push([ang[i],g[i]]);return o};
console.log('slope of the profile: height at 0, 0.5, 1, 2, 5, 10 km:',[0,500,1000,2000,5000,10000].map(d=>{let b=F[0];for(const q of F)if(q[0]<=d)b=q;return b[1].toFixed(0)}).join(' '));
for(const h of [16,45,60,75,90]){
 const base={h,fMHz:f,pol:A.pol,pattern:A.pattern,angles:ang};
 const real=avg(E.pePattern({...base,xs:F.map(q=>q[0]),zs:F.map(q=>q[1])}).field).map(db),flat=avg(E.elevationPattern({...base,xs:[-50000,0,200000],zs:[0,0,0]}).field).map(db);
 const lr=lobes(real),lf=lobes(flat),pk=lr.reduce((a,b)=>b[1]>a[1]?b:a),pf=lf.reduce((a,b)=>b[1]>a[1]?b:a);
 console.log(`\n${h} m (${(h/lam).toFixed(2)} wl)  peak real ${pk[1].toFixed(2)} dBi at ${pk[0]}  | flat ${pf[1].toFixed(2)} at ${pf[0]}`);
 console.log('  lobes real: '+lr.slice(0,6).map(q=>`${q[0]}°:${q[1].toFixed(1)}`).join('  '));
 console.log('  lobes flat: '+lf.slice(0,6).map(q=>`${q[0]}°:${q[1].toFixed(1)}`).join('  '));}
