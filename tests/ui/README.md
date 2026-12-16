# UI tests

Browser tests for the page, run headless with Playwright. They need no network: the page is
served from the repository root by a local web server, the elevation tiles are replaced by one
synthetic tile (sea to the west, a slope rising to the east and a hill) and Leaflet comes from a
local copy. Every run sees the same terrain, so the numbers in the checks do not move.

The engine has its own tests, in `tests/engine.test.js` (`node tests/engine.test.js`).

## Setup (once)

    pip install playwright pillow
    python -m playwright install chromium
    cd tests/ui
    npm install

## Running

From `tests/ui`:

    python test_prn_format.py
    python test_3d_lobe.py
    python test_lobe_compare.py
    python test_destinations.py
    python test_below_35.py
    python test_high_angles.py
    python test_fom.py
    python test_floor.py
    python test_view90.py
    python test_lobe90.py
    python test_lobe_terrain.py
    python test_lobe_sides.py
    python test_spread.py
    python test_lobe_tasks.py
    python test_lobe_resume.py
    python test_steep.py
    python test_3d_labels.py
    python test_3d_project.py
    python test_new_project.py
    python test_band_sets.py
    python test_station.py
    python test_maps_lock.py
    python test_dest_station.py
    python test_terrain_help.py
    python test_project_file.py
    python test_windows.py
    python test_pattern_fold.py

Each prints one line per check and ends with `all passed` (exit code 0) or the number of checks
that failed (exit code 1). The last check of every test is that the browser console had no errors.

| Test | What it covers | Time |
|---|---|---|
| `test_prn_format.py` | Parser and figure of merit with a 90-row statistics file (invented numbers) | seconds |
| `test_fom.py` | The two figures of merit (the full-range one ranks, the one of HFTA shows where it differs) in Terrain, Destinations and the guided report; a project and an exported report page of v0.89 (`fixtures_v089/`) still open, the report labelled as 1 to 35 degrees | about 60 s |
| `test_floor.py` | The floor towards the zenith in the patterns of the Yagis (rays above 35.5 degrees), the note about what a "Yagi" is, and the line under the table of antennas and under the sweep when a horizontal antenna is under half a wavelength. |
| `test_view90.py` | Charts up to 90 degrees: the view of the Terrain tab (35 by default, 90 with the selector or on its own with statistics above 35 degrees), the mark where the two methods meet and the line that names them, peaks over the whole range, and the charts of the guided report. |
| `test_lobe90.py` | 3D lobe up to 90 degrees: 90 elevations on every bearing, flat ground gives the flat-ground pattern, peaks over the whole range, the unrolled lobe to 35 degrees by default and to 90 with the selector or with statistics above 35 degrees. |
| `test_lobe_terrain.py` | The 3D lobe and the Terrain tab are the same calculation: on the bearing the antenna points at, the 90 values of the lobe are those of the Terrain curve at whole degrees, 1.25 degree average included. |
| `test_lobe_sides.py` | The 3D lobe off the bearing of the antenna, over flat ground, against the cuts of whole antennas in NEC-2 (`validation/nec/az_cuts_nec.json`): front, side and back of a 2, a 4, a 5 and a 6-element Yagi, a stack of two and a dipole; one value straight up; no shape in azimuth when the antenna is turned to each bearing. |
| `test_spread.py` | The band of the Terrain chart (variation between neighbouring angles): it is the lowest and the highest of the five samples behind each point and holds the curve; one band per curve with one or two antennas in view, with more only that of the curve nearest to the pointer; the box switches it off and the curves do not change. |
| `test_lobe_tasks.py` | The 3D lobe does its heavy work in the workers: no frame of the page over 100 ms while a whole lobe is calculated; the notice names the stage (first pass, refining) and its percentage moves from 0 to 100 in each; "refining" only once the lobe of every 10 degrees is drawn and kept. |
| `test_lobe_resume.py` | A lobe left half way: the first pass is kept while it is refined; another height takes the old lobe away from the 3D view, the table and the chart; back to the first height its lobe is there at once and the refining goes on to 72 bearings with no first pass again; a lobe that cannot be kept, or a store that cannot be read, leaves a line under the 3D view. |
| `test_steep.py` | The warning for ground that falls 8 degrees or more close to the foot (over three antenna heights plus one wavelength, antenna by antenna): Terrain tab, height sweep, guided report and 3D lobe; none on flat, gentle or rising ground. |
| `test_3d_labels.py` | Labels of the 3D view: with more than 8 destinations only the nearest to the azimuth chosen keeps its label and the others show under the pointer; labels of masts that overlap. |
| `test_3d_project.py` | The 3D tab follows the site while it is in view: another project chosen, or a place typed in the search box of the header, brings the terrain and the lobe of that site without leaving the tab; a change of azimuth still only turns the lobe. | about 40 s |
| `test_new_project.py` | "New" starts an empty project (only the name and the place given in its box are kept): no antennas, destinations, towers, rays or inventory of the project that was open, on screen and in the exported file; the project that was open is left as it was; deleting the last project leaves an empty one. | about 20 s |
| `test_band_sets.py` | One set of antennas per band: the band buttons of the Terrain tab and of the 3D tab bring back the antennas, places, heights, shown or not, stack and phase of each band; a band never opened starts from the inventory on that band, or keeps the antennas in view; the sets are in the exported file and survive a reload; a project of v0.89 opens as it was. | about 60 s |
| `test_station.py` | The Station tab (first tab) and its table of antennas; a vertical or a 4 Square put on the map is added to it; "Bring from the Station" and "Take to the Station" in the Terrain tab, the line that says whether the band is the same as the Station and the mark on the band button; a band never opened starts from the Station; the guided report shows a summary and sends to the Station; Destinations starts a band from the Station; 60 antennas are kept. | about 40 s |
| `test_maps_lock.py` | A map whose view is set while its tab is hidden (another project chosen, or a place searched, from the 3D tab) shows the site when its tab opens, not the whole world; the lock of the site point: no click on the map, drag in the Station map, typed coordinate or search moves it, the rest still changes, and it is saved with the project. | about 40 s |
| `test_dest_station.py` | Destinations and the Station: the antennas of the Station first in the list of each band; one of them as the starting point (its type and place, the column and the mark of what is installed, the gain against it); a free exploration with any other antenna; "Take to the Station" asks whether an antenna already there is changed, and which, or a new one added, shows the whole change, guesses nothing without a starting point, and can be cancelled; the best place moves the antenna to the tower recommended. | about 50 s |
| `test_terrain_help.py` | Terrain tab: the line that names the destination whose statistics are in view and the azimuth towards it; a file loaded there points the path at its destination; the line says when the path has moved away and points back; "view" from Destinations uses the azimuth of its row; the long explanations of the ground, the curvature and the stacks open in a box from a question mark; the ground is chosen in the side panel. | about 30 s |
| `test_project_file.py` | A project and its file. With stand-ins for the file dialogs of the system (`open_app(..., files=True)`, files kept in the private storage of the test browser): the "New" box (name and place required, the file dialog cancelled creates nothing, the suggested file name), every change written to the file, the state line, a file that needs reconnecting, a file changed from somewhere else, "Open file" of a project that is already here (asked; never doubled or replaced in silence), "go on without a file", "Save as", and deleting. Without them (a browser that cannot write to a file): "Export" as a download, the line that says whether there are changes not exported, and "Import" without duplicates. | about 1 min |
| `test_windows.py` | A card in a window of its own (the elevation pattern; the chart and the table of the 3D lobe): the card leaves the page and is in the new window, which follows what is done in either one (a height typed there, a band chosen in the 3D tab, the language, a new project), the "?" boxes open there, the chart is redrawn at the size of the window, a click on a row of the table aims the antenna; "back", closing the window by hand, printing and reloading the page all put the card in its place again; the size of the window is kept. | about 1 min |
| `test_pattern_fold.py` | The elevation pattern card with several antennas: the compass at the top beside the bands, one line per antenna under a single row of headings (a row says its own only where it differs), the antennas and the comparison table fold and the page remembers it, the folded antennas are one line that says what there is, the tiles give way to the table with more than one antenna, and the notes of the table are in its "?". | under 1 min |
| `test_high_angles.py` | The pattern worked out up to 90 degrees: the first 140 points are the curve of before, flat ground gives the flat-ground curve all the way, the passage from 35.5 to 40 degrees adds no step | about 60 s |
| `test_below_35.py` | Patterns, figures of merit, the height sweep and the 3D lobe table from 1 to 35 degrees against the numbers of v0.89 (`baseline_v089.json`), on four grounds laid from profiles of `validation/` | about 90 s |
| `test_destinations.py` | Destination codes and azimuths, choosing destinations from a folder, the 80 m "added" share | about 15 s |
| `test_3d_lobe.py` | 3D tab: camera controls, lobe, table by bearing, charts, cross hair, layouts | about 1 min |
| `test_lobe_compare.py` | Lobe store, comparison between antennas, all unrolled lobes at once | about 1.5 min |

## Writing a test

`harness.py` has what the tests share:

- `open_app(pw, width, height, scheme, expose)` opens the tool and returns the browser, the page,
  the list of console errors and the web server. `expose=('V3', 'GEO')` publishes those top-level
  constants of the page script on `window`, so the test can read them with `page.evaluate`; only
  the copy served to the test is changed.
- `set_site`, `set_antenna`, `add_antennas`, `tab`: the usual first steps.
- `wait_text`, `wait_empty`: wait for a status line instead of sleeping a fixed time.
- `Checks`: named checks, one line each, and the exit code.

The interface is tested in Spanish, its default language, so the texts looked for are in Spanish.

Statistics files from other sources are not kept in the repository. A test that needs one builds
it with invented numbers, as `test_prn_format.py` does.

A test can bring its own ground: `open_app(terrain=column_tile(profile_shape('junco'), *SITE))` lays a profile of `validation/` east of the site, so the page works over a known shape instead of the synthetic tile. `watch=('pat',)` lets a test read the pattern the page has worked out.
