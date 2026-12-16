# Glossary and FAQ

## Glossary

**Azimuth** — direction in degrees, measured from north and clockwise. 0° = north, 90° = east, 180° = south.

**Elevation angle** — angle above the horizon. Low angles (near 0°) carry signal to far places.

**Figure of merit (FOM)** — the gain at each angle, weighted by how often that angle is needed. Not the gain at one
angle; the gain that actually matters, on average.

**.PRN** — the statistics file of N6BV (ARRL) that says how much of the time each arrival angle is needed, for one
origin and one destination, band by band.

**Full wave** — the calculation that marches the field step by step over the profile as it is. The default for
horizontal antennas.

**Rays** — the quick geometric calculation: direct ray, reflection and diffraction.

**Stack** — two or more antennas fed together, with the power split equally and no coupling between them.

**Pseudo-Brewster angle** — the angle where the reflection of a vertically polarised wave is weakest. Below it the
reflected ray works against the direct one, which is why a vertical loses the low angles over land and why the sea
helps it so much.

## FAQ

**Do I need an account?** No. It is one page, no server, no login.

**Does it work without internet?** The map and the elevation are fetched from the internet. Without it, the tool opens
but has no ground to draw.

**Does the tool track me?** The page loads Google Analytics, which sends usage data to Google. Your project and your
files stay in your browser.

**Why does the recommended height have a ≥ or ≤?** The maximum fell on the edge of the heights you tried. Widen the
range and calculate again.

**Why does a vertical gain so much near the sea?** Sea water reflects far better than land below the pseudo-Brewster
angle, so the low angles that land takes away come back.

**Why do I load the .PRN files myself?** They are ARRL files; the tool cannot ship them. You load the ones you have.

**Is this a replacement for HFTA?** It is a different tool for the same job. It does not claim to beat HFTA; the
differences are technical and listed in the limits.
