// The dipole and the Yagis of 2 and 3 elements low over flat average ground: the tool beside a whole antenna in NEC-2.
//      python low_heights_models.py && node low_heights_compare.js
// Tool: the pattern of ANTENNAS[type] in free space and its gain, plus the reflection in flat ground (elevationPattern), as it
// is today and with the trial floor above 35 degrees (pattern^2 = cosPow^2 + z^2 sin^2((a - 35) / 55 * 90 deg), z the level at the
// zenith). NEC: the whole antenna over the Sommerfeld-Norton ground, eps 13, sigma 0.005 S/m. Whole degrees, 1 to 89, gains in dBi,
// no average over 1.25 degrees. Differences are tool - NEC of the gains in dBi themselves, not of the shapes.
// Figure of merit: 10 log10 of the sum of (share of the time x gain), in dBi, with the columns of two lu5dx-prn-generator files
// (low_heights_weights.json: GF05 to CX and to LU_COR, 80 and 40 m), over 1-89 degrees.
const fs = require('fs'), path = require('path'), T = require('../../engine.js'), rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, f)));
const nec = rd('low_heights_nec.json'), W = rd('low_heights_weights.json'), RAD = Math.PI / 180, db = v => 20 * Math.log10(Math.max(v, 1e-9)), f1 = v => (v >= 0 ? '+' : '') + v.toFixed(1);
const ZEN = { y2: -5, y3: -8 }, HEIGHTS = ['0.15', '0.25', '0.35', '0.50', '1.00'], ang = []; for (let a = 1; a <= 89; a++) ang.push(a);
const floored = type => { const p = T.ANTENNAS[type].pattern, z = 10 ** (ZEN[type] / 20); return a => { const d = Math.abs(a) / RAD; if (d <= 35) return p(a); const s = z * Math.sin((d - 35) / 55 * Math.PI / 2); return Math.sqrt(p(a) ** 2 + s * s); }; };
const tool = (type, f, h, pattern) => { const A = T.ANTENNAS[type]; return T.elevationPattern({ xs: [-50000, 0, 200000], zs: [0, 0, 0], h, fMHz: f, pol: A.pol, pattern: pattern || A.pattern, angles: ang }).field.map(v => db(v) + A.gain); };
const band = (t, n, lo, hi) => { const pk = Math.max(...n); let w = 0, s = 0, k = 0; for (let a = lo; a <= hi; a++) { if (n[a - 1] < pk - 20) continue; const d = t[a - 1] - n[a - 1]; s += d; k++; if (Math.abs(d) > Math.abs(w)) w = d; } return k ? `${f1(s / k).padStart(5)} /${f1(w).padStart(5)}` : '      -     '; };
const fom = (g, pct) => { let s = 0; for (let a = 1; a <= 89; a++) s += (pct[a - 1] || 0) / 100 * 10 ** (g[a - 1] / 10); return s > 0 ? 10 * Math.log10(s) : null; };
const CASES = [['dip', 'dip', 'Dipole'], ['y2m', 'y2', 'Yagi 2 el'], ['y3m', 'y3', 'Yagi 3 el'], ['y2', 'y2', 'Yagi 2 el, NBS-like design'], ['y3', 'y3', 'Yagi 3 el, NBS design']];
const all = {};
for (const b of ['80', '40']) {
  console.log(`\n${b} m. Difference tool - NEC in dBi: mean / largest in each band of elevation (angles more than 20 dB under the largest of NEC left out), and the largest gain`);
  console.log('antenna'.padEnd(28) + 'height'.padEnd(16) + 'pattern'.padEnd(9) + '1-35'.padEnd(15) + '36-60'.padEnd(15) + '61-89'.padEnd(15) + 'largest gain: tool / NEC (at)     diff');
  for (const [key, type, name] of CASES) for (const hw of HEIGHTS) { const n = nec[`${key} ${b} ${hw}`], g = n.gain, pn = Math.max(...g);
    const variants = [['today', tool(type, n.f, n.h)]]; if (ZEN[type]) variants.push(['floor', tool(type, n.f, n.h, floored(type))]);
    all[`${key} ${b} ${hw}`] = { nec: g, today: variants[0][1], floor: variants[variants.length - 1][1] };
    for (const [label, t] of variants) { const pt = Math.max(...t);
      console.log((label === 'today' ? name : '').padEnd(28) + (label === 'today' ? `${hw} wl ${n.h.toFixed(1)} m` : '').padEnd(16) + label.padEnd(9) + [[1, 35], [36, 60], [61, 89]].map(([lo, hi]) => band(t, g, lo, hi).padEnd(15)).join('') + `${pt.toFixed(1)} (${ang[t.indexOf(pt)]}) / ${pn.toFixed(1)} (${ang[g.indexOf(pn)]})`.padEnd(34) + f1(pt - pn)); } } }
console.log('\n\nShare of the time by range of elevation in the weights, percent: 1-35 / 36-60 / 61-89 (and row 90, left out)');
for (const d of Object.keys(W)) for (const b of ['80', '40']) { const p = W[d][b], s = (lo, hi) => { let v = 0; for (let a = lo; a <= hi; a++) v += p[a - 1] || 0; return v.toFixed(1); }; console.log(`${d} ${b} m`.padEnd(20) + `${s(1, 35)} / ${s(36, 60)} / ${s(61, 89)}  (${(p[89] || 0).toFixed(1)})`); }
console.log('\n\nFigure of merit over 1-89 degrees, dBi: tool today / tool with the floor / NEC, and the differences tool - NEC');
console.log('weights'.padEnd(18) + 'antenna'.padEnd(28) + 'height'.padEnd(10) + 'today   floor     NEC     today-NEC  floor-NEC');
for (const d of Object.keys(W)) for (const b of ['80', '40']) for (const [key, type, name] of CASES) { const best = { today: null, floor: null, nec: null };
  for (const hw of HEIGHTS) { const c = all[`${key} ${b} ${hw}`], v = { today: fom(c.today, W[d][b]), floor: fom(c.floor, W[d][b]), nec: fom(c.nec, W[d][b]) };
    for (const k in v) if (!best[k] || v[k] > best[k].v) best[k] = { v: v[k], hw };
    console.log(`${d} ${b} m`.padEnd(18) + name.padEnd(28) + (hw + ' wl').padEnd(10) + [v.today, v.floor, v.nec].map(x => x.toFixed(1).padStart(5)).join('   ') + '     ' + f1(v.today - v.nec).padStart(6) + '     ' + f1(v.floor - v.nec).padStart(6)); }
  console.log(' '.repeat(18) + `best height: today ${best.today.hw}, floor ${best.floor.hw}, NEC ${best.nec.hw}\n`); }
