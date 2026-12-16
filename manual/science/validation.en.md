# Validation

The engine is not trusted on faith. It is checked three ways: against closed-form theory, against a reimplementation of
HFTA run as a black box, and against an independent full-wave referee that uses no rays and no diffraction coefficients.
The numbers below are measured, not claimed.

## Against theory

`tests/engine.test.js` holds cases with exact solutions: flat ground, a slope, two rays over the sea, Sommerfeld's
conducting half-plane, and continuity of the pattern. These are the sanity checks that run on every change.

## Against OpenHFTA

OpenHFTA, a reimplementation of HFTA (N6BV), is run as a black box. 162 patterns: 9 profiles, a dipole at 10, 20 and 30 m,
on 7.1, 14.2 and 28.4 MHz, with and without diffraction. To compare ray mechanics and not conventions, the engine switches
on HFTA's own simplifications (reflections keep full amplitude, edges diffract as perfect conductors, the working profile
is decimated to `λ/8`, a `cos(2/3·angle)` dipole, a `1.25°` average). The tool's engine does not use those simplifications
in normal running: it applies the full ground reflection coefficient and treats every edge with its two faces.

## The referee

When the engine and HFTA disagree, who is right? `fullwave/mom.py` solves the same problem with the method of moments:
the terrain is a conducting sheet and the electric-field integral equation is solved directly, about 10 unknowns per
wavelength. It is the reference for horizontal polarisation over a perfect conductor, and over flat and sloping ground it
reproduces the exact formula to `0.1 dB`.

Rms difference from the full-wave reference, in dB (2 to 35°, 14.2 MHz at 10 and 20 m, 7.1 MHz at 20 m):

| Profile | Engine, raw | Engine, simplified | OpenHFTA |
|---|---|---|---|
| flat | 0.12 | 0.12 | 0.37 |
| hill | 0.13 | 0.13 | 1.77 |
| cliff | 0.19 | 0.19 | 2.32 |
| slope down | 0.45 | 0.25 | 0.56 |
| slope up | 1.02 | 0.03 | 1.90 |
| rolling | 2.39 | 1.98 | 2.79 |
| all | 1.42 | 1.15 | 2.01 |

With one or a few sharp bends the engine matches the full-wave solution to `0.3 dB` or better. With many bends in a row
it is about `2 dB`, which is the limit of the ray method — OpenHFTA does no better there.

## Why full wave is the default

The ray method has one failure that settled it. Sweeping the antenna height in 1 m steps over a real 14 km profile, the
rays jumped by up to `19 dB` at low angles on 80 m, while the full-wave solution is smooth. The cause: with a `λ/8`
tolerance the bends were 2 to 5 wavelengths apart, outside the validity of edge diffraction. The full wave does not have
that problem, and it also places the first null where the reference does. On El Junco, azimuth 24°, the first null on
20 m at 40 m sits at `11.0°` by the method of moments, `11.25°` by the full wave and `8.25°` by the rays. That is why
horizontal antennas run the full wave by default.

## The full-wave march

The parabolic-equation method is checked against the same referee over a hill, a cliff, slopes, shores and real profiles:

- Horizontal, real ground: `0.03` to `0.42 dB` power-weighted from `5°` to `35°`.
- Vertical, real ground: `0.2` to `0.8 dB` rms; `1.7 dB` on a bluff one wavelength away.
- The sea as stretches: `0.03` to `0.30 dB` on flat and bay cases.
- On flat ground the march equals the two-ray formula within `0.05 dB` from `1.8` to `28.4 MHz` and `5` to `60 m` of
  height.

## Earth curvature

The curvature is a small correction within the tool's distances — mostly how high a far ridge stands on the horizon. Full
numbers are in `validation/README.md`.

## The antennas at high angles

Each antenna of the tool is set beside a NEC-2 model from `35°` to `89°`. Dipole, delta loop and single verticals stay
within `1.4 dB`. The Yagis' `cos^p` shape goes to nothing at the zenith, where a real 2-to-4-element Yagi is `5` to
`11 dB` under its forward gain; the floor added above `35.5°` brings that within about `1 dB`. For 6 and 8 elements the
high angles are side lobes that move with the design. The 3D lobe is also set beside whole-antenna NEC spheres over flat
ground; the front, side and back are within the numbers given in `validation/README.md`.

## What this means

The engine is good to a fraction of a dB on the ground most stations sit on, and to about `2 dB` on the worst rolling
terrain. The one place it is genuinely weak — ground that falls steeply from the foot of the antenna — is measured, is
warned about on screen, and is the first item of the pending work.
