# The model

The tool reduces the world to a two-dimensional cut. One axis is distance along the azimuth you want to work; the other
is height. Everything the engine does happens in that plane.

## Geometry

The terrain is a polyline: a list of points `(x, z)` with `x` the horizontal distance from the antenna in metres and `z`
the height in metres. `x` always increases away from the antenna. The antenna stands at `x = 0`, `h` metres above the
ground at that point. There is no third dimension: whatever lies along the azimuth is treated as a wall that goes on
forever sideways.

The ground is straight between consecutive points. A reflection or a diffraction can only happen on a facet — a straight
stretch — or at a vertex where two facets meet.

## Elevation and grazing

Everything is measured as an *elevation angle*: degrees above the horizontal at the antenna, `0°` at the horizon and `90°`
straight up. When a ray meets the ground, the useful angle is the *grazing angle*: the small angle between the ray and the
facet, `0°` when it runs along the ground.

## Earth curvature

The ground is lowered as it gets further away, so that the profile follows the round Earth instead of a flat tangent:

\[
\Delta h = \frac{d^2}{2R}, \qquad R = \frac{4}{3} R_E
\]

`d` is the distance from the antenna and `R_E` the radius of the Earth. The factor `4/3` is the standard radio-horizon
value. At 14 km the ground sits 12 m lower, at 50 km 147 m lower. Elevation angles stay measured from the horizontal at the
antenna, not from the curved ground.

Within the distances the tool works with this is a small correction — fractions of a dB — but it changes how high a far
ridge stands on the horizon.

## The field

The engine returns the far field as a number relative to the same antenna in free space:

- `1.0` = the antenna in free space, no ground.
- `2.0` = the antenna over a perfect, in-phase ground reflection.

Alongside the magnitude it returns the *phasor*: the same field with its phase, referred to the ground under the antenna.
That reference matters, because it lets two antennas on one mast be added as a stack. The phasors of antennas at different
heights are comparable; the magnitudes alone are not.

## Two methods, one result

The tool runs two different engines and joins them:

- The **full wave** (a parabolic-equation march) is trusted from `1°` to `35°` and is the default for horizontal antennas.
- The **ray method** (geometric optics plus diffraction) takes over from `40°` up.
- Between `35.5°` and `40°` the two are mixed in power with a raised cosine, so the hand-over is a smooth slope and not a
  step.

The full wave simply cannot reach high angles — its source carries nothing steeper than about `42°` — and the ray method
loses accuracy on broken ground at low angles. Each method is used where it is the better one; that choice is measured,
not assumed. The details are in the next two pages.

## Ground and polarisation

The engine is polarisation-aware. Horizontal and vertical antennas reflect and diffract differently, so `h` and `v` are
separate calculations everywhere. The ground has electrical constants — permittivity `ε` and conductivity `σ` — which the
reflection and the full-wave march both use. Land and sea are different sets of constants, and sea can occupy stretches
of the profile.

## Limits of the model

- Two dimensions only. An isolated hill or a knife ridge comes out stronger than it is, because the third dimension is
  not there to spread the energy.
- The ground is a staircase in the full-wave method (steps of an eighth of a wavelength). On ground that falls steeply
  from the foot of the antenna that costs accuracy.
- Elevation data arrive every ~30 m; the model is not finer than the data.
