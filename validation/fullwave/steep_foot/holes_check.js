// Holes of the guided report above 40 degrees: do the narrower nulls of the ray method make holes that are not there?
//   node fom_cases.js && node holes_check.js
// A hole is an angle where what is installed is more than 3 dB under what the best height would give at that angle. Here, for
// each ground and band of fom_cases.js, each of the four heights in turn is "what is installed" and the best of the four at
// each angle is "what the best height would give". The angles from 40 to 89 degrees are marked with the rays (as the tool does
// above 40) and with the referee, and compared. Whole degrees, without the 1.25 degree average of the page, which is the harder case.
const fs = require('fs'), path = require('path'), rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, f)));
const cs = rd('cases_fom.json'), rf = rd('ref_fom.json'), db = v => 20 * Math.log10(Math.max(v, 1e-9)), groups = {};
for (const c of cs) (groups[c.ground + ' ' + c.band] = groups[c.ground + ' ' + c.band] || []).push(c);
let both = 0, onlyRays = 0, onlyRef = 0, none = 0, worst = []; const perGround = {};
for (const [key, g] of Object.entries(groups)) { const ray = g.map(c => c.ray16.map(db)), ref = g.map(c => rf[`${c.ground} ${c.band} ${c.hw}`].mom), G = perGround[g[0].name] = perGround[g[0].name] || { both: 0, onlyRays: 0, onlyRef: 0, n: 0 };
  for (let a = 40; a <= 89; a++) { const i = a - 1, bestRay = Math.max(...ray.map(r => r[i])), bestRef = Math.max(...ref.map(r => r[i]));
    g.forEach((c, k) => { const hr = bestRay - ray[k][i] > 3, hf = bestRef - ref[k][i] > 3; G.n++;
      if (hr && hf) { both++; G.both++; } else if (hr) { onlyRays++; G.onlyRays++; worst.push([bestRay - ray[k][i], bestRef - ref[k][i], `${c.name} ${c.band} m ${c.hw} wl at ${a} deg`]); } else if (hf) { onlyRef++; G.onlyRef++; } else none++; }); } }
const n = both + onlyRays + onlyRef + none;
console.log(`angles from 40 to 89 degrees, ${Object.keys(groups).length} grounds and bands, four heights each: ${n} points`);
console.log(`hole with both: ${both}   with the rays only: ${onlyRays} (${(100 * onlyRays / n).toFixed(1)} %)   with the referee only: ${onlyRef} (${(100 * onlyRef / n).toFixed(1)} %)   with neither: ${none}`);
for (const [name, G] of Object.entries(perGround)) console.log(`  ${name.padEnd(20)} both ${String(G.both).padStart(4)}   rays only ${String(G.onlyRays).padStart(3)}   referee only ${String(G.onlyRef).padStart(3)}   of ${G.n}`);
worst.sort((x, y) => (y[0] - y[1]) - (x[0] - x[1]));
console.log('holes of the rays alone, by how far they are from the referee: gap with the rays / gap with the referee (a hole needs more than 3 dB)');
for (const w of worst.slice(0, 6)) console.log(`  ${w[0].toFixed(1)} / ${w[1].toFixed(1)} dB   ${w[2]}`);
const near = worst.filter(w => w[1] > 2).length; console.log(`of the ${worst.length} holes of the rays alone, ${near} have the referee between 2 and 3 dB: the same dip, just under the mark`);
