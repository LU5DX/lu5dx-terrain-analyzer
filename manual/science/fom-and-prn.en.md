# Figure of merit and .PRN

A bare elevation pattern tells you where the lobes are. It does not tell you whether those lobes are useful. The arrival
angle statistics — the `.PRN` files — close that gap, and the figure of merit turns both into one number.

## The .PRN files

A `.PRN` file is the HFTA (N6BV) arrival-angle statistics for one origin square: 91 values per band, the percentage of
time that signals arrive at each whole degree of elevation from `0°` to `90°`. They come from the ARRL / N6BV files; the
tool reads them but does not distribute them — each operator loads their own.

The tool reads rows `0` to `90`, skips the `Modes` and `Added` rows of the newer files, and takes the destination code
from the file name. A whole folder can be loaded at once, one file per destination.

## The figure of merit

The figure of merit is the power-weighted sum of the pattern against those statistics. For each whole degree, the gain in
dBi is turned into linear power, multiplied by the share of time that angle is needed, and the products are summed:

\[
\text{FOM} = 10 \log_{10}\left( \sum_{a} p_a \cdot 10^{\,G(a)/10} \right)
\]

`G(a)` is the gain at elevation `a` in dBi and `p_a` the share of time at that angle. The result is in dBi. It is a
power sum, not an average: the sum is not divided by the total share, exactly as HFTA does it.

## Two ranges

The tool keeps two figures side by side:

- **1 to 35 degrees** — the HFTA convention. This is what HFTA reports, and what the tool used to rank by.
- **1 to 90 degrees** — the tool's own, since v0.90, the one it now ranks by.

They are the same number whenever the statistics have nothing above `35°`. They differ only for near destinations, where
part of the time sits above `35°`. Where the two differ, both are shown.

## What the figure is used for

Everywhere the tool ranks something — the comparison table, the best height, the tower ranking, the holes in the guided
report — it uses the figure of merit. The weights per destination are the user's own `0` to `10`, so the "best height"
means "best for the destinations you actually work".

## What to watch

- A figure of merit can be off by `1` to `3 dB` on ground that falls steeply from the foot of the antenna, and the
  comparison between heights is affected too. The tool warns about that.
- A destination with nothing under `35°` still gets a figure now; before it got no row.
