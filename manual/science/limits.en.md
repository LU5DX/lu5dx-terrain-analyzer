# Limits of validity

This page is the honest list. It is what the app already tells you, in one place. If something is not covered by the
calculation, it is here.

## The full-wave method

- Real ground for every antenna, but one ground type for all the land of the profile; sea is handled as stretches.
- Forward terrain only. Ground behind the antenna is not modelled; the tool warns when it rises enough to matter.
- Beyond the last point of the profile the ground continues flat, so below about `1°` the values are unreliable.

## What is validated

- Horizontal antennas from `3.65` to `28.4 MHz` and up to `240 m` of height (about 6 wavelengths).
- Verticals with the base up to `10 m`.
- The 4 Square as one source at its centre.
- Hard cases, known and measured: a bluff within one wavelength (`1.2` to `1.7 dB`), a `20°` to `35°` hillside under the
  antenna (`1.6` to `1.7 dB` above `20°`).

## Ground that falls steeply from the foot

This is the weak spot. When the ground falls `8°` or more over the first `3 × height + 1 wavelength` (30 m at least), the
pattern between `21°` and `35°` and the figure of merit lose accuracy — up to `3 dB`, and the comparison between heights is
affected too. On a `14°` to `21°` slope the error is `1.6 dB` median, `2.5 dB` worst. The tool warns wherever this applies:
the Terrain tab, the height sweep, the guided report and the 3D lobe.

## The join between the methods

The full wave and the rays hand over between `35.5°` and `40°`. Where the ground is steep at the foot the two methods
disagree there, and the curve can show a step inside that band. The warning names it; it is a known limit, not a bug.

## The rays above 35.5°

- The far ground is simplified to a two-hundredth of the distance. A real hillside in front reflects and stays; a small
  stretch of a mountain several kilometres away is merged out, because it would put teeth of several dB on the curve.
- A far run of stretches narrower than `0.35` Fresnel radii is taken out whole. This removes false peaks but does not
  catch everything: at a summit site the lobe can still show blades above `36°` on some bearings.
- The Yagis' pattern above `35.5°` is a `cos^p` shape with a floor towards the zenith; for 6 and 8 elements the high
  angles are side lobes that move with the design.

## The antennas

- Stacks are added as phasors with no mutual coupling. The warning starts at `0.67` wavelengths of spacing.
- Antennas are source points with their own pattern. The delta loop comes from NEC; the others are analytic shapes.
- A 2-element Yagi's gain is `5.5 dBi` (HFTA's figure); real designs are `6.1` to `6.3 dBi`.
- The 3D lobe is a vertical-plane pattern times a typical azimuth shape; off the main beam it is approximate.

## The data and the platform

- Elevation data arrive every ~30 m. Towers less than ~30 m apart are indistinguishable, and the first hundreds of metres
  around the tower are known to that resolution.
- The tool depends on AWS Terrain Tiles for elevation. Leaflet is served from the same site, so the map needs no other
  host. No network, no elevation.
- The `.PRN` arrival statistics are the ARRL / N6BV files, loaded by the user; the tool does not distribute them.

## What the tool is not

It is not a propagation predictor. It tells you how the terrain shapes your antenna's elevation pattern and which angles
survive; it does not tell you the signal strength at the far end. The guided report's "holes" are only worked out for
horizontal antennas, against the best height on the same tower.
