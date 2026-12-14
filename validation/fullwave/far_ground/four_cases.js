// Four cases that had no part in choosing the far tolerance: Ushuaia az 29 (a hillside from the foot and a wall from 2.1 km) and
// LP1H az 270, 290 and 330. For each antenna height it builds what the page draws, with three grounds for the rays above 35.5
// degrees: the whole profile at a sixteenth of a wavelength (v0.90 before this change), near fine and far coarser (highTol),
// and the ground cut at the near limit. Once with the 5-element Yagi (peak, teeth) and once with a source without directivity
// (to set against the referee). It also checks that each exported case reproduces its own result below 35 degrees.
//   node four_cases.js && python referee.py four && python four_report.py > results_four.txt
const fs = require('fs'), path = require('path'), E = require('../../../engine.js');
const V = path.join(__dirname, '..', '..', 'cases'), R = 6371000 * 4 / 3, drop = d => d * d / (2 * R);
const PANG90 = []; for (let i = 1; i <= 360; i++) PANG90.push(i / 4);
const G90 = [0.01, 0.01, ...PANG90, 90, 90], J = E.JOIN, HI0 = G90.findIndex(a => a >= J.from), G_PE = G90.slice(0, G90.findIndex(a => a > J.to)), G_HI = G90.slice(HI0);
const avg90 = (fld, gain) => PANG90.map((_, i) => { let q = 0; for (let j = i; j < i + 5; j++) q += fld[j] * fld[j]; return +(10 * Math.log10(Math.max(q / 5, 1e-10)) + gain).toFixed(3); });
const join90 = (low, high) => G90.map((a, k) => (k < HI0 ? low[k] : k >= low.length ? high[k - HI0] : E.joinField(a, low[k], high[k - HI0])));
// the ground of the rays, as engineProfile of index.html builds it (no sea in these four)
function ground(P, PB, tol, cut) {
  const side = (pts, sign) => { let X = pts.map(q => Math.abs(q[0])), Z = pts.map(q => q[1] - drop(q[0]));
    if (cut) { const L = E.nearLimit(X, Z, cut.h), n = X.filter(x => x <= L).length; X = X.slice(0, n); Z = Z.slice(0, n); }
    return E.simplify(X, Z, typeof tol === 'object' ? E.highTol(X, Z, tol.h, tol.lam) : tol).map(i => [sign * X[i], Z[i]]); };
  const f = side(P, 1), b = PB.length ? side([P[0], ...PB], -1).slice(1).reverse() : [], all = b.concat(f);
  return { xs: [all[0][0] - 50000, ...all.map(q => q[0]), all[all.length - 1][0] + 200000], zs: [all[0][1], ...all.map(q => q[1]), all[all.length - 1][1]], kept: f.map(q => Math.round(q[0])) };
}
const CASES = [['Ushuaia az 29', 'ushuaia-ladera-az29-caso.json', [20]], ['LP1H az 270', 'lp1h-la-escondida-az270-caso.json', [45, 20]], ['LP1H az 290', 'lp1h-la-escondida-az290-caso.json', [45, 20]], ['LP1H az 330', 'lp1h-la-escondida-az330-caso.json', [45, 20]]];
const out = [];
for (const [name, file, hs] of CASES) {
  const c = JSON.parse(fs.readFileSync(path.join(V, file))), P = c.profile.forward, PB = c.profile.back, f = c.freqMHz, lam = 299.792458 / f, gr = c.engine.groundLand;
  E.GROUND.land.eps = gr.eps; E.GROUND.land.sigma = gr.sigma;
  // the exported engine profile is the forward profile lowered by the curvature of the Earth
  const xs = P.map(q => q[0]), zs = P.map(q => q[1] - drop(q[0]));
  let dz = 0; for (let i = 0; i < zs.length; i++) dz = Math.max(dz, Math.abs(zs[i] - c.engine.zs[i]), Math.abs(xs[i] - c.engine.xs[i]) / 10);
  for (const h of hs) {
    const pe = pat => E.pePattern({ ground: { eps: gr.eps, sigma: gr.sigma }, xs: c.engine.xs, zs: c.engine.zs, sea: [], farFrom: null, h, fMHz: f, angles: G_PE, pol: 'h', pattern: pat }).field;
    const G = { whole: ground(P, PB, lam * J.tolWl), variant: ground(P, PB, { h, lam }), cut: ground(P, PB, lam * J.tolWl, { h }) };
    const row = { name, f, h, ground: [gr.eps, gr.sigma], profileMismatch: +dz.toFixed(3), nearLimit: E.nearLimit(xs, zs, h), kept: {}, yagi: {}, plain: {} };
    for (const [kind, A, gain] of [['yagi', E.ANTENNAS.y5, E.ANTENNAS.y5.gain], ['plain', E.ANTENNAS.dip, 0]]) {
      const lo = pe(A.pattern);
      for (const k in G) { row[kind][k] = avg90(join90(lo, E.elevationPattern({ xs: G[k].xs, zs: G[k].zs, h, fMHz: f, pol: 'h', pattern: A.high, angles: G_HI }).field), gain); row.kept[k] = G[k].kept; }
    }
    if (h === c.centreHeight) { let d = 0; c.result.angles.forEach((a, i) => { if (a <= 35) d = Math.max(d, Math.abs(row.yagi.variant[i] - c.result.real[i])); }); row.below35 = +d.toFixed(3); }
    // for the referee: back and forward, lowered like the page does, and 1500 m of level ground beyond
    const B = PB.slice().sort((p, q) => p[0] - q[0]);
    row.X = [...B.map(q => q[0]), ...xs, xs[xs.length - 1] + 1500]; row.Z = [...B.map(q => q[1] - drop(q[0])), ...zs, zs[zs.length - 1]];
    out.push(row); console.log(name, h, 'm | profile mismatch', row.profileMismatch, 'm | below 35:', row.below35, 'dB | near limit', Math.round(row.nearLimit), 'm | points', G.whole.kept.length, G.variant.kept.length, G.cut.kept.length);
  }
}
fs.writeFileSync(path.join(__dirname, 'cases_four.json'), JSON.stringify(out));
