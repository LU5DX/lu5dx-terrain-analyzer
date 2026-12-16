# Define the terrain

The Terrain tab turns a point on the map into a cross-section of the ground. Everything else — the pattern, the
destinations, the report — is built on this.

## Set the site

On the left, under **Site**, put the **Latitude (°)** and **Longitude (°)**. You can type them, paste a locator in the
search box at the top, or click the map. Tick **Lock the site point** to keep it from moving by accident.

The site is where the antenna stands. Put it where the tower will actually go.

## Aim and reach

Under **Path**, set the **Azimuth (°)** (0° = north, clockwise) and the **Distance (km)**. The azimuth is the direction
you want to look at; the distance is how far the profile reaches. In **Behind** you choose whether the ground behind
the antenna is drawn too.

<figure markdown="span">
  ![The map with the site point](../assets/screenshots/en/terrain-map-coastal.png)
  <figcaption>The site on the map, over the coastal example. v0.91.</figcaption>
</figure>

## Read the profile

The **Elevation profile** card draws the ground along that azimuth: height above sea level against distance. The tiles
on top give you the site elevation, the highest and lowest point, what sits at the end, and how far the sea is.

What to look at:

- Ground that rises in the first few hundred metres costs you the low angles.
- Ground that falls — a slope down to the sea, say — helps them.

<figure markdown="span">
  ![The elevation profile over the coastal example](../assets/screenshots/en/terrain-profile-coastal.png)
  <figcaption>The profile card: a slope falling towards the sea. v0.91.</figcaption>
</figure>

The **360° view** shows the same thing all around you: terrain height relative to the site, north up. Click any
direction to see its profile.

## The ground under the antenna

**Ground at the site** sets the electrical constants of the ground (ε and σ). For a horizontal antenna it barely moves
the useful angles; for a vertical or a 4 Square it matters a lot. If you do not know, leave **Average (pastoral,
clay)**.

## What to check

- The site dot is on the right place (locked if you keep moving it by accident).
- The azimuth points where you want to work.
- The distance reaches far enough — past the first ridges, at least to the horizon you care about.

## Limits of this step

Elevation data is about 30 m per point; trees and buildings are not in it. Towers less than about 30 m apart are
indistinguishable.
