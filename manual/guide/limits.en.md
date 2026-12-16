# What to believe and what not

The tool says plainly where it stops. This is what it does not know, in its own terms.

## The terrain

- The profile is a single line per azimuth. There are no sideways effects: a ridge off to one side does not count.
- Elevation data is about 30 m per point. Trees and buildings are not in it. Towers less than about 30 m apart fall on
  the same point and are indistinguishable.

## The calculation

- Full wave over the real ground (the one you chose, and sea where there is any), forward terrain only. Beyond the last
  point of the profile the ground is flat.
- Typical error under 0.5 dB against a reference solution at the angles that carry power; larger inside the nulls.
- Below 2° the values are not reliable.
- The pattern averages over 1.25°, so above about six wavelengths of height the lobes look smoothed.
- Stacks are added without mutual coupling. Antennas are point sources with their own pattern.
- The 3D lobe is the elevation pattern of each bearing dressed in a typical azimuth shape; not exact off the main beam.

## What is validated, and where it gets hard

Validated against a full-wave reference: horizontal antennas from 3.65 to 28.4 MHz up to 240 m of height (about six
wavelengths); verticals with the base up to 10 m; the 4 Square as one source at its centre.

The hard cases, where the error grows:

- A bluff within a wavelength of the antenna: 1.2 to 1.7 dB.
- A slope of 20° to 35° under the antenna: 1.6 to 1.7 dB above 20° of elevation.
- Ground that falls away from the very foot of the antenna: between 21° and 35° the error grows with the slope of the
  first 100 m.

## The antennas

- The models are generic. "Yagi" is a generic full-size antenna of that gain, not one particular design.
- The delta loop is taken from a NEC model; the 4 Square assumes ideal currents and aims exactly at the azimuth.

## The statistics

The angle statistics are N6BV's (ARRL), which you load. The tool does not ship them.

## The bottom line

Take it as a guide for deciding, not as a measurement.
