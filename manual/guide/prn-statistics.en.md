# Arrival-angle statistics (.PRN)

The elevation pattern alone does not tell you which antenna height is best. You also need to know which angles you
actually use — and for that the tool reads a statistics file.

## What a .PRN file is

A .PRN file says, for one origin and one destination, how much of the time each arrival angle is needed, band by band.
It comes from N6BV (the ARRL Antenna Book) and the ones that ship with HFTA. The tool does not distribute them: you load
the files you have.

The **Figure of merit** (FOM) is built from this: gain at each angle, weighted by how often that angle is needed. A
high lobe that is almost never needed counts little; a modest lobe at the angle you use every evening counts a lot.

## Load one

In the Terrain tab, under **Angles needed**, press **Load .PRN** and pick the file. The chart draws the arrival-angle
bars behind the pattern, and the table gains a **Figure of merit** column.

## FOM 1–35° and FOM 1–90°

The main figure sums every angle from 1° to 90°. HFTA sums only 1° to 35°. For a far destination the two give the same
answer, because everything arrives below 35°. For a near one, a good part of the time the angles you need are above
35°, and the two figures differ. Where they differ, the tool shows both: the 1° to 35° figure appears in the **FOM
1–35°** column, and the tool ranks by the full-range one.

## Limits of this step

The statistics are N6BV's, from a fixed list of origins and regions. Ushuaia is not Buenos Aires: if your origin is far
from one of the reference points, read the results with that in mind.
