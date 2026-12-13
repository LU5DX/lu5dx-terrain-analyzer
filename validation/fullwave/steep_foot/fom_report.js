// Figure of merit with the pattern of the engine and with the pattern of the referee.      node fom_report.js
// Weights: columns of real lu5dx-prn-generator files (fom_weights.json: FF79 to Z14, ZP and LU-NEA; EI59 to Z16, US-FL and
// Z07), percent of the time per whole degree. Two figures, both as the page works them out (power sum, not divided by the
// weight inside the range), in dB relative to the same antenna in free space:
//   1-35   the published one: whole degrees from 1 to 35, engine against referee
//   1-90   preliminary: engine up to 35 degrees and rays (tolerance wl/16) from 36 to 89, with a hard cut at 35, against the
//          referee from 1 to 89. Row 90 of the files is left out.
// The patterns are taken at whole degrees, without the 1.25 degree average of the page, on both sides.
const fs = require('fs'), path = require('path'), rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, f)));
const cs = rd('cases_fom.json'), rf = rd('ref_fom.json'), W = rd('fom_weights.json');
const fom = (gain, pct, lo, hi) => { let s = 0, w = 0; for (let a = lo; a <= hi; a++) { const q = (pct[a] || 0) / 100; s += q * gain(a); w += q; } return w > 0 && s > 0 ? { v: 10 * Math.log10(s), w } : null; };
const OWN = { junco: ['EI59-Z16', 'EI59-US_FL', 'EI59-Z07'] }, TRIO = ['FF79-Z14', 'FF79-ZP', 'FF79-LU_NEA'];
const f1 = v => (v >= 0 ? '+' : '') + v.toFixed(1), rows = [];
for (const c of cs) { const m = rf[`${c.ground} ${c.band} ${c.hw}`].mom, ref = a => 10 ** (m[a - 1] / 10), eng = a => c.pe[a - 1] ** 2, mix = a => (a <= 35 ? c.pe[a - 1] : c.ray16[a - 1]) ** 2;
  for (const d of [...TRIO, ...(OWN[c.ground] || [])]) { const pct = W[d].bands[c.band], e35 = fom(eng, pct, 1, 35), r35 = fom(ref, pct, 1, 35), e90 = fom(mix, pct, 1, 89), r90 = fom(ref, pct, 1, 89);
    rows.push({ c, d, w35: e35 ? e35.w : 0, e35: e35 && e35.v, r35: r35 && r35.v, e90: e90 && e90.v, r90: r90 && r90.v }); } }
console.log('Figure of merit, dB relative to the antenna in free space: engine / referee / difference.   "-": no weight in the range (or under 1 % of the time)\n');
console.log('ground              km  band  height        weights        time in 1-35 |  1-35: engine  referee   diff |  1-90 preliminary: engine+rays  referee   diff');
for (const r of rows) { const c = r.c, ok = r.w35 >= 0.01, n = v => v.toFixed(1).padStart(7);
  console.log(c.name.padEnd(19) + String(c.km).padStart(5) + ('  ' + c.band + ' m').padEnd(7) + `${c.hw} wl ${c.h} m`.padEnd(15) + r.d.padEnd(13) + (Math.round(r.w35 * 100) + ' %').padStart(12) + ' |' + (ok ? '      ' + n(r.e35) + n(r.r35) + '    ' + f1(r.e35 - r.r35).padStart(5) : '            -       -        -') + ' |' + '                    ' + n(r.e90) + n(r.r90) + '    ' + f1(r.e90 - r.r90).padStart(5)); }
// differences only: one line per ground, band and destination, the four heights across
for (const [title, key, lo] of [['1-35 degrees (published figure)', 'e35', 'r35'], ['1-90 degrees, preliminary (hard cut at 35)', 'e90', 'r90']]) {
  console.log(`\n\nDifference engine - referee in the figure of merit, ${title}, dB. Heights 0.5 / 1 / 1.5 / 2 wavelengths\n` + 'ground'.padEnd(21) + 'weights'.padEnd(14) + '40 m'.padEnd(28) + '20 m'.padEnd(28) + '10 m');
  const grounds = [...new Set(cs.map(c => c.ground))];
  for (const g of grounds) for (const d of [...TRIO, ...(OWN[g] || [])]) { let line = rows.find(r => r.c.ground === g).c.name.padEnd(21) + d.padEnd(14);
    for (const b of ['40', '20', '10']) line += rows.filter(r => r.c.ground === g && r.d === d && r.c.band === b).map(r => (key === 'e35' && r.w35 < 0.01 ? '-' : f1(r[key] - r[lo])).padStart(6)).join('').padEnd(28);
    console.log(line); } }
// how large: by ground, and by height on the two steep profiles
const abs = (rs, k, l) => rs.filter(r => k === 'e90' || r.w35 >= 0.01).map(r => Math.abs(r[k] - r[l])), med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)], line = a => `${med(a).toFixed(1)} / ${Math.max(...a).toFixed(1)}  (${a.filter(x => x > 1).length} of ${a.length} above 1 dB)`;
console.log('\n\nSize of the difference, median / largest, with the three FF79 weights');
for (const g of [...new Set(cs.map(c => c.ground))]) { const rs = rows.filter(r => r.c.ground === g && TRIO.includes(r.d)); console.log((rs[0].c.name + ' (' + rs[0].c.foot + ')').padEnd(62) + '1-35: ' + line(abs(rs, 'e35', 'r35')).padEnd(40) + '1-90 preliminary: ' + line(abs(rs, 'e90', 'r90'))); }
for (const hw of [0.5, 1, 1.5, 2]) { const rs = rows.filter(r => /pr1t/.test(r.c.ground) && r.c.hw === hw); console.log(('PR1T, both bearings, ' + hw + ' wl').padEnd(62) + '1-35: ' + line(abs(rs, 'e35', 'r35')).padEnd(40) + '1-90 preliminary: ' + line(abs(rs, 'e90', 'r90'))); }
for (const d of TRIO) { const rs = rows.filter(r => /pr1t/.test(r.c.ground) && r.d === d); console.log(('PR1T, both bearings, ' + d).padEnd(62) + '1-35: ' + line(abs(rs, 'e35', 'r35')).padEnd(40) + '1-90 preliminary: ' + line(abs(rs, 'e90', 'r90'))); }
