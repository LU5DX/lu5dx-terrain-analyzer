# The guided report

The **Guided report** tab (the last one) puts everything together into one document: how your station, as it stands
today, performs towards each destination.

## What it needs first

Run the Destinations tab first, with the .PRN files of your place and the bands you care about. The report is built
from that result.

## What is in it

The report has four parts:

1. **Recommendation** — one antenna per band, at the single height that loses least against the best case of each
   destination, with the weights of the destinations table.
2. **The terrain** — the site elevation, the slope over the first 500 m and 2 km, the horizon, and how far the sea is,
   for each destination.
3. **By band** — for each band and destination: the elevation pattern of what is installed over the bars of angles
   needed, and a table with the figure of merit. It also lists the **holes**: angles that are needed more than 5 % of
   the time where what is installed falls more than 3 dB under what the best height would give.
4. **Antennas compared** — what is loaded in the elevation pattern of the Terrain tab at that moment.

The last section is the **Limits of the calculation**, so the report says plainly what it does and does not know.

## Print it

The report opens in a window of its own, with **Print / save PDF** to keep a copy. The text is short; the reading is
yours.

## Limits of this step

The holes are worked out only for horizontal antennas — a vertical has no height to sweep, so there is no reference to
compare against.

Very long analyses — many bands and many destinations — depend on how powerful your computer is and can take a while.
Start with one band and a few destinations, and only run the full analysis once the numbers look right.
