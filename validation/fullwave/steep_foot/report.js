// Tables for the cases of this folder against the referee.      node report.js foot | high | synthetic
// Errors in dB over each band of angles, as elsewhere in validation/: plain rms and rms weighted by the power the referee
// puts at each angle (an error inside a null counts little), and for the published engine the error of the mean power.
const fs = require('fs'), path = require('path'), set = process.argv[2] || 'foot';
const cs = JSON.parse(fs.readFileSync(path.join(__dirname, `cases_${set}.json`))), rf = JSON.parse(fs.readFileSync(path.join(__dirname, `ref_${set}.json`)));
const db = v => 20 * Math.log10(Math.max(v, 1e-9)), ang = cs[0].ang;
const err = (f, m, lo, hi) => { let s = 0, n = 0, sw = 0, w = 0, pf = 0; ang.forEach((a, i) => { if (a < lo || a > hi) return; const d = db(f[i]) - m[i], p = 10 ** (m[i] / 10); s += d * d; n++; sw += p * d * d; w += p; pf += f[i] * f[i]; }); return { rms: Math.sqrt(s / n), wrms: Math.sqrt(sw / w), mean: 10 * Math.log10(pf / w) }; };
const f1 = v => v.toFixed(1), sg = v => (v >= 0 ? '+' : '') + v.toFixed(1), med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const SRC = { dip: 'dipole', arr: 'array, no back lobe', ver: 'vertical' };
const label = c => `${c.name} · ${c.f} MHz · ${SRC[c.src]} at ${c.h} m (${(c.h * c.f / 299.792458).toFixed(2)} wl)` + (c.back === 'mirror' ? ' · summit' : '');
const summary = (title, pick, keys, bands) => {
  console.log(`\n${title}: weighted rms, median / worst (${cs.filter(pick).length} cases)\n` + ''.padEnd(8) + bands.map(b => (b[0] + '-' + b[1]).padStart(13)).join(''));
  for (const k of keys) console.log(k.padEnd(8) + bands.map(([lo, hi]) => { if (k === 'pe' && hi > 42) return '-'.padStart(13); const v = cs.map((c, q) => pick(c) ? err(c[k], rf[q].mom, lo, hi).wrms : null).filter(x => x !== null); return (f1(med(v)) + ' / ' + f1(Math.max(...v))).padStart(13); }).join(''));
};
if (set === 'foot') {
  let last = '';
  cs.forEach((c, q) => { const m = rf[q].mom;
    if (c.set !== last) { last = c.set; console.log(`\n== ${last}: published engine, rms / weighted rms / error of the mean power` + '\n' + ''.padEnd(98) + '5-35'.padEnd(20) + '5-20'.padEnd(20) + '21-35'.padEnd(20) + '| 21-35 weighted: filter at 80-89, rays wl/16'); }
    const cell = (lo, hi) => { const e = err(c.pe, m, lo, hi); return `${f1(e.rms)} / ${f1(e.wrms)} / ${sg(e.mean)}`.padEnd(20); };
    console.log(label(c).padEnd(98) + cell(5, 35) + cell(5, 20) + cell(21, 35) + '| ' + f1(err(c.wide, m, 21, 35).wrms).padStart(4) + f1(err(c.ray16, m, 21, 35).wrms).padStart(6)); });
  const B = [[5, 20], [21, 35]], real = c => c.set === 'real' && c.back !== 'mirror';
  summary('PR1T, steep from the foot', c => real(c) && /PR1T/.test(c.name), ['pe', 'wide', 'rayA', 'ray16', 'flat'], B);
  summary('El Junco, La Escondida and the Loanco bluff', c => real(c) && !/PR1T/.test(c.name), ['pe', 'wide', 'rayA', 'ray16', 'flat'], B);
} else {
  const B = [[5, 20], [21, 35], [36, 50], [51, 70], [71, 88]], keys = ['pe', 'wide', 'rayA', 'ray16', 'ray4', 'ray1', 'near', 'tilt', 'flat'].filter(k => cs[0][k]);
  console.log('per case, weighted rms: published engine 5-20 and 21-35 | rays wl/16 at 36-50, 51-70, 71-88 | filter at 80-89, the same three | flat ground, the same three');
  cs.forEach((c, q) => { const m = rf[q].mom, w = (k, lo, hi) => f1(err(c[k], m, lo, hi).wrms).padStart(5); console.log(label(c).padEnd(78) + w('pe', 5, 20) + w('pe', 21, 35) + ' |' + w('ray16', 36, 50) + w('ray16', 51, 70) + w('ray16', 71, 88) + ' |' + w('wide', 36, 50) + w('wide', 51, 70) + w('wide', 71, 88) + ' |' + w('flat', 36, 50) + w('flat', 51, 70) + w('flat', 71, 88)); });
  if (set === 'high') { summary('PR1T, steep from the foot', c => /PR1T/.test(c.name), keys, B); summary('El Junco and La Escondida, 2 to 6 degrees at the foot', c => !/PR1T/.test(c.name), keys, B); }
  else summary('all', () => true, keys, B);
}
