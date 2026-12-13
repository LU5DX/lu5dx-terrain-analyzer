"""The referee of ../mom_v.py arranged to solve many sources over the same ground and frequency.

The matrix of the integral equation depends on the ground and the frequency only, not on the source. mom_v.solve builds
and solves it once per call; here it is built and factorised once (`Ground`) and each source costs one back-substitution
(`Ground.field`). Same equation, same discretisation, same window; `python mom_many.py` checks it against mom_v.solve.
"""
import os, sys
import numpy as np
from scipy.special import hankel2
from scipy.linalg import lu_factor, lu_solve
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from mom_v import resample, delta, solve


class Ground:
    def __init__(self, xs, zs, f_mhz, ground=(13, 0.005), per_wl=10, taper=None, chunk=500, pol='h'):
        self.xs = np.asarray(xs, float); self.zs = np.asarray(zs, float)
        self.lam = lam = 299.792458 / f_mhz; self.k = k = 2 * np.pi / lam
        self.mx, self.mz, self.dl, self.nx, self.nz = mx, mz, dl, nx, nz = resample(xs, zs, lam / per_wl); self.N = N = len(mx)
        self.alpha = alpha = -1j * k * delta(ground, lam, pol) * np.ones(N)
        A = np.empty((N, N), dtype=np.complex128, order='F')          # column order, so the factorisation works in place: one copy of the matrix in memory
        for a in range(0, N, chunk):
            b = min(N, a + chunk)
            rx = mx[a:b, None] - mx[None, :]; rz = mz[a:b, None] - mz[None, :]; R = np.hypot(rx, rz)
            np.fill_diagonal(R[:, a:b], 1.0)
            G = hankel2(0, k * R) / 4j
            dG = (k / 4j) * hankel2(1, k * R) * (rx * nx[None, :] + rz * nz[None, :]) / R
            A[a:b] = -(dG + alpha[None, :] * G) * dl[None, :]
        idx = np.arange(N)
        A[idx, idx] = 0.5 - alpha * dl * (1 - 2j / np.pi * np.log(1.781072418 * k * dl / (4 * np.e))) / 4j
        self.lu = lu_factor(A, overwrite_a=True, check_finite=False)
        taper = 15 * lam if taper is None else taper
        win = np.clip((mx - mx.min()) / taper, 0, 1) * np.clip((mx.max() - mx) / taper, 0, 1); self.win = np.sin(0.5 * np.pi * win) ** 2

    def field(self, h, angles_deg, src_x=0.0):
        """Complex far field of a line source h metres above the ground at src_x, phase referred to the point (0, ground at 0 + h)."""
        k, mx, mz = self.k, self.mx, self.mz
        S = np.array([src_x, np.interp(src_x, self.xs, self.zs) + h])
        psi = lu_solve(self.lu, hankel2(0, k * np.hypot(mx - S[0], mz - S[1])), check_finite=False)
        th = np.radians(np.asarray(angles_deg, float)); ux = np.cos(th); uz = np.sin(th)
        ph = np.exp(1j * k * ((mx[None, :] - S[0]) * ux[:, None] + (mz[None, :] - S[1]) * uz[:, None]))
        w = (1j * k * (self.nx[None, :] * ux[:, None] + self.nz[None, :] * uz[:, None]) + self.alpha[None, :]) * ph
        F = 1 + (w @ (psi * self.dl * self.win)) / 4j
        return F * np.exp(1j * k * (S[0] * ux + (S[1] - np.interp(0.0, self.xs, self.zs) - h) * uz))

    def array(self, h, angles_deg):
        """Three sources on a level boom h metres above the foot, a quarter wave apart, weights 1 2 1, 90 degrees from one to the next."""
        lam = self.lam; z0 = np.interp(0.0, self.xs, self.zs); F = 0; s = np.sin(np.radians(np.asarray(angles_deg, float)))
        for m, w in ((-1, 1), (0, 2), (1, 1)):
            sx = m * lam / 4; dz = np.interp(sx, self.xs, self.zs) - z0
            F = F + w * np.exp(-1j * m * np.pi / 2) * self.field(h - dz, angles_deg, sx) * np.exp(-1j * self.k * dz * s)
        return np.abs(F) / 4


if __name__ == '__main__':
    import json
    here = os.path.dirname(os.path.abspath(__file__)); cs = json.load(open(os.path.join(here, 'cases_foot.json')))
    for q in (27, 23, 48):          # a 20 degree hillside with the array, a 10 degree one with the dipole, PR1T on 80 m
        c = cs[q]; lam = 299.792458 / c['f']; ang = np.array(c['ang'], float); X = np.array(c['X']); Z = np.array(c['Z'])
        g = Ground(X, Z, c['f'], taper=20 * lam, pol='h')
        if c['src'] == 'arr':
            new = g.array(c['h'], ang); old = 0; z0 = np.interp(0.0, X, Z)
            for m, w in ((-1, 1), (0, 2), (1, 1)):
                sx = m * lam / 4; dz = np.interp(sx, X, Z) - z0
                Fi, N = solve(X, Z, c['h'] - dz, c['f'], ang, taper=20 * lam, pol='h', src_x=sx, cplx=True); old = old + w * np.exp(-1j * m * np.pi / 2) * Fi * np.exp(-1j * 2 * np.pi / lam * dz * np.sin(np.radians(ang)))
            old = np.abs(old) / 4
        else:
            new = np.abs(g.field(c['h'], ang)); old, N = solve(X, Z, c['h'], c['f'], ang, taper=20 * lam, pol='h')
        print('%-52s %-4s N %5d   largest difference from mom_v.solve: %.2e dB' % (c['name'], c['src'], g.N, np.max(np.abs(20 * np.log10(new / old)))))
