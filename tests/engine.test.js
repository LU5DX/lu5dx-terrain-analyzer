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
  const r = E.elevationPattern({ xs, zs, h, fMHz: f, pol: 'h', grounds: g, angles: [3, 5, 5.6, 5.8, 8, 12] });
  const two = (hh, a) => 2 * Math.abs(Math.sin(k * hh * Math.sin(a * RAD)));
  const ref = [two(54, 3), two(54, 5), two(54, 5.6), two(10, 5.8), two(10, 8), two(10, 12)];
  ok('cliff: sea reflection below 5.7 deg, plateau above', maxDiff(r.field, ref) < 2e-3, r.field.map(v => v.toFixed(3)).join(' ')); }

// 7. shadowing: a hill ahead taller than the antenna hides the low angles completely
{ const xs = [-1000, 0, 500, 600, 700, 100000], zs = [0, 0, 0, 60, 0, 0], r = E.elevationPattern({ xs, zs, h: 15, fMHz: f, pol: 'h', angles: [1, 2, 4, 20] });
  ok('hill 60 m high at 600 m: no field at 1-4 deg, field at 20 deg', r.field[0] === 0 && r.field[1] === 0 && r.field[2] === 0 && r.field[3] > 0, r.field.map(v => v.toFixed(3)).join(' ')); }

console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
