// The summit cases (D4C, 16.871 N 24.933 W, 10 m, antenna 20 m up, rocky ground): four bearings with a peak of the rays, against
// the method of moments (ref_d4c.json, from ../mom_v.py). The rule for small steep far stretches as it is in the engine (beyond the
// near limit) and the same rule taken from 200 m on. Source without directivity, averaged over 1.25 degrees like the page.
//      node d4c.js > results_d4c.txt
const fs = require('fs'), E = require('../../../engine.js'), RAD = Math.PI / 180;
// steepSmall of engine.js with the distance it starts from as a parameter
function steepSmallFrom(xs, zs, keep, h, lam, L) {
  const sz = zs[0] + h, c = E.HIGH.small, min = E.HIGH.out * RAD; let k = keep.slice();
  const steep = (a, b) => { if (Math.abs(xs[a] - xs[0]) < L) return false; const o = 2 * Math.atan2(zs[b] - zs[a], xs[b] - xs[a]) - Math.atan2((zs[a] + zs[b]) / 2 - sz, (xs[a] + xs[b]) / 2 - xs[0]); return o >= min && o < Math.PI; };
  for (let guard = 0; guard < 10000; guard++) {
    let hit = null;
    for (let i = 0; i < k.length - 1 && !hit; i++) { if (!steep(k[i], k[i + 1])) continue; let j = i + 1; while (j < k.length - 1 && steep(k[j], k[j + 1])) j++;
      const a = k[i], b = k[j], dx = (xs[a] + xs[b]) / 2 - xs[0], dz = (zs[a] + zs[b]) / 2 - sz, d = Math.hypot(dx, dz), w = Math.abs((xs[b] - xs[a]) * dz - (zs[b] - zs[a]) * dx) / d;
      if (w < c * Math.sqrt(lam * d)) hit = [i, j]; else i = j - 1; }
    if (!hit) break;
    const [i, j] = hit, inner = new Set(k.slice(i + 1, j)); k = k.filter(p => !inner.has(p)); const cand = [];
    for (const q of [i, i + 1]) { if (q <= 0 || q >= k.length - 1) continue; const a = k[q - 1], b = k[q + 1], m = k[q]; cand.push([Math.abs((xs[m] - xs[a]) * (zs[b] - zs[a]) - (zs[m] - zs[a]) * (xs[b] - xs[a])) / Math.hypot(xs[b] - xs[a], zs[b] - zs[a]), q]); }
    if (!cand.length) break; cand.sort((p, q) => p[0] - q[0]); k.splice(cand[0][1], 1);
  }
  return k;
}
const cases = JSON.parse(fs.readFileSync(__dirname + '/cases_d4c.json')), ref = JSON.parse(fs.readFileSync(__dirname + '/ref_d4c.json'));
const an = []; for (let i = 142; i <= 360; i++) an.push(i / 4); an.push(90, 90); const ang = an.slice(2, 219);          // the averages fall on 36 ... 90
for (const c of cases) {
  const lam = 299.792458 / c.f, h = c.h, db = ref.mom[c.name + ':' + c.h], refAt = a => { let q = 0, n = 0; ref.ang.forEach((x, i) => { if (Math.abs(x - a) <= 0.6251) { q += 10 ** (db[i] / 10); n++; } }); return 10 * Math.log10(q / n); }, R = ang.map(refAt);
  const RULE = { 'rule as it is (beyond the near limit)': (X, Z) => E.highKeep(X, Z, h, lam), 'rule from 200 m on': (X, Z) => steepSmallFrom(X, Z, E.simplify(X, Z, E.highTol(X, Z, h, lam)), h, lam, E.HIGH.near) };
  const FX = c.P.map(q => q[0]), FZ = c.P.map(q => q[1]), BX = [0, ...c.PB.map(q => Math.abs(q[0]))], BZ = [c.P[0][1], ...c.PB.map(q => q[1])];
  console.log(c.name + ', ' + c.f + ' MHz, antenna ' + h + ' m up (' + c.note + '); near limit ' + Math.round(E.nearLimit(FX, FZ, h)) + ' m');
  const kept = {};
  for (const name in RULE) { const kf = RULE[name](FX, FZ), kb = RULE[name](BX, BZ), g = kb.slice(1).reverse().map(i => [-BX[i], BZ[i]]).concat(kf.map(i => [FX[i], FZ[i]])); kept[name] = kf;
    const fl = E.elevationPattern({ xs: [g[0][0] - 50000, ...g.map(q => q[0]), g[g.length - 1][0] + 200000], zs: [g[0][1], ...g.map(q => q[1]), g[g.length - 1][1]], grounds: { eps: c.ground[0], sigma: c.ground[1] }, h, fMHz: c.f, pol: 'h', angles: an }).field, av = [];
    for (let i = 0; i + 4 < fl.length; i++) { let q = 0; for (let j = i; j < i + 5; j++) q += fl[j] * fl[j]; av.push(10 * Math.log10(q / 5)); }
    const part = (lo, hi) => { let s = 0, n = 0, m = 0, ma = 0; ang.forEach((a, i) => { if (a < lo || a > hi) return; const d = av[i] - R[i]; s += d * d; n++; if (Math.abs(d) > Math.abs(m)) { m = d; ma = a; } }); return 'rms ' + Math.sqrt(s / n).toFixed(2) + ' dB, worst ' + (m > 0 ? '+' : '') + m.toFixed(1) + ' at ' + ma; };
    console.log('   ' + name.padEnd(40) + ' forward points kept ' + String(kf.length).padStart(3) + ' of ' + FX.length + ' | 36 to 40 degrees: ' + part(36, 40) + ' | 40 to 88: ' + part(40, 88)); }
  const a = kept['rule as it is (beyond the near limit)'], b = kept['rule from 200 m on'], gone = a.filter(i => !b.includes(i)).map(i => Math.round(FX[i]) + ' m (' + Math.round(FZ[i]) + ')');
  console.log('   points only the rule from 200 m takes out: ' + (gone.join(', ') || 'none') + '\n');
}
