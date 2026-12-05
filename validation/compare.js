// Compares engine.js with the OpenHFTA patterns in openhfta_results.csv (made by dump_openhfta.py).
// Usage: node compare.js [-v] [--physical]
//   default: our engine with HFTA's simplifications switched on;  --physical: our engine as the tool uses it
'use strict';
const fs = require('fs'), path = require('path'), E = require('../engine.js');
const here = __dirname, verbose = process.argv.includes('-v');
const rows = fs.readFileSync(path.join(here, 'openhfta_results.csv'), 'utf8').trim().split(/\r?\n/).map(l => l.split(','));
const angles = rows[0].slice(4).map(Number);
const profile = name => { const L = fs.readFileSync(path.join(here, 'profiles', name), 'utf8').trim().split(/\r?\n/), k = /feet/i.test(L[0]) ? 0.3048 : 1;
  const p = L.slice(1).map(l => l.trim().split(/\s+/).map(Number)).filter(a => a.length >= 2 && isFinite(a[0]) && isFinite(a[1])); return { xs: p.map(a => a[0] * k), zs: p.map(a => a[1] * k) }; };
const db = v => 20 * Math.log10(Math.max(v, 1e-6));
const G0 = 2.15;   // free-space gain of a dipole, dBi
// HFTA's own simplifications, from OpenHFTA's docs/THEORY.md, applied on our side so the comparison is like for like:
//   - working profile: keeps the first two points, then only points whose height differs from the last kept one by lambda/8,
//     and adds a flat far point at 100000 ft
//   - reflections keep full amplitude; edges are perfect conductors
//   - dipole element pattern cos(2/3 angle) with field gain 1.281; magnitudes averaged over 5 bins (1.25 deg)
const hftaLike = !process.argv.includes('--physical');
function hftaProfile(p, lam) {
  const xs = [p.xs[0], p.xs[1]], zs = [p.zs[0], p.zs[1]];
  for (let i = 2; i < p.xs.length; i++) if (Math.abs(p.zs[i] - zs[zs.length - 1]) >= lam / 8) { xs.push(p.xs[i]); zs.push(p.zs[i]); }
  xs.push(30480); zs.push(zs[zs.length - 1]); return { xs, zs };
}
const stats = {}, out = [];
const grid = []; for (let i = -2; i < angles.length + 2; i++) grid.push(0.25 * (i + 1));
for (const r of rows.slice(1)) {
  const [name, f, h, diff] = [r[0], +r[1], +r[2], r[3] === '1'], ref = r.slice(4).map(Number), raw = profile(name), lam = 299.792458 / f;
  const p = hftaLike ? hftaProfile(raw, lam) : { xs: [...raw.xs, raw.xs[raw.xs.length - 1] + 200000], zs: [...raw.zs, raw.zs[raw.zs.length - 1]] };
  // behind the antenna: continue the first facet, so that no artificial edge appears under the antenna
  const sl = (p.zs[1] - p.zs[0]) / (p.xs[1] - p.xs[0]), xs = [p.xs[0] - 2000, ...p.xs], zs = [p.zs[0] - 2000 * sl, ...p.zs];
  const opt = { xs, zs, h, fMHz: f, pol: 'h', grounds: E.GROUND.land, diffraction: diff, doubleReflection: diff };
  let mine;
  if (hftaLike) {
    const fld = E.elevationPattern({ ...opt, angles: grid.map(a => Math.max(a, 0.01)), unitReflection: true, pecEdges: true, pattern: a => 1.281 * Math.cos(a * 2 / 3) }).field;
    mine = angles.map((_, i) => db((fld[i] + fld[i + 1] + fld[i + 2] + fld[i + 3] + fld[i + 4]) / 5));
  } else mine = E.elevationPattern({ ...opt, angles }).field.map(v => db(v) + G0);
  // compare where it matters: within 20 dB of the reference peak; HFTA forces its first two bins to -30 dB
  const pk = Math.max(...ref); let n = 0, s = 0, s2 = 0, mx = 0;
  ref.forEach((v, i) => { if (i < 2 || v < pk - 20) return; const d = mine[i] - v; n++; s += d; s2 += d * d; mx = Math.max(mx, Math.abs(d)); });
  const ipk = ref.indexOf(pk), mpk = Math.max(...mine), impk = mine.indexOf(mpk);
  const row = { name, f, h, diff, mean: s / n, rms: Math.sqrt(s2 / n), max: mx, refPk: pk, refAng: angles[ipk], myPk: mpk, myAng: angles[impk], ref, mine };
  out.push(row); const key = name + (diff ? ' +D' : ' rays'); (stats[key] = stats[key] || []).push(row);
}
console.log(hftaLike ? 'Engine with HFTA\'s simplifications switched on (like for like)' : 'Engine as used in the tool (lossy reflections, real edges, raw profile)');
console.log('profile'.padEnd(34), 'cases  mean diff  rms diff  worst    peak gain diff  peak angle diff');
for (const [k, v] of Object.entries(stats)) {
  const m = f => v.reduce((a, r) => a + f(r), 0) / v.length;
  console.log(k.padEnd(34), String(v.length).padStart(4), m(r => r.mean).toFixed(2).padStart(9), m(r => r.rms).toFixed(2).padStart(9), Math.max(...v.map(r => r.max)).toFixed(1).padStart(7), m(r => Math.abs(r.myPk - r.refPk)).toFixed(2).padStart(12), m(r => Math.abs(r.myAng - r.refAng)).toFixed(2).padStart(14));
}
if (verbose) for (const r of out) console.log(`${r.name} ${r.f} MHz h=${r.h} ${r.diff ? '+D' : 'rays'}: rms ${r.rms.toFixed(2)} max ${r.max.toFixed(1)} | peak ref ${r.refPk.toFixed(1)} dBi @${r.refAng}  mine ${r.myPk.toFixed(1)} @${r.myAng}`);
module.exports = out;
