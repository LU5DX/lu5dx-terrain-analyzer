# Read the elevation pattern

The **Elevation pattern** card is the heart of the tool: gain in dBi against elevation angle, over your real ground.

## The curve

The vertical axis is gain, the horizontal axis is elevation angle in degrees. Low angles — near the horizon — are on
the left, and those are the ones that carry signal to far places. The solid line is the antenna over the real terrain;
the dashed line is the same antenna over flat ground. The distance between them is what the ground does to you.

<figure markdown="span">
  ![The elevation pattern with two antennas compared](../assets/screenshots/en/terrain-pattern-coastal.png)
  <figcaption>Two antennas compared over the coastal example. v0.91.</figcaption>
</figure>

## The method

Under **Method** you choose how the curve is worked out:

- **Full wave** — the default for horizontal antennas. The field marches step by step over the profile as it is. Use
  this one.
- **Rays** — the quick geometric method. Use it to compare, or for a fast look.
- **Full wave + rays** — draws both on top of each other.

## Compare antennas

Add up to six with **+ Add antenna**, each with its type, tower and height. The table under the curve lists them with
the peak gain, the average from 2° to 12°, and the figure of merit (that last one needs a .PRN loaded).

Tick **Stack** on two or more horizontal antennas to see them fed together.

## What to look at

- The low-angle lobe: that is your DX. Move the height up and down and watch it shift.
- The gain at the angles you actually need — load a .PRN to see those angles drawn on the chart.
- The **Figure of merit** column, once you have statistics: gain weighted by how often each angle is needed.

## Limits of this step

Below 2° the values are not reliable. The antenna models are generic. Below about half a wavelength of height the
numbers get soft — the tool warns you when that happens.
