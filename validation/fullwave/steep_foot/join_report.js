// The join between the full wave (up to 35 degrees) and the rays (above), measured before writing it.      node join_report.js
// Cases of high_cases.js and synthetic_high_cases.js (2 to 88 degrees; the published engine is good up to 42 on flat ground).
//   1. how far apart the two methods are around 35 degrees
//   2. candidates for the passage from one to the other, each against the referee between 30 and 42 degrees, and the
//      largest change from one degree to the next that the passage itself adds
const fs = require('fs'), path = require('path'), rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, f)));
const sets = [['PR1T, steep from the foot', rd('cases_high.json'), rd('ref_high.json'), c => /PR1T/.test(c.name)], ['El Junco and La Escondida', rd('cases_high.json'), rd('ref_high.json'), c => !/PR1T/.test(c.name)], ['simple shapes', rd('cases_synthetic.json'), rd('ref_synthetic.json'), () => true]];
const db = v => 20 * Math.log10(Math.max(v, 1e-9)), med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)], q90 = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.9)], f1 = v => v.toFixed(1);
// weight of the rays at angle a: 0 up to lo, 1 from hi on, raised cosine between
const wt = (a, lo, hi) => (a <= lo ? 0 : a >= hi ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * (a - lo) / (hi - lo)));
const CAND = [['hard cut at 35', 35, 35], ['33 to 37', 33, 37], ['35 to 40', 35, 40], ['32 to 38', 32, 38], ['30 to 40', 30, 40]];
for (const [title, cs, rf, pick] of sets) {
  const ang = cs[0].ang, at = a => ang.indexOf(a), use = cs.map((c, q) => [c, rf[q].mom]).filter(([c]) => pick(c));
  console.log(`\n== ${title} (${use.length} cases)`);
  // only where the referee is within 20 dB of its peak: inside a null a difference of many dB means nothing
  const gap = a => use.map(([c, m]) => (m[at(a)] > Math.max(...m) - 20 ? Math.abs(db(c.pe[at(a)]) - db(c.ray16[at(a)])) : null)).filter(x => x !== null);
  console.log('full wave against rays, |dB|, median / 9 in 10 / largest:  ' + [30, 33, 35, 37, 40].map(a => { const g = gap(a); return `${a} deg ${f1(med(g))} / ${f1(q90(g))} / ${f1(Math.max(...g))}`; }).join('   '));
  console.log('passage'.padEnd(18) + 'in power: weighted rms 30-42 (median / worst)   step it adds (median / worst)   |  in dB: weighted rms 30-42   step it adds');
  for (const [name, lo, hi] of CAND) { let line = name.padEnd(18);
    for (const mode of ['pow', 'db']) { const errs = [], steps = [];
      for (const [c, m] of use) { const mix = a => { const w = wt(a, lo, hi), p = c.pe[at(a)], r = c.ray16[at(a)]; return mode === 'pow' ? Math.sqrt((1 - w) * p * p + w * r * r) : 10 ** (((1 - w) * db(p) + w * db(r)) / 20); };
        let sw = 0, w = 0; for (let a = 30; a <= 42; a++) { const p = 10 ** (m[at(a)] / 10), d = db(mix(a)) - m[at(a)]; sw += p * d * d; w += p; } errs.push(Math.sqrt(sw / w));
        // the step the passage adds: change of (mixed - referee) from one degree to the next, largest between 29 and 42, where the referee is not in a null
        let st = 0; for (let a = 30; a <= 42; a++) if (m[at(a)] > Math.max(...m) - 20 && m[at(a - 1)] > Math.max(...m) - 20) st = Math.max(st, Math.abs((db(mix(a)) - m[at(a)]) - (db(mix(a - 1)) - m[at(a - 1)]))); steps.push(st); }
      line += `${f1(med(errs))} / ${f1(Math.max(...errs))}`.padStart(20) + `${f1(med(steps))} / ${f1(Math.max(...steps))}`.padStart(32) + (mode === 'pow' ? '             |' : ''); }
    console.log(line); }
  const only = k => { const e = use.map(([c, m]) => { let sw = 0, w = 0; for (let a = 30; a <= 42; a++) { const p = 10 ** (m[at(a)] / 10), d = db(c[k][at(a)]) - m[at(a)]; sw += p * d * d; w += p; } return Math.sqrt(sw / w); }); return `${f1(med(e))} / ${f1(Math.max(...e))}`; };
  console.log('for reference, 30 to 42 degrees with one method alone:  full wave ' + only('pe') + '    rays ' + only('ray16'));
}

// 3. the pattern as the tool has it since v0.90 (engine.js: JOIN, joinField): full wave up to 35.5 degrees, rays from 40, powers
//    mixed between. Weighted rms against the referee, median / worst.
{ const T = require('../../../engine.js'); console.log(`\n== the join of the tool: ${T.JOIN.from} to ${T.JOIN.to} degrees\n` + ''.padEnd(34) + ['5-35', '36-40', '41-60', '61-88'].map(b => b.padStart(13)).join(''));
  for (const [title, cs, rf, pick] of sets) { const ang = cs[0].ang, use = cs.map((c, q) => [c, rf[q].mom]).filter(([c]) => pick(c));
    console.log(`${title} (${use.length})`.padEnd(34) + [[5, 35], [36, 40], [41, 60], [61, 88]].map(([lo, hi]) => { const e = use.map(([c, m]) => { let sw = 0, w = 0; ang.forEach((a, i) => { if (a < lo || a > hi) return; const p = 10 ** (m[i] / 10), d = db(T.joinField(a, c.pe[i], c.ray16[i])) - m[i]; sw += p * d * d; w += p; }); return Math.sqrt(sw / w); }); return `${f1(med(e))} / ${f1(Math.max(...e))}`.padStart(13); }).join('')); } }
