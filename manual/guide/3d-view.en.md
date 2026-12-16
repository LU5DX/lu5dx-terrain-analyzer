# The 3D view

The Terrain tab shows one azimuth at a time. The 3D tab shows the antenna in all directions at once.

## What you see

**Terrain in 3D** draws the ground around the site as a bowl, and the antenna on top. The **3D lobe** wraps the
elevation pattern around the antenna for every bearing, so you see where the signal actually goes.

Press **3D lobe** to turn the lobe on. Drag to rotate the view, the wheel to zoom.

## The unrolled lobe

The chart on the side is the **View of the unrolled lobe**: the gain at every bearing and every elevation angle, laid
out flat. Each row is the antenna aimed at that bearing — the peak gain over the real ground, and the angle where it
happens.

<figure markdown="span">
  ![The 3D lobe over the coastal example](../assets/screenshots/en/v3-coastal.png)
  <figcaption>The 3D lobe, coastal example. v0.91.</figcaption>
</figure>

## What to look at

- Where the lobe points. Over a slope that drops to the sea, the low-angle lobe towards the sea lights up — that is the
  direction worth the good antenna.
- The bearing where the lobe is highest is not always where you expect. Compare it with the directions you actually
  work.

## Limits of this step

The 3D lobe is the elevation pattern of each bearing dressed in a typical azimuth shape; it is not exact off the main
beam. Above 65° the 4 Square result is approximate.
