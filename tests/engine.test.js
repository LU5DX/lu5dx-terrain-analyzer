'use strict';
const E = require('../engine.js'), { cadd, cmul, cabs, cexp } = E._c, RAD = Math.PI / 180;
let fails = 0; const ok = (name, cond, extra = '') => { console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!cond) fails++; };
const angles = []; for (let a = 0.25; a <= 40; a += 0.25) angles.push(a);
const flat = (len = 200000) => ({ xs: [-len, 0, len], zs: [0, 0, 0] });
const f = 14.1, lam = 299.792458 / f, k = 2 * Math.PI / lam;
const maxDiff = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);

// 1. horizontal antenna one wavelength over a perfect conductor: 2|sin(kh sin psi)|
{ const h = lam, r = E.elevationPattern({ ...flat(), h, fMHz: f, pol: 'h', grounds: { eps: 1, sigma: 1e7 }, angles });
  const ref = angles.map(a => 2 * Math.abs(Math.sin(k * h * Math.sin(a * RAD))));
  ok('flat perfect ground, horizontal, h = 1 wl', maxDiff(r.field, ref) < 2e-3, 'max diff ' + maxDiff(r.field, ref).toExponential(1));
  const pk = angles[r.field.indexOf(Math.max(...r.field.slice(0, 80)))]; ok('first lobe at asin(1/4) = 14.5 deg', Math.abs(pk - 14.5) <= 0.25, 'peak ' + pk); }

// 2. real ground, both polarisations: closed form with the Fresnel coefficient
for (const pol of ['h', 'v']) { const h = 20, g = E.GROUND.land, pat = pol === 'v' ? E.PATTERNS.vertical : E.PATTERNS.iso;
  const r = E.elevationPattern({ ...flat(), h, fMHz: f, pol, grounds: g, angles, pattern: pat });
  const ref = angles.map(a => { const p = a * RAD, R = E.fresnel(pol, p, g.eps, g.sigma, f); return pat(p) * cabs(cadd([1, 0], cmul(R, cexp(-2 * k * h * Math.sin(p))))); });
  ok(`flat average ground, pol ${pol}, h = 20 m`, maxDiff(r.field, ref) < 1e-9); }

// 3. Fresnel sanity: limits and pseudo-Brewster dip for vertical polarisation over land
{ const Rh = E.fresnel('h', 10 * RAD, 1, 1e7, f), Rv = E.fresnel('v', 10 * RAD, 1, 1e7, f);
  ok('perfect conductor: Rh = -1, Rv = +1', Math.abs(Rh[0] + 1) < 1e-3 && Math.abs(Rv[0] - 1) < 1e-2);
  let best = 0, at = 0; for (let a = 1; a < 60; a += 0.5) { const m = cabs(E.fresnel('v', a * RAD, 13, 0.005, f)); if (!best || m < best) { best = m; at = a; } }
  ok('vertical over land: |Rv| minimum near 15 deg', at > 12 && at < 18, `min ${best.toFixed(3)} at ${at} deg`);
  ok('grazing limit: Rv -> -1, Rh -> -1', Math.abs(E.fresnel('v', 0.01 * RAD, 13, 0.005, f)[0] + 1) < 0.02 && Math.abs(E.fresnel('h', 0.01 * RAD, 13, 0.005, f)[0] + 1) < 0.02); }

// 4. ground sloping down 5 degrees ahead: same as flat ground with the pattern turned 5 degrees down
{ const al = 5 * RAD, L = 200000, h = 25, g = { eps: 1, sigma: 1e7 };
  const r = E.elevationPattern({ xs: [-L, 0, L], zs: [L * Math.tan(al), 0, -L * Math.tan(al)], h, fMHz: f, pol: 'h', grounds: g, angles });
  const d = h * Math.cos(al), ref = angles.map(a => 2 * Math.abs(Math.sin(k * d * Math.sin(a * RAD + al))));
  ok('5 deg downslope, horizontal', maxDiff(r.field, ref) < 2e-3, 'max diff ' + maxDiff(r.field, ref).toExponential(1)); }

// 5. vertical 44 m above the sea: two rays
{ const h = 44, g = E.GROUND.sea, r = E.elevationPattern({ ...flat(), h, fMHz: 7.1, pol: 'v', grounds: g, angles, pattern: E.PATTERNS.vertical }), k7 = 2 * Math.PI * 7.1 / 299.792458;
  const ref = angles.map(a => { const p = a * RAD, R = E.fresnel('v', p, g.eps, g.sigma, 7.1); return Math.cos(p) * cabs(cadd([1, 0], cmul(R, cexp(-2 * k7 * h * Math.sin(p))))); });
  ok('vertical 44 m over the sea', maxDiff(r.field, ref) < 1e-9); }

// 6. cliff: 100 m of plateau, then a 44 m drop to the sea. Antenna 10 m up at the start of the plateau.
//    Geometry says: below 5.71 deg only the sea reflects, above it only the plateau.
{ const xs = [-1000, 0, 100, 100.001, 300000], zs = [0, 0, 0, -44, -44], g = { eps: 1, sigma: 1e7 }, h = 10;
  const r = E.elevationPattern({ xs, zs, h, fMHz: f, pol: 'h', grounds: g, angles: [3, 5, 5.6, 5.8, 8, 12], diffraction: false });
  const two = (hh, a) => 2 * Math.abs(Math.sin(k * hh * Math.sin(a * RAD)));
  const ref = [two(54, 3), two(54, 5), two(54, 5.6), two(10, 5.8), two(10, 8), two(10, 12)];
  ok('cliff, rays only: sea reflection below 5.7 deg, plateau above', maxDiff(r.field, ref) < 2e-3, r.field.map(v => v.toFixed(3)).join(' ')); }

// 7. shadowing: a hill ahead taller than the antenna hides the low angles completely
{ const xs = [-1000, 0, 500, 600, 700, 100000], zs = [0, 0, 0, 60, 0, 0], r = E.elevationPattern({ xs, zs, h: 15, fMHz: f, pol: 'h', angles: [1, 2, 4, 20], diffraction: false });
  ok('hill 60 m high at 600 m, rays only: no field at 1-4 deg, field at 20 deg', r.field[0] === 0 && r.field[1] === 0 && r.field[2] === 0 && r.field[3] > 0, r.field.map(v => v.toFixed(3)).join(' ')); }

// ---------- diffraction ----------
// 8. transition function against published values (Kouyoumjian and Pathak): F(0.1), F(1), F(10)
{ const near = (X, re, im) => { const v = E.transitionF(X); return Math.abs(v[0] - re) < 2e-3 && Math.abs(v[1] - im) < 2e-3; };
  ok('transition function F(X)', near(0.1, 0.368, 0.234) && near(1, 0.810, 0.232) && near(10, 0.993, 0.048)); }

// 9. wedge coefficient against the exact Sommerfeld solution for a conducting half-plane (plane wave, both polarisations),
//    including points 0.1 deg either side of the shadow and reflection boundaries
{ const G = x => { const M = 20000, hh = Math.abs(x) / M; let re = 0, im = 0; for (let m = 0; m <= M; m++) { const t = m * hh, c = (m === 0 || m === M ? 1 : m % 2 ? 4 : 2); re += c * Math.cos(t * t); im -= c * Math.sin(t * t); } re *= hh / 3; im *= hh / 3; if (x < 0) { re = -re; im = -im; } const a = Math.sqrt(Math.PI) / 2 * Math.SQRT1_2; return [a - re, -a - im]; };
  const exact = (kk, rho, phi, phip, hard) => { const pre = cmul(cexp(Math.PI / 4), [1 / Math.sqrt(Math.PI), 0]);
    const t1 = cmul(cexp(kk * rho * Math.cos(phi - phip)), G(-Math.sqrt(2 * kk * rho) * Math.cos((phi - phip) / 2))), t2 = cmul(cexp(kk * rho * Math.cos(phi + phip)), G(-Math.sqrt(2 * kk * rho) * Math.cos((phi + phip) / 2))), sg = hard ? 1 : -1;
    return cmul(pre, [t1[0] + sg * t2[0], t1[1] + sg * t2[1]]); };
  const utd = (kk, rho, phi, phip, hard) => { const R = hard ? [1, 0] : [-1, 0]; let e = [0, 0];
    if (Math.abs(phi - phip) < Math.PI) e = cadd(e, cexp(kk * rho * Math.cos(phi - phip)));
    if (phi + phip < Math.PI) e = cadd(e, cmul(R, cexp(kk * rho * Math.cos(phi + phip))));
    return cadd(e, cmul(E.utdD(kk, 2, phi, phip, rho, R, R), [Math.cos(-kk * rho) / Math.sqrt(rho), Math.sin(-kk * rho) / Math.sqrt(rho)])); };
  let worst = 0; const kk = 2 * Math.PI;
  for (const hard of [false, true]) for (const rho of [0.5, 3, 20]) for (const phip of [30, 75, 140]) for (const phi of [5, 60, 104.9, 105.1, 149.9, 150.1, 209.9, 210.1, 254.9, 255.1, 300, 355]) {
    const a = exact(kk, rho, phi * RAD, phip * RAD, hard), b = utd(kk, rho, phi * RAD, phip * RAD, hard); worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1])); }
  ok('wedge coefficient = exact half-plane solution (216 cases)', worst < 1e-4, 'max error ' + worst.toExponential(1)); }

// 10. no steps: sweeping the look angle in 0.02 deg steps, the pattern must not jump
{ const fine = []; for (let a = 0.2; a <= 35; a += 0.02) fine.push(+a.toFixed(2));
  const step = o => { const r = E.elevationPattern({ fMHz: f, angles: fine, ...o }).field; let m = 0; for (let i = 1; i < r.length; i++) m = Math.max(m, Math.abs(r[i] - r[i - 1])); return m; };
  const pec = { eps: 1, sigma: 1e7 }, L = E.GROUND.land, Sg = E.GROUND.sea;
  const cliff = { xs: [-1000, 0, 100, 100.001, 300000], zs: [0, 0, 0, -44, -44], h: 10 };
  const hill = { xs: [-1000, 0, 500, 600, 700, 100000], zs: [0, 0, 0, 60, 0, 0], h: 15 };
  const valley = { xs: [-1000, 0, 200, 600, 1000, 100000], zs: [0, 0, 0, -40, 0, 0], h: 23 };
  const rolling = { xs: [-1000, 0, 150, 400, 650, 900, 1300, 2000, 100000], zs: [0, 0, 8, -5, 12, 30, 10, -20, -20], h: 18 };
  const cases = [['cliff, perfect ground, horizontal', { ...cliff, grounds: pec, pol: 'h' }], ['cliff, land over sea, horizontal', { ...cliff, grounds: [L, L, L, Sg], pol: 'h' }],
    ['cliff, land over sea, vertical', { ...cliff, grounds: [L, L, L, Sg], pol: 'v', pattern: E.PATTERNS.vertical }], ['hill in front, horizontal', { ...hill, grounds: pec, pol: 'h' }],
    ['hill in front, vertical', { ...hill, pol: 'v', pattern: E.PATTERNS.vertical }], ['valley, horizontal', { ...valley, pol: 'h' }], ['rolling ground, horizontal', { ...rolling, pol: 'h' }], ['rolling ground, vertical', { ...rolling, pol: 'v', pattern: E.PATTERNS.vertical }]];
  // single edges must be clean; broken ground keeps small steps (under 0.1) where a doubly diffracted ray crosses a transition zone
  for (const [name, o] of cases) { const withD = step(o), rays = step({ ...o, diffraction: false, doubleReflection: false }), lim = /valley|rolling/.test(name) ? 0.1 : 0.03;
    ok('no steps: ' + name, withD < lim, `largest step ${withD.toFixed(3)}, limit ${lim} (rays only: ${rays.toFixed(3)})`); } }

// 11. far from any edge nothing changes: flat ground with diffraction on equals the closed form
{ const h = 20, g = E.GROUND.land, r = E.elevationPattern({ xs: [-50000, -20000, 0, 30000, 80000], zs: [0, 0, 0, 0, 0], h, fMHz: f, pol: 'h', grounds: g, angles });
  const ref = angles.map(a => { const p = a * RAD, R = E.fresnel('h', p, g.eps, g.sigma, f); return cabs(cadd([1, 0], cmul(R, cexp(-2 * k * h * Math.sin(p))))); });
  ok('flat ground split in several facets: no spurious diffraction', maxDiff(r.field, ref) < 1e-9); }

// 12. profile simplification and antenna table
{ const xs = [], zs = []; for (let i = 0; i <= 100; i++) { xs.push(i * 30); zs.push(i < 40 ? 50 + (i % 2) * 0.4 : i < 50 ? 50 - (i - 40) * 5 : 0); }
  const kept = E.simplify(xs, zs, 1); ok('simplify keeps the real bends and drops the ripple', kept.length === 4 && kept.includes(50) && Math.abs(kept[1] - 40) <= 1, 'kept ' + kept.join(','));
  const y3 = E.ANTENNAS.y3.pattern; ok('3-element Yagi: half power at +-50 deg', Math.abs(y3(50 * RAD) - Math.SQRT1_2) < 1e-9 && y3(0) === 1 && y3(2) === 0);
  const g = E.GROUND.land, r = E.elevationPattern({ ...flat(), h: 0.05 * lam, fMHz: f, pol: 'v', grounds: { eps: 1, sigma: 1e7 }, angles: [1], pattern: E.PATTERNS.vertical });
  ok('ground vertical over perfect ground: 5.15 dBi at the horizon', Math.abs(20 * Math.log10(r.field[0]) + E.ANTENNAS.vg.gain - 5.15) < 0.05, (20 * Math.log10(r.field[0]) + E.ANTENNAS.vg.gain).toFixed(2) + ' dBi'); }

// 13. stacks: the phasors of two antennas on one mast add up to the closed form over perfect flat ground
{ const pec = { eps: 1, sigma: 1e7 }, h1 = 12, h2 = 27, run = h => E.elevationPattern({ ...flat(), h, fMHz: f, pol: 'h', grounds: pec, angles }), r1 = run(h1), r2 = run(h2);
  const got = angles.map((_, i) => cabs(cadd(r1.phasor[i], r2.phasor[i]))), ref = angles.map(a => 2 * Math.abs(Math.sin(k * h1 * Math.sin(a * RAD)) + Math.sin(k * h2 * Math.sin(a * RAD))));
  ok('stack of two over perfect flat ground = 2 |sin(k h1 sin a) + sin(k h2 sin a)|', maxDiff(got, ref) < 1e-3, 'max difference ' + maxDiff(got, ref).toExponential(1));
  ok('phasor magnitude equals field', maxDiff(r1.phasor.map(cabs), r1.field) < 1e-12); }

// 14. full wave (parabolic equation): flat ground is exact, phasors agree with the ray engine, and a tilted plane follows its closed form
{ const pec = { eps: 1, sigma: 1e7 }, h = 23, r = E.pePattern({ xs: [0, 14000], zs: [0, 0], h, fMHz: f, angles }), ray = E.elevationPattern({ ...flat(), h, fMHz: f, pol: 'h', grounds: pec, angles });
  const ref = angles.map(a => 2 * Math.abs(Math.sin(k * h * Math.sin(a * RAD))));
  ok('full wave over flat perfect ground = 2 |sin(k h sin a)|', maxDiff(r.field, ref) < 2e-3, 'max difference ' + maxDiff(r.field, ref).toExponential(1));
  ok('full-wave phasors = ray phasors on flat ground', Math.max(...angles.map((_, i) => Math.hypot(r.phasor[i][0] - ray.phasor[i][0], r.phasor[i][1] - ray.phasor[i][1]))) < 2e-3);
  const al = 3 * RAD, L = 14000, d = E.pePattern({ xs: [0, L], zs: [0, -L * Math.tan(al)], h, fMHz: f, angles }), sel = angles.map((a, i) => (a >= 4 && a <= 30 ? i : -1)).filter(i => i >= 0);
  const refd = angles.map(a => 2 * Math.abs(Math.sin(k * h * Math.cos(al) * Math.sin(a * RAD + al)))), err = Math.max(...sel.map(i => Math.abs(d.field[i] - refd[i])));
  ok('full wave over a 3 degree down slope = tilted-plane closed form within 0.16 of 2 (4 to 30 degrees; staircase ground)', err < 0.16, 'max difference ' + err.toFixed(3)); }

// 15. bad inputs are refused with a clear error instead of NaN or an endless loop
{ const good = { xs: [0, 1000], zs: [0, 0], h: 10, fMHz: 14, angles: [5] }, bad = [{ zs: [0] }, { xs: [0, NaN] }, { xs: [10, 0] }, { fMHz: 0 }, { fMHz: -3 }, { h: NaN }, { angles: [] }];
  const throws = fn => { try { fn(); return false; } catch (e) { return e instanceof RangeError || e instanceof TypeError; } };
  ok('elevationPattern refuses bad inputs', bad.every(b => throws(() => E.elevationPattern({ ...good, pol: 'h', ...b }))));
  ok('pePattern refuses bad inputs', bad.every(b => throws(() => E.pePattern({ ...good, ...b }))));
  ok('good inputs still pass', !throws(() => E.elevationPattern({ ...good, pol: 'h' })) && !throws(() => E.pePattern(good))); }

// 16. full wave, vertical polarisation over real ground: flat ground is the two-ray formula, for land and for sea (which needs the
//     surface-wave term of the source to be right), and a shore in front lifts the low angles that pure land would not reach
{ const angles = []; for (let a = 2; a <= 35; a += 1) angles.push(a);
  const base = { xs: [0, 5000], zs: [0, 0], h: 7, fMHz: 7.1, pol: 'v', pattern: E.ANTENNAS.ve.pattern, angles }, db = v => 20 * Math.log10(v);
  const flat = gr => E.elevationPattern({ ...base, xs: [-50000, 0, 200000], zs: [0, 0, 0], grounds: gr });
  const land = E.pePattern(base), sea = E.pePattern({ ...base, ground: E.GROUND.sea }), rl = flat(E.GROUND.land), rs = flat(E.GROUND.sea);
  const dB = (a, b) => Math.max(...a.map((v, i) => Math.abs(db(v) - db(b[i]))));
  ok('vertical full wave over flat land = ray engine within 0.1 dB', dB(land.field, rl.field) < 0.1, 'max ' + dB(land.field, rl.field).toFixed(3) + ' dB');
  ok('vertical full wave over flat sea = ray engine within 0.05 dB', dB(sea.field, rs.field) < 0.05, 'max ' + dB(sea.field, rs.field).toFixed(3) + ' dB');
  ok('vertical full-wave phasors = ray phasors on flat land', Math.max(...angles.map((_, i) => Math.hypot(land.phasor[i][0] - rl.phasor[i][0], land.phasor[i][1] - rl.phasor[i][1]))) < 0.02);
  const shore = E.pePattern({ ...base, farFrom: 100 }), i5 = angles.indexOf(5), i30 = angles.indexOf(30);
  ok('sea from 100 m on: 5 degrees gains more than 5 dB over pure land, 30 degrees stays within 2.5 dB of it', db(shore.field[i5]) - db(land.field[i5]) > 5 && Math.abs(db(shore.field[i30]) - db(land.field[i30])) < 2.5, `${(db(shore.field[i5]) - db(land.field[i5])).toFixed(1)} dB, ${(db(shore.field[i30]) - db(land.field[i30])).toFixed(1)} dB`); }

// 17. full wave, horizontal polarisation over real ground (impedance boundary): flat ground is the two-ray formula with the
// reflection coefficient of that ground, for a high and for a low antenna; pec: true still gives the perfect conductor
{ const angles = []; for (let a = 2; a <= 35; a += 1) angles.push(a); const db = v => 20 * Math.log10(v), dB = (a, b) => Math.max(...a.map((v, i) => Math.abs(db(v) - db(b[i]))));
  for (const [f, h] of [[14.15, 30], [3.65, 10], [1.83, 10]]) {
    const base = { xs: [0, 5000], zs: [0, 0], h, fMHz: f, pol: 'h', pattern: E.ANTENNAS.y3.pattern, angles }, rl = E.elevationPattern({ ...base, xs: [-50000, 0, 200000], zs: [0, 0, 0] }), pe = E.pePattern(base);
    ok(`horizontal full wave over flat land = ray engine within 0.1 dB (${f} MHz, ${h} m)`, dB(pe.field, rl.field) < 0.1, 'max ' + dB(pe.field, rl.field).toFixed(3) + ' dB');
    if (f > 10) ok('horizontal full-wave phasors = ray phasors on flat land', Math.max(...angles.map((_, i) => Math.hypot(pe.phasor[i][0] - rl.phasor[i][0], pe.phasor[i][1] - rl.phasor[i][1]))) < 0.02);
  }
  const b = { xs: [0, 5000], zs: [0, 0], h: 10, fMHz: 3.65, pattern: E.PATTERNS.iso, angles }, old = E.pePattern(b), pec = E.pePattern({ ...b, pol: 'h', pec: true }), real = E.pePattern({ ...b, pol: 'h' });
  ok('pec: true is the perfect conductor of before', dB(old.field, pec.field) < 1e-9);
  ok('a low dipole on 80 m: real ground gives about 1 dB more at low angles than a perfect conductor', db(real.field[3]) - db(pec.field[3]) > 0.7 && db(real.field[3]) - db(pec.field[3]) < 1.7, (db(real.field[3]) - db(pec.field[3])).toFixed(2) + ' dB at 5 degrees');
}

// 18. sea as a stretch of the profile: one endless stretch is the old farFrom; land after the sea takes the low angles of a vertical back down
{ const angles = [3, 5, 10, 20, 30], base = { xs: [0, 100, 400, 5000], zs: [0, 0, 0, 0], h: 7, fMHz: 7.1, pol: 'v', pattern: E.PATTERNS.iso, angles }, db = v => 20 * Math.log10(v);
  const a = E.pePattern({ ...base, farFrom: 100 }), b = E.pePattern({ ...base, sea: [[100, Infinity]] }), bay = E.pePattern({ ...base, sea: [[100, 400]] }), land = E.pePattern(base);
  ok('sea: [[x, Infinity]] is farFrom: x', Math.max(...a.field.map((v, i) => Math.abs(v - b.field[i]))) < 1e-12);
  ok('a bay 300 m wide, land after it: at 5 degrees between all land and all sea, 2 dB or more under all sea', db(bay.field[1]) > db(land.field[1]) && db(bay.field[1]) < db(a.field[1]) - 2, `${db(land.field[1]).toFixed(1)} / ${db(bay.field[1]).toFixed(1)} / ${db(a.field[1]).toFixed(1)} dB`);
}

// 19. delta loop as a point source (gain, own pattern, centre 0.081 wavelengths above the base) against NEC-2 with the real
// triangle over average ground (Sommerfeld), flat: gain in dBi at 5, 10, 20 and 30 degrees
{ const d = E.ANTENNAS.dl, nec = [[14.15, 3, [-9.2, -3.5, 1.5, 3.7]], [14.15, 21, [3.9, 8.0, 5.4, -3.4]], [3.65, 10, [-9.6, -3.8, 1.4, 3.7]], [1.83, 190, [4.9, 8.5, 1.0, 5.0]], [7.1, 10, [-6.7, -1.0, 3.8, 5.5]]];
  for (const [f, hb, ref] of nec) { const lam = 299.792458 / f, r = E.elevationPattern({ xs: [-50000, 0, 200000], zs: [0, 0, 0], h: hb + d.centre * lam, fMHz: f, pol: d.pol, pattern: d.pattern, angles: [5, 10, 20, 30] }).field.map(v => 20 * Math.log10(v) + d.gain), worst = Math.max(...r.map((v, i) => Math.abs(v - ref[i])));
    ok(`delta loop, base at ${hb} m on ${f} MHz: within 0.9 dB of NEC`, worst < 0.9, 'worst ' + worst.toFixed(2) + ' dB'); }
}

// 20. the whole pattern, 1 to 89 degrees: full wave up to JOIN.from, rays from JOIN.to, a gradual passage between them
{ const J = E.JOIN, db = v => 20 * Math.log10(Math.max(v, 1e-9)), angles = []; for (let a = 1; a <= 89; a += 0.5) angles.push(a);
  ok('the passage goes from 35.5 to 40 degrees: nothing of the rays up to 35.5, nothing of the full wave from 40', J.from === 35.5 && J.to === 40 && E.joinWeight(35) === 0 && E.joinWeight(35.5) === 0 && E.joinWeight(40) === 1 && E.joinWeight(60) === 1);
  let mono = true, step = 0; for (let a = 35.5; a < 40; a += 0.25) { const d = E.joinWeight(a + 0.25) - E.joinWeight(a); if (d < 0) mono = false; step = Math.max(step, d); }
  ok('the share of the rays only grows, 0.09 per quarter of a degree at most', mono && step < 0.09 && Math.abs(E.joinWeight(37.75) - 0.5) < 1e-12, 'largest step ' + step.toFixed(3));
  ok('powers are mixed: equal fields stay equal, and half way two fields give their rms', E.joinField(37.75, 0.7, 0.7) === 0.7 && Math.abs(E.joinField(37.75, 1, 0) - Math.SQRT1_2) < 1e-12 && E.joinField(30, 0.3, 9) === 0.3 && E.joinField(50, 9, 0.3) === 0.3);
  // flat ground: both methods are right there, so the joined curve is the two-ray answer all the way up
  for (const [f, h, type] of [[14.15, 20, 'y3'], [28.4, 21, 'dip'], [7.1, 7, 've'], [3.65, 20, 'dip']]) { const A = E.ANTENNAS[type], base = { h, fMHz: f, pol: A.pol, pattern: A.pattern };
    const lowA = angles.filter(a => a <= J.to), pe = E.pePattern({ ...base, xs: [0, 5000], zs: [0, 0], angles: lowA }).field, ray = E.elevationPattern({ ...base, xs: [-50000, 0, 200000], zs: [0, 0, 0], angles }).field;
    const whole = angles.map((a, i) => E.joinField(a, i < pe.length ? pe[i] : ray[i], ray[i])), peak = Math.max(...ray);
    const worst = Math.max(...angles.map((a, i) => (ray[i] > peak / 10 ? Math.abs(db(whole[i]) - db(ray[i])) : 0)));
    ok(`whole pattern over flat ground = two rays within 0.2 dB, 1 to 89 degrees (${type}, ${f} MHz, ${h} m)`, worst < 0.2, 'worst ' + worst.toFixed(3) + ' dB'); }
  // asking the full wave for angles up to 40 degrees leaves its answers up to 35.5 exactly as they were
  { const b = { xs: [0, 300, 600, 900, 5000], zs: [0, 0, 40, 0, 0], h: 20, fMHz: 14.15, pol: 'h', pattern: E.ANTENNAS.y3.pattern }, a35 = angles.filter(a => a <= 35.5), a40 = angles.filter(a => a <= 40), p = E.pePattern({ ...b, angles: a35 }), q = E.pePattern({ ...b, angles: a40 });
    ok('full wave: the angles up to 35.5 do not depend on asking up to 40', a35.every((_, i) => p.field[i] === q.field[i] && p.phasor[i][0] === q.phasor[i][0] && p.phasor[i][1] === q.phasor[i][1])); }
}

// 21. a real flat place as a control (validation/cases/gf05-pampa-llana-az64-80m-caso.json: the pampa, 15 km with 30 m between the
// lowest and the highest point): the terrain does nothing there, so the rays above 35 degrees, over the profile simplified to a
// sixteenth of a wavelength, give flat ground, and so does the full wave below
{ const c = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'validation', 'cases', 'gf05-pampa-llana-az64-80m-caso.json'), 'utf8')), db = v => 20 * Math.log10(Math.max(v, 1e-9));
  const F = c.profile.forward, B = c.profile.back.slice().sort((p, q) => p[0] - q[0]), X = [...B.map(q => q[0]), ...F.map(q => q[0])], Z = [...B.map(q => q[1]), ...F.map(q => q[1])];
  X.unshift(X[0] - 50000); Z.unshift(Z[0]); X.push(X[X.length - 1] + 200000); Z.push(Z[Z.length - 1]);
  const hi = [], lo = []; for (let a = 36; a <= 89; a++) hi.push(a); for (let a = 1; a <= 35; a++) lo.push(a);
  const far = (a, b) => { const pk = Math.max(...b); return Math.max(...a.map((v, i) => (b[i] > pk / 10 ? Math.abs(db(v) - db(b[i])) : 0))); };
  for (const [f, h, type, name] of [[c.freqMHz, c.centreHeight, c.antenna.type, 'the antenna of the case, a 2-element Yagi on 80 m at 23 m'], [7.1, 20, 'dip', 'a dipole on 40 m at 20 m']]) {
    const A = E.ANTENNAS[type], base = { h, fMHz: f, pol: A.pol, pattern: A.pattern }, keep = E.simplify(X, Z, 299.792458 / f * E.JOIN.tolWl), flat = an => E.elevationPattern({ ...base, xs: [-50000, 0, 200000], zs: [0, 0, 0], angles: an }).field;
    const d1 = far(E.elevationPattern({ ...base, xs: keep.map(i => X[i]), zs: keep.map(i => Z[i]), angles: hi }).field, flat(hi)), d2 = far(E.pePattern({ ...base, xs: F.map(q => q[0]), zs: F.map(q => q[1]), angles: lo }).field, flat(lo));
    ok(`flat pampa, ${name}: rays from 36 to 89 degrees = flat ground within 0.5 dB`, d1 < 0.5, 'largest ' + d1.toFixed(2) + ' dB');
    ok(`flat pampa, ${name}: full wave from 1 to 35 degrees = flat ground within 0.3 dB`, d2 < 0.3, 'largest ' + d2.toFixed(2) + ' dB'); }
}

// 22. the floor towards the zenith (ANTENNAS[type].high, used by the rays above JOIN.from) against NEC-2 models of Yagis with the
// gain the tool takes (validation/nec/high_angles_nec.json, "m" designs, free space)
{ const nec = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'validation', 'nec', 'high_angles_nec.json'), 'utf8')), RAD = Math.PI / 180, db = v => 20 * Math.log10(Math.max(v, 1e-9));
  for (const [n, lim] of [[2, 1.0], [3, 1.0], [4, 1.0], [5, 3.0]]) { const A = E.ANTENNAS['y' + n], g = nec['y' + n + 'm'].fs; let w = 0, w0 = 0;
    for (let a = 36; a <= 89; a++) { const ref = g[a] - g[0]; w = Math.max(w, Math.abs(db(A.high(a * RAD)) - ref)); w0 = Math.max(w0, Math.abs(db(A.pattern(a * RAD)) - ref)); }
    ok(`${n}-element Yagi with the floor: within ${lim} dB of NEC from 36 to 89 degrees (without it: ${w0.toFixed(1)} dB)`, w < lim && w0 > 10, 'largest ' + w.toFixed(2) + ' dB'); }
  for (const k of ['y6', 'y8', 'sq']) { const A = E.ANTENNAS[k]; ok(`${k}: no zero at the zenith, ${A.zenith} dB under straight ahead`, Math.abs(db(A.high(90 * RAD)) - A.zenith) < 0.01 && A.pattern(89.99 * RAD) < 1e-3); }
  ok('up to JOIN.from the pattern with the floor is the pattern, up and down', E.FLOOR_FROM === E.JOIN.from && Object.keys(E.ANTENNAS).every(k => { const A = E.ANTENNAS[k]; for (let a = -35.5; a <= 35.5; a += 0.25) if (A.high(a * RAD) !== A.pattern(a * RAD)) return false; return true; }));
  ok('antennas without a floor keep one pattern', ['dip', 'dl', 'vg', 've'].every(k => E.ANTENNAS[k].high === E.ANTENNAS[k].pattern));
  ok('the floor starts from nothing: no step where it starts', ['y2', 'y8', 'sq'].every(k => Math.abs(db(E.ANTENNAS[k].high(35.75 * RAD)) - db(E.ANTENNAS[k].pattern(35.75 * RAD))) < 0.01));
  // over flat ground both rays leave within 35.5 degrees of the horizon when the angle asked is within 35.5: same answer with either pattern
  { const A = E.ANTENNAS.y2, an = []; for (let a = 0.25; a <= 35.5; a += 0.25) an.push(a); const b = { xs: [-50000, 0, 200000], zs: [0, 0, 0], h: 23, fMHz: 3.65, pol: 'h', angles: an }, p = E.elevationPattern({ ...b, pattern: A.pattern }).field, q = E.elevationPattern({ ...b, pattern: A.high }).field;
    ok('flat ground up to 35.5 degrees: the same numbers with the floor', p.every((v, i) => v === q[i])); }
}

// 23. the ground of the rays above JOIN.from (highTol): fine near the antenna, coarser with the distance beyond. Two things at once:
// a hillside rising in front, large beside its Fresnel zone, has to stay (against the method of moments, ref_hill.json), and the
// small far stretches of a mountain have to stop acting as mirrors (LP1H, azimuth 300: mountains from 4 km on)
{ const fs = require('fs'), path = require('path'), V = path.join(__dirname, '..', 'validation'), db = v => 20 * Math.log10(Math.max(v, 1e-9)), ang = []; for (let a = 0.25; a <= 90.001; a += 0.25) ang.push(+a.toFixed(2));
  const avg = v => v.map((_, i) => { let s = 0, n = 0; for (let k = i - 2; k <= i + 2; k++) if (k >= 0 && k < v.length) { s += v[k] * v[k]; n++; } return Math.sqrt(s / n); });
  // the profile as the page builds it: each side simplified on its own, distances from the antenna
  const ground = (F, B, tolOf) => { const side = (pts, sign) => { const X = pts.map(q => Math.abs(q[0])), Z = pts.map(q => q[1]); return E.simplify(X, Z, tolOf(X, Z)).map(i => [sign * X[i], Z[i]]); };
    const f = side(F, 1), b = B.length ? side([F[0], ...B], -1).slice(1).reverse() : [], all = b.concat(f); return { xs: [all[0][0] - 50000, ...all.map(q => q[0]), all[all.length - 1][0] + 200000], zs: [all[0][1], ...all.map(q => q[1]), all[all.length - 1][1]] }; };
  const curve = (F, B, f, h, tolOf) => { const g = ground(F, B, tolOf); return { n: g.xs.length, v: avg(E.elevationPattern({ ...g, h, fMHz: f, pol: 'h', pattern: E.ANTENNAS.dip.pattern, angles: ang }).field).map(db) }; };
  const fine = lam => () => lam * E.JOIN.tolWl, high = (h, lam) => (X, Z) => E.highTol(X, Z, h, lam);
  ok('highTol: the fine tolerance up to the near limit, a two-hundredth of the distance beyond, never finer than the fine one', (() => { const X = [], Z = []; for (let x = 0; x <= 6000; x += 30) { X.push(x); Z.push(0); } const t = E.highTol(X, Z, 45, 21.2), fine = 21.2 / 16;
    return E.nearLimit(X, Z, 45) === 510 && E.nearLimit(X, Z, 5) === 200 && t(150) === fine && t(510) === fine && Math.abs(t(600) - 3) < 1e-9 && Math.abs(t(5000) - 25) < 1e-9 && E.highTol(X, Z, 5, 21.2)(220) === fine; })());
  ok('simplify with a number is what it was, and with a constant function gives the same points', (() => { const X = [], Z = []; for (let i = 0; i < 300; i++) { X.push(i * 30); Z.push(40 * Math.sin(i / 7) + 15 * Math.sin(i / 2.3)); } const a = E.simplify(X, Z, 3), b = E.simplify(X, Z, () => 3); return a.length === b.length && a.every((v, i) => v === b[i]) && a.length < 300; })());
  for (const c of JSON.parse(fs.readFileSync(path.join(V, 'fullwave', 'far_ground', 'ref_hill.json'), 'utf8'))) { const lam = 299.792458 / c.f, i0 = c.X.findIndex(x => x >= 0), F = c.X.slice(i0).map((x, i) => [x, c.Z[i0 + i]]), B = c.X.slice(0, i0).map((x, i) => [x, c.Z[i]]).reverse();
    const err = v => { let sw = 0, w = 0; c.ang.forEach((a, k) => { const d = v[Math.round(a * 4) - 1] - c.ref[k], p = 10 ** (c.ref[k] / 10); sw += p * d * d; w += p; }); return Math.sqrt(sw / w); };
    const now = err(curve(F, B, c.f, c.h, high(c.h, lam)).v), flat = err(curve([[0, 0], [1000, 0]], [], c.f, c.h, fine(lam)).v);
    ok(`${c.name}, ${c.f} MHz at ${c.h} m: the hillside stays (within 0.6 dB rms of the referee; without it, ${flat.toFixed(1)} dB)`, now < 0.6 && flat > 2.5 * now, 'rms ' + now.toFixed(2) + ' dB'); }
  { const c = JSON.parse(fs.readFileSync(path.join(V, 'cases', 'lp1h-la-escondida-az300-caso.json'), 'utf8')).profile, F = c.forward, B = c.back.slice().sort((p, q) => q[0] - p[0]);
    for (const [f, h] of [[14.15, 45], [14.15, 16], [3.65, 16]]) { const lam = 299.792458 / f, teeth = v => { let m = 0; for (let i = 144; i < 358; i++) m = Math.max(m, Math.abs(v[i] - (v[i - 1] + v[i + 1]) / 2)); return m; };
      const a = curve(F, B, f, h, fine(lam)), b = curve(F, B, f, h, high(h, lam));
      ok(`LP1H az 300, ${f} MHz at ${h} m: teeth of the curve above 36 degrees under 0.3 dB (fine tolerance all the way: ${teeth(a.v).toFixed(1)} dB, ${a.n} points; now ${b.n})`, teeth(b.v) < 0.3 && teeth(a.v) > 3 * teeth(b.v) && b.n < a.n, 'largest ' + teeth(b.v).toFixed(2) + ' dB'); } }
}

// 24. small steep far stretches (steepSmall): a run of stretches that faces the antenna and throws its reflection above 30 degrees,
// narrower than 0.35 Fresnel radii as the antenna sees it, is taken out of the ground of the rays; a large hillside stays
{ const fs = require('fs'), path = require('path'), V = path.join(__dirname, '..', 'validation'), db = v => 20 * Math.log10(Math.max(v, 1e-9)), ang = []; for (let a = 0.25; a <= 90.001; a += 0.25) ang.push(+a.toFixed(2));
  const avg = v => v.map((_, i) => { let s = 0, n = 0; for (let k = i - 2; k <= i + 2; k++) if (k >= 0 && k < v.length) { s += v[k] * v[k]; n++; } return Math.sqrt(s / n); }), lam = 299.792458 / 14.15;
  const all = n => Array.from({ length: n }, (_, i) => i);
  ok('a 270 m stretch rising 21 degrees, 9 km away, is taken out; the same stretch 1500 m long stays', (() => { const mk = len => { const X = [0, 300, 9000, 9000 + len, 12000], Z = [0, 0, 250, 250 + len * Math.tan(21 * Math.PI / 180), 250 + len * Math.tan(21 * Math.PI / 180)]; return [X, Z]; };
    const [X1, Z1] = mk(270), [X2, Z2] = mk(1500), a = E.steepSmall(X1, Z1, all(5), 20, lam), b = E.steepSmall(X2, Z2, all(5), 20, lam); return a.length === 4 && a[0] === 0 && a[a.length - 1] === 4 && b.length === 5; })());
  ok('nothing within the near limit is touched, and a stretch that slopes away from the antenna is not a mirror', (() => { const X = [0, 60, 120, 150, 9000, 9270, 12000], Z = [0, 0, 25, 25, 250, 150, 150], k = E.steepSmall(X, Z, all(7), 45, lam); return k.length === 7; })());
  ok('a run is judged as a whole: a hillside made of three stretches, small one by one, stays', (() => { const X = [0, 300, 2000, 2150, 2300, 2450, 6000], Z = [0, 0, 0, 80, 170, 250, 250], k = E.steepSmall(X, Z, all(7), 20, lam); return k.length === 7; })());
  ok('highKeep is simplify with highTol and then steepSmall', (() => { const X = [], Z = []; for (let i = 0; i < 334; i++) { X.push(i * 30); Z.push(20 * Math.sin(i / 9) + (i > 300 && i < 310 ? (i - 300) * 11 : i >= 310 ? 99 : 0)); } const a = E.highKeep(X, Z, 20, lam), b = E.steepSmall(X, Z, E.simplify(X, Z, E.highTol(X, Z, 20, lam)), 20, lam); return a.join() === b.join(); })());
  // LP1H az 305: the stretch from 9039 to 9309 m (270 m, up 106 m) made a peak of 17.7 dBi at 40 degrees where the referee has a null
  for (const c of JSON.parse(fs.readFileSync(path.join(V, 'fullwave', 'steep_small', 'ref_305.json'), 'utf8'))) { const p = JSON.parse(fs.readFileSync(path.join(V, 'cases', c.file), 'utf8')).profile, R = 6371000 * 4 / 3, low = q => [Math.abs(q[0]), q[1] - q[0] * q[0] / (2 * R)], F = p.forward.map(low), B = [F[0], ...p.back.slice().sort((a, b) => b[0] - a[0]).map(low)], l = 299.792458 / c.f;
    const run = keepOf => { const side = (pts, sign) => { const X = pts.map(q => q[0]), Z = pts.map(q => q[1]); return keepOf(X, Z).map(i => [sign * X[i], Z[i]]); }, g = side(B, -1).slice(1).reverse().concat(side(F, 1));
      const v = avg(E.elevationPattern({ xs: [g[0][0] - 50000, ...g.map(q => q[0]), g[g.length - 1][0] + 200000], zs: [g[0][1], ...g.map(q => q[1]), g[g.length - 1][1]], h: c.h, fMHz: c.f, pol: 'h', pattern: E.ANTENNAS.dip.pattern, angles: ang }).field).map(db); let m = 0; c.ang.forEach((a, k) => { m = Math.max(m, Math.abs(v[Math.round(a * 4) - 1] - c.ref[k])); }); return m; };
    const now = run((X, Z) => E.highKeep(X, Z, c.h, l)), before = run((X, Z) => E.simplify(X, Z, E.highTol(X, Z, c.h, l)));
    ok(`${c.name}, ${c.f} MHz at ${c.h} m: from 41 to 89.5 degrees never more than 2.5 dB from the referee (with the stretch in: ${before.toFixed(1)} dB)`, now < 2.5 && before > now + 1, 'largest ' + now.toFixed(2) + ' dB'); }
}

console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
