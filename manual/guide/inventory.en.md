# Inventory your station

Everything starts here. Before the tool can tell you anything, it needs to know what you have and where it
stands: the lot, the towers and masts, and the antennas that go on them. This is the **Station** tab, the first one.

## The lot and the cliff

On the left, under **Lot**, press **Draw lot** and click the corners of your property on the map. Click on a side to
add a corner there. When you finish, the area and the perimeter appear under the button, and you can drag any corner
afterwards.

The lot is optional, but it does two jobs: it tells you whether each antenna fits inside your property, and it gives
the towers a place to land when you add them.

If your ground drops towards the sea, mark the **Cliff edge** the same way. It tells the tool where the ground falls
away, which changes what fits and how close to the edge you can put a vertical.

## Towers, masts and verticals

This is the piece that has its own place on the ground: a tower, a mast, a vertical or a 4 Square. Pick the type on the
left and press **Add**. It lands in the middle of the lot (or of the map if you have not drawn one yet); drag it to its
real place.

Yagis and dipoles do *not* go here. They hang on a tower, so they go in the next table.

<figure markdown="span">
  ![The Station tab map with a tower placed on it](../assets/screenshots/en/plan-map-coastal.png)
  <figcaption>The Station tab, with a tower on the map. v0.91.</figcaption>
</figure>

## Antennas of the station

The table at the bottom, **Antennas of the station**, is the real inventory: each antenna with its band, type, place
and height. This is what the Terrain tab and the Guided report read from.

A vertical or a 4 Square that you put on the map is added here by itself. A Yagi or a dipole you add by hand: band,
type, the tower it hangs on and the height.

<figure markdown="span">
  ![The Antennas of the station table](../assets/screenshots/en/plan-inventory-coastal.png)
  <figcaption>The inventory, one antenna per line. v0.91.</figcaption>
</figure>

Two things worth knowing:

- The **Heading (°)** column only matters for the 4 Square and the VDA. For the 4 Square it rotates the square; for the
  VDA it is the direction it fires.
- The orange dot is the **site** — the point the Terrain tab uses. Drag it and it moves in both tabs.

## What to check before you move on

- Every antenna that will really be up has a line in the table, with its real height.
- The towers sit where they will actually stand, not in the middle of the map.
- The site dot is where you will measure from.

## Limits of this step

The footprint assumes quarter-wave radials. Per-sector performance is not in this version.
