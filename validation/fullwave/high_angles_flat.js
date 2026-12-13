// How far up in elevation the full-wave engine (pePattern) can be trusted, measured on flat ground,
// where the two-ray formula of elevationPattern is exact. Prints, for a few antennas, the largest
// difference between the two in three ranges of angles, the computing time, and one case angle by angle.
//
//   node validation/fullwave/high_angles_flat.js
const T = require('../../engine.js');
const db = v => 20 * Math.log10(Math.max(v, 1e-9));
const low = [], all = []; for (let a = 1; a <= 88; a++) { all.push(a); if (a <= 35) low.push(a); }
const CASES = [['dipole, 20 m high, 14.15 MHz', 'dip', 20, 14.15], ['dipole, 10 m high, 3.65 MHz', 'dip', 10, 3.65], ['dipole, 30 m high, 28.4 MHz', 'dip', 30, 28.4],
  ['elevated vertical, base at 7 m, 7.1 MHz', 've', 7, 7.1], ['3-element Yagi, 20 m high, 14.15 MHz', 'y3', 20, 14.15]];
console.log('largest |full wave - two rays| in dB, among the angles within 20 dB of the peak; flat ground, 5 km profile\n');
for (const [name, type, h, f] of CASES) {
  const A = T.ANTENNAS[type], base = { h, fMHz: f, pol: A.pol, pattern: A.pattern, angles: all };
  const ray = T.elevationPattern({ ...base, xs: [-50000, 0, 200000], zs: [0, 0, 0] });
  let t = Date.now(); T.pePattern({ ...base, xs: [0, 5000], zs: [0, 0], angles: low }); const msLow = Date.now() - t;
  t = Date.now(); const pe = T.pePattern({ ...base, xs: [0, 5000], zs: [0, 0] }), msAll = Date.now() - t, peak = Math.max(...ray.field);
  const worst = (lo, hi) => Math.max(0, ...all.map((a, i) => (a >= lo && a <= hi && ray.field[i] > 0.1 * peak ? Math.abs(db(pe.field[i]) - db(ray.field[i])) : 0))).toFixed(2).padStart(7);
  console.log(name.padEnd(40), '1-35:', worst(1, 35), ' 36-42:', worst(36, 42), ' 43-60:', worst(43, 60), ' 61-88:', worst(61, 88), `  time 1-35: ${msLow} ms, 1-88: ${msAll} ms`);
}
{ const A = T.ANTENNAS.dip, as = []; for (let a = 30; a <= 60; a += 2) as.push(a); const base = { h: 20, fMHz: 14.15, pol: A.pol, pattern: A.pattern, angles: as };
  const ray = T.elevationPattern({ ...base, xs: [-50000, 0, 200000], zs: [0, 0, 0] }), pe = T.pePattern({ ...base, xs: [0, 5000], zs: [0, 0] });
  console.log('\ndipole, 20 m high, 14.15 MHz, full wave minus two rays (dB) at each angle:\n' + as.map((a, i) => `${a}°: ${(db(pe.field[i]) - db(ray.field[i])).toFixed(1)}`).join('   ')); }
