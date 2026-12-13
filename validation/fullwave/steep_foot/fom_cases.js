// What the error of the engine does to the figure of merit: a directive antenna at 0.5, 1, 1.5 and 2 wavelengths on 40, 20
// and 10 m over five grounds, from flat to steep at the foot.
//   node fom_cases.js            writes cases_fom.json (60 cases)
//   python fom_referee.py        writes ref_fom.json (one factorisation per ground and band; about half an hour)
//   node fom_report.js
// The engine runs over the same stretch of profile as the referee. Lengths in km per band (40, 20, 10 m): the whole profile
// wherever the referee can hold it.
const { pro, cas, save, ARR, T } = require('./common.js');
const BANDS = [['40', 7.1], ['20', 14.15], ['10', 28.4]], HWL = [0.5, 1, 1.5, 2];
const G = [
  { id: 'flat', name: 'Flat ground', foot: '0', P: { xs: [0, 3000], zs: [0, 0] }, len: [3, 3, 3] },
  { id: 'escondida', name: 'La Escondida az 40', foot: '2 deg down, broken ground further out', P: cas('lp1h-la-escondida-az40-80m-caso.json', 1e9), len: [14, 14, 14] },
  { id: 'junco', name: 'El Junco az 24', foot: '5 to 6 deg down', P: cas('hd8r-el-junco-az24-20m-caso.json', 1e9), len: [22.5, 22.5, 12] },
  { id: 'pr1t270', name: 'PR1T az 270', foot: '14 to 20 deg down', P: pro('PR1T-torre1-270.00.PRO'), len: [4.41, 4.41, 4.41] },
  { id: 'pr1t30', name: 'PR1T az 30', foot: '21 deg down', P: pro('PR1T-torre1-30.00.PRO'), len: [4.41, 4.41, 4.41] },
];
const low = []; for (let a = 1; a <= 35; a++) low.push(a); const all = []; for (let a = 1; a <= 89; a++) all.push(a);
const out = [];
for (const g of G) BANDS.forEach(([band, f], bi) => {
  const lam = 299.792458 / f, L = g.len[bi] * 1000, xs = g.P.xs.filter(x => x <= L + 1e-6), zs = g.P.zs.slice(0, xs.length);
  const bk = Math.max(40 * lam, 600), ext = Math.max(60 * lam, 1500); let BX = [-bk], BZ = [zs[0]];
  if (g.P.bx) { BX = g.P.bx.slice(); BZ = g.P.bz.slice(); if (BX[0] > -bk) { BX.unshift(-bk); BZ.unshift(BZ[0]); } }
  const X = [...BX, ...xs, xs[xs.length - 1] + ext], Z = [...BZ, ...zs, zs[zs.length - 1]], keep = T.simplify(X, Z, lam / 16), rx = keep.map(i => X[i]), rz = keep.map(i => Z[i]);
  for (const hw of HWL) { const h = Math.round(hw * lam * 10) / 10, base = { h, fMHz: f, pol: 'h', pattern: ARR };
    const t = Date.now(), pe = T.pePattern({ ...base, angles: low, xs, zs }).field, ms = Date.now() - t;
    out.push({ ground: g.id, name: g.name, foot: g.foot, band, f, km: xs[xs.length - 1] / 1000, back: g.P.bx ? 'real' : 'flat', hw, h, X, Z, low, all, pe, ray16: T.elevationPattern({ ...base, angles: all, xs: rx, zs: rz }).field,
      flat: T.elevationPattern({ ...base, angles: all, xs: [-50000, 0, 200000], zs: [0, 0, 0] }).field, ms }); }
  console.log(g.name, band + ' m', (xs[xs.length - 1] / 1000) + ' km');
});
save('cases_fom.json', out);
