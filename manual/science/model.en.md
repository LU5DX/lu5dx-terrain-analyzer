# The model

The tool reduces the ground to a two-dimensional profile: distance along the azimuth on one axis, height above sea
level on the other. The antenna stands at distance zero, at its height above the ground there.

The curvature of the Earth is applied by lowering each point of the profile by

\[
\Delta h = \frac{d^2}{2R}, \qquad R = \frac{4}{3} R_E
\]

where \(d\) is the distance from the antenna and \(R_E\) the radius of the Earth. At 14 km the ground lies 12 m lower,
at 50 km it lies 147 m lower.
