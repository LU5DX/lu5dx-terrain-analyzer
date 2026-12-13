// The pattern each antenna of the tool has at high angles, beside NEC-2.      python high_angle_models.py && node high_angles_compare.js
// Free space: the pattern of ANTENNAS[type] relative to straight ahead, against the gain of the NEC model relative to its own
// gain straight ahead. Over flat average ground: what the tool gives (rays over flat ground, its pattern and its gain) against
// NEC with the Sommerfeld-Norton ground, both relative to their own largest gain, so that a different free-space gain does not
// count as an error of shape; the difference between the two largest gains is given apart.
// Antennas with a floor (ANTENNAS[type].high, used by the rays above 35.5 degrees) have a second line with it.
const fs = require('fs'), path = require('path'), T = require('../../engine.js'), nec = JSON.parse(fs.readFileSync(path.join(__dirname, 'high_angles_nec.json')));
const RAD = Math.PI / 180, db = v => 20 * Math.log10(Math.max(v, 1e-9)), f1 = v => (v >= 0 ? '+' : '') + v.toFixed(1), BANDS = [[35, 50], [51, 65], [66, 80], [81, 89]];
// largest difference tool - NEC in a band, and the level of NEC there (dB under its largest), where it is not more than 20 dB down
const worst = (d, lvl, lo, hi, a0) => { let w = 0, at = null; d.forEach((v, i) => { const a = a0 + i; if (a >= lo && a <= hi && lvl[i] > -20 && Math.abs(v) > Math.abs(w)) { w = v; at = lvl[i]; } }); return at == null ? '      -      ' : `${f1(w).padStart(5)} (${at.toFixed(0).padStart(3)})  `; };
console.log('difference tool - NEC in dB, largest in each band of elevation, with the level of NEC there in brackets (dB under its own largest; angles more than 20 dB down are left out)\n');
console.log('FREE SPACE'.padEnd(34) + BANDS.map(b => (b[0] + '-' + b[1]).padEnd(13)).join('') + ' gain straight ahead: tool / NEC');
for (const [key, type, name] of [['y2', 'y2', 'Yagi 2 el, NBS-like'], ['y2m', 'y2', 'Yagi 2 el, gain as the tool'], ['y3', 'y3', 'Yagi 3 el, NBS'], ['y3m', 'y3', 'Yagi 3 el, gain as the tool'], ['y4', 'y4', 'Yagi 4 el'], ['y4m', 'y4', 'Yagi 4 el, gain as the tool'], ['y5', 'y5', 'Yagi 5 el, NBS'], ['y5m', 'y5', 'Yagi 5 el, gain as the tool'], ['y6', 'y6', 'Yagi 6 el, NBS'], ['y6m', 'y6', 'Yagi 6 el, gain as the tool'], ['y8', 'y8', 'Yagi 8 el'], ['y8m', 'y8', 'Yagi 8 el, gain as the tool'], ['dip', 'dip', 'Dipole'], ['dl', 'dl', 'Delta loop']]) {
  const A = T.ANTENNAS[type], g = nec[key].fs, lvl = g.map(v => v - g[0]), d = lvl.map((v, a) => db(A.pattern(a * RAD)) - v);
  console.log(name.padEnd(34) + BANDS.map(([lo, hi]) => worst(d, lvl, lo, hi, 0)).join('') + ` ${A.gain.toFixed(2)} / ${g[0].toFixed(2)} dBi`);
  if (A.high !== A.pattern) { const dh = lvl.map((v, a) => db(A.high(a * RAD)) - v); console.log('   rays above 35.5 (with the floor)'.padEnd(34) + BANDS.map(([lo, hi]) => worst(dh, lvl, lo, hi, 0)).join('')); } }
console.log('\nOVER FLAT GROUND'.padEnd(35) + BANDS.map(b => (b[0] + '-' + b[1]).padEnd(13)).join('') + ' largest gain: tool / NEC');
const ang = []; for (let a = 1; a <= 89; a++) ang.push(a);
for (const [key, type, name] of [['y2', 'y2', 'Yagi 2 el, NBS-like'], ['y2m', 'y2', 'Yagi 2 el, gain as the tool'], ['y3', 'y3', 'Yagi 3 el, NBS'], ['y3m', 'y3', 'Yagi 3 el, gain as the tool'], ['y4m', 'y4', 'Yagi 4 el, gain as the tool'], ['y5', 'y5', 'Yagi 5 el, NBS'], ['y5m', 'y5', 'Yagi 5 el, gain as the tool'], ['y6m', 'y6', 'Yagi 6 el, gain as the tool'], ['y8', 'y8', 'Yagi 8 el'], ['y8m', 'y8', 'Yagi 8 el, gain as the tool'], ['dip', 'dip', 'Dipole'], ['dl', 'dl', 'Delta loop'], ['ve', 've', 'Elevated vertical'], ['vg', 'vg', 'Vertical on the ground'], ['sq', 'sq', '4 Square, elevated radials']])
  for (const [hw, g] of Object.entries(nec[key].ground)) { const A = T.ANTENNAS[type], lam = 299.792458 / nec[key].f, h = type === 'vg' ? 0.05 * lam : type === 've' || type === 'sq' ? +hw * lam + 0.1 * lam : +hw * lam + (A.centre || 0) * lam;          // the height the page gives the engine (elHeight in index.html)
    const fld = T.elevationPattern({ xs: [-50000, 0, 200000], zs: [0, 0, 0], h, fMHz: nec[key].f, pol: A.pol, pattern: A.pattern, angles: ang }).field, tool = fld.map(v => db(v) + A.gain), pt = Math.max(...tool), pn = Math.max(...g);
    const lvl = g.map(v => v - pn), d = tool.map((v, i) => (v - pt) - lvl[i]);
    console.log(`${name}, ${type === 've' || type === 'sq' || type === 'vg' ? 'base' : type === 'dl' ? 'base' : 'height'} ${hw} wl`.padEnd(34) + BANDS.map(([lo, hi]) => worst(d, lvl, lo, hi, 1)).join('') + ` ${pt.toFixed(1)} / ${pn.toFixed(1)} dBi`);
    if (A.high !== A.pattern) { const th = T.elevationPattern({ xs: [-50000, 0, 200000], zs: [0, 0, 0], h, fMHz: nec[key].f, pol: A.pol, pattern: A.high, angles: ang }).field.map(v => db(v) + A.gain), dh = th.map((v, i) => (v - pt) - lvl[i]);
      console.log('   rays above 35.5 (with the floor)'.padEnd(34) + BANDS.map(([lo, hi]) => worst(dh, lvl, lo, hi, 1)).join('')); } }
