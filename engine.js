/*
  LU5DX Terrain Analyzer - terrain engine
  Copyright (C) 2026 LU5DX - GNU GPL v3 or later (see LICENSE)

  Far-field elevation pattern of an HF antenna over a two-dimensional terrain profile.
  Written from the published theory, not from any existing program:
    - geometrical optics: direct ray plus one specular reflection per terrain facet (Fresnel coefficients)
    - shadowing: a ray counts only when the terrain does not cut it
    - diffraction at every terrain vertex by the uniform theory of diffraction for a wedge
      (Kouyoumjian and Pathak, Proc. IEEE 62, 1974), with the finite-conductivity extension of
      Luebbers (IEEE Trans. AP-32, 1984): the two face terms carry the Fresnel coefficients of the faces
    - ray families: direct, reflected, reflected twice, diffracted, reflected-then-diffracted, diffracted-then-reflected
    - double diffraction (vertex to vertex), which carries the field into the shadow behind two ridges
    - mixed second order: reflected-diffracted-diffracted and diffracted-diffracted-reflected
  Not included: three or more diffractions, or a reflection between two diffractions. Over ground with many closely
  spaced bends this is the limit of the method: expect errors of 1 to 3 dB there (see validation/README.md).

  Geometry: x is horizontal distance from the antenna (m), z is height (m). The terrain is a polyline through
  (xs[i], zs[i]) with xs increasing; the antenna stands at x = 0, h metres above the ground there.
*/
'use strict';
const TA_ENGINE = (() => {
  const C = 299.792458, RAD = Math.PI / 180;
  // complex numbers as [re, im]
  const cadd = (a, b) => [a[0] + b[0], a[1] + b[1]], csub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const cdiv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const cabs = a => Math.hypot(a[0], a[1]);
  const csqrt = a => { const m = cabs(a), re = Math.sqrt((m + a[0]) / 2), im = Math.sqrt(Math.max(0, (m - a[0]) / 2)); return [re, a[1] < 0 ? -im : im]; };
  const cexp = ph => [Math.cos(ph), Math.sin(ph)];

  // Fresnel reflection coefficient of flat ground. pol: 'h' horizontal, 'v' vertical. grazing in radians.
  // Convention: the total field is direct + R * (image), so a perfect conductor gives -1 for 'h' and +1 for 'v'.
  function fresnel(pol, grazing, eps, sigma, fMHz) {
    const n2 = [eps, -60 * (C / fMHz) * sigma], s = Math.sin(grazing), c = Math.cos(grazing);
    const root = csqrt([n2[0] - c * c, n2[1]]);
    if (pol === 'h') return cdiv(csub([s, 0], root), cadd([s, 0], root));
    const a = [n2[0] * s, n2[1] * s];
    return cdiv(csub(a, root), cadd(a, root));
  }

  // UTD transition function F(X) = 2j sqrt(X) e^{jX} * integral from sqrt(X) to infinity of e^{-j t^2} dt.
  // Evaluated as 2 sqrt(X) e^{j pi/4} I(sqrt X), with I(a) = integral over t >= 0 of e^{-t^2} e^{-2 a t e^{j pi/4}},
  // a smooth decaying integrand (steepest-descent form). Tabulated once on a logarithmic grid.
  const FT = (() => {
    const lo = Math.log(1e-6), hi = Math.log(60), N = 900, re = new Float64Array(N + 1), im = new Float64Array(N + 1), q = Math.SQRT1_2;
    for (let i = 0; i <= N; i++) {
      const X = Math.exp(lo + (hi - lo) * i / N), a = Math.sqrt(X), w = Math.SQRT2 * a, M = 1200, T = 7, hstep = T / M; let sr = 0, si = 0;
      for (let m = 0; m <= M; m++) { const t = m * hstep, c = (m === 0 || m === M ? 1 : m % 2 ? 4 : 2) * Math.exp(-t * t - w * t); sr += c * Math.cos(w * t); si -= c * Math.sin(w * t); }
      sr *= hstep / 3; si *= hstep / 3;
      re[i] = 2 * a * q * (sr - si); im[i] = 2 * a * q * (sr + si);
    }
    return { lo, hi, N, re, im };
  })();
  function transitionF(X) {
    if (X < 1e-6) { const r = Math.sqrt(Math.PI * X) * Math.SQRT1_2; return [r, r]; }
    if (X > 60) return [1 - 0.75 / (X * X), 0.5 / X - 1.875 / (X * X * X)];
    const p = (Math.log(X) - FT.lo) / (FT.hi - FT.lo) * FT.N, i = Math.min(FT.N - 1, Math.floor(p)), u = p - i;
    return [FT.re[i] + (FT.re[i + 1] - FT.re[i]) * u, FT.im[i] + (FT.im[i + 1] - FT.im[i]) * u];
  }
  // one of the four terms of the wedge coefficient: cot((pi + sign*beta) / 2n) * F(k L a(beta)), finite at the shadow boundary
  function utdTerm(n, beta, sign, kL) {
    const N = Math.round((sign * Math.PI + beta) / (2 * Math.PI * n)), delta = 2 * Math.PI * n * N - beta - sign * Math.PI;
    if (Math.abs(delta) < 1e-7) { const v = -sign * n * Math.sqrt(2 * Math.PI * kL) * (delta < 0 ? -1 : 1) * Math.SQRT1_2; return [v, v, N]; }
    const a = 2 * Math.cos((2 * Math.PI * n * N - beta) / 2) ** 2, cot = 1 / Math.tan((Math.PI + sign * beta) / (2 * n)), F = transitionF(kL * a);
    return [cot * F[0], cot * F[1], N];
  }
  // Wedge diffraction coefficient (dimension: square root of metres). Exterior angle n*pi; phi and phip measured from the 0-face.
  // R0, Rn: reflection coefficients of the 0-face and of the n-face (complex). L: distance parameter.
  function utdD(k, n, phi, phip, L, R0, Rn) {
    const kL = k * L, d = phi - phip, s = phi + phip;
    // The two (phi - phip) terms guard the shadow boundary of the direct wave. In a valley (n < 1) their N != 0 branch
    // guards the boundary of the wave reflected by both faces, so it carries both reflection coefficients.
    const both = n < 1 ? cmul(R0, Rn) : null, t1 = utdTerm(n, d, 1, kL), t2 = utdTerm(n, d, -1, kL);
    let sum = cadd(both && t1[2] !== 0 ? cmul(both, t1) : t1, both && t2[2] !== 0 ? cmul(both, t2) : t2);
    sum = cadd(sum, cmul(R0, utdTerm(n, s, -1, kL))); sum = cadd(sum, cmul(Rn, utdTerm(n, s, 1, kL)));
    const c = -1 / (2 * n * Math.sqrt(2 * Math.PI * k));
    return cmul([c * Math.SQRT1_2, -c * Math.SQRT1_2], sum);
  }

  const GROUND = { land: { eps: 13, sigma: 0.005 }, sea: { eps: 81, sigma: 5 } };

  // free-space pattern of the antenna alone in the vertical plane, as a field factor at elevation angle a (rad)
  const PATTERNS = {
    iso: () => 1,                    // horizontal dipole seen broadside: uniform in the vertical plane
    vertical: a => Math.cos(a)       // short vertical element
  };

  // height of the terrain polyline at x (flat beyond both ends)
  function groundAt(xs, zs, x) {
    if (x <= xs[0]) return zs[0]; const n = xs.length; if (x >= xs[n - 1]) return zs[n - 1];
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= x) lo = m; else hi = m; }
    return zs[lo] + (zs[hi] - zs[lo]) * (x - xs[lo]) / (xs[hi] - xs[lo]);
  }

  /*
    Elevation pattern.
      xs, zs    terrain polyline (m)
      h         antenna height above the ground at x = 0 (m)
      fMHz      frequency
      pol       'h' or 'v'
      grounds   one { eps, sigma } for every facet, or a single one for all (default: land)
      angles    elevation angles in degrees
      pattern   function of the elevation angle in radians (default: uniform)
    Returns { angles, field, phasor } where field[i] is the magnitude relative to the antenna in free space
    (1 = free space, 2 = perfect in-phase ground reflection) and phasor[i] = [re, im] is the same field with its phase,
    referred to the ground under the antenna: phasors of antennas at different heights on the same mast can be added (stacks).
  */
// refuse inputs that would only produce NaN or an endless loop further down
  function checkInput(o, needsHeight) {
    const fin = v => typeof v === 'number' && isFinite(v);
    if (!o || !Array.isArray(o.xs) && !ArrayBuffer.isView(o.xs) || !Array.isArray(o.zs) && !ArrayBuffer.isView(o.zs)) throw new TypeError('profile: xs and zs must be arrays');
    if (o.xs.length !== o.zs.length || o.xs.length < 2) throw new RangeError('profile: xs and zs need the same length, two points at least');
    for (let i = 0; i < o.xs.length; i++) { if (!fin(o.xs[i]) || !fin(o.zs[i])) throw new RangeError('profile: every value must be a finite number'); if (i && o.xs[i] < o.xs[i - 1]) throw new RangeError('profile: xs must not go backwards'); }
    if (!fin(o.fMHz) || o.fMHz <= 0) throw new RangeError('fMHz must be a positive number');
    if (!fin(o.h) || o.h < 0 || (needsHeight && o.h <= 0)) throw new RangeError('h must be a positive number');
    if (!o.angles || !o.angles.length || [...o.angles].some(a => !fin(a))) throw new RangeError('angles must be a list of finite numbers');
  }
    function elevationPattern(o) {
    checkInput(o, true);
    const { xs, zs, h, fMHz, pol } = o, n = xs.length, k = 2 * Math.PI * fMHz / C, EPS = 1e-6;
    // comparison switches, used only to mimic the simplifications of HFTA when validating against it:
    //   unitReflection: reflections keep full amplitude (only the Fresnel phase is applied), evaluated at the look angle
    //   pecEdges: the wedge faces are treated as perfect conductors
    const unitRefl = !!o.unitReflection, pecEdges = !!o.pecEdges, PEC = [pol === 'h' ? -1 : 1, 0];
    const goR = (graz, g, lookAngle) => { if (!unitRefl) return fresnel(pol, graz, g.eps, g.sigma, fMHz); const R = fresnel(pol, Math.abs(lookAngle), g.eps, g.sigma, fMHz), m = cabs(R) || 1; return [R[0] / m, R[1] / m]; };
    const pattern = o.pattern || PATTERNS.iso, grounds = Array.isArray(o.grounds) ? o.grounds : null, g0 = (!grounds && o.grounds) || GROUND.land;
    const S = [0, groundAt(xs, zs, 0) + h];
    // facets: tangent, upward normal, and the source's height above the facet plane
    // Consecutive stretches that lie on one straight line and share the same ground are one facet: a reflection point
    // must never be able to fall on the joint between two pieces of the same plane.
    const F = [];
    for (let i = 0; i < n - 1; ) {
      const g = grounds ? grounds[i] : g0; let j = i + 1;
      const dx0 = xs[j] - xs[i], dz0 = zs[j] - zs[i], L0 = Math.hypot(dx0, dz0); if (!(L0 > 0)) { i++; continue; }
      while (j < n - 1 && (grounds ? grounds[j] : g0) === g) {
        const ex = xs[j + 1] - xs[i], ez = zs[j + 1] - zs[i], off = Math.abs(ex * dz0 - ez * dx0) / L0;      // distance of the next point from the line
        if (off > 1e-6 * Math.max(1, Math.hypot(ex, ez)) || ex * dx0 + ez * dz0 <= 0) break; j++;
      }
      const dx = xs[j] - xs[i], dz = zs[j] - zs[i], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, d = (S[0] - xs[i]) * nx + (S[1] - zs[i]) * nz;
      F.push({ i, j, x0: xs[i], z0: zs[i], tx: dx / L, tz: dz / L, nx, nz, L, d, g });
      i = j;
    }
    // is the straight path between two points clear of the terrain?
    function clearSeg(ax, az, bx, bz) {
      const a = Math.min(ax, bx), b = Math.max(ax, bx); if (b - a < EPS) return true;
      for (let j = 0; j < n; j++) {
        if (xs[j] <= a + EPS || xs[j] >= b - EPS) continue;
        if (zs[j] > az + (bz - az) * (xs[j] - ax) / (bx - ax) + 1e-4) return false;
      }
      return true;
    }
    const clearFromSource = (px, pz) => clearSeg(S[0], S[1], px, pz);
    const TWO_PI = 2 * Math.PI, mod2pi = a => ((a % TWO_PI) + TWO_PI) % TWO_PI;
    const grazing = a => Math.asin(Math.min(1, Math.abs(Math.sin(a))));
    // vertices that diffract: every interior vertex where the terrain bends
    const V = [];
    if (o.diffraction !== false) for (let m = 1; m < F.length; m++) {
      const fb = F[m - 1], ff = F[m]; if (fb.j !== ff.i) continue;
      const thF = Math.atan2(ff.tz, ff.tx), ext = mod2pi(Math.atan2(-fb.tz, -fb.tx) - thF);
      if (Math.abs(ext - Math.PI) < 1e-4 || ext < 1e-3 || ext > TWO_PI - 1e-3) continue;
      V.push({ x: ff.x0, z: ff.z0, thF, ext, n: ext / Math.PI, fb, ff });
    }
    // wedge coefficient at vertex v for a wave arriving from direction thIn (pointing from the vertex back to where it comes from)
    // and leaving towards thOut; null when either direction is inside the ground
    function wedge(v, thIn, thOut, L) {
      const phip = mod2pi(thIn - v.thF), phi = mod2pi(thOut - v.thF);
      if (phip > v.ext || phi > v.ext) return null;
      const nearBack = phip > v.ext / 2;   // the face on the side the wave comes from uses the incidence angle, the other the departure angle
      const Rf = pecEdges ? PEC : fresnel(pol, grazing(nearBack ? phi : phip), v.ff.g.eps, v.ff.g.sigma, fMHz);
      const Rb = pecEdges ? PEC : fresnel(pol, grazing(nearBack ? v.ext - phip : v.ext - phi), v.fb.g.eps, v.fb.g.sigma, fMHz);
      return utdD(k, v.n, phi, phip, L, Rf, Rb);
    }
    // source-side legs that do not depend on the look angle: source -> vertex, and source -> facet -> vertex
    const legs = [];
    for (const v of V) {
      const dx = v.x - S[0], dz = v.z - S[1], sp = Math.hypot(dx, dz);
      if (sp > EPS && clearFromSource(v.x, v.z)) legs.push({ v, sp, thIn: Math.atan2(-dz, -dx), amp: [pattern(Math.atan2(dz, Math.abs(dx))), 0], direct: true });
      for (const f of F) {
        if (f === v.fb || f === v.ff || f.d <= EPS) continue;
        const dq = (v.x - f.x0) * f.nx + (v.z - f.z0) * f.nz; if (dq <= EPS) continue;
        const ix = S[0] - 2 * f.d * f.nx, iz = S[1] - 2 * f.d * f.nz;            // image of the source in this facet
        const ex = v.x - ix, ez = v.z - iz, len = Math.hypot(ex, ez), tt = f.d / (f.d + dq);
        const px = ix + ex * tt, pz = iz + ez * tt, along = (px - f.x0) * f.tx + (pz - f.z0) * f.tz;
        if (along < 0 || along >= f.L || !clearFromSource(px, pz) || !clearSeg(px, pz, v.x, v.z)) continue;
        const R = fresnel(pol, Math.asin(Math.min(1, (f.d + dq) / len)), f.g.eps, f.g.sigma, fMHz), a = pattern(Math.atan2(pz - S[1], Math.abs(px - S[0])));
        legs.push({ v, sp: len, thIn: Math.atan2(-ez, -ex), amp: [R[0] * a, R[1] * a] });
      }
    }
    // double diffraction: source -> vertex A -> vertex B -> sky. The first coefficient does not depend on the look angle.
    const pairs = [];
    if (o.doubleDiffraction !== false) for (const g of legs) {
      if (!g.direct && o.secondOrderMix === false) continue;
      const A = g.v;
      for (const B of V) {
        if (B === A || B.fb === A.ff || B.ff === A.fb) continue;          // neighbours: the ray would run along the ground
        const dx = B.x - A.x, dz = B.z - A.z, s2 = Math.hypot(dx, dz); if (s2 < EPS || !clearSeg(A.x, A.z, B.x, B.z)) continue;
        const DA = wedge(A, g.thIn, Math.atan2(dz, dx), g.sp * s2 / (g.sp + s2)); if (!DA) continue;
        const c = 1 / Math.sqrt(g.sp * s2);
        pairs.push({ B, s2, thIn: Math.atan2(-dz, -dx), amp: cmul(g.amp, [DA[0] * c, DA[1] * c]), path: g.sp + s2 });
      }
    }
    const phasor = [];
    const field = o.angles.map(deg => {
      const psi = deg * RAD, ux = Math.cos(psi), uz = Math.sin(psi), tan = Math.tan(psi);
      // horizon test towards psi: a ray leaving (px, pz) is cut when a later vertex rises above it
      const sufMax = new Float64Array(n + 1); sufMax[n] = -Infinity;
      for (let j = n - 1; j >= 0; j--) sufMax[j] = Math.max(sufMax[j + 1], zs[j] - xs[j] * tan);
      const clearToSky = (px, pz) => {
        let lo = 0, hi = n; while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m] > px + EPS) hi = m; else lo = m + 1; }
        return sufMax[lo] <= pz - px * tan + 1e-4;
      };
      let sum = [0, 0];
      if (clearToSky(S[0], S[1])) sum = [pattern(psi), 0];
      for (const f of F) {
        const sg = ux * f.nx + uz * f.nz;                 // sine of the grazing angle of the outgoing ray on this facet
        if (sg <= EPS || f.d <= EPS) continue;
        // incident direction that this facet turns into u, and where it lands on the facet line
        const ix = ux - 2 * sg * f.nx, iz = uz - 2 * sg * f.nz, s = f.d / sg;
        const px = S[0] + s * ix, pz = S[1] + s * iz, along = (px - f.x0) * f.tx + (pz - f.z0) * f.tz;
        if (along < 0 || along >= f.L) continue;
        if (!clearFromSource(px, pz) || !clearToSky(px, pz)) continue;
        const R = goR(Math.asin(Math.min(1, sg)), f.g, psi);
        const amp = pattern(Math.atan2(iz, Math.abs(ix)));
        sum = cadd(sum, cmul([R[0] * amp, R[1] * amp], cexp(-2 * k * f.d * sg)));
      }
      // double reflection: source -> facet a -> facet b -> sky (valleys and steps facing the antenna)
      if (o.doubleReflection !== false) for (const fb of F) {
        const sgb = ux * fb.nx + uz * fb.nz; if (sgb <= EPS) continue;
        const wx = ux - 2 * sgb * fb.nx, wz = uz - 2 * sgb * fb.nz;          // direction of travel between the two reflections
        for (const fa of F) {
          if (fa === fb || fa.d <= EPS) continue;
          const i1x = S[0] - 2 * fa.d * fa.nx, i1z = S[1] - 2 * fa.d * fa.nz;  // image of the source in facet a
          const d2 = (i1x - fb.x0) * fb.nx + (i1z - fb.z0) * fb.nz; if (d2 <= EPS) continue;
          const sga = -(wx * fa.nx + wz * fa.nz); if (sga >= -EPS) continue;   // the ray must leave facet a upwards
          const s2 = d2 / sgb, p2x = i1x + s2 * wx, p2z = i1z + s2 * wz, al2 = (p2x - fb.x0) * fb.tx + (p2z - fb.z0) * fb.tz;
          if (al2 < 0 || al2 >= fb.L) continue;
          const s1 = fa.d / -sga, p1x = i1x + s1 * wx, p1z = i1z + s1 * wz, al1 = (p1x - fa.x0) * fa.tx + (p1z - fa.z0) * fa.tz;
          if (s1 >= s2 || al1 < 0 || al1 >= fa.L) continue;
          if (!clearFromSource(p1x, p1z) || !clearSeg(p1x, p1z, p2x, p2z) || !clearToSky(p2x, p2z)) continue;
          const Ra = goR(Math.asin(Math.min(1, -sga)), fa.g, Math.atan2(wz, wx)), Rb = goR(Math.asin(Math.min(1, sgb)), fb.g, psi);
          const amp = pattern(Math.atan2(p1z - S[1], Math.abs(p1x - S[0]))), i2x = i1x - 2 * d2 * fb.nx, i2z = i1z - 2 * d2 * fb.nz;
          sum = cadd(sum, cmul(cmul([Ra[0] * amp, Ra[1] * amp], Rb), cexp(k * ((i2x - S[0]) * ux + (i2z - S[1]) * uz))));
        }
      }
      for (const g of legs) {
        const v = g.v, base = -k * (g.sp - ((v.x - S[0]) * ux + (v.z - S[1]) * uz)), sq = 1 / Math.sqrt(g.sp);
        // vertex -> sky
        if (clearToSky(v.x, v.z)) { const D = wedge(v, g.thIn, psi, g.sp); if (D) sum = cadd(sum, cmul(cmul(g.amp, [D[0] * sq, D[1] * sq]), cexp(base))); }
        // vertex -> facet -> sky
        for (const f of F) {
          if (f === v.fb || f === v.ff) continue;
          const sg = ux * f.nx + uz * f.nz, dq = (v.x - f.x0) * f.nx + (v.z - f.z0) * f.nz; if (sg <= EPS || dq <= EPS) continue;
          const mx = ux - 2 * sg * f.nx, mz = uz - 2 * sg * f.nz, s2 = dq / sg, px = v.x + s2 * mx, pz = v.z + s2 * mz, along = (px - f.x0) * f.tx + (pz - f.z0) * f.tz;
          if (along < 0 || along >= f.L || !clearSeg(v.x, v.z, px, pz) || !clearToSky(px, pz)) continue;
          const D = wedge(v, g.thIn, Math.atan2(mz, mx), g.sp); if (!D) continue;
          const R = fresnel(pol, Math.asin(Math.min(1, sg)), f.g.eps, f.g.sigma, fMHz);
          sum = cadd(sum, cmul(cmul(cmul(g.amp, [D[0] * sq, D[1] * sq]), R), cexp(base - 2 * k * dq * sg)));
        }
      }
      for (const p of pairs) {
        const B = p.B;
        const base = -k * (p.path - ((B.x - S[0]) * ux + (B.z - S[1]) * uz));
        if (clearToSky(B.x, B.z)) { const D = wedge(B, p.thIn, psi, p.s2); if (D) sum = cadd(sum, cmul(cmul(p.amp, D), cexp(base))); }
        // ... -> vertex B -> facet -> sky
        if (o.secondOrderMix !== false) for (const f of F) {
          if (f === B.fb || f === B.ff) continue;
          const sg = ux * f.nx + uz * f.nz, dq = (B.x - f.x0) * f.nx + (B.z - f.z0) * f.nz; if (sg <= EPS || dq <= EPS) continue;
          const mx = ux - 2 * sg * f.nx, mz = uz - 2 * sg * f.nz, s2 = dq / sg, px = B.x + s2 * mx, pz = B.z + s2 * mz, along = (px - f.x0) * f.tx + (pz - f.z0) * f.tz;
          if (along < 0 || along >= f.L || !clearSeg(B.x, B.z, px, pz) || !clearToSky(px, pz)) continue;
          const D2 = wedge(B, p.thIn, Math.atan2(mz, mx), p.s2); if (!D2) continue;
          sum = cadd(sum, cmul(cmul(cmul(p.amp, D2), goR(Math.asin(Math.min(1, sg)), f.g, psi)), cexp(base - 2 * k * dq * sg)));
        }
      }
      // phase referred to the ground under the antenna, so that antennas at different heights on one mast can be added
      phasor.push(cmul(sum, cexp(k * h * uz)));
      return cabs(sum);
    });
    return { angles: o.angles.slice(), field, phasor };
  }

  // Douglas-Peucker: indices of the points to keep so that no dropped point is further than tol from the simplified line.
  // DEM noise and rounding create bends that are not there; the ray method is at its best with few, real bends.
  function simplify(xs, zs, tol) {
    const n = xs.length, keep = new Uint8Array(n), stack = [[0, n - 1]], tolAt = typeof tol === 'function' ? tol : null; if (!n) return []; keep[0] = keep[n - 1] = 1;
    while (stack.length) {
      const [a, b] = stack.pop(); if (b - a < 2) continue;
      const dx = xs[b] - xs[a], dz = zs[b] - zs[a], L = Math.hypot(dx, dz) || 1; let m = -1, md = tol;
      if (tolAt) { md = 1; for (let i = a + 1; i < b; i++) { const d = Math.abs((xs[i] - xs[a]) * dz - (zs[i] - zs[a]) * dx) / L / tolAt(Math.abs(xs[i])); if (d > md) { md = d; m = i; } } }   // tolerance by distance
      else for (let i = a + 1; i < b; i++) { const d = Math.abs((xs[i] - xs[a]) * dz - (zs[i] - zs[a]) * dx) / L; if (d > md) { md = d; m = i; } }
      if (m >= 0) { keep[m] = 1; stack.push([a, m], [m, b]); }
    }
    const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(i); return out;
  }
  // antenna models: polarisation, free-space gain (dBi) and pattern in the vertical plane.
  // Yagi figures are typical values (gain, and half-power width in the plane across the elements), not a specific design.
  const cosPow = hp => { const p = Math.log(Math.SQRT1_2) / Math.log(Math.cos(hp / 2 * RAD)); return a => (Math.abs(a) < Math.PI / 2 ? Math.cos(a) ** p : 0); };
  const SQ_ZENITH = -12;
  const ANTENNAS = {
    dip: { pol: 'h', gain: 2.15, pattern: PATTERNS.iso },
    // Full-wave delta loop, apex up, fed at the centre of the base (or at the apex): horizontal polarisation, broadside to its
    // plane. From a NEC-2 model in free space (perimeter 1.05 wavelengths, triangle 0.30 wavelengths tall): 2.93 dBi, a pattern
    // that falls slowly to 0.76 at the zenith, and a radiating centre 0.081 wavelengths above the base (0.27 of its height).
    // The height the tool takes for it is that of the base; the callers add centre * wavelength.
    dl: { pol: 'h', gain: 2.93, centre: 0.081, pattern: a => Math.sqrt(0.585 + 0.415 * Math.cos(a) ** 2) },
    // free-space gains as in HFTA (ARRL Antenna Book), so that results can be compared with it
    // zenith: what a Yagi of that gain radiates straight up, in dB under straight ahead (NEC-2, validation/nec). See `high` below.
    y2: { pol: 'h', gain: 5.5, pattern: cosPow(120), zenith: -5 }, y3: { pol: 'h', gain: 7.0, pattern: cosPow(100), zenith: -8 }, y4: { pol: 'h', gain: 8.5, pattern: cosPow(90), zenith: -11 },
    y5: { pol: 'h', gain: 9.5, pattern: cosPow(80), zenith: -13 }, y6: { pol: 'h', gain: 11.0, pattern: cosPow(72), zenith: -13 }, y8: { pol: 'h', gain: 12.0, pattern: cosPow(62), zenith: -14 },
    // quarter-wave vertical: the element and its image in the ground make one dipole, radiating into half the space
    vg: { pol: 'v', gain: 2.15 - 3.01, pattern: PATTERNS.vertical }, ve: { pol: 'v', gain: 2.15 - 3.01, pattern: PATTERNS.vertical },
    // 4 Square on elevated radials: four of those verticals on a quarter-wave square, firing along the diagonal with
    // 0 / -90 / -90 / -180 degrees. Seen along the diagonal the elements stand at -d, 0, 0, +d with d = lambda/(4 sqrt 2),
    // and the array factor is 2 (1 + sin(k d cos a)): real, so the array keeps one phase centre. Gain: 5.5 dB over one
    // vertical, a provisional figure (to be aligned with the LU5DX Four Square Array Designer). No mutual coupling.
    sq: { pol: 'v', gain: 2.15 - 3.01 + 5.55,   // 5.4 dB over one vertical at 20 degrees of elevation with ideal currents (LU5DX Four Square Array Designer); the array factor loses 0.15 dB from 0 to 20 degrees
      pattern: (kd => a => Math.cos(a) * (1 + Math.sin(kd * Math.cos(a))) / (1 + Math.sin(kd)))(Math.PI / (2 * Math.SQRT2)), zenith: SQ_ZENITH }
  };
  // `high`: the pattern for the rays above JOIN.from. The cosine patterns of the Yagis and the pattern of the 4 Square go to zero
  // at the zenith, and the antennas do not. Above FLOOR_FROM degrees (JOIN.from: where the rays start to count) a floor is added in power, growing from nothing to the
  // `zenith` level straight up; up to FLOOR_FROM it is `pattern` itself. The full wave keeps `pattern`, so nothing changes
  // below JOIN.from. Antennas without `zenith` have high === pattern.
  const FLOOR_FROM = 35.5, withFloor = (pattern, zdb) => { const z = 10 ** (zdb / 20); return a => { const d = Math.min(90, Math.abs(a) / RAD); if (d <= FLOOR_FROM) return pattern(a); const s = z * Math.sin((d - FLOOR_FROM) / (90 - FLOOR_FROM) * Math.PI / 2); return Math.sqrt(pattern(a) ** 2 + s * s); }; };
  for (const k in ANTENNAS) ANTENNAS[k].high = ANTENNAS[k].zenith == null ? ANTENNAS[k].pattern : withFloor(ANTENNAS[k].pattern, ANTENNAS[k].zenith);

  /* ---------- full-wave forward solution: split-step wide-angle parabolic equation ----------
     Horizontal polarisation over perfectly conducting terrain (the field is zero on the ground), terrain in front of the
     antenna only, flat beyond the last point. The profile is used as it is (no simplification): the ground is a staircase
     of dz = lambda/8 steps and the field marches forward in dx = lambda/2 steps; each step is exact in free space at any angle.
     The far field of each angle is read with a sine transform about the local ground: at the end of the profile for the low
     angles, and earlier for the steep ones, while their part of the field is still inside the (short) computation window and
     already above everything the terrain has left. No rays and no diffraction coefficients are involved.

     pePattern({ xs, zs, h, fMHz, angles, pattern }) -> { angles, field, phasor }   same meaning as elevationPattern      */
  const fftPlans = new Map();
  function fftPlan(n) {
    let pl = fftPlans.get(n); if (pl) return pl;
    const rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2); let bits = 0; while ((1 << bits) < n) bits++;
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    pl = { rev, cos, sin }; if (fftPlans.size > 6) fftPlans.clear(); fftPlans.set(n, pl); return pl;
  }
  function fft(re, im) {
    const n = re.length, { rev, cos, sin } = fftPlan(n);
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1, step = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half, wr = cos[k], wi = sin[k], xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
  // sine transform S[k] = sum_j x[j] sin(pi (j+1)(k+1) / M), j, k = 0..M-2, of a complex vector, in place (wr, wi: work arrays of 2M)
  function dst1(xr, xi, M, wr, wi) {
    const N = M - 1; wr[0] = wi[0] = wr[M] = wi[M] = 0;
    for (let j = 0; j < N; j++) { wr[j + 1] = xr[j]; wi[j + 1] = xi[j]; wr[2 * M - 1 - j] = -xr[j]; wi[2 * M - 1 - j] = -xi[j]; }
    fft(wr, wi);
    for (let k = 0; k < N; k++) { xr[k] = -0.5 * wi[k + 1]; xi[k] = 0.5 * wr[k + 1]; }      // S = (i / 2) Y
  }
  function pePattern(o) {
    checkInput(o, false);
    const lam = C / o.fMHz, k = 2 * Math.PI / lam, hs = o.h, pattern = o.pattern || PATTERNS.iso, angles = o.angles;
    const dz = lam * (o.dzWl || 0.125), TOP = 0.25, FZ = 4, HREF = 100, MARGIN = 2;
    // forward part of the profile only, starting at the antenna
    const X0 = [], Z0 = []; for (let i = 0; i < o.xs.length; i++) if (o.xs[i] >= 0) { X0.push(o.xs[i]); Z0.push(o.zs[i]); }
    if (!X0.length || X0[0] > 0) { X0.unshift(0); Z0.unshift(groundAt(o.xs, o.zs, 0)); }
    const L = Math.max(X0[X0.length - 1], 20 * lam), nx = Math.ceil(L / (lam * (o.dxWl || 0.5))), dx = L / nx;
    const g = new Float64Array(nx + 1); { let q = 0; for (let i = 0; i <= nx; i++) { const x = i * dx; while (q < X0.length - 2 && X0[q + 1] < x) q++;
      g[i] = X0.length < 2 || x >= X0[X0.length - 1] ? Z0[Z0.length - 1] : Z0[q] + (Z0[q + 1] - Z0[q]) * (x - X0[q]) / (X0[q + 1] - X0[q] || 1); } }
    const g0 = g[0], gi = new Int32Array(nx + 1); let gmin = g0, gmax = g0; for (let i = 0; i <= nx; i++) { gi[i] = Math.round((g[i] - g0) / dz); gmin = Math.min(gmin, g[i]); gmax = Math.max(gmax, g[i]); }
    // horizon seen from the ground at each step, looking forward (upper hull, from the far end)
    const hor = new Float64Array(nx + 1); { const st = []; for (let i = nx; i >= 0; i--) {
      while (st.length >= 2) { const a = st[st.length - 1], b = st[st.length - 2]; if ((g[a] - g[i]) * (b - i) <= (g[b] - g[i]) * (a - i)) st.pop(); else break; }
      hor[i] = st.length ? Math.max(0, Math.atan2(g[st[st.length - 1]] - g[i], (st[st.length - 1] - i) * dx)) / RAD : 0; st.push(i); } }
    // where each angle is read: the last step at which its part of the field is still under the absorbing top.
    // The plan uses a fixed reference height, so that every antenna on this profile is read at the same places (stacks need that).
    const amax = Math.max(...angles), tn = angles.map(a => Math.tan(a * RAD));
    const Hfull = HREF + L * Math.tan(amax * RAD) + FZ * Math.sqrt(lam * L) * 2 + (g0 - gmin) + 4 * lam;
    let Hc = Math.max(HREF + 4 * lam + (gmax - gmin), 40 * lam), idx = new Int32Array(angles.length);
    for (;;) {
      let ok = true;
      for (let a = 0; a < angles.length && ok; a++) {
        const t = tn[a], w = Math.pow(1 + t * t, 0.75); let i = nx;
        for (; i > 0; i--) if (HREF + i * dx * t + (g0 - g[i]) + 4 * lam + FZ * Math.sqrt(lam * i * dx) * w <= Hc) break;
        idx[a] = i; if (i < nx && (hor[i] + MARGIN > angles[a] || i * dx < 3 * HREF / Math.max(t, 1e-6))) ok = false;
      }
      if (ok) break; if (Hc >= Hfull) { idx.fill(nx); break; } Hc = Math.min(Hfull, Hc * 1.25);
    }
    let M = 256; while (M - 1 < Hc / dz / (1 - TOP) + 1) M *= 2; const N = M - 1;
    if (o.pol === 'v' || (o.pol === 'h' && !o.pec)) {
      const horiz = o.pol === 'h';
      /* Vertical polarisation over real ground (impedance boundary du/dz + alpha u = 0, alpha = -j k sqrt(n2 - 1) / n2), with the
         discrete mixed Fourier transform of Dockery and Kuttler: w[j] = u[j+1] - u[j-1] + 2 alpha dz u[j] is zero on the ground
         for every wave that the ground reflects with its own coefficient, so w marches with the sine transform exactly as the
         horizontal field does; u comes back from w by two stable sweeps, plus the two solutions of the homogeneous equation
         (R^j, the surface wave, and its mirror at the top), which march on their own. Two grounds: o.ground, and o.groundFar
         on the stretches listed in o.sea (or from o.farFrom on): land, sea, and land again if there is any. Same staircase, same staged reading. */
      // sea: stretches [from, to] of the profile (distances) where the ground is o.groundFar; o.farFrom is the short form of one stretch that never ends
      const K = M + 1, seas = Array.isArray(o.sea) ? o.sea : o.farFrom == null ? [] : [[o.farFrom, Infinity]], norm = 2 / M;
      const mkG = gr => {
        const rt = csqrt([gr.eps - 1, -60 * lam * gr.sigma]), d = horiz ? rt : cdiv(rt, [gr.eps, -60 * lam * gr.sigma]), a = [k * dz * d[1], -k * dz * d[0]];   // a = alpha dz
        // the root of r^2 + 2 a r - 1 = 0 that dies away going up: the surface wave for a vertical field; for a horizontal one (no surface wave) the other root
        const sq = csqrt(cadd([1, 0], cmul(a, a))), Ra = csub(sq, a), R = cabs(Ra) < 1 ? Ra : csub([-sq[0], -sq[1]], a), Rr = new Float64Array(K), Ri = new Float64Array(K); Rr[0] = 1;
        for (let j = 1; j < K; j++) { Rr[j] = Rr[j - 1] * R[0] - Ri[j - 1] * R[1]; Ri[j] = Rr[j - 1] * R[1] + Ri[j - 1] * R[0]; }
        let S = [0, 0]; for (let j = 0; j < K; j++) { const wt = j === 0 || j === M ? 0.5 : 1; S[0] += wt * (Rr[j] * Rr[j] - Ri[j] * Ri[j]); S[1] += wt * 2 * Rr[j] * Ri[j]; }
        const kxOf = lnR => { const kap = [lnR[0] / dz, lnR[1] / dz]; return csqrt(cadd([k * k, 0], cmul(kap, kap))); };
        const prop = kx => { const m = Math.exp(kx[1] * dx); return m > 1 ? [0, 0] : [m * Math.cos((kx[0] - k) * dx), -m * Math.sin((kx[0] - k) * dx)]; };   // e^{-j (kx - k) dx}
        const lnR = [Math.log(cabs(R)), Math.atan2(R[1], R[0])], kx1 = kxOf(lnR);
        return { a, R, Rr, Ri, S, lnR, kx1, p1: prop(kx1), p2: prop(kxOf([lnR[0], lnR[1] + Math.PI])) };
      };
      const G0 = mkG(o.ground || GROUND.land), G1 = seas.length ? mkG(o.groundFar || GROUND.sea) : G0, gAt = i => { const x = i * dx; for (const q of seas) if (x >= q[0] && x <= q[1]) return G1; return G0; };
      const ur = new Float64Array(K), ui = new Float64Array(K), xr = new Float64Array(N), xi = new Float64Array(N), wr = new Float64Array(2 * M), wi = new Float64Array(2 * M), Pr = new Float64Array(N), Pi = new Float64Array(N);
      // the source: every wave it sends up, with the wave that comes down to make it (the eigenfunction of this ground)
      { const Gs = gAt(0), a = Gs.a, s0 = k * Math.sin(42 * RAD), s1 = k * Math.sin(50 * RAD);
        for (let n = 1; n <= N; n++) {
          const p = n * Math.PI / (M * dz); if (p >= s1) continue;
          const kx = Math.sqrt(k * k - p * p), w = p < s0 ? 1 : Math.cos(0.5 * Math.PI * (p - s0) / (s1 - s0)) ** 2, sn = Math.sin(p * dz);
          Pr[n - 1] = Math.cos((kx - k) * dx); Pi[n - 1] = -Math.sin((kx - k) * dx);
          const rho = cdiv([a[0], a[1] + sn], [-a[0], sn - a[1]]), A0 = pattern(Math.asin(p / k)) / kx * w / M / 4, ch = Math.cos(p * hs), sh = Math.sin(p * hs);
          const U = [A0 * (ch + rho[0] * ch + rho[1] * sh), A0 * (sh + rho[1] * ch - rho[0] * sh)], D = cdiv(U, rho);    // up: e^{jph} + rho e^{-jph}
          wr[n] = U[0]; wi[n] = U[1]; wr[2 * M - n] = D[0]; wi[2 * M - n] = D[1];
        }
        fft(wr, wi); for (let j = 0; j < K; j++) { ur[j] = wr[j]; ui[j] = wi[j]; }
        // and the surface wave of this ground, with the weight the same source gives it. Without it the waves above are not
        // the field of a source: they carry a sheet of energy coming down at the Brewster angle, which only this ground undoes.
        { const j0 = hs / dz, m = Math.exp(Gs.lnR[0] * j0), Rh = [m * Math.cos(Gs.lnR[1] * j0), m * Math.sin(Gs.lnR[1] * j0)], c = cdiv(cmul([pattern(0) / 2, 0], Rh), cmul(Gs.kx1, Gs.S));
          for (let j = 0; j < K; j++) { ur[j] += c[0] * Gs.Rr[j] - c[1] * Gs.Ri[j]; ui[j] += c[0] * Gs.Ri[j] + c[1] * Gs.Rr[j]; } }
        ur[M] = ui[M] = 0; }
      const ntop = Math.floor(N * TOP), tap = new Float64Array(K).fill(1); for (let j = 0; j < ntop; j++) tap[K - ntop + j] = Math.cos(0.5 * Math.PI * j / ntop) ** 2;
      const at = new Map(); idx.forEach((i, a) => { if (!at.has(i)) at.set(i, []); at.get(i).push(a); });
      const field = new Array(angles.length).fill(0), phasor = angles.map(() => [0, 0]);
      const read = i => { const a = gAt(i).a; for (const q of at.get(i) || []) {
        const p = k * Math.sin(angles[q] * RAD), kx = k * Math.cos(angles[q] * RAD), sp = Math.sin(p * dz), cp = Math.cos(p * dz); let sr = 0, si = 0, sn = sp, c = cp;
        for (let j = 1; j < M; j++) { const vr = ur[j + 1] - ur[j - 1] + 2 * (a[0] * ur[j] - a[1] * ui[j]), vi = ui[j + 1] - ui[j - 1] + 2 * (a[0] * ui[j] + a[1] * ur[j]); sr += vr * sn; si += vi * sn; const s2 = sn * cp + c * sp; c = c * cp - sn * sp; sn = s2; }
        const e = cdiv([sr, si], [2 * a[0], 2 * (a[1] - sp)]);       // the sine sum a horizontal field with the same wave going up would give
        const ph = (kx - k) * i * dx + p * gi[i] * dz + Math.PI / 2, A = 4 * kx, re = A * e[0], im = A * e[1], cr = Math.cos(ph), ci = Math.sin(ph);
        phasor[q] = [re * cr - im * ci, re * ci + im * cr]; field[q] = Math.hypot(re, im);
      } };
      let cur = 0;
      for (let i = 1; i <= nx; i++) {
        const Gq = gAt(i - 1), a = Gq.a, R = Gq.R, Rr = Gq.Rr, Ri = Gq.Ri;
        let c1r = 0, c1i = 0, c2r = 0, c2i = 0;
        for (let j = 0; j < K; j++) { const wt = j === 0 || j === M ? 0.5 : 1, m = M - j, sg = j & 1 ? -wt : wt; c1r += wt * (Rr[j] * ur[j] - Ri[j] * ui[j]); c1i += wt * (Rr[j] * ui[j] + Ri[j] * ur[j]); c2r += sg * (Rr[m] * ur[j] - Ri[m] * ui[j]); c2i += sg * (Rr[m] * ui[j] + Ri[m] * ur[j]); }
        for (let j = 1; j < M; j++) { xr[j - 1] = ur[j + 1] - ur[j - 1] + 2 * (a[0] * ur[j] - a[1] * ui[j]); xi[j - 1] = ui[j + 1] - ui[j - 1] + 2 * (a[0] * ui[j] + a[1] * ur[j]); }
        dst1(xr, xi, M, wr, wi);
        for (let n = 0; n < N; n++) { const x = xr[n], y = xi[n]; xr[n] = (x * Pr[n] - y * Pi[n]) * norm; xi[n] = (x * Pi[n] + y * Pr[n]) * norm; }
        dst1(xr, xi, M, wr, wi);
        { const t = c1r * Gq.p1[0] - c1i * Gq.p1[1]; c1i = c1r * Gq.p1[1] + c1i * Gq.p1[0]; c1r = t; const t2 = c2r * Gq.p2[0] - c2i * Gq.p2[1]; c2i = c2r * Gq.p2[1] + c2i * Gq.p2[0]; c2r = t2; }
        // back to u: v[j] = R v[j-1] + w[j] going up, then u[j] = R (v[j] - u[j+1]) coming down
        { let vr = 0, vi = 0; for (let j = 1; j < M; j++) { const t = R[0] * vr - R[1] * vi + xr[j - 1]; vi = R[0] * vi + R[1] * vr + xi[j - 1]; vr = t; xr[j - 1] = vr; xi[j - 1] = vi; } }
        ur[M] = ui[M] = 0;
        for (let j = M - 1; j >= 0; j--) { const dr = (j ? xr[j - 1] : 0) - ur[j + 1], di = (j ? xi[j - 1] : 0) - ui[j + 1]; ur[j] = R[0] * dr - R[1] * di; ui[j] = R[0] * di + R[1] * dr; }
        let q1r = 0, q1i = 0, q2r = 0, q2i = 0;
        for (let j = 0; j < K; j++) { const wt = j === 0 || j === M ? 0.5 : 1, m = M - j, sg = j & 1 ? -wt : wt; q1r += wt * (Rr[j] * ur[j] - Ri[j] * ui[j]); q1i += wt * (Rr[j] * ui[j] + Ri[j] * ur[j]); q2r += sg * (Rr[m] * ur[j] - Ri[m] * ui[j]); q2i += sg * (Rr[m] * ui[j] + Ri[m] * ur[j]); }
        const A1 = cdiv([c1r - q1r, c1i - q1i], Gq.S), A2 = cdiv([c2r - q2r, c2i - q2i], Gq.S);
        for (let j = 0; j < K; j++) { const m = M - j, sg = j & 1 ? -1 : 1; ur[j] += A1[0] * Rr[j] - A1[1] * Ri[j] + sg * (A2[0] * Rr[m] - A2[1] * Ri[m]); ui[j] += A1[0] * Ri[j] + A1[1] * Rr[j] + sg * (A2[0] * Ri[m] + A2[1] * Rr[m]); }
        for (let j = K - ntop; j < K; j++) { ur[j] *= tap[j]; ui[j] *= tap[j]; }
        const sft = gi[i] - cur; cur = gi[i];
        if (sft > 0) { ur.copyWithin(0, sft); ui.copyWithin(0, sft); ur.fill(0, Math.max(0, K - sft)); ui.fill(0, Math.max(0, K - sft)); }
        else if (sft < 0) { ur.copyWithin(-sft, 0, K + sft); ui.copyWithin(-sft, 0, K + sft); ur.fill(0, 0, Math.min(K, -sft)); ui.fill(0, 0, Math.min(K, -sft)); }
        if (at.has(i)) read(i);
      }
      return { angles: angles.slice(), field, phasor, info: { cells: N, steps: nx, window: Hc } };
    }
    const ur = new Float64Array(N), ui = new Float64Array(N), wr = new Float64Array(2 * M), wi = new Float64Array(2 * M), Pr = new Float64Array(N), Pi = new Float64Array(N), tap = new Float64Array(N).fill(1);
    const s0 = k * Math.sin(42 * RAD), s1 = k * Math.sin(50 * RAD);
    for (let n = 0; n < N; n++) {
      const p = (n + 1) * Math.PI / (M * dz);
      if (p >= s1) continue;                                  // nothing steeper than 50 degrees is carried
      const kx = Math.sqrt(k * k - p * p), w = p < s0 ? 1 : Math.cos(0.5 * Math.PI * (p - s0) / (s1 - s0)) ** 2;
      ur[n] = pattern(Math.asin(p / k)) * Math.sin(p * hs) / kx * w; Pr[n] = Math.cos((kx - k) * dx); Pi[n] = -Math.sin((kx - k) * dx);
    }
    dst1(ur, ui, M, wr, wi);                                  // the source and its image, as a field on the first column
    for (let j = 0; j < N; j++) { ur[j] /= M; ui[j] /= M; }
    const ntop = Math.floor(N * TOP); for (let j = 0; j < ntop; j++) tap[N - ntop + j] = Math.cos(0.5 * Math.PI * j / ntop) ** 2;
    const at = new Map(); idx.forEach((i, a) => { if (!at.has(i)) at.set(i, []); at.get(i).push(a); });
    const field = new Array(angles.length).fill(0), phasor = angles.map(() => [0, 0]), norm = 2 / M;
    const read = i => { for (const a of at.get(i) || []) {
      const p = k * Math.sin(angles[a] * RAD), kx = k * Math.cos(angles[a] * RAD), sp = Math.sin(p * dz), cp = Math.cos(p * dz); let sr = 0, si = 0, s = sp, c = cp;
      for (let j = 0; j < N; j++) { sr += ur[j] * s; si += ui[j] * s; const s2 = s * cp + c * sp; c = c * cp - s * sp; s = s2; }
      // back to the antenna: undo the march to this step and the change of ground level, so that every angle has the same reference
      const ph = (kx - k) * i * dx + p * gi[i] * dz + Math.PI / 2, A = 4 * kx, re = A * sr, im = A * si, cr = Math.cos(ph), ci = Math.sin(ph);
      phasor[a] = [re * cr - im * ci, re * ci + im * cr]; field[a] = Math.hypot(re, im);
    } };
    let cur = 0;
    for (let i = 1; i <= nx; i++) {
      dst1(ur, ui, M, wr, wi);
      for (let n = 0; n < N; n++) { const a = ur[n], b = ui[n]; ur[n] = (a * Pr[n] - b * Pi[n]) * norm; ui[n] = (a * Pi[n] + b * Pr[n]) * norm; }
      dst1(ur, ui, M, wr, wi);
      for (let j = N - ntop; j < N; j++) { ur[j] *= tap[j]; ui[j] *= tap[j]; }
      const sft = gi[i] - cur; cur = gi[i];
      if (sft > 0) { ur.copyWithin(0, sft); ui.copyWithin(0, sft); ur.fill(0, Math.max(0, N - sft)); ui.fill(0, Math.max(0, N - sft)); }       // the ground rises: the lowest cells are underground now
      else if (sft < 0) { ur.copyWithin(-sft, 0, N + sft); ui.copyWithin(-sft, 0, N + sft); ur.fill(0, 0, Math.min(N, -sft)); ui.fill(0, 0, Math.min(N, -sft)); }   // it falls: new cells start empty
      if (at.has(i)) read(i);
    }
    return { angles: angles.slice(), field, phasor, info: { cells: N, steps: nx, window: Hc } };
  }
  // Above 35 degrees. The full wave is trusted up to 35 degrees and carries nothing steeper than 42 to 50 (the filter of its
  // source); above, the pattern comes from rays over the profile, simplified finely (a sixteenth of a wavelength). Between the
  // two a gradual passage, so that the difference between the methods does not show as a step: the full wave alone up to
  // JOIN.from, the rays alone from JOIN.to, and in between their powers mixed with a raised cosine. JOIN.from is 35.5 and not 35
  // because the page averages its curves over 1.25 degrees: the point at 35 degrees takes values up to 35.5.
  const JOIN = { from: 35.5, to: 40, tolWl: 1 / 16 };
  // The ground for the rays above JOIN.from. The ray method lets every straight stretch of the profile reflect like a mirror, whatever
  // its size. That is right for a stretch that is large beside its Fresnel zone (a hillside a few hundred metres long, less than a
  // kilometre away) and wrong for one that is small beside it (30 to 60 m of a mountain several kilometres away, where the zone is
  // some 300 to 450 m on 20 m): its reflection comes out some twenty times too strong, with a phase that turns once every fraction of a
  // degree, and the curve gets teeth of several dB. So the near ground keeps the fine tolerance (JOIN.tolWl) and beyond it the
  // tolerance grows with the distance, distance / HIGH.far: small far stretches merge into large ones and a large hillside stays.
  // Near is the ground down to HIGH.below degrees below the antenna, HIGH.near metres at least: a ray that ends above JOIN.from after
  // reflecting on gentle ground left the antenna 15 degrees or more downwards. The two-hundredth is empirical (validation/README.md,
  // "Far ground and the rays above 35 degrees"). xs: distances from the antenna, the antenna first; zs: heights; h: antenna above zs[0].
  const HIGH = { below: 5, near: 200, far: 200 };
  const nearLimit = (xs, zs, h) => { let L = 0; for (let i = 1; i < xs.length; i++) { const d = Math.abs(xs[i] - xs[0]); if (d > 0 && Math.atan2(zs[0] + h - zs[i], d) / RAD >= HIGH.below) L = d; } return Math.max(HIGH.near, L); };
  const highTol = (xs, zs, h, lam) => { const L = nearLimit(xs, zs, h), fine = lam * JOIN.tolWl; return d => (d <= L ? fine : Math.max(fine, d / HIGH.far)); };
  // A far stretch that faces the antenna steeply throws its reflection high up, and the ray method gives it the whole field that the
  // near ground sends its way: a small total made of large families of rays that cancel. A stretch that is small beside its Fresnel
  // zone intercepts only part of them, the cancellation breaks and a false peak of many dB comes out (LP1H az 305: 17.7 dBi at 40
  // degrees where the method of moments gives a null). So, beyond the near limit, every run of consecutive stretches whose mirror
  // reflection leaves above HIGH.out degrees is measured as the antenna sees it, and a run narrower than HIGH.small Fresnel radii
  // (sqrt(wavelength x distance)) is taken out whole: its inner points and the end whose removal moves the profile least. A large
  // hillside is a wide run and stays. The run as a whole, not stretch by stretch: the corner of a hillside is a small stretch too.
  // 0.35 sits in the middle of the range that works (0.30 to 0.40) on the 69 cases of validation/fullwave/steep_small.
  // keep: indices from simplify, xs[0] the antenna. Returns the indices that stay.
  HIGH.out = 30; HIGH.small = 0.35;
  function steepSmall(xs, zs, keep, h, lam) {
    const L = nearLimit(xs, zs, h), sz = zs[0] + h, c = HIGH.small, min = HIGH.out * RAD; let k = keep.slice();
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
  // the points of one side of the profile that the rays above JOIN.from use (xs: distances from the antenna, the antenna first)
  const highKeep = (xs, zs, h, lam) => steepSmall(xs, zs, simplify(xs, zs, highTol(xs, zs, h, lam)), h, lam);
  const joinWeight = a => (a <= JOIN.from ? 0 : a >= JOIN.to ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * (a - JOIN.from) / (JOIN.to - JOIN.from)));      // share of the rays at elevation a (degrees)
  const joinField = (a, low, high) => { const w = joinWeight(a); return w <= 0 ? low : w >= 1 ? high : Math.sqrt((1 - w) * low * low + w * high * high); };
  return { simplify, ANTENNAS, fresnel, transitionF, utdD, elevationPattern, pePattern, groundAt, GROUND, PATTERNS, JOIN, joinWeight, joinField, HIGH, nearLimit, highTol, steepSmall, highKeep, FLOOR_FROM, withFloor, _c: { cadd, csub, cmul, cdiv, cabs, csqrt, cexp } };
})();
if (typeof module !== 'undefined') module.exports = TA_ENGINE;
