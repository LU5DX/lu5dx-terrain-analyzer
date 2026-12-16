# Arrival-angle statistics (.PRN)

The elevation pattern alone does not tell you which antenna height is best. You also need to know which angles you
actually use — and for that the tool reads a statistics file.

## What a .PRN file is

A .PRN file says, for one origin and one destination, how much of the time each arrival angle is needed, band by band.
The **Figure of merit** (FOM) is built from this: gain at each angle, weighted by how often that angle is needed. A
high lobe that is almost never needed counts little; a modest lobe at the angle you use every evening counts a lot.

## Where the files come from

The classic source is N6BV (the ARRL Antenna Book), the files that ship with HFTA. They exist for a fixed list of
origins and seven destination regions, and the tool cannot ship them — you load the ones you have.

You can also generate your own. A companion project, the **LU5DX PRN Generator**, produces the same statistics for
any origin and destination.

## Your own statistics: the PRN Generator

The [LU5DX PRN Generator](https://github.com/LU5DX/lu5dx-prn-generator) produces open .PRN statistics for any origin.
The angles come from VOACAP (Method 25, all modes, isotropic antennas at both ends, the eight HFTA bands, 12 months ×
24 hours × several sunspot numbers), and then the model is checked against what was actually heard:

- the public logs of CQ WW and CQ WPX, counted by band, UTC hour and CQ zone — counts only, no callsigns;
- the 2.4 billion CW and RTTY spots of the Reverse Beacon Network, every day since February 2009.

The 2026 run covers **9,631 origin squares, each towards 146 destinations** (the 40 CQ zones, with the big ones split
further — the United States by state, South America in detail). On 80 m the observed spots complete what the model
does not open; those added hours are marked as lower confidence in each file, in the `Added` row.

How to get them: the data is published as a **release, separate from the code** — the generator is one repository, the
files another, on its [releases](https://github.com/LU5DX/lu5dx-prn-generator/releases) page. One archive per field
(the first two letters of your locator: `GF.zip` for GF05), and inside, one folder per 4-character square with its 146
`<origin>-<destination>.PRN` files and a README. Download your field, unpack it, open your square, and load the
destinations you want into the Terrain Analyzer.

The method and the known limits are written down in the repository's `docs/METHOD.md`.

## Load one

In the Terrain tab, under **Angles needed**, press **Load .PRN** and pick the file. The chart draws the arrival-angle
bars behind the pattern, and the table gains a **Figure of merit** column. The **?** next to **Angles needed** opens
the same two sources.

## FOM 1–35° and FOM 1–90°

The main figure sums every angle from 1° to 90°. HFTA sums only 1° to 35°. For a far destination the two give the same
answer, because everything arrives below 35°. For a near one, a good part of the time the angles you need are above
35°, and the two figures differ. Where they differ, the tool shows both: the 1° to 35° figure appears in the **FOM
1–35°** column, and the tool ranks by the full-range one.

## Limits of this step

The N6BV files are a fixed list of origins and regions: if your origin is far from a reference point, read the results
with that in mind. The generator's own files have their limits too — neither set is checked against measured arrival
angles, and on 80 m the model is known to miss some long inter-hemisphere paths.
