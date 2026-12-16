# Antenna models

Every antenna in the tool is a source point at a height, with a free-space gain and a pattern in the vertical plane. The
gain figures for the Yagis are the ones HFTA uses, so results can be compared with it directly.

| Type | Polarisation | Free-space gain (dBi) | Pattern |
|---|---|---|---|
| Dipole | horizontal | 2.15 | uniform in the vertical plane |
| Delta loop (full-wave, apex up) | horizontal | 2.93 | falls slowly to 0.76 at the zenith |
| Yagi, 2 el | horizontal | 5.5 | cos^p, half-power 120° |
| Yagi, 3 el | horizontal | 7.0 | cos^p, half-power 100° |
| Yagi, 4 el | horizontal | 8.5 | cos^p, half-power 90° |
| Yagi, 5 el | horizontal | 9.5 | cos^p, half-power 80° |
| Yagi, 6 el | horizontal | 11.0 | cos^p, half-power 72° |
| Yagi, 8 el | horizontal | 12.0 | cos^p, half-power 62° |
| Vertical (ground or elevated) | vertical | −0.86 | cos(angle) |
| 4 Square (elevated radials) | vertical | 4.69 | cos(angle) × array factor |

## The horizontal dipole

Seen broadside, a horizontal dipole is uniform in the vertical plane, so its pattern is flat and its gain is `2.15 dBi`.
This is also the reference the field values are scaled against: `1.0` in the output is this dipole in free space.

## The delta loop

A full-wave delta loop, apex up, fed at the centre of the base, horizontal polarisation, broadside to its plane. The
numbers come from a NEC-2 model in free space (perimeter `1.05` wavelengths, triangle `0.30` wavelengths tall): `2.93 dBi`,
a pattern that falls to `0.76` at the zenith, and a radiating centre `0.081` wavelengths above the base. The height you
type is the height of the base; the engine adds the centre on top.

## The Yagis

Each Yagi is a `cos^p` shape fitted to a half-power beamwidth: the pattern falls to half power at the angle in the table,
and to zero at the zenith. Gains `5.5` to `12.0 dBi` are HFTA's figures. The 6- and 8-element gains and the 8-element
beamwidth are estimates, not a specific design.

A real Yagi does not radiate nothing straight up, so above `35.5°` a floor is added in power that rises to a level at the
zenith — `-5`, `-8`, `-11`, `-13`, `-13` and `-14 dB` under straight ahead for 2 to 8 elements, from NEC models with the
same gain. Up to `35.5°` the pattern is unchanged. This floor keeps the high-angle lobes within about `1 dB` of NEC for 2
to 4 elements; for 6 and 8 elements the high angles are side lobes that move with the design, and no single curve fits two
designs.

## The verticals

A quarter-wave vertical and its image in the ground make one dipole radiating into half the space, so the gain is
`2.15 − 3.01 = −0.86 dBi` and the pattern is `cos(angle)`. Ground-mounted and elevated-radial verticals share the same
model; the difference between them is real but not built into the pattern.

## The 4 Square

Four verticals on a quarter-wave square, fired along the diagonal with phases `0 / −90 / −90 / −180` degrees. Seen along
the diagonal the array factor is `2 (1 + sin(k d cos a))` with `d = λ/(4√2)`, which is real, so the array keeps a single
phase centre. The gain is `5.4 dB` over one vertical at `20°` of elevation with ideal currents — the figure of the
LU5DX Four Square Array Designer. No mutual coupling is modelled; the close-spacing warning covers what that leaves out.

## The 3D lobe

In the 3D view the vertical-plane pattern is multiplied by a shape in azimuth: a beamwidth and front-to-back for the
dipoles and Yagis, a `cos²` shape for the delta loop, omnidirectional for the verticals, and the Designer's `100°` /
`22.8 dB` for the 4 Square. Off the main beam this is an approximation, not an exact three-dimensional pattern.

## References

- HFTA and the ARRL Antenna Book — the Yagi gain figures.
- NEC-2 — the delta loop, the zenith levels and the azimuth shapes.
- The LU5DX Four Square Array Designer — the 4 Square gain.
