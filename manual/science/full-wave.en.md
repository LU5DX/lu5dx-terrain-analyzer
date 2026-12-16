# Full-wave method

The full wave is a parabolic-equation march: the field is carried forward step by step over the terrain, with no rays and
no diffraction coefficients. It is the default method for horizontal antennas and the trusted one from `1°` to `35°`.

## The marching grid

The terrain is represented as a staircase, with vertical steps of height `λ/8`, while the field is propagated in
horizontal increments of `λ/2`. At each propagation step the free-space propagation operator is evaluated exactly, for
every propagation angle. The far field is then obtained with a sine transform referenced to the local ground level. Each
elevation angle is evaluated at the last propagation step for which its field component is still inside the computation
window and clear of the terrain ahead. This is the standard split-step wide-angle parabolic-equation method for
propagation over irregular terrain.

Only the terrain *in front of* the antenna is modelled; beyond the last terrain point the ground is assumed to remain
flat. The upper quarter of the window is an absorbing layer that suppresses reflections from the upper boundary.

## Two polarisations, two ground treatments

**Horizontal.** The field is zero on a perfect conductor, and over real ground the boundary is an impedance condition
`du/dz + αu = 0` with `α = -j k √(n² - 1)`. The march is done with the discrete mixed Fourier transform of Dockery and
Kuttler: a quantity `w` that is zero on the ground for every wave the ground reflects with its own coefficient, so `w`
marches with the same sine transform as the horizontal field.

**Vertical.** The same impedance boundary (Leontovich), with `α = -j k √(n² - 1) / n²`. The source includes the surface
wave of its own ground with its own weight. Without that term the field is exact over uniform flat ground but wrong as
soon as the ground changes, because the waves above carry a sheet of energy coming down at the pseudo-Brewster angle that
only that ground undoes.

The sea is handled as stretches of the profile: land up to the shore, sea on its stretch, land again after a bay or an
island. Each stretch marches with its own boundary.

## Where it stops

The source of the full wave carries nothing that leaves the antenna steeper than about `42°` to `50°` from the horizontal.
That is a property of the method as built, not a matter of asking for more angles. It is exactly why the ray method takes
over above `35.5°`: the full wave physically cannot produce a pattern up there.

## Validity

Against the method-of-moments reference the full wave is close:

- Flat and sloping ground reproduce the exact two-ray formula to `0.1 dB` or better.
- Over a hill, a cliff, a slope or a shore, horizontal polarisation sits within `0.03` to `0.42 dB` (power-weighted) from
  `5°` to `35°`.
- Vertical polarisation, `0.2` to `0.8 dB` rms on the same shapes.
- The hard cases are a bluff one wavelength from the antenna (`1.2` to `1.7 dB`) and ground that falls steeply from the
  foot of the antenna.

There the staircase and the source filter cost accuracy: on a slope of `14°` to `21°` from the foot the error between
`21°` and `35°` is `1.6 dB` median and `2.5 dB` worst. That is the one limit the full wave does not fix on its own, and the
tool warns about it. Full numbers are in the Validation page.

## References

- Barrios, "A terrain parabolic equation model for propagation in the troposphere", *IEEE Trans. Antennas and
  Propagation*, 1994.
- Donohue and Kuttler, "Propagation modeling over terrain using the parabolic wave equation", *IEEE Trans. Antennas and
  Propagation*, 2000.
- Levy, *Parabolic Equation Methods for Electromagnetic Wave Propagation*, IEE, 2000.
- Dockery and Kuttler, "An improved impedance-boundary algorithm for Fourier split-step solutions of the parabolic wave
  equation", *IEEE Trans. Antennas and Propagation*, 1996.
