# LU5DX PRN Generator

Open arrival-angle statistics (.PRN) for the Terrain Analyzer — for any origin, towards 146 destinations.

The Terrain Analyzer weights the elevation pattern by how often each arrival angle is needed. The PRN Generator makes
that statistics as open data: you are not tied to fixed origin and destination locations — you can generate your own,
for any square and any destination.

- **Angles from VOACAP**, then checked against reality: the CQ WW and CQ WPX logs and the 2.4 billion Reverse Beacon
  Network spots since 2009.
- **9,631 origin squares × 146 destinations** — the 40 CQ zones, with the big ones split (the United States by state,
  South America in detail).
- **Published as a release, separate from the code**: one archive per field (the first two letters of the locator),
  each with one folder per 4-character square and its 146 files.

Repository: <https://github.com/LU5DX/lu5dx-prn-generator>

Files: <https://github.com/LU5DX/lu5dx-prn-generator/releases>

Method and limits: `docs/METHOD.md` in the repository.
