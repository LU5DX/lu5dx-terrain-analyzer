/*
  LU5DX Terrain Analyzer - terrain engine
  Copyright (C) 2026 LU5DX - GNU GPL v3 or later (see LICENSE)

  Far-field elevation pattern of an HF antenna over a two-dimensional terrain profile.
  Written from the published theory, not from any existing program:
    - geometrical optics: direct ray plus one specular reflection per terrain facet (Fresnel coefficients)
    - shadowing: a ray counts only when the terrain does not cut it
  Diffraction at the terrain vertices (uniform theory of diffraction) is the next layer and is not here yet,
  so patterns over broken terrain still show steps where a reflection point crosses a vertex.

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
    Returns { angles, field } where field[i] is the magnitude relative to the antenna in free space
    (1 = free space, 2 = perfect in-phase ground reflection).
  */
  function elevationPattern(o) {
    const { xs, zs, h, fMHz, pol } = o, n = xs.length, k = 2 * Math.PI * fMHz / C, EPS = 1e-6;
    const pattern = o.pattern || PATTERNS.iso, grounds = Array.isArray(o.grounds) ? o.grounds : null, g0 = (!grounds && o.grounds) || GROUND.land;
    const S = [0, groundAt(xs, zs, 0) + h];
    // facets: tangent, upward normal, and the source's height above the facet plane
    const F = [];
    for (let i = 0; i < n - 1; i++) {
      const dx = xs[i + 1] - xs[i], dz = zs[i + 1] - zs[i], L = Math.hypot(dx, dz); if (!(L > 0)) continue;
      const nx = -dz / L, nz = dx / L, d = (S[0] - xs[i]) * nx + (S[1] - zs[i]) * nz;
      F.push({ i, x0: xs[i], z0: zs[i], tx: dx / L, tz: dz / L, nx, nz, L, d, g: grounds ? grounds[i] : g0 });
    }
    // is the straight path from the source to point P clear of the terrain?
    function clearFromSource(px, pz) {
      const a = Math.min(S[0], px), b = Math.max(S[0], px); if (b - a < EPS) return true;
      for (let j = 0; j < n; j++) {
        if (xs[j] <= a + EPS || xs[j] >= b - EPS) continue;
        if (zs[j] > S[1] + (pz - S[1]) * (xs[j] - S[0]) / (px - S[0]) + 1e-4) return false;
      }
      return true;
    }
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
        if (along < 0 || along > f.L) continue;
        if (!clearFromSource(px, pz) || !clearToSky(px, pz)) continue;
        const R = fresnel(pol, Math.asin(Math.min(1, sg)), f.g.eps, f.g.sigma, fMHz);
        const amp = pattern(Math.atan2(iz, Math.abs(ix)));
        sum = cadd(sum, cmul([R[0] * amp, R[1] * amp], cexp(-2 * k * f.d * sg)));
      }
      return cabs(sum);
    });
    return { angles: o.angles.slice(), field };
  }

  return { fresnel, elevationPattern, groundAt, GROUND, PATTERNS, _c: { cadd, csub, cmul, cdiv, cabs, csqrt, cexp } };
})();
if (typeof module !== 'undefined') module.exports = TA_ENGINE;
