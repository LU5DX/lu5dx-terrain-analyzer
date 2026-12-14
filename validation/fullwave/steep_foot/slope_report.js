// The threshold of the warning for steep ground: the engine against the referee on slopes from the foot.      node slope_report.js
// Level ground and 15 degrees come from the cases of lead_cases.js; 5, 8 and 12 degrees from slope_cases.js. Weighted rms in dB
// between 5 and 20 and between 21 and 35 degrees, and the figure of merit over 1-35 degrees, engine - referee (lead_weights.json).
const fs = require('fs'), path = require('path'), rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, f)));
const W = rd('lead_weights.json'), TRIO = ['FF79-Z14', 'FF79-LU_NEA', 'FF79-ZP'], A = rd('cases_slope.json').map((c, q) => ({ c, m: rd('ref_slope.json')[q].mom })), B = rd('cases_lead.json').map((c, q) => ({ c, m: rd('ref_lead.json')[q].mom })).filter(o => o.c.src === 'dip' && (o.c.lead === null || o.c.lead === 0));
const db = v => 20 * Math.log10(Math.max(v, 1e-9)), f1 = v => v.toFixed(1), sg = v => (v >= 0 ? '+' : '') + v.toFixed(1);
const err = (c, m, lo, hi) => { let sw = 0, w = 0; c.ang.forEach((a, i) => { if (a < lo || a > hi) return; const d = db(c.pe[i]) - m[i], p = 10 ** (m[i] / 10); sw += p * d * d; w += p; }); return Math.sqrt(sw / w); };
const fom = (g, pct) => { let s = 0; for (let a = 1; a <= 35; a++) s += (pct[a] || 0) / 100 * g(a); return s > 0 ? 10 * Math.log10(s) : null; };
for (const [band, hw] of [['20', 1], ['20', 2], ['80', 0.25]]) { const L = [...B, ...A].filter(o => o.c.band === band && o.c.hw === hw).map(o => ({ ...o, th: o.c.slope || (o.c.lead === 0 ? 15 : 0) })).sort((p, q) => p.th - q.th);
  console.log(`\n${band} m, dipole at ${hw} wl (${L[0].c.h} m)\n` + 'slope from the foot'.padEnd(22) + '5-20'.padStart(6) + '21-35'.padStart(7) + '   figure of merit, engine - referee: ' + TRIO.join('  '));
  for (const { c, m, th } of L) console.log((th ? th + ' degrees down' : 'level').padEnd(22) + f1(err(c, m, 5, 20)).padStart(6) + f1(err(c, m, 21, 35)).padStart(7) + '   ' + ''.padEnd(35) + TRIO.map(d => { const p = W[d].bands[band]; return sg(fom(x => c.pe[x - 1] ** 2, p) - fom(x => 10 ** (m[x - 1] / 10), p)).padStart(8); }).join('  ')); }
