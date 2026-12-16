# Destinations

The Destinations tab answers the real question: at what height should each antenna go, for the places I want to work?

## Load the statistics

Under **.PRN statistics**, press **Choose files** and pick one file per destination (for example HC8-US.PRN,
HC8-EU.PRN), or **Choose folder** and point at the folder that holds them all. The origin must be yours — the files
belong to a place, not to any station. The **?** next to **.PRN statistics** tells you where to get the files.

Then **Choose destinations…** and tick the ones to analyse. Each destination gets a **weight** from 0 to 10: the
higher, the more it counts when the tool has to settle on a single height for everyone.

## Set the bands and the heights

Tick the **bands** you care about. For each band you pick the antenna, and the **Heights to try** — **From**, **To**
and **Step**. A wider range with a fine step takes longer, so start coarse.

## Calculate

Press **Calculate**. The tool works each destination over the profile of its own azimuth. For every band you get two
things:

- **Best height for each destination** — a curve of figure of merit against height, and the recommended height on top.
- A **summary by band** — one height that loses least against the best case of every destination, with the weights.

Very long analyses — many bands and many destinations — depend on how powerful your computer is and can take a while.
Start with one band and a few destinations, and only run the full analysis once the numbers look right.

## Read the result

- **Recommended height** is the top of the first hump within 0.5 dB of the maximum. The other humps are listed beside
  it, with how far under the maximum they are.
- A **≥** or **≤** before a height means the maximum fell on the edge of the heights you tried: the real optimum may
  sit beyond it.
- If you have several towers, the tool also works out the best tower for each destination and the best single tower and
  height for all of them.

## Limits of this step

The figure of merit sums every angle from 1° to 90°. For near destinations part of the time is spent above 35°, so the
recommended height may differ from what HFTA would give — where they differ, both figures are shown.
