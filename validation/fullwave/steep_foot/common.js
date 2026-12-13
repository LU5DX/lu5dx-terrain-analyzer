// Shared by the three case builders: profiles, sources, the ground the referee and the rays see, and the candidates.
const fs = require('fs'), path = require('path'), T = require('../../../engine.js'), WIDE = require('./wide_filter.js')(80, 89), V = path.join(__dirname, '..', '..');
// a .PRO profile of validation/profiles (metres)
exports.pro = f => { const L = fs.readFileSync(path.join(V, 'profiles', f), 'utf8').split(/\r?\n/).slice(1).map(l => l.trim().split(/\s+/).map(Number)).filter(v => v.length === 2 && isFinite(v[1])); return { xs: L.map(v => v[0]), zs: L.map(v => v[1]) }; };
// an exported case of validation/cases, forward profile up to L metres and the real ground behind
exports.cas = (f, L) => { const c = JSON.parse(fs.readFileSync(path.join(V, 'cases', f))).profile, F = c.forward.filter(q => q[0] <= L), B = (c.back || []).slice().sort((a, b) => a[0] - b[0]); return { xs: F.map(q => q[0]), zs: F.map(q => q[1]), bx: B.map(q => q[0]), bz: B.map(q => q[1]) }; };
// Three sources in line on a level boom, a quarter wave apart, weights 1 2 1 and 90 degrees from one to the next: a directive
// antenna with no radiation backwards. Its pattern in the vertical plane, which is what the engine is given:
exports.ARR = a => Math.cos(Math.PI / 4 * (1 - Math.cos(a))) ** 2;
exports.T = T;
// One case. c: { xs, zs, f, h, src: 'dip' | 'arr' | 'ver', back: 'flat' | 'up' | 'mirror' | 'real', th, bx, bz }, angles in degrees.
// Returns the ground as the referee gets it (X, Z, with the ground behind and a level run-out) and the field of each candidate:
//   pe     the engine as published (full wave; valid up to 42 degrees)
//   wide   the engine with the source filter at 80-89 degrees
//   rayA   rays over the profile, simplified with the tolerance the page uses (10 or 20 m, a quarter wave at least)
//   ray16  rays, tolerance of a sixteenth of a wavelength
//   flat   flat ground at the height of the foot
exports.run = (c, ang, more) => {
  const lam = 299.792458 / c.f, pol = c.src === 'ver' ? 'v' : 'h', pattern = c.src === 'arr' ? exports.ARR : T.PATTERNS.iso, base = { h: c.h, fMHz: c.f, pol, pattern, angles: ang };
  const bk = Math.max(40 * lam, 600), ext = Math.max(60 * lam, 1500), z0 = c.zs[0];
  let BX = [-bk], BZ = [z0];
  if (c.back === 'up') { const t = Math.tan(-c.th * Math.PI / 180); BX = [-bk, -300]; BZ = [z0 + 300 * t, z0 + 300 * t]; }                       // the hillside goes on up behind for 300 m
  if (c.back === 'mirror') { BX = []; BZ = []; for (let i = c.xs.length - 1; i > 0; i--) if (c.xs[i] <= bk) { BX.push(-c.xs[i]); BZ.push(c.zs[i]); } }    // a summit: the forward profile mirrored
  if (c.back === 'real') { BX = c.bx.slice(); BZ = c.bz.slice(); if (BX[0] > -bk) { BX.unshift(-bk); BZ.unshift(BZ[0]); } }
  const X = [...BX, ...c.xs, c.xs[c.xs.length - 1] + ext], Z = [...BZ, ...c.zs, c.zs[c.zs.length - 1]];
  const ray = tol => { const keep = T.simplify(X, Z, tol); return T.elevationPattern({ ...base, xs: keep.map(i => X[i]), zs: keep.map(i => Z[i]) }).field; };
  const r = { set: c.set, name: c.name, th: c.th, f: c.f, h: c.h, src: c.src, pol, back: c.back || 'flat', X, Z, ang,
    pe: T.pePattern({ ...base, xs: c.xs, zs: c.zs }).field, wide: WIDE.pePattern({ ...base, xs: c.xs, zs: c.zs }).field,
    rayA: ray(Math.max(lam > 35 ? 20 : 10, Math.round(lam / 4 * 10) / 10)), ray16: ray(lam / 16), flat: T.elevationPattern({ ...base, xs: [-50000, 0, 200000], zs: [0, 0, 0] }).field };
  if (more) Object.assign(r, more({ base, X, Z, lam, ray })); return r;
};
exports.save = (file, out) => { fs.writeFileSync(path.join(__dirname, file), JSON.stringify(out)); console.log(out.length + ' cases -> ' + file); };
