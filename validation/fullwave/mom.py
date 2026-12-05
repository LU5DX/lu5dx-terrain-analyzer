#!/usr/bin/env python3
"""Full-wave reference for horizontal polarisation over perfectly conducting terrain (2D, method of moments).

The terrain profile is a thin conducting sheet; an electric line source (the 2D equivalent of a horizontal antenna seen
broadside) radiates above it. The electric-field integral equation is solved with pulse basis functions and point
matching, about 10 unknowns per wavelength. Both ends of the sheet are loaded with a resistive taper so that the
truncation does not radiate. Nothing here uses rays or diffraction coefficients, which is the point: it is an
independent check of engine.js and of HFTA on the same terrain.

    pattern(psi) = |1 + sum_n (J_n dl_n / I) exp(jk (r_n - S).u)|      (1 = the source alone in free space)
"""
import numpy as np
from scipy.special import hankel2

ETA = 376.730313668

def resample(xs, zs, step):
    """points along the polyline every `step` metres of arc length (segment midpoints and lengths)"""
    xs = np.asarray(xs, float); zs = np.asarray(zs, float)
    seg = np.hypot(np.diff(xs), np.diff(zs)); s = np.concatenate([[0], np.cumsum(seg)])
    n = int(np.ceil(s[-1] / step)); edges = np.linspace(0, s[-1], n + 1)
    ex = np.interp(edges, s, xs); ez = np.interp(edges, s, zs)
    mx = (ex[:-1] + ex[1:]) / 2; mz = (ez[:-1] + ez[1:]) / 2; dl = np.hypot(np.diff(ex), np.diff(ez))
    return mx, mz, dl

def solve(xs, zs, h, f_mhz, angles_deg, per_wl=10, taper=600.0, rmax=3000.0, chunk=400):
    lam = 299.792458 / f_mhz; k = 2 * np.pi / lam
    mx, mz, dl = resample(xs, zs, lam / per_wl); N = len(mx)
    z0 = np.interp(0.0, xs, zs); S = np.array([0.0, z0 + h])
    Z = np.empty((N, N), dtype=np.complex128)
    for a in range(0, N, chunk):
        b = min(N, a + chunk)
        R = np.hypot(mx[a:b, None] - mx[None, :], mz[a:b, None] - mz[None, :])
        np.fill_diagonal(R[:, a:b], 1.0)
        Z[a:b] = (k * ETA / 4) * dl[None, :] * hankel2(0, k * R)
    idx = np.arange(N)
    Z[idx, idx] = (k * ETA / 4) * dl * (1 - 2j / np.pi * np.log(1.781072418 * k * dl / (4 * np.e)))
    # resistive taper at both ends: E_total = R(x) J
    t = np.clip((mx.min() + taper - mx) / taper, 0, 1) + np.clip((mx - (mx.max() - taper)) / taper, 0, 1)
    Z[idx, idx] += rmax * t ** 2
    # incident field of a unit line source, with the sign that makes sum(Z J) = -E_scat
    V = -(k * ETA / 4) * hankel2(0, k * np.hypot(mx - S[0], mz - S[1]))
    J = np.linalg.solve(Z, V)
    psi = np.radians(np.asarray(angles_deg, float)); ux = np.cos(psi); uz = np.sin(psi)
    ph = np.exp(1j * k * ((mx[None, :] - S[0]) * ux[:, None] + (mz[None, :] - S[1]) * uz[:, None]))
    return np.abs(1 + ph @ (J * dl)), N
