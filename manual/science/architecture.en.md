# Architecture and API

The tool is one HTML page with three ES modules, an engine and a worker. No build, no server, no framework. Everything runs in the browser.

## The files

| File | What it is |
|---|---|
| `index.html` | The interface markup and styles. It loads `vendor/leaflet`, `engine.js`, `vendor/purify/purify.min.js`, then `app.js` as an ES module. |
| `app.js` | The interface, the state and the worker pools. Imports `GEO` from `geo.js` and the texts from `i18n.js`. |
| `geo.js` | The `GEO` helpers — geodesy, Maidenhead, sea and figure-of-merit. |
| `i18n.js` | The language tables (`T.es` / `T.en`) and the shared constants. |
| `engine.js` | `TA_ENGINE`: the terrain engines, the antenna models and the geometry. No dependencies; runs in Node too. |
| `pe-worker.js` | The web worker that runs `pePattern` off the main thread. |
| `vendor/leaflet/` | Leaflet 1.9.4, served from the same site. |
| `vendor/purify/` | DOMPurify, used to clean report HTML before it enters the page. |

`index.html` loads `engine.js` with `?v=0.90e`. That query string is the cache-buster: when `engine.js` changes, the `?v=` goes up so no browser keeps running an old engine. The workers read the version from that same `<script src>`, so they cannot fall out of step with the engine. The page says `v0.91` while the engine stays at `0.90e` — v0.91 was interface only, the engine untouched.

## TA_ENGINE

The exported surface of `engine.js`:

- `elevationPattern({ xs, zs, h, fMHz, pol, grounds, angles, pattern, ... })` — the ray method. Returns `{ angles, field, phasor }`.
- `pePattern({ xs, zs, h, fMHz, pol, angles, pattern, sea, farFrom, ground, groundFar, ... })` — the full-wave method. Same return shape, plus `info` with the window and step counts.
- `simplify(xs, zs, tol)` — Douglas–Peucker.
- `fresnel`, `transitionF`, `utdD` — the reflection and diffraction pieces.
- `ANTENNAS`, `GROUND`, `PATTERNS`, `JOIN`, `HIGH` — the tables and constants.
- `joinWeight`, `joinField`, `highKeep`, `steepSmall` — the join and the high-angle ground rules.

`field[i]` is the magnitude relative to free space (`1` = free space, `2` = perfect in-phase reflection); `phasor[i]` is the same field with its phase, referred to the ground under the antenna, so antennas on one mast can be added.

## Workers and pools

The heavy work — the full wave, the lobe, the sweep — runs in a pool of web workers, capped at `min(8, cores − 1)` for the lobe and sweep, `min(6, cores − 1)` for the Terrain tab. Results are cached by profile, antenna, height and frequency. The Destinations sweep exploits a fact about the far field: it is band-limited in antenna height, so it is computed at Chebyshev nodes and the phasors interpolated (error at most `0.023 dB`). That is what makes a sweep of 96 heights affordable.

## State and projects

The whole project is one object `S`. It is kept in the browser — IndexedDB for saved reports and lobes, `localStorage` for preferences and the file handles. In Chrome and Edge a project can be tied to a file on disk, written on every change through the File System Access API; in Firefox and Safari it lives in the browser and is exported by hand.

## Adding an antenna

To add a type: a row in `ANTENNAS` with `pol`, `gain` and `pattern` (and `zenith` if it should get the high-angle floor), plus the UI texts in the language tables and an entry in the type selector. The gain and pattern have to come from a real model — NEC, or the Designer — not a guess; the validation suite is what keeps those honest.

## Adding a band

The band list, the frequency, the `.PRN` parsing and the sweep ranges all have to agree. Bands are keyed by their metre name; `GEO.parsePRN` reads rows `0` to `90`, so a new band is mostly a matter of its frequency and its place in the sweep.

## Versioning

Each version bumps the number in `index.html` (header, footer, both languages) and, if the engine changed, the `?v=` on `engine.js`. The workers take the same version from that `<script src>`, so there is one place to bump. Interface-only versions keep the engine's `?v=` — that is the v0.90 / v0.91 split.