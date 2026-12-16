# Example: flat ground (Junín)

The first example station sits on the pampas, near Junín, Buenos Aires. Locator FF95mk, about 80 m above sea level, and
flat — the elevation moves only a few metres over kilometres.

## What the tool shows

Set the site there, aim any azimuth, and the **Elevation profile** is a nearly straight line.

<figure markdown="span">
  ![The profile over the flat example](../../assets/screenshots/en/terrain-profile-flat.png)
  <figcaption>The profile over flat ground: nothing in the way. v0.91.</figcaption>
</figure>

The small ripples are the 1-2 m noise of the elevation data (about 30 m per point). The ground here really is flat — the
profile just auto-scales to the few metres of relief it has. Over a shorter distance the line reads flatter still:

<figure markdown="span">
  ![The profile over flat ground, 5 km out](../../assets/screenshots/en/terrain-profile-flat5.png)
  <figcaption>The same ground, 5 km out. v0.91.</figcaption>
</figure>

## What it means

With nothing in the way, the elevation pattern is almost the flat-ground pattern. The solid line sits on the dashed
one. The figure of merit is the same as HFTA's 1° to 35°, because flat ground has nothing to change at any angle.

This is the baseline: what your antenna would do if the ground did not exist. Every other site is measured against it.

## When flat ground matters to you

If you live on the pampas, the ground is not your problem — antenna height is. Move the height up and down in the
Terrain tab and watch the low-angle lobe. That, not the ground, is what you are tuning.
