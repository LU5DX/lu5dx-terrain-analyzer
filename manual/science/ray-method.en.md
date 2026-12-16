# Ray method

The ray method is geometrical optics with two additions: a reflection coefficient that knows the ground is not a mirror,
and a diffraction term for the edges of the terrain. It works at any elevation angle, which is why it takes over above
`35.5°`.

## The rays

A ray leaves the antenna and reaches the far field by one of these routes:

- **Direct** — straight to the sky, if the terrain does not cut it.
- **Reflected** — one bounce on a facet.
- **Reflected twice** — two bounces, which is what a valley or a step facing the antenna produces.
- **Diffracted** — bent at one vertex.
- **Reflected then diffracted**, and **diffracted then reflected** — one bounce and one edge.
- **Double diffraction** — vertex to vertex, which carries the field into the shadow behind two ridges.
- **Mixed second order** — reflected–diffracted–diffracted and diffracted–diffracted–reflected.

A ray only counts when the terrain does not cut it: shadowing is tested along every leg. Three or more diffractions are
not included, nor a reflection between two diffractions. Over ground with many bends close together that is the limit of
the method; the error there is 1 to 3 dB.

## Reflection

Each facet reflects like a plane. The reflection coefficient comes from the Fresnel formulas, with the ground's own
constants:

\[
R_h = \frac{\sin\psi - \sqrt{n^2 - \cos^2\psi}}{\sin\psi + \sqrt{n^2 - \cos^2\psi}},
\qquad
R_v = \frac{n^2 \sin\psi - \sqrt{n^2 - \cos^2\psi}}{n^2 \sin\psi + \sqrt{n^2 - \cos^2\psi}}
\]

\[
n^2 = \varepsilon - j\,60\,\lambda\,\sigma
\]

`ψ` is the grazing angle, `λ` the wavelength in metres and `σ` the conductivity in S/m. `R_h` is the horizontal
coefficient, `R_v` the vertical one. The convention is that the total field is direct plus `R` times the image, so a
perfect conductor gives `-1` for horizontal and `+1` for vertical.

## Diffraction

At every vertex where the terrain bends, the ray is diffracted by the uniform theory of diffraction (UTD) for a wedge.
The wedge coefficient is the standard four-term sum, each term a cotangent times a Fresnel transition function
`F(k L a)`. The finite-conductivity extension of Luebbers is what makes it work over real ground: the two face terms of
the wedge carry the reflection coefficients of their faces, so a vertex over sea diffracts differently from one over
rock.

The transition function is evaluated on a logarithmic grid and interpolated; its asymptotic forms cover the far ends. The
result is finite and continuous across the shadow and reflection boundaries, which is what "uniform" means.

## The profile the rays see

The ray method is at its best with few, real bends. DEM noise and rounding create bends that are not there, so the profile
is simplified with Douglas–Peucker (Douglas and Peucker, 1973): points are dropped until none of them is further than a
tolerance from the line through its neighbours.

Two tolerances are in play:

- Near the antenna, the ground keeps a **sixteenth of a wavelength** — fine enough for the close ground that reflects the
  high-angle rays.
- Far away, the tolerance grows to a **two-hundredth of the distance**. A stretch of a mountain several kilometres away
  reflects like a mirror only if it is large beside its Fresnel zone; small far stretches overstate their reflection about
  twenty times and put teeth of several dB on the curve. Merging them is the cure.

On top of that, a far run of stretches that reflects above `30°` and is narrower than `0.35` Fresnel radii is taken out
whole. That rule removes the false peaks a small steep far face used to produce without touching the real hillsides.

## Validity

Measured against the full-wave reference: with one or a few sharp bends — a hill, a cliff, a slope — the ray method sits
within `0.3 dB`. With many bends in a row it reaches about `2 dB`, which is the limit of any ray method. On ground that
falls steeply from the foot of the antenna it is not the right tool at low angles; there the full wave is used instead.

## References

- Kouyoumjian and Pathak, "A uniform geometrical theory of diffraction for an edge in a perfectly conducting surface",
  *Proc. IEEE*, vol. 62, 1974.
- Luebbers, "Finite conductivity uniform GTD versus knife edge diffraction in prediction of propagation path loss",
  *IEEE Trans. Antennas and Propagation*, vol. AP-32, 1984.
- Douglas and Peucker, "Algorithms for the reduction of the number of points required to represent a digitized line or
  its caricature", *The Canadian Cartographer*, vol. 10, no. 2, 1973.
