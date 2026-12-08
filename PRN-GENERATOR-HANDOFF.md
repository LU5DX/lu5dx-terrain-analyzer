# Hand-off: elevation-angle statistics generator (.PRN) for the LU5DX Terrain Analyzer

Written 2026-12-08 for a new chat and a new repository. Conversation with Martin (LU5DX) in rioplatense Spanish;
code, comments and commit messages in English. He wants commands one at a time, step by step. He runs Windows with
WSL2 (Ubuntu 22.04) and Docker Desktop. He commits and pushes himself: give him ONE command per step.

## 1. What this is for

The Terrain Analyzer (https://lu5dx.github.io/lu5dx-terrain-analyzer/, repo `LU5DX/lu5dx-terrain-analyzer`, GPL v3,
state v0.73) weights an antenna's elevation pattern by how often each arrival angle is needed, band by band, towards a
destination. Those statistics come today from the .PRN files of N6BV (ARRL Antenna Book), which the user has to load
by hand. Two problems:

- They exist for a fixed list of origins and seven destination regions. Ushuaia is not Buenos Aires, and W1 is not W6
  seen from GF05.
- They are ARRL's files. The tool cannot ship them, so every user must own them.

Goal: generate our own statistics with VOACAP for any origin and for more destinations, publish them as open data,
and let the tool load them automatically from the locator of the site.

## 2. Decisions already taken with Martin

- Open project, no commercial version. "Abierto y el mejor de todos."
- VOACAP is the model (the same family N6BV used). No simplified ionosphere written by us: it could not be
  validated against his files.
- No scraping of QRZ.com or any callsign database. Not needed: compute for every 4-character Maidenhead square with
  land, or on demand with a cache.
- No machinery in the user's GitHub account (OAuth, repos created on their behalf). Discarded.
- Step 1 is a prototype that decides whether the rest makes sense. Nothing is mass-generated before it passes.

## 3. Facts checked (2026-12-08)

- `voacapl` (https://github.com/jawatson/voacapl) is the Linux port, built with gfortran. Its LICENSE says the
  VOACAP code is US Government work not subject to copyright, and J. A. Watson's changes are CC0 (two small utilities,
  dst2csv/dst2ascii, are GPL v3). Debian has packages `voacapl` and `voacapl-data` (0.7.6); Ubuntu 22.04 may need a
  build from source.
- OH6BG's Elevation-Angle Analyzer (https://www.voacap.com/2023/antennas/eaa.html) turns VOACAP output into HFTA
  .PRN files. From its page: it reads Method 25 or 30 output; keeps only modes with REL > 0; HFTA frequencies 3.6,
  7.1, 10.1, 14.1, 18.1, 21.2, 24.9, 28.4 MHz; bins 1 to 34 degrees (marker n covers n.00 to n.99); SSN 5, 25, 50,
  75, 100, 150; all months, all UTC hours; the author typically uses REQ.SNR 24 dB/Hz. The page does NOT document
  how the percentages are weighted. Windows-only, old.
- Not checked: run time per circuit (a figure of 0.15 s came from another AI with no source), the number of grid
  squares with amateur activity, whether VOACAP can be compiled to WebAssembly.

## 4. The file format the tool reads

Plain text. First line: a title. Then a header line starting with `Elev` and one column per band (`80m 40m ...`),
then one row per whole degree. Values are percent of the time that angle is needed on that band. Example:

```
Galapagos Islands to Europe (synthetic)
Elev    80m    40m    30m    20m    17m    15m    12m    10m
   1    9.0    6.2    4.3    2.9    2.1    1.5    1.1    0.8
   2   12.5    9.8    7.2    5.2    3.7    2.7    2.0    1.5
```

Parser (`GEO.parsePRN` in the tool's `index.html`): separators are spaces, commas or semicolons; band names match
`^\d+m?$`; angles 0 to 90, values 0 to 100; anything else is skipped. The figure of merit uses degrees 1 to 35.
Bands of the tool, MHz: 160: 1.83, 80: 3.65, 40: 7.1, 30: 10.12, 20: 14.15, 17: 18.1, 15: 21.2, 12: 24.94, 10: 28.4.
Destination codes the tool knows today, with the point it uses for the azimuth: US/NA (39.8, -98.6), EU (50, 10),
JA/FE (36, 138), SA (-15, -60), AS (22, 78), OC (-25, 135), AF (0, 20). File names like `LU-EU.PRN`: the code after
the dash is the destination.

## 5. Step 1 — the prototype (this is the job of the new chat)

1. Get `voacapl` running in Martin's WSL (package or build from source; `makeitshfbc` creates `~/itshfbc`).
2. Write a script (Python is fine) that, for one origin and one destination, writes the VOACAP input deck (isotropic
   antennas at both ends, the tool's nine frequencies or the HFTA eight, 12 months x 24 hours x SSN 5/25/50/75/100/150,
   Method 30 or 25), runs voacapl, parses the output and builds the histogram per band.
3. Define the weighting explicitly and write it down. Open questions: one count per (hour, month, SSN) where the band
   is open, or weighted by REL? Which angle (most reliable mode, or every mode)? Which SNR requirement, power and
   noise level? Minimum take-off angle? N6BV's own description ("All the Right Angles", ARRL Antenna Book chapter on
   HF terrain) should be read before choosing.
4. Validate: generate Buenos Aires to EU, US, JA, SA, AF, OC, AS and compare, band by band, with N6BV's LU files that
   Martin owns (he loads them locally; do not commit them). Report the differences as numbers (for example the
   weighted mean angle per band, and the histogram distance). Then judge the effect where it matters: the figure of
   merit of a few antennas with one file and with the other.
5. Measure the run time per origin-destination pair. This decides between a precomputed database and on-demand.
6. Run the same for Ushuaia (-54.8, -68.3) and show how much it differs from Buenos Aires: the case that started this.

Pass criterion to agree with Martin once there are numbers. A suggestion: figures of merit within about 0.5 dB of
those from N6BV's files for the same origin.

## 6. After the prototype (not started, to be decided with numbers in hand)

- Destinations: from 7 regions to about 20 (US north-east, south-east, mid-west, south-west, north-west; Europe west,
  north, east, south; Japan; East, South and West Asia; VK/ZL; central Pacific; Africa north and south; South America
  north and south; Caribbean...). Each needs one agreed centre point (or a few points averaged, as N6BV did).
- Origins: every 4-character square (1 x 2 degrees) with land. Arrival statistics change slowly; that resolution is
  more than enough.
- Format for publishing: one compact file per square (all destinations and bands), not thousands of .PRN texts.
  Rough size: 20 destinations x 9 bands x 35 angles x 1 byte = 6.3 kB per square before compression.
- Hosting: a separate repository served by GitHub Pages, fetched by the tool from the site's locator.
- Changes in the tool: load automatically by locator (manual .PRN stays); the Destinations tab is capped at 12 today
  (`slice(0, 12)` in `sanitizeProject`) and the guided report grows with the number of destinations; the `REGION`
  table needs the new codes.
- An experiment for later: VOACAP compiled to WebAssembly, run in the browser on demand (no database at all).
  Feasibility unknown.

## 7. Related tools seen (for context, not checked in depth)

- TERA (K6TU.NET): browser, full-wave method of moments since August 2026, free to registered users.
- HFTA-X (EA5RA, https://hfta.ea5ra.com): browser, HFTA-compatible engine, VOACAP propagation maps. Another AI said
  it also generates .PRN files for a given month and SSN; not confirmed.
- OpenHFTA (RioDXGroup): command-line rewrite that reproduces HFTA.

## 8. Risks

- The weighting cannot be recovered exactly from public descriptions; our files may differ from N6BV's even with
  the same model. That is acceptable if the figures of merit agree and the method is documented.
- VOACAP itself is a statistical model with known weak spots (high latitudes, auroral paths): Ushuaia is exactly
  where it is least certain. State it.
- Long batch runs on free CI minutes: measure before promising anything.
