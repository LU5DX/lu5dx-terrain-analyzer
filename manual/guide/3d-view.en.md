# The 3D view

The Terrain tab shows one azimuth at a time. The 3D tab shows the antenna in all directions at once.

## What you see

**Terrain in 3D** draws the ground around the site as a bowl, with the antenna on top. Drag to rotate, the wheel to
zoom.

<figure markdown="span">
  ![The terrain in 3D over the coastal example](../assets/screenshots/en/v3-coastal.png)
  <figcaption>Terrain in 3D: the ground around the site. v0.91.</figcaption>
</figure>

Press **3D lobe** to wrap the elevation pattern around the antenna for every bearing, so you see where the signal
actually goes.

<figure markdown="span">
  ![The 3D lobe over the coastal example](../assets/screenshots/en/v3-lobe-coastal.png)
  <figcaption>The 3D lobe, with the unrolled chart and the table on the right. v0.91.</figcaption>
</figure>

## The unrolled lobe

The chart on the side is the **View of the unrolled lobe**: the gain at every bearing and every elevation angle, laid
out flat. Each row is the antenna aimed at that bearing — the peak gain over the real ground, and the angle where it
happens.

## What to look at

- Where the lobe points. Over a slope that drops to the sea, the low-angle lobe towards the sea lights up — that is the
  direction worth the good antenna.
- The bearing where the lobe is highest is not always where you expect. Compare it with the directions you actually
  work.

## Limits of this step

The 3D lobe is the elevation pattern of each bearing dressed in a typical azimuth shape; it is not exact off the main
beam. Above 65° the 4 Square result is approximate.
