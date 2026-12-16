# Ground and sea

The ground is not a mirror. It has two electrical constants — permittivity `ε` and conductivity `σ` — and they change
both the reflection and the full-wave march. Sea is a different ground, and the tool treats it as one.

## The constants

The engine's two built-in grounds:

| Ground | ε | σ (S/m) |
|---|---|---|
| Land (average) | 13 | 0.005 |
| Sea | 81 | 5 |

The sea's high conductivity is what makes it such a good reflector at low angles; the land's low one is what makes
vertical antennas lose gain there.

## The ground you choose

The tool lets you pick one of seven ground types for all the land of the profile (ε / σ, σ in mS/m):

| Type | ε | σ (mS/m) |
|---|---|---|
| Urban | 5 | 1 |
| Sandy, dry | 10 | 2 |
| Rocky | 13 | 2 |
| Average (pastoral, clay) | 13 | 5 |
| Wet, low wooded | 12 | 7.5 |
| Farmland, low hills | 15 | 10 |
| Very rich farmland | 20 | 30 |

There is no map of HF ground constants, so the ground is chosen by type, not by coordinates. One type covers all the land
of the profile; the sea is still found from the profile itself. There is no frequency dependence and no fresh-water
detection (a lake above sea level reads as land, and land at or under `1.5 m` reads as sea).

## What the ground does

For a **horizontal** antenna the ground barely moves the useful angles — tenths of a dB. For a **vertical** or a 4 Square
it matters a lot: at `5°` of elevation the difference between the poorest and the richest ground is about `±5 dB`. The
pseudo-Brewster angle — the elevation where the vertical reflection coefficient is smallest — is shown under the ground
selector, for the ground in use and for the sea on the band in use.

## The pseudo-Brewster angle

For vertical polarisation the reflection coefficient has a minimum at a particular grazing angle. That angle depends on
the ground's constants and the frequency, and it is where a vertical loses the most to a poor ground. It is computed from
the same Fresnel coefficients the engine uses, so what the selector shows and what the calculation does are the same
number.

## Sea as stretches

The sea is not "everything beyond the first shore". The profile is scanned, and every run of two or more points at or
under `1.5 m` is marked as sea; land after it — a bay, an island, the far shore — stays land. Each stretch marches with
its own boundary in the full-wave method. This matters for verticals near the coast: with land after the sea, the old
endless-sea model overstated the low angles by `2` to `10 dB`.

## Limits

- One ground type for all the land; no map, no per-stretch land, no frequency dependence.
- Fresh water is not detected.
- The `1.5 m` sea threshold also catches polders and salt flats.
- The ray method still treats the sea as beginning at the first shore.
