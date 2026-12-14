// Level ground for a while and then a slope of 15 degrees down: the engine against the referee.      node lead_report.js
// Per antenna (band, height in wavelengths, source) one line per ground: weighted rms of the engine between 5 and 20 and between
// 21 and 35 degrees, and the figure of merit over 1-35 degrees (engine - referee) with three real sets of weights (lead_weights.json: FF79 to Z14,
// LU-NEA and ZP; none for 160 m: the files have no such column). Then, for each antenna, where the specular point and the first
// Fresnel zone over flat perfect ground fall, and the shortest level stretch with which the error stays under 1 dB.
const fs = require('fs'), path = require('path'), rd = f => JSON.parse(fs.readFileSync(path.join(__dirname, f)));
const cs = rd('cases_lead.json'), rf = rd('ref_lead.json'), W = rd('lead_weights.json'), TRIO = ['FF79-Z14', 'FF79-LU_NEA', 'FF79-ZP'];
const db = v => 20 * Math.log10(Math.max(v, 1e-9)), ang = cs[0].ang, f1 = v => v.toFixed(1), sg = v => (v >= 0 ? '+' : '') + v.toFixed(1), RAD = Math.PI / 180;
const err = (f, m, lo, hi) => { let sw = 0, w = 0; ang.forEach((a, i) => { if (a < lo || a > hi) return; const d = db(f[i]) - m[i], p = 10 ** (m[i] / 10); sw += p * d * d; w += p; }); return Math.sqrt(sw / w); };
const fom = (g, pct) => { let s = 0; for (let a = 1; a <= 35; a++) s += (pct[a] || 0) / 100 * g(a); return s > 0 ? 10 * Math.log10(s) : null; };
// first Fresnel zone over flat perfect ground, near and far edge from the tower (m): points whose path is within half a wavelength of the reflected one
const zone = (h, lam, psi) => { const s = Math.sin(psi * RAD), c = Math.cos(psi * RAD), A = h * s + lam / 2, r = Math.sqrt(lam * h * s + lam * lam / 4); return [(A * c - r) / (s * s), (A * c + r) / (s * s)]; };
const keys = [...new Set(cs.map(c => `${c.band}|${c.hw}|${c.src}`))], sum = [];
for (const k of keys) { const [band, hw, src] = k.split('|'), L = cs.map((c, q) => ({ c, m: rf[q].mom })).filter(o => `${o.c.band}|${o.c.hw}|${o.c.src}` === k), c0 = L[0].c, lam = 299.792458 / c0.f;
  console.log(`\n${band} m, ${src === 'arr' ? 'array (Yagi)' : 'dipole'} at ${hw} wl (${c0.h} m)   specular point at 35 / 21 / 10 deg: ${[35, 21, 10].map(p => Math.round(c0.h / Math.tan(p * RAD))).join(' / ')} m   zone at 35: ${zone(c0.h, lam, 35).map(Math.round).join(' to ')} m, at 21: ${zone(c0.h, lam, 21).map(Math.round).join(' to ')} m`);
  console.log('ground'.padEnd(38) + '5-20'.padStart(6) + '21-35'.padStart(7) + (band === '160' ? '' : '   figure of merit, engine - referee: ' + TRIO.join('  ')));
  const row = {};
  for (const { c, m } of L) { const e1 = err(c.pe, m, 5, 20), e2 = err(c.pe, m, 21, 35), fd = band === '160' ? [] : TRIO.map(d => { const p = W[d].bands[band], a = fom(x => c.pe[x - 1] ** 2, p), b = fom(x => 10 ** (m[x - 1] / 10), p); return a === null || b === null ? null : a - b; });
    row[c.lead === null ? 'level' : c.lead] = { e1, e2, fd };
    console.log(c.name.padEnd(38) + f1(e1).padStart(6) + f1(e2).padStart(7) + (fd.length ? '   ' + ''.padEnd(35) + fd.map(v => (v === null ? '-' : sg(v)).padStart(8)).join('  ') : '')); }
  sum.push({ band, hw, src, h: c0.h, lam, row }); }
// the shortest level stretch with which each measure stays under 1 dB (and stays so for the longer ones)
const LEADS = [0, 25, 50, 100, 200, 400], need = (S, f) => { let ok = null; for (let i = LEADS.length - 1; i >= 0; i--) { if (f(S.row[LEADS[i]]) < 1) ok = LEADS[i]; else break; } return ok === null ? '>400' : ok === 0 ? 'none' : String(ok); };
console.log('\n\nShortest level stretch (m) that keeps the engine within 1 dB of the referee, by measure; and the geometry of each antenna');
console.log('antenna'.padEnd(30) + '21-35'.padStart(7) + '5-20'.padStart(7) + 'FoM'.padStart(7) + '   | specular 35 / 21 deg   zone at 35 (far edge)   zone at 21 (near, far)   h/tan(35)+lam   3 h');
for (const S of sum) { const z35 = zone(S.h, S.lam, 35), z21 = zone(S.h, S.lam, 21);
  console.log(`${S.band} m ${S.src === 'arr' ? 'array' : 'dipole'} ${S.hw} wl (${S.h} m)`.padEnd(30) + need(S, r => r.e2).padStart(7) + need(S, r => r.e1).padStart(7) + (S.band === '160' ? '-' : need(S, r => Math.max(...r.fd.filter(v => v !== null).map(Math.abs)))).padStart(7)
    + '   | ' + `${Math.round(S.h / Math.tan(35 * RAD))} / ${Math.round(S.h / Math.tan(21 * RAD))}`.padEnd(23) + String(Math.round(z35[1])).padEnd(24) + `${Math.round(z21[0])}, ${Math.round(z21[1])}`.padEnd(25) + String(Math.round(S.h / Math.tan(35 * RAD) + S.lam)).padEnd(16) + Math.round(3 * S.h)); }
// Candidates for the distance over which the fall is measured. The warning goes off when the ground is STEEP degrees or more below
// the foot, on average, at that distance (8 degrees, as in the tool): with these grounds, when (D - lead) tan 15 / D >= tan 8. Counted against the cases where
// the engine is more than 1 dB off (weighted rms between 21 and 35 degrees, or the figure of merit with any of the weights).
const STEEP = 8, TS = Math.tan(STEEP * RAD), T15 = Math.tan(15 * RAD), warn = (D, lead) => (D - lead) * T15 / D >= TS;
const CAND = [['100 m, fixed', S => 100], ['2 x height', S => 2 * S.h], ['3 x height', S => 3 * S.h], ['4 x height', S => 4 * S.h], ['5 x height', S => 5 * S.h], ['3 wavelengths', S => 3 * S.lam], ['5 wavelengths', S => 5 * S.lam],
  ['Fresnel at 35 deg, far edge', S => zone(S.h, S.lam, 35)[1]], ['half of that', S => zone(S.h, S.lam, 35)[1] / 2], ['Fresnel at 21 deg, far edge', S => zone(S.h, S.lam, 21)[1]], ['a quarter of that', S => zone(S.h, S.lam, 21)[1] / 4], ['specular at 21 deg', S => S.h / Math.tan(21 * RAD)], ['3 x height + 1 wavelength', S => 3 * S.h + S.lam]];
const bad = r => Math.max(r.e2, ...r.fd.filter(v => v !== null).map(Math.abs)), bad2 = r => r.e2;
console.log('\n\nCandidates: of the 72 cases with a slope, how many are warned; cases over 1 dB not warned (missed) and their largest error; cases warned under 1 dB (false)');
console.log('distance of the measure'.padEnd(30) + 'warned'.padStart(7) + '   21-35 only: missed (worst)  false' + '   21-35 or FoM: missed (worst)  false');
for (const [name, fD] of CAND) { let n = 0; const tally = f => { let miss = 0, worst = 0, fal = 0; for (const S of sum) for (const L of LEADS) { const w = warn(Math.max(30, fD(S)), L), e = f(S.row[L]); if (e > 1 && !w) { miss++; worst = Math.max(worst, e); } if (e <= 1 && w) fal++; } return `${String(miss).padStart(8)} (${worst.toFixed(1)})`.padEnd(22) + String(fal).padStart(5); };
  for (const S of sum) for (const L of LEADS) if (warn(Math.max(30, fD(S)), L)) n++;
  console.log(name.padEnd(30) + String(n).padStart(7) + '   ' + tally(bad2).padEnd(34) + '   ' + tally(bad)); }
