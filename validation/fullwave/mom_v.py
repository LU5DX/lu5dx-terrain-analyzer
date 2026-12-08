#!/usr/bin/env python3
"""Full-wave reference for vertical polarisation over real ground (2D, boundary integral equation, method of moments).

The magnetic field H (out of the plane) of a magnetic line source above the terrain satisfies, on the ground, the
impedance (Leontovich) condition dH/dn + alpha H = 0, alpha = -j k sqrt(n2 - 1) / n2, n2 = eps - j 60 lambda sigma, with n
the normal pointing up. Green's theorem on the region above the ground gives, for a point on the ground,

    H / 2 = H_inc + integral of H (dG/dn' + alpha G) ds'          G = H0(2)(kR) / 4j

solved with pulse basis functions and point matching (about 10 unknowns per wavelength). The far field is the source plus
the same integral with the far-field form of G. The ground can change along the profile (land, then sea). The surface is
cut at both ends; a smooth window on the last stretch keeps the cut from radiating. Nothing here uses rays, diffraction
coefficients or a marching solution: it is an independent check of the full-wave mode of engine.js for verticals.

The same equation with alpha = -j k sqrt(n2 - 1) is the horizontal field E of an electric line source over the same ground
(pol='h'): the reference for horizontal antennas over real ground.
"""
import numpy as np
from scipy.special import hankel2

def resample(xs, zs, step):
    xs = np.asarray(xs, float); zs = np.asarray(zs, float)
    seg = np.hypot(np.diff(xs), np.diff(zs)); s = np.concatenate([[0], np.cumsum(seg)])
    n = int(np.ceil(s[-1] / step)); edges = np.linspace(0, s[-1], n + 1)
    ex = np.interp(edges, s, xs); ez = np.interp(edges, s, zs)
    mx = (ex[:-1] + ex[1:]) / 2; mz = (ez[:-1] + ez[1:]) / 2; dx = np.diff(ex); dz = np.diff(ez); dl = np.hypot(dx, dz)
    return mx, mz, dl, -dz / dl, dx / dl          # midpoints, lengths, upward normal

def delta(gr, lam, pol='v'):
    n2 = gr[0] - 1j * 60 * lam * gr[1]
    return np.sqrt(n2 - 1) if pol == 'h' else np.sqrt(n2 - 1) / n2     # horizontal: the field is E, and the condition is dE/dn - j k sqrt(n2 - 1) E = 0

def solve(xs, zs, h, f_mhz, angles_deg, ground=(13, 0.005), far_from=None, ground_far=(81, 5), per_wl=10, taper=None, chunk=500, pol='v', sea=None, src_x=0.0, cplx=False):
    lam = 299.792458 / f_mhz; k = 2 * np.pi / lam
    mx, mz, dl, nx, nz = resample(xs, zs, lam / per_wl); N = len(mx)
    z0 = np.interp(src_x, xs, zs); S = np.array([src_x, z0 + h])
    wet = (mx >= far_from) if far_from is not None else np.zeros(N, bool)
    for a, b in (sea or []): wet = wet | ((mx >= a) & (mx <= b))          # sea: stretches (from, to) where the ground is ground_far
    d = np.where(wet, delta(ground_far, lam, pol), delta(ground, lam, pol))
    alpha = -1j * k * d
    A = np.empty((N, N), dtype=np.complex128)
    for a in range(0, N, chunk):
        b = min(N, a + chunk)
        rx = mx[a:b, None] - mx[None, :]; rz = mz[a:b, None] - mz[None, :]; R = np.hypot(rx, rz)
        np.fill_diagonal(R[:, a:b], 1.0)
        G = hankel2(0, k * R) / 4j
        dG = (k / 4j) * hankel2(1, k * R) * (rx * nx[None, :] + rz * nz[None, :]) / R          # dG/dn' = -G'(R) dR/dn', dR/dn' = -(r - r').n'/R
        A[a:b] = -(dG + alpha[None, :] * G) * dl[None, :]
    idx = np.arange(N)
    A[idx, idx] = 0.5 - alpha * dl * (1 - 2j / np.pi * np.log(1.781072418 * k * dl / (4 * np.e))) / 4j
    V = hankel2(0, k * np.hypot(mx - S[0], mz - S[1]))
    psi = np.linalg.solve(A, V)
    taper = 15 * lam if taper is None else taper
    win = np.clip((mx - mx.min()) / taper, 0, 1) * np.clip((mx.max() - mx) / taper, 0, 1); win = np.sin(0.5 * np.pi * win) ** 2
    th = np.radians(np.asarray(angles_deg, float)); ux = np.cos(th); uz = np.sin(th)
    ph = np.exp(1j * k * ((mx[None, :] - S[0]) * ux[:, None] + (mz[None, :] - S[1]) * uz[:, None]))
    w = (1j * k * (nx[None, :] * ux[:, None] + nz[None, :] * uz[:, None]) + alpha[None, :]) * ph
    F = 1 + (w @ (psi * dl * win)) / 4j
    if cplx: return F * np.exp(1j * k * (S[0] * ux + (S[1] - np.interp(0.0, xs, zs) - h) * uz)), N      # phase referred to the point (0, ground at 0 + h): several sources can be added
    return np.abs(F), N

if __name__ == '__main__':
    # check on flat ground against the two-ray formula with the same boundary condition
    ang = np.array([3, 5, 7, 10, 15, 20, 25, 30, 35.0])
    for f, h, gr, name in [(14.15, 5, (13, 0.005), 'land'), (14.15, 5, (81, 5), 'sea'), (7.1, 7, (13, 0.005), 'land'), (3.65, 11, (13, 0.005), 'land')]:
        lam = 299.792458 / f; k = 2 * np.pi / lam; L = 160 * lam
        F, N = solve([-L / 2, 0, L], [0, 0, 0], h, f, ang, ground=gr)
        s = np.sin(np.radians(ang)); dl_ = delta(gr, lam); rho = (s - dl_) / (s + dl_); ex = np.abs(np.exp(1j * k * h * s) + rho * np.exp(-1j * k * h * s))
        print(f, name, 'N', N, 'max err dB', np.max(np.abs(20 * np.log10(F / ex))).round(2), np.round(20 * np.log10(F), 1), np.round(20 * np.log10(ex), 1))
    for f, h, gr, name in [(14.15, 15, (13, 0.005), 'land'), (3.65, 10, (13, 0.005), 'land'), (21.2, 30, (13, 0.005), 'land')]:
        lam = 299.792458 / f; k = 2 * np.pi / lam; L = 160 * lam
        F, N = solve([-L / 2, 0, L], [0, 0, 0], h, f, ang, ground=gr, pol='h')
        s = np.sin(np.radians(ang)); dl_ = delta(gr, lam, 'h'); rho = (s - dl_) / (s + dl_); ex = np.abs(np.exp(1j * k * h * s) + rho * np.exp(-1j * k * h * s))
        print('horizontal', f, name, 'N', N, 'max err dB', np.max(np.abs(20 * np.log10(F / ex))).round(2), np.round(20 * np.log10(F), 1), np.round(20 * np.log10(ex), 1))
