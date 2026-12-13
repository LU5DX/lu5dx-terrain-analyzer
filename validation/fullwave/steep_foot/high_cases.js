// Real profiles from 2 to 88 degrees: what to use above the 35 degrees the full-wave engine is trusted to.
//   node high_cases.js ; python referee.py high ; node report.js high
// Five profiles (first 3 km: at these angles only the ground nearby counts) and six sources. Besides the candidates of common.js:
//   ray4   rays, tolerance of a quarter wave        ray1   rays, tolerance of one wavelength
//   near   rays (a sixteenth of a wave) over the ground within 300 m only, level beyond
//   tilt   two rays over the plane fitted to the ground under the reflection zone of each angle
const { pro, cas, run, save, T } = require('./common.js');
const ang = []; for (let a = 2; a <= 88; a++) ang.push(a);
const out = [];
for (const [name, P] of [['PR1T az 30', pro('PR1T-torre1-30.00.PRO')], ['PR1T az 270', pro('PR1T-torre1-270.00.PRO')], ['El Junco az 24', cas('hd8r-el-junco-az24-20m-caso.json', 3000)], ['El Junco az 355', cas('hd8r-el-junco-az355-caso.json', 3000)], ['La Escondida az 40', cas('lp1h-la-escondida-az40-80m-caso.json', 3000)]])
  for (const [f, h, src] of [[14.15, 20, 'dip'], [14.15, 20, 'arr'], [28.4, 15, 'arr'], [7.1, 20, 'dip'], [3.65, 15, 'dip'], [7.1, 7, 'ver']]) {
    const xs = P.xs.filter(x => x <= 3000), zs = P.zs.slice(0, xs.length);
    out.push(run({ set: 'real', name, xs, zs, bx: P.bx, bz: P.bz, f, h, src, back: P.bx ? 'real' : 'flat' }, ang, ({ base, X, Z, lam, ray }) => {
      const nx = [], nz = []; X.forEach((v, i) => { if (Math.abs(v) <= 300) { nx.push(v); nz.push(Z[i]); } }); nx.unshift(-50000); nz.unshift(nz[0]); nx.push(200000); nz.push(nz[nz.length - 1]);
      const keep = T.simplify(nx, nz, lam / 16), near = T.elevationPattern({ ...base, xs: keep.map(i => nx[i]), zs: keep.map(i => nz[i]) }).field;
      const tilt = ang.map(a => { const L = Math.max(60, 2 * h / Math.tan(a * Math.PI / 180)); let sx = 0, sz = 0, sxx = 0, sxz = 0, n = 0; for (let x = 0; x <= L; x += 5) { const z = T.groundAt(xs, zs, x); sx += x; sz += z; sxx += x * x; sxz += x * z; n++; }
        const b = (n * sxz - sx * sz) / (n * sxx - sx * sx), z0 = T.groundAt(xs, zs, 0); return T.elevationPattern({ ...base, angles: [a], xs: [-50000, 0, 200000], zs: [z0 - 50000 * b, z0, z0 + 200000 * b] }).field[0]; });
      return { ray4: ray(lam / 4), ray1: ray(lam), near, tilt }; }));
  }
save('cases_high.json', out);
