# LU5DX Terrain Analyzer · hand-off

Estado al 7 de diciembre de 2026, versión **v0.57**. Este documento es para retomar el proyecto desde otro chat sin el historial. Lo primero que hay que hacer en un chat nuevo es leerlo completo, y después `validation/README.md`.

El chat nuevo tiene un objetivo concreto: **la documentación para usuarios y para desarrolladores, en MkDocs**, igual que se hizo con el LU5DX Four Square Array Designer.

---

## 1. Qué es

Herramienta web de una sola página para analizar el efecto del terreno real sobre antenas de HF. Hermana del LU5DX Four Square Array Designer (misma paleta y tipografía). Español e inglés, GPL v3, sin servidor: todo corre en el navegador.

- Repo: `github.com/LU5DX/lu5dx-terrain-analyzer` (público, GitHub Pages desde `main`)
- Sitio: https://lu5dx.github.io/lu5dx-terrain-analyzer/
- Carpeta local: `C:\Users\lu5dx\Documents\Codigo\lu5dx-terrain-analyzer\`
- Autor: Martin, LU5DX. Revisor habitual: Eze, LU1FP.

## 2. Forma de trabajo (respetarla)

- Martin quiere los **comandos de a uno, paso a paso**.
- Claude edita y prueba; **no hace commits de git**. Deja los archivos en la carpeta local y le da a Martin **un solo** comando de PowerShell: `git add -A; git commit -m "…"; git push`.
- Martin prueba en `http://localhost:8000` o en GitHub Pages y manda capturas, PDF o casos exportados en JSON.
- Idioma de la conversación: castellano rioplatense. Código, comentarios y mensajes de commit: inglés.
- Cada versión sube el número en `index.html` (cabecera, pie en los dos idiomas, `engine.js?v=`) y en `pe-worker.js` (URL del worker). El `?v=` evita que el navegador use un `engine.js` viejo; olvidarlo ya causó un error.

## 3. Archivos

| Archivo | Qué tiene |
|---|---|
| `index.html` | Toda la interfaz (~2200 líneas). Primer script: `GEO` (geodesia, Maidenhead, mar, figura de mérito). Segundo: la interfaz. |
| `engine.js` | `TA_ENGINE`: `elevationPattern` (rayos), `pePattern` (onda completa), `ANTENNAS`, `simplify`, `checkInput`. Sin dependencias; corre en Node. |
| `pe-worker.js` | Web Worker que ejecuta `pePattern`. |
| `tests/engine.test.js` | 15 grupos de pruebas del motor. `node tests/engine.test.js` → "all passed". |
| `validation/` | Comparaciones contra openhfta y contra método de momentos; perfiles `.PRO`; casos reales en JSON; `README.md` con los resultados. |
| `README.md` | Presentación del proyecto en español e inglés, al día con la v0.50. |

No hay build: se sirve tal cual. Leaflet se carga de unpkg; la elevación, de AWS Terrain Tiles (Terrarium, zoom 12, ~30 m).

## 4. Qué hace hoy

**Pestaña Terreno**
- Mapa (OSM / satélite), punto del sitio por clic, coordenadas o locator Maidenhead.
- Vista 360° del terreno con escala fija, paleta y radio elegibles (0,25 a 50 km); se guardan en el navegador, no en el proyecto.
- Perfil por azimut con terreno detrás de la antena, distancia al mar, fuentes de elevación. Casillas "Perfil desde:" para superponer el perfil desde cada torre, con tabla (suelo, pendiente a 500 m y 2 km, horizonte, mar).
- Diagrama de elevación: hasta 6 antenas en la misma banda, cada una con tipo, torre, altura, mostrar/ocultar, stack y fase. Stack con suma de fasores, potencia repartida en partes iguales, sin acoplamiento mutuo. Compás de azimut al lado. Carga de archivos `.PRN` de N6BV (estadística de ángulos de llegada) y tabla comparativa con figura de mérito.
- Método elegible: onda completa, rayos, o los dos superpuestos.

**Pestaña Destinos**
- Varios `.PRN` (uno por destino), varias bandas, barrido de alturas. Por banda: antena y torre (punto del sitio, una torre, o "determinar la mejor torre").
- Peso 0 a 10 por destino. Altura recomendada, lomas de la curva, ranking de torres y matriz destino × torre.
- Reporte completo (primera versión) y exportación a PDF.

**Pestaña Planificación**
- Polígono del lote, antenas y torres con nombre. Las torres aparecen como opción en las otras dos pestañas.

**General**
- Proyectos guardados en el navegador, exportar/importar JSON, enlace para compartir. Pop-out a pantalla completa en gráficos y tablas. Tema claro para imprimir.

## 5. Motores de cálculo

**Rayos** (`elevationPattern`): óptica geométrica + difracción UTD sobre el perfil simplificado (Douglas–Peucker). Las dos polarizaciones, suelo real. Da saltos no físicos al variar la altura y errores de 2 a 4 dB en terreno quebrado. Se usa para las verticales y como comparación.

**Onda completa** (`pePattern`): ecuación parabólica de ángulo ancho, split-step con transformada seno. Es el método **por defecto para antenas horizontales**.
- Malla: `dz = λ/8`, `dx = λ/2`, escalera para el terreno, 25 % superior absorbente.
- Hasta la v0.61: suelo conductor perfecto para polarización horizontal. Desde la v0.62: suelo real también (ver al final). Solo el terreno hacia adelante, plano después del último punto.
- Lectura del campo lejano "por etapas": cada ángulo se lee en el último paso en que su parte del campo sigue dentro de la ventana.
- Sobre suelo plano da los mismos fasores que el motor de rayos (prueba 14).

**Onda completa, polarización vertical** (v0.49): `pePattern` con `pol: 'v'`. Suelo real con condición de impedancia (tierra hasta la costa, mar después), transformada mixta discreta de Dockery y Kuttler, término de onda de superficie en la fuente. Es el método por defecto también para verticales y 4 Square. Contra `mom_v.py`: 0,2 a 0,8 dB rms en pendientes, loma, costa a 100 y 300 m y dos perfiles reales; 1,7 dB en un barranco a una longitud de onda. El método de rayos falla hasta 8 dB con mar cerca. Detalle en `validation/README.md`.

**Árbitros**: método de momentos 2D en Python: `validation/fullwave/mom.py` (horizontal, conductor perfecto) y `mom_v.py` (vertical, suelo real).

Errores rms contra el método de momentos:

| Caso | Banda | Rayos | Onda completa |
|---|---|---|---|
| La Escondida, az 40°, 14 km | 160 / 80 / 40 / 30 m | 0,3 / 0,7 / 1,7 / 1,4–2,2 dB (saltos en 40 y 30) | 0,18 / 0,43 / 0,71 / 1,04 dB, sin saltos |
| El Junco, az 24° | 20 m (20/30/40 m de altura) | 4,0 / 2,6 / 4,2 dB | 1,28 / 0,67 / 0,67 dB |
| El Junco, az 24° | 15 m | 3,7 / 4,2 / 4,7 dB | 0,86 / 1,17 / 1,34 dB |

**Aceleración de Destinos**: el campo lejano es de banda limitada en la altura de la antena, así que se calcula en nodos de Chebyshev y se interpolan los fasores (error ≤ 0,023 dB). Los cálculos van a un pool de workers. Medido por Martin: 82 s para 5 bandas × 7 destinos × 96 alturas; 467 s con 5 torres.

**Diagrama de elevación** (v0.42): también corre en workers y guarda cada resultado por perfil, antena, altura y frecuencia. Antes congelaba la página ~11 s en cada cambio de pestaña. Con `file://` no hay workers y el primer cálculo sí congela.

## 6. Decisiones tomadas

| Decisión | Motivo |
|---|---|
| Una sola página, sin servidor ni build | Igual que el Designer; se publica en GitHub Pages. |
| GPL v3 | Decisión de Martin. |
| Onda completa por defecto para horizontales; rayos elegible | Validado contra momentos; Martin pidió poder comparar. |
| Verticales y 4 Square con onda completa y suelo real (v0.49) | Los rayos daban 15 dB de diferencia entre azimuts vecinos en el sitio de Martin. |
| Destinos: antena por banda, sin selector general; toda antena de Planificación es un lugar elegible | Pedido de Martin (v0.44, v0.47). |
| 4 Square con radiales elevados como tipo de antena, 5,5 dB sobre una vertical (provisorio, alinear con el Designer) | Pedido de Martin (v0.46). |
| Ganancias de Yagi alineadas con HFTA | Dipolo 2,15; 2 el 5,5; 3 el 7,0; 4 el 8,5; 5 el 9,5; 6 el 11,0; 8 el 12,0 dBi. |
| Figura de mérito de N6BV sobre 1° a 35°, promedio de potencia en 1,25° | Compatibilidad con HFTA. |
| Altura recomendada = cima de la primera loma que queda a 0,5 dB del máximo | La versión anterior quedaba debajo de su propia loma. |
| Pesos por destino | La mejor altura favorecía destinos poco poblados; depende de cada estación. |
| Preferencias de la vista 360° en el navegador, no en el proyecto | Son gustos de visualización. |
| Comparación de torres dentro de la pestaña Terreno | Se evalúa después si merece pestaña propia. |
| Leyenda fija: una sola altura es un compromiso; nada supera antenas a distintas alturas | Pedido de Martin. |

## 7. Limitaciones y riesgos (deben figurar en la documentación)

> Las secciones 7 y 8 reflejan el estado a la v0.55. El estado vigente de límites y pendientes está en la sección final, "Pendientes y límites al v0.77". Varios puntos de abajo ya se resolvieron (suelo real para horizontales, validación en altura, ganancia del 4 Square).

1. **Curvatura terrestre** (v0.50): el perfil que reciben los dos motores baja d²/2R con R = 4/3 del radio real; casilla en el diagrama de elevación, activa por defecto, se guarda con el proyecto. Más allá del último punto del perfil el suelo sigue plano, así que por debajo de ~1° los valores siguen siendo poco confiables. El efecto dentro de 50 km es chico: décimas de dB por debajo de 2°, nada por encima.
2. **Onda completa**: horizontales con suelo perfecto; verticales con suelo real. Solo terreno hacia adelante. Horizontales no validadas por encima de 15 m; verticales no validadas por encima de 20 m, ni con mar seguido de tierra, ni el factor de arreglo del 4 Square.
3. Error de escalera en pendientes a ángulos altos: 0,3 a 0,6 dB.
4. **Stacks sin acoplamiento mutuo.** Aviso cuando dos antenas están a menos de λ/2.
5. Datos de elevación de ~30 m: torres a menos de ~30 m entre sí son indistinguibles.
6. La ganancia de 8 elementos y su ancho de haz (62°) son estimaciones.
7. El umbral de 0,5 dB de la altura recomendada es un corte brusco; se mitiga listando las lomas.
8. Auditoría externa, puntos abiertos: reflexión no unificada en el modo de emulación de HFTA (H2); sospecha sobre la cuña de Luebbers (H3).
9. Dependencia de servicios externos: AWS Terrain Tiles y unpkg.
10. Reporte guiado: los "agujeros" solo se calculan para antenas horizontales (comparan contra la mejor altura en la misma torre); para verticales no hay referencia.
11. La recomendación de 69 m en 15 m para la torre "40-10" de El Junco no se verificó contra la curva.

## 8. Hoja de ruta acordada

Hecho: corrección de los errores seguros de la auditoría (v0.39), presentación de mejor torre (v0.40), leyenda, lomas y perfiles por torre (v0.41), performance de la interfaz (v0.42), casillas por torre (v0.43), antena por banda con verticales en Destinos (v0.44).

Pendiente, en este orden:

3. ~~Curvatura terrestre~~ hecho en v0.50.
4. ~~Actualizar `README.md`~~ hecho con la v0.50.
5. **Reporte guiado** (v0.51, primera versión): pestaña nueva que reemplaza al botón "Report". Inventario de antenas por torre (`S.inv`, guardado con el proyecto, no va en el enlace para compartir), stacks, destinos; genera el reporte en pantalla, PDF, un JSON de datos y un prompt para una IA. El diseño acordado está en `GUIDED-REPORT.md`. Probado por Martin con La Escondida (40 y 20 m, 7 destinos, 18 páginas de PDF) y con una IA externa. v0.52: reporte a todo el ancho, un perfil por lugar, aviso si el método es rayos. v0.53: altura única de compromiso por antena y figura de mérito a cada altura en el JSON, porque la IA había supuesto un dato que faltaba. v0.54 y v0.57: archivo de datos para una IA en texto compacto (.txt, lo importante primero, termina en `END OF DATA`), descargable entero, uno por banda o una sola banda, porque una IA cortó el JSON de 183 kB a los ~55 kB; con el .txt de 51 kB de La Escondida el informe salió completo. Falta: el mapa de la estación en el reporte, el inventario en el enlace para compartir, agujeros para verticales, y probar el prompt nuevo.
6. Más adelante: unificar la reflexión en el modo de emulación de HFTA; suelo real para horizontales en la onda completa; ganancia del 4 Square alineada con el Designer; sacar `GEO` a su propio archivo.

Sin decidir: pestaña propia para comparar torres.

## 9. Encargo para el chat nuevo: documentación en MkDocs

**Referencia obligatoria**: el repo `lu5dx-4square-designer` (`Documents\Codigo\lu5dx-4square-designer`, sitio lu5dx.github.io/lu5dx-4square-designer). Copiar de ahí `mkdocs.yml`, el tema, los plugins, el lightbox de figuras y la forma de publicar. No inventar otra configuración: leer la de ese repo primero.

Lo que ya se decidió para el Designer y vale acá:
- Español e inglés desde el principio.
- Paleta de la herramienta (cabecera y fondo del mismo color).
- Figuras que se abren en grande con un clic.
- Público sin formación técnica (Martin estima un 70 %): guiar paso a paso, sin dejar detalle librado al azar.
- Validar el tono con un índice y capítulos de muestra antes de escribir todo.
- La herramienta dentro del sitio como una sección del menú.

**Decisiones que hay que tomar con Martin antes de escribir:**
1. Dónde vive la herramienta. Hoy `index.html` está en la raíz del repo y Pages publica desde `main`. Con MkDocs cambia la forma de publicar; hay que hacerlo como en el Designer y no romper la URL actual ni las rutas `engine.js?v=` y `pe-worker.js?v=`.
2. Índice de la guía de usuario y de la guía de desarrollador.
3. Si las capturas se hacen a mano o con un script de Playwright (ver abajo).

**Contenido sugerido**

*Usuarios*: primeros pasos; elegir el sitio; leer el perfil y la vista 360°; diagrama de elevación y comparación de antenas; stacks y fases; archivos `.PRN` y figura de mérito (de dónde se bajan y qué significan); Destinos, pesos, altura recomendada y lomas; torres y mejor torre; Planificación; proyectos, compartir, PDF y reporte; qué creerle y qué no (sección 7); glosario y preguntas frecuentes. Casos reales disponibles: La Escondida (LP1H, Córdoba), El Junco (HD8R, San Cristóbal), Loanco (XR4T).

*Desarrolladores*: arquitectura y archivos; estado `S` y formato del proyecto JSON; API de `TA_ENGINE`; teoría de los dos motores; el worker y el pool; la interpolación de Chebyshev; cómo correr pruebas y validación; cómo agregar una antena o una banda; convención de versiones; limitaciones y hoja de ruta.

**Fuentes para la teoría**: `validation/README.md`, los comentarios de `engine.js`, `openhfta/docs/THEORY.md`, el manual de HFTA de N6BV y "All the Right Angles".

**Pruebas sin red**: el entorno de Claude no llega a AWS ni a unpkg. Las pruebas de interfaz usan Playwright con teselas Terrarium sintéticas y Leaflet local; por eso los números de esas capturas no son de terreno real. Las capturas para la documentación conviene sacarlas de la máquina de Martin.

**Riesgos del trabajo de documentación**
- La herramienta sigue cambiando (curvatura, reporte): documentar el reporte al final.
- Capturas que envejecen con cada versión; anotar la versión en cada una.
- Dos idiomas duplican el mantenimiento.
- No presentar como validado lo que no lo está (sección 7).

## v0.56 — saved reports

- Report legend: each swatch is a line in the colour of its trace, dashed for stacks (the `.legend i` rule used to paint every swatch red).
- Every generated report is kept as a record in IndexedDB (`ta-reports`, last 20): the rendered HTML, the "View in Terrain" cases (`views`), the AI text files (all and per band) and the JSON. Listed in card 7 of the Guided report tab (Open / Export as a web page / Delete).
- "Export as a web page": one self-contained `.html` (page CSS inlined, charts are SVG). Its "View in Terrain" buttons become links `#p=<project>&v=<destination code>`; on start-up such a link reuses the matching project (same name, coordinates, number of plan antennas) instead of importing a copy.
- Limits: saved reports live in one browser (not in project export/import); a link from an exported page carries the project as the share link does (no destinations or inventory), so on another machine the case opens without the arrival-angle bars.

## v0.57 — reports to and from files

- "Export as a web page" opens a "Save as" dialog where the browser has `showSaveFilePicker` (Chrome, Edge), so the user picks a private folder; elsewhere it is a plain download.
- The exported page embeds its own record (`<script type="application/json" id="ta-report">`, with the packed project in `pack`). "Load a report from a file…" (card 7) reads it back into the saved list; the HTML is sanitised on the way in (`repClean`: no scripts, handlers, links or images). Pages exported before v0.57 cannot be loaded.
- "View in Terrain" from a loaded report whose project is not in the browser imports the project from `pack` (site and plan only, as a share link).

## Roadmap — 3D view (asked by Martin, not started)

1. Terrain mesh around the site from the same elevation tiles, three.js loaded only when the tab opens: orbit, zoom, vertical exaggeration, azimuth lines to destinations, towers; optional satellite drape.
2. 3D lobe (MMANA/EZNEC look): full wave at 36–72 azimuths × an azimuth pattern per antenna type (to be added; today only elevation patterns exist). The lobe is symbolic (far field, not to map scale).

## v0.59 — Ray Tracer on the terrain profile

- Profile card (Terrain tab): `Ray Tracer` toggle, zoom (first 100 m … 20 km) and `1:1 scale` (same scale on both axes, so drawn angles are true). Zoom and 1:1 also work with the tracer off.
- `GEO.rayTrace(pts, zs, a0, lam)`: geometric ray over the profile (lowered for Earth curvature), mirrored at each hit on the least-squares slope over ±60 m (`out = 2·slope − in`), up to 8 hits; first Fresnel zone of the first reflection (λ/2 extra path, receiver far away) returned as `fz` and drawn as a thick band on the ground. Checked against the textbook case (20 m, −7.7°: flat → 147.9 m, +7.7°; −3° slope from 50 m → 209.9 m, incidence 4.7°, +1.7°).
- The tracer uses one of the antennas of the Terrain tab (its place decides which profile) with a height that can be changed in the tracer without touching the pattern. Mouse aims, click keeps, right click on a kept ray (or × in the list) removes. The dashed companion is the direct ray at the final angle of the bounced one.
- Kept rays: `S.rays = [{ az, a, type, h, tw, band }]`, saved with the project (not in the share link), shown only on their azimuth and only while the tracer is on; recomputed from those parameters on every render.
- Decision: slope is local (±60 m), not averaged over the Fresnel zone: at low grazing angles that zone is hundreds of metres to kilometres long, and a plane fitted through a ridge inside it would hide exactly what the tool is meant to show. The zone is drawn instead.
- Limits: purely geometric (no diffraction, no phase, no gain); a click within 7 px of a kept ray is ignored; no touch gesture for aiming.

## v0.60

- Mouse wheel over the profile zooms (steps of 25 %, antenna fixed at the left; wheel out past the profile length = all). The zoom list keeps the in-between value. The profile never shows more than the "Distance" field of the site (up to 50 km).

## v0.61

- Ray Tracer: a ray aimed at the sky gets its companion too, the ray sent to the ground that ends at the same angle (found by sweeping the launch angle in 0.1 degree steps and bisecting; nearest to the mirror angle when there are several; "none" when no reflection feeds that angle).

## v0.62 — real ground for horizontal antennas in the full-wave method

- `pePattern` with `pol: 'h'` now uses the same impedance-boundary march as verticals (discrete mixed Fourier transform), with `alpha = -j k sqrt(n2 - 1)` (no division by n2). For a horizontal field there is no surface wave: the root of `r^2 + 2ar - 1 = 0` with |r| < 1 is the other one, and `mkG` now picks whichever root decays. Land up to `farFrom`, sea beyond, as for verticals. `pec: true` (or no `pol`) keeps the old perfect conductor.
- The UI needed no new plumbing (every call already passed `pol`); the three flat-ground references that forced a perfect conductor for horizontals now use the real ground, so "terrain effect" compares like with like.
- Referee: `mom_v.py` takes `pol='h'` (same integral equation, other alpha). Cases in `horizontal_dump.js` / `horizontal_compare.py`: 3.65 to 28.4 MHz, heights 15 to 60 m, slopes, hill, bluff with sea, shore, La Escondida az 40, El Junco az 24. Power-weighted error 5..35 degrees: real ground 0.03 to 0.42 dB; perfect conductor (what the tool did) 0.3 to 1.1 dB. Unweighted maxima of 2 to 6 dB sit inside nulls.
- Effect on results: over a perfect conductor the lobes above about 15 degrees were 0.5 to 1.5 dB too strong and the nulls too deep; low antennas on 80/160 m were about 1 to 2 dB too weak at low angles. Figures of merit move by tenths of a dB on 20 m and up, around 1 dB for low antennas on the low bands.
- This also closes "not validated above 15 m" for horizontals (checked up to 60 m). Still open: verticals above 20 m, sea followed by land, the 4 Square array factor, ground constants per zone.
- Cost: about 1.3 to 2 times the time of the perfect-conductor march.

## v0.63 — ground of the site chosen by the user

- Pattern card: "Ground at the site" with seven kinds since v0.64 (urban 5/1, sandy dry 10/2, rocky 13/2, average 13/5, wet-low-wooded 12/7.5, farmland low hills 15/10, very rich farmland 20/30; eps / sigma in mS/m) and Custom. One ground for all the land of the profile; the sea is still found from the profile.
- `S.gnd = { k, eps, sigma }`, saved with the project and carried in the share link (`o.s[9]`). `applyGround()` writes it into `TA_ENGINE.GROUND.land`, which every main-thread call reads (full wave, rays, flat references); the workers get it in each job (`peProfile` returns `ground`). `curvKey()` now includes the ground, so memo and Destinations caches follow it.
- The report header and the AI text state the ground.
- Why no map: no geocoded HF dataset of permittivity and conductivity was found. ITU-R P.832 and FCC M3 are medium-wave effective conductivity only; ITU-R P.527 models the constants from soil type and moisture but is not a map.
- Sensitivity on flat ground against average: horizontals tenths of a dB at useful angles; verticals about -4 to -5 dB (poorest) and +4 to +5 dB (rich farmland) at 5 degrees.
- Not done: ground per stretch of the profile, fresh water (lakes are not detected), frequency dependence of the constants.

## v0.65

- 4 Square gain aligned with the Designer: 5.4 dB over one vertical at 20 degrees of elevation with ideal currents (Martin's screenshot: 5.4 ideal, 5.3 with the chosen phaser). In `engine.js` that is 5.55 dB at the horizon, because the array factor drops 0.15 dB from 0 to 20 degrees. No longer provisional. The array factor in elevation is still not checked against a full-wave reference.

## v0.66 — sea followed by land; the last gaps of the vertical validation

- `pePattern` takes `o.sea = [[from, to], ...]` (distances; `to` may be Infinity); `o.farFrom` remains as the short form. `peProfile` now marks every run of two or more points at or under 1.5 m as sea, keeps the land after it, and cuts the profile only when it ends in the sea. Before, everything beyond the first shore was flat sea for ever.
- Why it matters: with land after the sea (a bay, an island, the far shore) the old model overstated verticals at low angles by 2 to 10 dB (flat: land 100 m, sea to 400 m, land, 7.1 MHz: +1.7 dB shown at 5 degrees, -2.3 dB true). Against `mom_v.py` (`sea_land_dump.js` / `sea_land_compare.py`, 8 cases): weighted error 0.03 to 0.30 dB with the sea on its stretch (1.26 dB on a 40 m bluff 150 m away on 80 m, the known hard case), against 0.6 to 1.7 dB before. Horizontals barely change.
- Verticals with the base at 10 m (radiating centre 12 to 26 m, 160 to 20 m): rms 0.26 to 0.79 dB against the reference over a hill, a slope, shores and La Escondida (cases added to `vertical_dump.js`). Closes "not validated above 20 m".
- 4 Square as one source at its centre with the array factor as pattern, against the reference with each element on its own spot (`foursquare_dump.js` / `foursquare_compare.py`, 9 cases, 160/80/40 m): 0.06 dB on flat ground, 0.2 to 0.6 dB over a hill, a slope and La Escondida, 0.4 to 0.8 dB with a shore 100 m away, 1.2 dB (4.3 dB in a null) on a 60 m bluff 100 m away with sea. About the same as a single vertical on those profiles, so the one-source model stays. If more is ever needed near a shore or a cliff: three full-wave runs, one per element position, added with their phases.
- `mom_v.py`: `sea=[(from, to)]`, `src_x`, `cplx=True` (complex far field referred to the point above x = 0, so sources can be added).
- Still open: the ray method still stops at the first shore; land at or under 1.5 m (polders, salt flats) reads as sea; lakes above sea level are not detected; terrain behind the antenna is not in the full-wave method.

## v0.67

- "Export calculation case": the `engine` section now holds what antenna 1 really used. Full wave: forward profile of its place, `seaStretches`, land and sea constants, curvature flag. Rays: the simplified profile, as before.
- Checked on a real bay (Ushuaia, az 51, vertical on 40 m, sea from 359 to 1617 m, far shore rising to 147 m): weighted error against `mom_v.py` 0.9 dB with the sea on its stretch, 1.8 dB with the old endless sea (6 dB too much at 2 degrees, a false null at 5). Above 20 degrees the error is 1.6 to 1.7 dB: the antenna stands on a 20 to 35 degree hillside, steeper than anything in the validation set, and the hill behind it is not modelled.

## v0.68 — warning for ground that rises behind the antenna

- The full-wave method uses forward terrain only. `backRise(P0h, PB, hc)` gives the horizon looking back from the antenna within 2 km; a warning shows under the pattern (`#backWarn`, from `backCheck()` at the end of `render()`) and at the top of the guided report when it is 5 degrees or more for a dipole or a single vertical, 15 or more for a Yagi or a 4 Square (`BACK_LIM`). Needs "Behind" other than none; rays are not warned (they use the back terrain).
- Size of the effect, measured with `mom_v.py` on the Ushuaia case (hill behind rising 180 m in 300 m, horizon back at 40 degrees): vertical on 40 m +0.9 to +1.9 dB (max 2.3); an isotropic horizontal source at 15 m on 20 m within about 1 dB up to 15 degrees, then -1.4 to -5.5 dB from 20 to 30 degrees (9.6 dB in a null). Modelling it (a two-way method) is not started.

## v0.69 — 3D view, stage 1

- New tab "3D": the terrain around the site as a lit surface that can be turned. Plain WebGL in `index.html` (no library, nothing extra to download): object `V3`, functions `v3Load` (181 x 181 heights on a square of side 2R from the same elevation tiles), `v3Build` (mesh, colours by height, sea in blue, strips draped on the ground for north, the path azimuth and each destination, masts for the site and the Planning places), `v3Draw` (own perspective and look-at matrices, HTML labels projected over the canvas), `v3Show`.
- Controls: radius 1 to 20 km, vertical exaggeration x1 to x5, destinations on/off, drag to orbit, wheel to zoom, Shift or right drag to pan, pinch on touch, double click or the button to go home (from behind the site, looking along the azimuth).
- Decision: no three.js. A terrain mesh plus strips is about 100 lines of WebGL, keeps the tool a single page with no new dependency, and the later lobe is just another mesh.
- Not done (stage 2 and beyond): the 3D lobe (needs an azimuth pattern per antenna type and 36 to 72 full-wave runs), satellite drape, click on the surface to set the azimuth, the 3D view inside the report. Masts are drawn at least 3.5 % of the radius tall.

## v0.70

- 3D view: lines and masts are in their own buffers (`v3Over`), rebuilt when the zoom changes by a tenth, with widths proportional to the camera distance: they keep about the same size on screen at any zoom (they grew into wide bands when zooming in). Masts have their real height times the exaggeration, and a minimum of 2 % of the camera distance.

## v0.71 — 3D lobe (stage 2 of the 3D view)

- 3D tab, "3D lobe": pattern of one antenna of the Terrain tab, or of the stack, over the real terrain of every bearing. `lobeRun()` fetches a profile per bearing from the antenna's place (length = the path distance) and runs the full wave through the worker pool (`peBatch`), every 10 degrees first (drawn as soon as it is there), then the bearings in between (72 in all). Elevation 1 to 35 degrees from the full wave; above, the flat-ground pattern shifted to meet it at 35 and fading to the plain flat-ground value by 50 (`LOBE_B`), drawn paler. Kept in memory while antenna, place, band, distance, curvature and ground do not change.
- Azimuth: `azGain(type, off)` gives a typical shape per kind (`AZP`: half-power beamwidth and front-to-back; cos squared for the dipole; the 4 Square with the Designer's 100 degrees and 22.8 dB; verticals omnidirectional). Two readings: "aimed at the path azimuth" (elevation pattern of each bearing plus the azimuth shape) and "turning the antenna" (each bearing with the antenna aimed there, no azimuth shape).
- Drawing (`lobeBuild`, and the blended pass in `v3Draw`): radius in dB (30 dB from the maximum to the centre), rainbow by gain, 60 % opaque, white grid every 10 degrees of azimuth and 5 of elevation; far side drawn before the near side; depth-tested against the terrain, so ground in front hides it. Size selector x0.5 to x3 (its own zoom). A label marks the maximum (dBi, elevation, bearing).
- Approximations to keep in mind: the 3D pattern is taken as (elevation pattern over that bearing's terrain) x (azimuth shape), which is not exact off the main beam; no terrain behind; far field drawn at the antenna, not to map scale.

## v0.72

- Terrain tab, "Load .PRN": several files can be chosen at once. They go to the Destinations tab (replacing its list, as its own loader does) and the Terrain tab keeps the one whose azimuth is nearest the path. One file behaves as before.

## v0.73

- 3D view: the small azimuth wheel of the elevation pattern is also in a corner of the 3D view (`mini3`, same code: `drawMiniOn`, `azSet`). Changing the azimuth turns the lobe at once (the per-bearing runs are kept; only `lobeBuild` runs again) and does not move the camera. A lobe run under way is no longer restarted by an azimuth change.

## v0.74 — Ray Tracer: band, Fresnel numbers, in step or not

- Band selector in the tracer (`rt.band`, null = the band of the Terrain tab). Each kept ray already stored its band; it now shows in the texts.
- Per ray (`rtRun`, shown by `rtText`): extent of the first Fresnel zone; Rayleigh check of the ground inside it (height differences against lambda / (8 sin grazing); "weak approximation" when exceeded; note when the zone runs past the profile); and, for a single bounce with the direct ray clear, `R.wave`: extra path of the bounced ray in wavelengths, phase turn of the reflection (`TA_ENGINE.fresnel` with the antenna's polarisation and land or sea at the hit point) and the sum against the direct ray alone in dB ("they add up" at +3 dB or more, "they cancel" at -3 or less). The antenna's own pattern is not in that sum.
- Note under the tracer rewritten: one ray among many, the pattern is the sum, what the band changes.
- Decided with Martin: rays are not limited by antenna height (they exist at any height; height changes whether they add). Next: raise the 100 m height cap (a 240 m support on 160 m, balloons) with validation above 60 m; add a full-wave delta loop, horizontal polarisation only (apex up; fed at the centre of the base or at the apex), from a NEC model: gain, own elevation pattern and height of the radiating centre above the base.

## v0.75 — horizontal antennas up to 300 m

- Height cap of horizontal antennas raised from 100 to 300 m (`H_MAX`; fields of the Terrain tab, Destinations sweep, Ray Tracer, guided-report inventory, project sanitising). Verticals keep the 10 m base cap: a long wire under a balloon is another antenna, not a taller base.
- Checked first: on flat ground the full wave equals the two-ray formula within 0.04 dB at 240 m from 1.83 to 28.4 MHz (up to 23 wavelengths), in 50 to 300 ms. Against `mom_v.py` over terrain (eight cases added to `horizontal_dump.js`: 240 m on 160 and 80 m, 150 and 120 m on 40 m, 120 m on 20 m; hill, a 120 m ridge at 3 km, La Escondida): weighted error 0.16 to 0.68 dB (rms 0.4 to 0.85).
- Warnings under the pattern (same line as the back-terrain one): the profile is too short for the height (the ground that reflects towards 2 degrees is at 29 times the height; beyond the profile the terrain is taken flat), and height above 6 wavelengths (lobes finer than the 1.25 degree averaging window; not validated).
- Next: full-wave delta loop, horizontal polarisation, apex up.

## v0.76 — delta loop

- New antenna `dl`: full-wave delta loop, apex up, fed at the centre of the base, horizontal polarisation, broadside to the azimuth. `ANTENNAS.dl = { pol: 'h', gain: 2.93, centre: 0.081, pattern }` from a NEC-2 model in free space (`validation/nec/delta_loop_free_space.py`, PyNEC): perimeter 1.05 wavelengths (Z = 112 - 35j ohm), triangle 0.303 wavelengths tall, pattern falling to 0.76 at the zenith, phase centre 0.081 wavelengths above the base (phase residual under 1 degree).
- `centre` is new: the callers (`elHeight`, `centreAt`, `rtCentre`) add `centre * wavelength` to the height typed, which for this antenna is the height of the base (labels say "base"). Other antennas have no `centre`.
- Against NEC with the real triangle over average ground, flat (`delta_loop_over_ground.py`, ten cases from 160 to 20 m, base 3 to 190 m): rms 0.1 to 0.9 dB within 15 dB of the peak; worst with the base under 0.1 wavelengths (160 m, base at 10 m: 1 dB). Tests group 19.
- Azimuth shape for the 3D lobe: cos squared with a floor of -17.8 dB in the plane of the loop (NEC).
- Decided with Martin: horizontal polarisation only. The corner-fed, vertically polarised delta is a low antenna; hung high it behaves like any raised vertical.

## v0.77

- Ray Tracer: the stretch of ground whose slope mirrors the ray now follows the band: two wavelengths to each side of the hit, never under 60 m (`rtWin`): 60 m from 10 to 30 m, 84 m on 40 m, 164 m on 80 m, 328 m on 160 m. The note under the tracer states the value for the band in use; ray texts say "banda de N m".

## Pendientes y límites al v0.77 (lista vigente; reemplaza a las secciones 7 y 8)

Decisión de fondo (2026-12-08): el proyecto queda abierto, sin versión comercial. Objetivo: ser la mejor herramienta abierta para terreno en HF.

### Pendientes, en el orden sugerido

1. **Motor con pendiente fuerte al pie de la antena: lo siguiente después de la v0.90.** Cuando el terreno cae desde el pie, el diagrama de onda completa pierde exactitud (ver `validation/README.md`, última sección) y eso llega a la figura de mérito: en PR1T (14° a 21° al pie) una de cada cinco cifras se va más de 1 dB, hasta 3,1 dB, también hacia el DX. Lo más serio es que **cambia el orden de las alturas**: en PR1T az 270, con los pesos de Z14 en 40 m, el motor da +1,1 dB de más a 1,5 longitudes de onda y 1,4 dB de menos a 2, así que la altura que recomienda puede no ser la mejor. Dos causas a atacar, en una sesión propia y con todos los casos de `validation/` corridos antes y después: el filtro angular de la fuente y el terreno en escalones. *Filtro angular de la fuente (42° a 50°).* `pePattern` no lleva nada que salga de la antena a más de 42° a 50° de la horizontal (`s0`, `s1`). Por eso no hay diagrama por encima de unos 42°, y es parte del error entre 21° y 35° cuando el terreno cae desde el pie de la antena (la onda reflejada sale a elevación + 2 × pendiente). Medido con el filtro en 80° a 89° (`validation/fullwave/steep_foot/wide_filter.js`): suelo plano exacto hasta 80° (0,34 dB); barranco de Loanco en 20 m, de 1,3 a 0,2 dB; PR1T en 80 m, de 2,5 a 1,3 y 0,7 dB; pero PR1T az 270 en 20 m empeora de 1,7 a 2,9 dB y las pendientes sintéticas de 15° y 20° también. Cuesta 8 a 10 veces el tiempo de la corrida de 1° a 35°. No entra en la v0.90. *Terreno en escalones:* lo que el filtro no explica; es una sospecha, sin investigar. Una grilla más fina mejoró 36° a 60° en pendientes suaves a 4 veces el tiempo, y nada en las fuertes.
2. **Terreno detrás de la antena en onda completa.** Hoy solo hay un aviso (v0.68). Es el hueco físico que queda. Efecto medido en Ushuaia: 1 a 2 dB en una vertical, varios dB por encima de 20° en una fuente horizontal sin frente/espalda. Modelarlo pide un método de ida y vuelta y validación nueva.
3. **Hilo vertical largo** (antena colgada de un globo). Quedó afuera al subir el tope de altura: las verticales siguen con base de hasta 10 m. Es otra antena, con otro diagrama; conviene sacarla de un modelo NEC como se hizo con la delta (`validation/nec/`).
4. **Comparación cruzada con TERA (K6TU.NET) y HFTA.** Correr La Escondida, El Junco y Ushuaia en las tres y publicar los resultados en `validation/`. Las corridas en TERA y HFTA las hace Martin (tiene que registrar cuenta en K6TU.NET).
5. **Pulido.**
   - Reporte guiado: mapa de la estación dentro del reporte; agujeros también para verticales; encabezados "Lugar" en vez de "Torre"; inventario y rayos en el enlace para compartir; suelo elegido en la tabla de la estación; decidir si los rayos fijados entran en el reporte.
   - Ray Tracer: arrastre para ver un tramo lejano (hoy el zoom deja la antena fija a la izquierda); apuntar en pantalla táctil; un clic a menos de 7 px de un rayo fijo no agrega otro.
   - 3D: etiquetas de torres que se pisan cuando están juntas; transparencia del lóbulo sin ordenar caras; clic sobre la superficie para fijar el azimut; cobertura satelital; el 3D dentro del reporte.
   - Destinos: campo propio para la base de la vertical (hoy la toma de la antena 1 de Terreno).
   - Destinos: el barrido tarda 28 % más que en la v0.89 con cinco bandas (rayos por encima de 35,5° para los destinos con tiempo ahí arriba). Se puede bajar: calcular esos rayos solo en los ángulos que el destino pesa, o interpolar en altura como la onda completa. Sin medir.
   - Planificación: si el sitio se mueve lejos y el proyecto tiene torres, las torres quedan donde estaban, sin aviso, y los cálculos usan su perfil (un proyecto de El Junco llevado a GF05 dio −2,6 dB de efecto del terreno en la pampa). Hace falta un aviso, o preguntar si las torres se mueven con el sitio.
   - Rayos por encima de 35°: la tolerancia de un dieciseisavo de onda sigue las ondulaciones de 1 a 2 m de los datos de elevación; en terreno llano real una vertical en 40 m se aparta hasta 1,3 dB del método de momentos (0,8 dB con un octavo). Evaluar un piso para la tolerancia atado a la exactitud vertical de los datos. Lo mismo se ve en el lóbulo 3D: en la pampa llana el resumen dice "Diferencia por el terreno: 0,5 dB" en 80 m y 0,7 dB en 20 m, que es ruido de los datos de elevación y no terreno; el resumen debería decirlo, o no dar la diferencia por debajo de cierto valor.
6. **Agua y terreno bajo.** Lagos por encima del nivel del mar no se detectan; el terreno a 1,5 m o menos se toma como mar, también en medio del perfil; el método de rayos todavía corta en la primera costa. Suelo por tramos y agua dulce como tipo de suelo no están.
7. **Estadísticas de ángulos propias (.PRN).** Proyecto aparte, en otro chat y otro repositorio; ver `PRN-GENERATOR-HANDOFF.md`. Cuando exista la base, la herramienta la carga sola por locator y hay que ampliar el tope de destinos y la tabla `REGION`.
8. **Documentación en MkDocs** (sección 9 de este archivo), en otro chat.
9. Heredados sin tocar: auditoría H2 y H3 (solo afectan al método de rayos); sacar `GEO` a su propio archivo; pestaña propia para comparar torres (sin decidir).

### Límites vigentes del cálculo

- Onda completa: suelo real para todas las antenas (un solo tipo de suelo para toda la tierra del perfil, elegido por el usuario; mar por tramos). Solo terreno hacia adelante; plano después del último punto del perfil.
- Validado contra el método de momentos: horizontales de 3,65 a 28,4 MHz y hasta 240 m de altura (hasta unas 6 longitudes de onda); verticales con base de hasta 10 m; 4 Square como una fuente en su centro. Casos difíciles conocidos: barranco a menos de una longitud de onda (1,2 a 1,7 dB), ladera de 20° a 35° bajo la antena (1,6 a 1,7 dB por encima de 20° de elevación). Terreno que cae desde el pie de la antena: entre 21° y 35° de elevación el error crece con la pendiente de los primeros 100 m (PR1T, 14° a 21°: 1,6 dB de mediana y 2,5 de peor caso, contra 0,8 y 1,7 en El Junco, La Escondida y Loanco; ver `validation/README.md`).
- El diagrama promedia sobre 1,25°: por encima de unas 6 longitudes de onda de altura los lóbulos salen suavizados.
- Stacks sin acoplamiento mutuo. Antenas como fuentes puntuales con diagrama propio; la delta loop sale de NEC (0,1 a 0,9 dB contra NEC sobre suelo plano).
- Lóbulo 3D: diagrama de elevación de cada rumbo por una forma típica de azimut; no es exacto fuera del haz principal.
- Ray Tracer: geométrico; es una ayuda visual, no el cálculo.
- Datos de elevación de unos 30 m. Dependencia de AWS Terrain Tiles y unpkg (Leaflet).
- Las estadísticas de ángulos siguen siendo los .PRN de la ARRL, que cada usuario carga; la herramienta no los distribuye.

### Herramientas parecidas (relevadas el 2026-12-08)

- TERA (K6TU.NET): en el navegador, método de momentos desde agosto de 2026, gratis con registro; perfil hasta 10 km.
- HFTA-X (EA5RA): en el navegador, motor compatible con HFTA, mapas con VOACAP.
- OpenHFTA (RioDXGroup): línea de comandos, reproduce HFTA.
- HFTA (N6BV): Windows de 32 bits, sin actualizaciones.

## v0.78 — feedback from Ezequiel LU1FP

- Stack line under the antennas: spacing between neighbours in wavelengths and metres, and the middle of the stack (half way between lowest and highest) in metres and wavelengths.
- The close-spacing warning now starts at 0.67 wavelengths (was 0.5): below that the missing mutual coupling overstates the gain.
- Under the ground selector: the pseudo-Brewster angle of the ground in use and of the sea on the band in use (minimum of the vertical reflection coefficient, `TA_ENGINE.fresnel`).
- Answered, not built: his other two asks already exist (loading HFTA .PRN statistics and best heights by figure of merit: Terrain and Destinations tabs); a map of ground constants of Argentina does not exist for HF (see v0.63), the ground is chosen by type.

## v0.79

- Table under the elevation pattern: short headers (Alt. λ, Sep. λ, G máx., 2°–12°, FOM, vs mejor, FOM plano, Terreno, Mejor, ≤ 1 dB), each with its explanation on hover (`th[title]`, dotted underline). New columns: height in wavelengths (stack row: middle of the stack) and, when there is a stack, spacing to the antenna below in wavelengths (amber under 0.67). Peak gain and its angle share one cell.
- Side panel of the Terrain, Destinations and Planning tabs folds down to a strip with a three-line button (`:root.side-off`, remembered in localStorage `ta-side`; always shown in print).

## v0.80

- Table under the elevation pattern: the name column takes the spare width, number columns hug their content and their headers are centred over them (the height column keeps its header to the right because the stack row makes it wide).

## v0.81

- 3D lobe: finished lobes are kept. In memory for the session (`LOBE.mem`) and in IndexedDB `ta-lobes` (the last 40), keyed by `LOBE_REV`, place, antennas with heights and phases, band, profile length, curvature and ground. Switching antenna or coming back another day draws at once. Bump `LOBE_REV` whenever the calculation behind the lobe changes, or old lobes will be shown.

## v0.82

- 3D lobe: the store is written after each pass, not only at the end. A run left after the first pass (36 bearings, already drawn) is kept and, on coming back, goes on with the second pass instead of starting again. The status says when it is refining.

## v0.83

3D view: the point looked at can be lifted (`V3.ty`, `v3Lift`), so the camera goes up and down at the same angle and distance. Ctrl + drag or Ctrl + wheel; clamped to 0..`V3.R`; `v3Home` (double click) puts it back to 0. Left drag (turn) and right/Shift drag (move over the ground) are unchanged. Not done: touch gesture for the lift, and a "centre on the lobe" button.

## v0.84

3D lobe: table under the view (`lobeTable`, `#v3Tab`), one row per bearing with the antenna aimed there: peak gain over the real terrain and its elevation angle, from `LOBE.data.G` (1..35 degrees; a peak on the last angle is shown as "≥ 35°"). Best and worst rows marked, a summary line with the spread, the row nearest to the azimuth boxed; a click on a row calls `azSet`. It does not depend on the azimuth nor on the aim/turn mode. Filled after each pass (36 rows, then 72). Not there: the same over flat ground as a column.

## v0.85

3D lobe: chart between the view and the table (`lobeChart`, canvas `#v3Chart`, drawn from `lobeTable`). Two panels sharing the bearing axis: peak gain by bearing (best and worst marked) and the lobe unrolled (bearing across, elevation 1..35 up, colour = gain, `LOBE_SPAN` = 20 dB down from the best peak, palette `lobeHue`), with white dots on the peak angle, an orange line on the azimuth and marks for the destinations. Hover reads bearing, angle and gain (`lobeChartAt`); a click calls `azSet`. Redrawn on resize.

## v0.86

3D tab: layout switcher (`#v3Lay`, shown only while the lobe has data). `#v3Split[data-lay]` = `stack` (as before), `side` (3D left; chart fixed on top and table scrolling on the right; divider `#v3Div` dragged, 30..75 %), `only3`, `data`. `v3Lay()` works out the effective layout: `stack` when there is no table, and `side` falls back to `stack` under 1000 px. Default `side` from 1300 px. Choice and divider kept in localStorage (`ta-v3lay`, `ta-v3lay-w`). In `side` the boxed row of the table is scrolled into sight inside `#v3TabList`. Not done: maximising the chart or the table on their own ("only data" covers it).

## v0.87

3D lobe, comparisons between the antennas of the list:
- The lobe calculation is split from the display: `lobeSet(id)`, `lobeIds()`, `lobeKeyOf(ants)`, `lobeNew(ants)`, `lobeFill(D, key, ants, prog, alive, step)`; `lobeRun` uses them (and no longer leaves `LOBE.live` set when a profile fails).
- `CMP` (`sel`, `all`), `cmpControls` (ticks `#v3CmpList`, button `#v3CmpAll`), `cmpRun` (fills the lobes wanted, one at a time, only while the lobe on screen is whole; data lives in `LOBE.mem` / IndexedDB like any other lobe).
- `lobeChartAll` draws everything: `lobeChart(main, others)` (peak curves, colours `CMP_COL`), `lobeHeatPanel` (one unrolled lobe), and with `CMP.all` the grid `#v3Grid`, two to a row, same colour scale (`gref` = best peak of all). `CMP.all` turns the `side` layout into `data` while it is on.
- The charts take the full width (the 1100 px cap is gone).
- `peBatch`: batches run one after another (`PEW.chain`) and each has its own range of ids (`PEW.seq`), so a late answer from a batch that was left is ignored instead of being written into the new batch (it could spoil one bearing when antennas were switched quickly).

## v0.88

3D lobe charts: cross hair (`lobeCross`, `lobeCrossOff`; line divs `.chx` / `.chy` over each canvas) shared by every chart on screen: the same bearing on all, and the same elevation on every unrolled lobe. Each chart has its own reading under it (`cv._read`), all updated together. The label of the peak-gain panel sits above its frame; `dBi` under the colour scale.

## After v0.88: UI tests in the repository, and what was measured for the work on angles above 35 degrees

No change to the tool (still v0.88).

**UI tests.** `tests/ui/` (see its README): `harness.py` (local web server, synthetic elevation tile, local Leaflet, nothing leaves the machine), `test_prn_format.py`, `test_3d_lobe.py`, `test_lobe_compare.py`. All pass on v0.88. Until now these tests lived outside the repository.

**Where the 35-degree limit is, in the code as of v0.88** (checked by reading it):
- `GEO.parsePRN` already reads rows 0 to 90 into 91 values per band and skips any row whose first value is not an integer from 0 to 90, so the `Modes` and `Added` rows of the lu5dx-prn-generator files are ignored. Confirmed by `test_prn_format.py`.
- `GEO.figureOfMerit` sums whole degrees 1 to 35, without dividing by the share of the time found there (as HFTA does), and returns null when nothing lies between 1 and 35.
- The pattern curves the figure of merit reads are sampled every 0.25 degrees (`curve[x * 4 - 1]`) up to 35.
- 3D lobe: `LOBE_A` = 1..35 (full wave); above that, `LOBE_B` and the flat-ground pattern. The table marks a peak on the last angle as ">= 35°". Raising the limit changes the stored lobes: bump `LOBE_REV`.
- Destinations: `REGION` has nine keys for seven groups (US/NA, EU, JA/FE, SA, AS, OC, AF). The limit of 12 destinations is in `useDests` (`list.slice(0, 12)`) and in `GEO.sanitizeProject` (`dests ... .slice(0, 12)`).
- `readPRNs` takes the destination code from what follows the last hyphen of the file name, upper case, underscore kept (`GF05-US_AL.PRN` -> `US_AL`). But `GEO.sanitizeProject` strips everything that is not A-Z or 0-9 from the code and cuts it to 6 characters, so after saving and reopening a project `US_AL` becomes `USAL` and `LU_COR` becomes `LUCOR`. Any table of the 146 codes has to deal with both, or the sanitiser has to change.
- Loading a whole folder already exists (`#dFolderIn`, `webkitdirectory`; `prnPool` groups the files by origin).

**The full-wave engine above 35 degrees: measured, flat ground** (`node validation/fullwave/high_angles_flat.js`, where the two-ray formula is exact):
- 1 to 42 degrees: within 0.2 dB of the exact answer for the five antennas tried (dipoles on 80, 20 and 10 m, elevated vertical, 3-element Yagi).
- 44 degrees: 1.5 dB low. 46: 6.5 dB low. 48: 17.6 dB low. From 50 degrees up the engine returns practically nothing (more than 70 dB low).
- So `pePattern` as it stands cannot give patterns above about 42 degrees; this is a limit of the method as built (the range of angles the marching field carries), not a matter of asking for more angles. Asking for 1 to 88 instead of 1 to 35 also took 3 to 10 times longer on a 5 km profile.
- Not measured: the same over sloping terrain (the referee `mom_v.py` can do it), and where exactly the limit comes from in `pePattern` (source aperture, filter or window).
- Options to weigh: (a) widen the engine (smaller steps or a different source, cost unknown); (b) above some angle use rays over the real profile (`elevationPattern`, which has no angle limit) and blend near 35 to 40 degrees; (c) above it use flat ground, as the 3D lobe does today. At high angles the reflection point is close to the mast (at 45 degrees, at a distance equal to the height), so nearby ground is what counts there; that favours (b), but it has not been measured against the referee.

## v0.89 — destinations of the lu5dx-prn-generator files

First of two versions for those files (the second one is the work on angles above 35 degrees). No change to the engine: `engine.js?v=` and the worker URL stay at 0.82.

- **Codes.** `GEO.destCode` is the one form of a destination code: upper case, a dash becomes an underscore, A-Z 0-9 and underscore, 12 characters (`LU_ANT_NORTH`). `readPRNs` and `GEO.sanitizeProject` both use it, so a code is no longer cut to 6 characters nor loses its underscore when a project is reopened.
- **Table of the 146 destinations.** `DEST` (code -> [lat, lon]), copied from `data/destinations.csv` of lu5dx-prn-generator; if that list changes, `DEST` has to be made again. `destPoint(code)` looks in `DEST`, then in `REGION` (the nine keys of the older files), and also takes the form projects saved up to v0.88 have (`USAL`, `LUCOR`, `LUANTN`: `DEST_OLD`). The three places that read `REGION[d.code]` now call `destPoint`.
- **Limit.** `GEO.DEST_MAX` = 24 (was 12, in two places). The sweep time grows in step with the number of destinations: headless, one worker, 5 km profile, heights 3 to 40 m: 20 s for 12 destinations on one band and 39 s for 24; 105 s and 230 s on five bands. A project with 24 destinations takes about 55 kB in localStorage.
- **Choosing the destinations.** The list is no longer cut silently. `loadPRNs` groups the files by origin (`prnPool`, one entry per code) and calls `offerDests`: up to 24 files are taken at once, as before; with more, `pickDests` opens the dialog `#dPickDlg` (a `<dialog>`): destinations grouped (`pkGroup`: CQ zones, United States, Canada, South America, Asia-Russia-Oceania, others), search by code or name, counter, the boxes left go off at 24. `loadPRNs` waits for the dialog, so its three callers (Destinations, the several-files load of the Terrain tab, the guided report) go on as before. "Choose destinations…" (`#dPick`) reopens it while the files are in memory; after a reload the folder has to be chosen again. `useDests` sorts and then cuts, and a destination that stays keeps its weight and its typed azimuth.
- **Names.** `destLabel` takes "US-AL · Alabama" from the title line of the file; used in the list, the result tables and the guided report. Other files show what they showed.
- **Modes and Added.** `GEO.parsePRN` returns the two rows as `modes` and `added` (`{ band: number }`), `GEO.sanitizeAoa` keeps them and they are saved with each destination. `addedShare(d)`: Added / Modes on 80 m; `undefined` when the file has no Modes row, `null` when it has no Added row or 80 m never opens. The list of destinations has the column "80 m added" whenever a file brings the rows, the value is marked above `ADDED_WARN` (0.5) and a note names those destinations; in the 80 m result tables they carry a mark (`destCell`). From GF05, 20 of the 139 destinations open on 80 m are above 50 %.
- Test: `tests/ui/test_destinations.py`.
- Not done: Modes as the weight to add destinations together; the added share in the PDF and in the data file of the guided report; turning the old codes of a saved project into the new form (they work as they are); the figure of merit and everything that stops at 35 degrees (next version).

## After v0.89 — steep ground at the foot, and what to use above 35 degrees (measured, nothing changed in the tool)

Full account in `validation/README.md`, last section; scripts and stored results in `validation/fullwave/steep_foot/`.

- The engine is as good as it was over 5 to 35 degrees on the profiles already validated. Its error sits between 21 and 35 degrees and grows with the slope of the first 100 m of ground: PR1T (14 to 21 degrees down from the foot) 1.6 dB median, 2.5 worst, weighted rms; gentle profiles 0.8 and 1.7. Worst real cases: antennas about one wavelength high on 20 m, and a low dipole on 80 m (mean power between 21 and 35 degrees 2.4 dB low). Not the back lobe, not the ground behind.
- Decided: the join between the full wave and the rays stays at 35 degrees. Lower would be worse on steep ground (rays between 21 and 35 degrees on PR1T: 3.1 dB median, 5.8 worst). Above 35 degrees: rays over the real profile with a tolerance of a sixteenth of a wavelength (0.2 to 0.4 dB median on gentle profiles, 1.3 to 1.9 on PR1T, worst 3.2). The fine tolerance is for the high angles only.
- To do in v0.90 before writing it: measure the difference between the two methods at the join and make the change gradual over a few degrees; a warning for ground that falls steeply in the first 100 m, threshold to be measured, saying both things (21 to 35 degrees, already so in the published version, and above 35).
- The engine on steep ground at the foot (source filter and stepped ground) is item 1 of the list of pending work above: the next thing after v0.90, not part of it.
- The warning, as decided: shown when the ground falls 10 degrees or more on average over the first 100 m (provisional; to be looked at again with more steep sites, one of them with 8 to 12 degrees at the foot to cover the gap between 6 and 14). It applies to every destination. It says that the figure of merit can be off by 1 to 3 dB and that the comparison between heights is affected too, and it also shows on the height sweep and wherever a best height is recommended. No sentence about low antennas: nothing under half a wavelength was measured for the figure of merit, and the worst pattern of the PR1T table was at 0.18 wavelengths. It is for ground that falls. Ground that rises steeply from the foot is not measured: no real profile, and for the simple slopes of 6 to 20 degrees up only the pattern (0.8 to 1.2 dB between 21 and 35 degrees), not the figure of merit.
- The join, measured (`validation/fullwave/steep_foot/join_report.js`): at 35 degrees the two methods are 1.0 dB apart on the gentle real profiles (median; 1.9 at most), 0.7 on simple shapes (4.1 at most) and 2.9 on PR1T (7.8 at most). v0.90: full wave alone up to 35 degrees, rays alone from 40, and between them a raised-cosine mix in power. Against the reference from 30 to 42 degrees that gives 0.7 dB median and 1.0 worst on the gentle profiles and 2.0 / 3.9 on PR1T; a hard cut gives 0.6 / 1.0 and 2.2 / 3.9, with the whole gap as a step. Asking the engine for angles up to 40 instead of 35 costs no time that can be measured.
- Carried to the figure of merit (`validation/README.md`, "What it does to the figure of merit"; a directive antenna at 0.5 to 2 wavelengths on 40, 20 and 10 m, real statistics of FF79 and EI59 as weights): engine against referee, median / largest difference: flat 0.0 / 0.1 dB, La Escondida 0.1 / 0.5, El Junco 0.2 / 1.3, PR1T 0.6 / 2.4 and 0.6 / 3.1. On PR1T the far destination moves too (up to 1.9 dB); at half a wavelength of height nothing passes 0.9 dB. The threshold of the warning and the destinations it applies to are decided from that table.
- Possible improvement, not for v0.90: a join that depends on the ground. Between 21 and 35 degrees the rays with the fine tolerance are closer to the reference than the full wave where the ground at the foot is gentle (0.3 dB median against 0.8, 18 cases), and further where it is steep (3.1 against 1.6 on PR1T). v0.90 goes with the join fixed at 35 degrees.
- Still thin: the steep real profiles are two bearings of one site. More steep sites, with their real ground behind, are to be added (Ushuaia among them).

## v0.90 — angles above 35 degrees (branch `v090`, one commit per step; `main` is not published until the last one)

Before anything was touched, the numbers of v0.89 from 1 to 35 degrees were stored (`tests/ui/baseline_v089.json`) and `tests/ui/test_below_35.py` holds every later step to them: patterns and figures of merit on four grounds (flat, La Escondida, El Junco, PR1T az 30; Yagi, stack in phase and 90 degrees apart, elevated vertical, dipole on 80 m, ray method), the height sweep of Destinations and the 3D lobe table. If that test fails, something below 35 degrees changed.

### Step 1 — the pattern is worked out up to 90 degrees (nothing on screen yet)

- `engine.js`: `JOIN = { from: 35.5, to: 40, tolWl: 1/16 }`, `joinWeight(a)` (share of the rays, raised cosine) and `joinField(a, low, high)` (powers mixed). The full wave is not changed. `engine.js?v=` and the worker URL are 0.90.
- Page: `PANG90` (0.25 to 90 degrees), `G90` (the grid; `PGRID` is its beginning), `G_PE` (the points up to 40 degrees, what the full wave is asked for) and `G_HI` (from 35.5 on, what the rays are asked for). Asking the full wave for angles up to 40 leaves its answers up to 35.5 exactly as they were (tested in `tests/engine.test.js`, group 20), so the curves up to 35 degrees come from the same run.
- `computePattern`: each antenna gets `real90`, `flat90` and `alt90` (360 points) beside `real`, `flat`, `alt` (140 points, untouched). With the full wave the points above 35.5 degrees come from `elevationPattern` over `engineProfile(P, PB, lambda / 16)`, whatever tolerance the user chose for the ray method; with the ray method, rays all the way with the user's tolerance. Stacks: the phasors are added within each method (`lo`, `hi`) and the two sums joined (`sum90`). `pat.real90`, `pat.flat90`, `pat.stack.real90`, `pat.stack.oop.real90`.
- Nothing reads the `90` arrays yet: charts, tables, figure of merit, sweep, report and lobe come in the next steps.
- Tests: `tests/engine.test.js` group 20; `tests/ui/test_high_angles.py`. The harness can lay a ground from a profile of `validation/` (`column_tile`, `profile_shape`) and read the pattern of the page (`watch=('pat',)`).
- Against the referee: `validation/README.md`, "The join at 35 degrees".

### Step 2 — two figures of merit; the tool ranks by the one of the whole range

- `GEO.figureOfMerit(gainAt, pct, top = 35)`: `top = 90` sums the whole range of the statistics. Page helpers: `fomFull(curve of 360 points, pct)` (1 to 90 degrees), `fomHfta(curve, pct)` (1 to 35, the number of v0.89 and of HFTA), `fomDiff(a, b)` (0.05 dB or more apart), `above35(pct)`.
- Everything that ranks uses the full-range figure: the reading under the pattern and the comparison table of the Terrain tab ("best" and "within 1 dB" count the time from 1 to 90 degrees), the height sweep, recommended height and single height of Destinations, and in the guided report the options, "best", "within 1 dB", the envelope and the holes (1 to 90 degrees; a hole still needs 5 % of the time at that angle, so only where the destination has weight).
- The figure of HFTA is shown beside the main one only where the two differ (column "FOM 1–35°", `ctFomH`); otherwise a line under the table says they are the same (`fomSame`, `fomTwo`). `dNear` (Destinations) explains why the recommended height towards a near destination may not be the one of HFTA.
- `hasData(d, band)` is true with weight at any angle (it was 1 to 35): a destination with nothing under 35 degrees now gets a row.
- Destinations sweep: the full-wave jobs ask for `G_PE`; the heights are interpolated exactly as before (same nodes), so the 144 points up to 35.5 degrees are the same numbers; the points from 35.75 to 40 come from the same interpolation (error measured: 0.012 dB at most). Above 35.5, rays height by height over the profile simplified to a sixteenth of a wavelength, only for the destinations with time above 35 degrees (`above35`); for the others the figure is the one of 1 to 35. Rows keep `fom` (ranks) and `fomH`.
- Guided report (`runGuide`): curves of 360 points (`avg90(join90(...))`), `highOf(type, band, pf)` gives the part above 35.5 degrees for a height, stacks add phasors within each method (`ph`, `phHi`). Options keep `fom`, `fomH`, `fomF`. The charts and the data files of the report still stop at 35 degrees (step 3).
- Reports made before v0.90 (`repOld(rec)`, by `rec.version`): opened or exported again, they carry a note at the top saying their figures, shares and holes count from 1 to 35 degrees (`gOldFom`, class `repold`). The stored report is not changed. An exported page of v0.89 loads through "Load a report" as before; a project of v0.89 opens as before.
- Time of the sweep, same machine, 12 real destinations of GF05 (two of them with time above 35 degrees on 20 m), heights 3 to 40 m: v0.89 19 s on one band and 104 s on five; now 22 s and 133 s. The difference is the rays above 35.5 degrees for the destinations that need them.
- Holes above 40 degrees against the referee (`validation/fullwave/steep_foot/holes_check.js`): 3000 points, a hole with both 1043, with the rays only 102 (3.4 %), with the referee only 79 (2.6 %); 55 of the 102 have the referee between 2 and 3 dB.
- Tests: `tests/ui/test_fom.py` (with `fixtures_v089/`: a project export and an exported report page made with the page of v0.89).

### Between steps 2 and 3 — the antenna patterns at high angles, and a flat control case

- `validation/nec/high_angle_models.py` and `high_angles_compare.js`: every antenna of the tool beside a NEC-2 model from 35 to 89 degrees (table in `validation/README.md`). Dipole, delta loop and single verticals within 1.4 dB. Yagis of 2 to 4 elements: the tool gives too little from about 50 degrees up (its cos^p goes to nothing at the zenith; NEC has 5 to 11 dB under the forward gain there). 4 Square: the same. Yagis of 6 and 8 elements: side lobes, design by design. Whether and how to correct is to be decided; a floor added above 35 degrees fits the 2 to 4 element designs within 1 dB.
- `validation/cases/gf05-pampa-llana-az64-80m-caso.json`: real flat ground as a control, tested in `tests/engine.test.js` (group 21).
- For step 3: "Peak gain" and "Peak over flat ground" have to look for the maximum over the whole range (with CX and a Yagi at 23 m on 80 m they show the edge of the chart, 35 degrees).
- `validation/nec/low_heights_models.py` and `low_heights_compare.js`: dipole and Yagis of 2 and 3 elements at 0.15 to 1 wavelength on 80 and 40 m, whole antenna in NEC over average ground against the tool (free-space pattern plus reflection). Dipole: same shape, gain off by -0.8 to +0.9 dB with height (feed resistance; it explains the difference to 0.1 dB). Yagis: -0.8 dB at 0.15 wavelengths, within 0.3 dB from 0.25 up, apart from the free-space gain of the design. Trial floor above 35 degrees brings 61-89 degrees within 1.3 dB at all five heights. Nothing of this is in the tool yet: floor, gain against height and any warning are waiting for a decision.

### Step 2b — a floor towards the zenith for the Yagis and the 4 Square, and two notes

- `engine.js`: `ANTENNAS[type].zenith` (dB under straight ahead: -5, -8, -11, -13, -13, -14 for the Yagis of 2, 3, 4, 5, 6 and 8 elements, -12 for the 4 Square) and `ANTENNAS[type].high`, the pattern with a floor added in power from `FLOOR_FROM` (35.5 degrees, `JOIN.from`) up to that level at the zenith. Antennas without `zenith` have `high === pattern`. Exported: `FLOOR_FROM`, `withFloor`.
- `index.html`: the rays above `JOIN.from` and the flat-ground curves up to 90 degrees take `high` (Terrain, sweep, guided report). The full wave and everything up to 35.5 degrees keep `pattern`: with the ray method the low part and the high part are two runs joined by `join90`. `test_below_35.py` passes unchanged. `engine.js?v=0.90b`, `pe-worker.js?v=0.90b`.
- Against NEC (`validation/nec/high_angles_results.txt`, second line of each antenna; `tests/engine.test.js` group 22): Yagis of 2 to 4 elements within 0.6 dB from 36 to 89 degrees, 5 elements 2.6 dB. 6 and 8 elements: no zero at the zenith any more, about 5 dB off between 35 and 65 degrees depending on the design. 4 Square: within 1.5 dB with the base at 0.05 wavelengths, 8 to 10 dB short above 65 degrees with the base at 0.12: one level does not fit both.
- Notes on screen: `lowCmp` under the table of antennas (Terrain) when a horizontal antenna is under half a wavelength; `lowSweep` under the table of a band in the sweep when a recommended height is under half a wavelength; `patNoteY` in the note under the pattern when there is a Yagi. README, both languages.
- `tests/ui/test_floor.py`.
- The flat pampa case to CX (2-element Yagi, 80 m, sweep 3 to 40 m, page numbers): figure of merit at 23 m 6.3 -> 7.8 dBi; recommended height 23 -> 22 m; within 0.5 dB of the best 18-28 -> 17-27 m.

### Step 3 — charts, tables and exports up to 90 degrees

- View of the Terrain chart: `autoTop(pct)` gives 35, or 90 when the statistics have time above 35 degrees; `VIEW` holds a choice made by hand with the selector `#patTop`, which lasts until the statistics or the band change (`viewKey`). Not saved in the project. With 35 the chart is drawn from the 140 points as before; with 90 from the 360 of `real90` / `flat90` / `alt90` / `stack.real90`.
- Where the two methods meet: `#pjoin`, a faint band from `JOIN.from` to `JOIN.to`, only at 90 and only with some antenna on the full wave; `#lgMeth` under the legend names the methods (`methPE`, `methRay`, `methMix`).
- "Peak gain", "Peak over flat ground" and the peak column of the table of antennas look over `real90` / `flat90` whatever the view. The reading under the chart follows the pointer up to the top of the view.
- Case export: `result` now has 360 angles (0.25 to 90 degrees).
- Guided report: `gChart` goes to 35 or 90 by `autoTop` of that destination and band, with the band of the passage (`rect.gjoin`) and the line of the methods (`p.gmeth`); line `lowRep` under a table with horizontal antennas under half a wavelength. Data file: `gainDbi` and `gainFlatGroundDbi` have 90 values, `percentOfTimeByAngle1to35` is now `percentOfTimeByAngle1to90`. Text for an AI: lists by angle have 35 values, or 90 on the bands where some destination has time above 35 degrees.
- Note under the pattern with a 4 Square: approximate above 65 degrees (`patNoteSq`).
- Times, same machine, median of 7 heights, La Escondida profile: pattern of one antenna v0.89 -> v0.90: 232 -> 255 ms (3-element Yagi, 20 m), 66 -> 69 ms (80 m), 435 -> 476 ms (10 m). Drawing the chart: 0.8 ms at 35 degrees, 1.2 ms at 90. Guided report, 2 antennas, 3 far destinations, 20 m: 13.5 -> 14.8 s.
- `tests/ui/test_view90.py`.
- A peak above the view: the tile says "out of view" and the cell of the table carries an arrow (class `outv`); a click on either takes the chart to 90 degrees (`view90`).

### Step 4 — 3D lobe up to 90 degrees

- `LOBE_REV = 2` (3 after step 5). Each bearing holds 90 gains (`LOBE_ALL`, whole degrees 1 to 90): full wave at `LOBE_PE` (1 to 39), rays over the profile simplified to a sixteenth of a wavelength at `LOBE_HI` (36 to 90) with `ANTENNAS[type].high`, joined by `lobeJoin` (stacks: phasors added within each method first). `D.flat` and `LOBE_A` / `LOBE_B` are gone; lobes stored with revision 1 are not read (the key starts with the revision, and `lobeGet` asks for rows of 90).
- The mesh has a ring per degree up to 90, without the paler tone. Table by bearing, summary and label: peak over the 90 elevations; the "≥ 35°" mark is gone.
- Unrolled lobe: `lobeTop()` gives 35, or 90 when the statistics of the Terrain tab or a destination loaded has time above 35 degrees on the band; `#v3Top` chooses by hand until the band or the destinations change (`LOBE_VIEW`). A peak above the view is a small arrow at the top edge.
- Each bearing is a calculation in two dimensions on its own: at the zenith the bearings do not give the same number (said in the note of the lobe).
- Times, lobe of 72 bearings, first pass / whole, v0.89 -> v0.90: 3-element Yagi on 20 m 7.9 / 14.9 -> 7.8 / 15.1 s; 2-element Yagi on 80 m 1.5 / 2.4 -> 1.4 / 2.2 s; 3-element Yagi on 10 m 15.2 / 29.2 -> 15.0 / 29.4 s. One run each: the differences are inside what two runs of the same version differ by.
- `tests/ui/test_lobe90.py`.

### Step 5 — the warning for ground that falls steeply from the foot

- `footFall(P)`: degrees down from the foot to the point 100 m ahead (interpolated in the profile); `steepFoot(P)` when it is `STEEP_DEG` (10) or more over `STEEP_M` (100). Provisional threshold. Rising ground gives a negative number and no warning.
- Text `steepW`: the ground falls 10 degrees or more on average over the first 100 m; there the figure of merit can be off by 1 to 3 dB and the comparison between heights is affected too. Class `steepw`.
- Where: Terrain (`#patSteep`, over the note of the pattern; the profile of the site and that of each tower with an antenna, named), the sweep (under the table of each band, naming the destinations: every destination with a steep profile, far ones too; rows carry `steep`), the guided report (in the block of each destination, naming the places) and the 3D lobe (`#v3Steep`, naming the bearings as ranges; `D.steep` is kept with the lobe, hence `LOBE_REV = 3`).
- `tests/ui/test_steep.py`: flat, La Escondida (1.6 degrees), rising 17 degrees, falling 9 and 11 degrees, PR1T.

- The fixed 100 m came from one test (dipole at 20 m on 14.15 MHz). `validation/fullwave/steep_foot/lead_cases.js` and `lead_report.js` (84 cases, table in `validation/README.md`, "How far from the foot the slope has to start") show that the level ground needed grows with the height of the antenna and, for 80 and 160 m, with the wavelength; that it is the ground close to the foot and not the one at the specular point; and that the Fresnel zone does not order the results. Candidate: fall measured over 3 x height + 1 wavelength (or 4 x height), per antenna and band. Not in the tool yet: waiting for a decision.
- For the pending work on the ground behind the antenna: with antennas low in wavelengths the first Fresnel zone over flat ground starts behind the tower (near edge at 21 degrees: -20 m for 23 m on 80 m, -41 m for 40 m on 160 m). The ground behind counts on 80 and 160 m more than the tests on 20 and 40 m showed.

### After step 5, still v0.90

- 3D labels. With more than `V3_LABELS` (8) destinations only the one nearest to the azimuth chosen keeps its label; the others show it, with the line widened and darker, while the pointer is on the line (`v3Hover`, `V3.hov`, `V3.scr`). Labels of masts give way to one another when their boxes would overlap; the one under the pointer always shows. `tests/ui/test_3d_labels.py`. The harness `watch` now takes any top-level `let NAME = ...`.
- Line `v3Lobes` under the summary of the table by bearing when the highest antenna of the lobe is more than a wavelength up, and a sentence in the note of the lobe: several lobes of similar gain, the peak may not be the lowest, compare heights with the figure of merit. Checked lobe by lobe in `validation/fullwave/lobes_high_antenna.js` (5-element Yagi on 20 m, La Escondida, azimuth 40): over flat ground the first three lobes are 15.2 / 14.5 / 13.3 dBi at 60 m; over the terrain 12.2 / 17.2 / 8.9, so the peak moves from 5 to 12.75 degrees.

### Step 5, second version — where the fall is measured, the threshold and the text

- `steepDist(h, fMHz)` = 3 x height of the antenna + 1 wavelength, 30 m at least; `footFall(P, D)`; `steepFoot(P, h, fMHz)`. `STEEP_DEG = 8` (at 8 degrees the figure of merit is within 1 dB but the pattern between 21 and 35 degrees is 1.5 to 1.7 dB off). Measured in `validation/fullwave/steep_foot/lead_cases.js` and `slope_cases.js`; tables in `validation/README.md`.
- Evaluated antenna by antenna and band by band: Terrain names the antennas (`steepAnt`), the sweep looks at every height swept, the report at each option of each destination, the lobe at each of its antennas on every bearing (`LOBE_REV = 4`).
- The text says that the calculation loses accuracy close to a fall like that (pattern between 21 and 35 degrees and figure of merit, up to 3 dB, and the comparison between heights), and that it is not about the effect of the terrain: a hillside further away is calculated well.
- The warning of the Terrain tab is worked out in `renderSteep()`, called from `renderPattern`, so it follows every new profile (site, azimuth, distance) and not only the antenna controls. The sweep, the report and the lobe take it from the profiles of their own run.

### 3D lobe: the drawing up to the zenith

- `lobeAz(type, off, el)`: the shape in azimuth at an elevation. Horizontal antennas by direction (beamwidth on the lean towards the ends of the elements, front-to-back on how far the direction points backwards); verticals and the 4 Square, the horizon cut times the cosine of the elevation. In `lobeBuild` only.
- Also in `lobeBuild` only: above `JOIN.from` each bearing is averaged with its two neighbours (1-2-1 in power), and from `LOBE_ZEN` (60 degrees) the bearings go to their mean, one value at the zenith. `LOBE.mesh` holds what is drawn. `D.G`, the table by bearing and the unrolled lobe are left as calculated; nothing is smoothed below 35 degrees.
- Against NEC spheres over flat ground: `validation/nec/lobe3d_*` and the section "The 3D lobe against a whole antenna in NEC" of `validation/README.md`.
- Pending: above 35 degrees the high lobes of the Yagis are drawn wider and stronger than in NEC (3.3 to 3.5 dB rms between 36 and 65 degrees). Make the beamwidth of the "by direction" shape change with the elevation, with the three NEC cases as reference. The note of the lobe says it meanwhile.
- The selector of the view of the unrolled lobe sits inside the chart, between the curve of the peaks and the unrolled lobe (`#v3TopRow`; over the grid with "See all charts at once"), labelled as the view of that chart.

### Far ground for the rays above 35.5 degrees

- `engine.js`: `simplify(xs, zs, tol)` takes a number or a function of the distance; `HIGH = { below: 5, near: 200, far: 200 }`, `nearLimit(xs, zs, h)`, `highTol(xs, zs, h, lam)`. The ground of the rays above `JOIN.from` keeps a sixteenth of a wavelength as far as it lies 5 degrees below the antenna (200 m at least) and a two-hundredth of the distance beyond. `engine.js?v=0.90c`.
- `index.html`: `engineProfile(P, PB, { h, lam })` builds that ground; it depends on the height of the antenna, so there is one per place and height (Terrain), per height of the sweep, per option of the report and per antenna and bearing of the lobe. `LOBE_REV = 5`. Nothing below 35.5 degrees changes; the ray method chosen for the whole range is untouched.
- Why: a stretch of the profile reflects like a mirror only if it is large beside its Fresnel zone. The small stretches of mountains several kilometres away put teeth of several dB on the curves and needles on the lobe (LP1H, azimuth 300); a large hillside in front does reflect and has to stay. Measured in `validation/fullwave/far_ground/`; section "Far ground and the rays above 35 degrees" of `validation/README.md`. The two-hundredth is empirical.
- Tests: `tests/engine.test.js` group 23 (the hillside at 300, 600 and 1000 m stays within 0.6 dB of the referee and the teeth of LP1H are under 0.3 dB, at once); `tests/ui/test_high_angles.py` (the page over the LP1H profile). `validation/cases/lp1h-la-escondida-az300-caso.json`.
- The notes do not promise smooth curves above 35 degrees: with a large hillside nearby the ripples are real.
- Idea for after this, not written: beside the averaged curve, a band in the colour of the curve between the smallest and the largest value not averaged within the window, to show where the result changes between neighbouring angles.

### Small steep far stretches out of the ground of the rays

- `engine.js`: `steepSmall(xs, zs, keep, h, lam)` and `highKeep(xs, zs, h, lam)` (simplify with `highTol`, then `steepSmall`); `HIGH.out = 30`, `HIGH.small = 0.35`. `engineProfile` of `index.html` uses `highKeep` for the ground of the rays above 35.5 degrees. `LOBE_REV = 6`, `?v=0.90d`.
- Why, what was tried and what is left: `validation/README.md`, "Small steep far stretches" and "Known limits of the rays above 35.5 degrees in v0.90". Scripts and referee runs in `validation/fullwave/steep_small`.
- Tests: group 24 of `tests/engine.test.js` (the rule on made-up profiles, and LP1H az 305 against the referee).
- The elevation tiles are not reachable from every place where the tests run. A set of real tiles (a JSON of `z/x/y` to PNG in base64, downloaded from the browser console) fed to `open_app(terrain=...)` lets the page run headless over the real terrain; that is how the 72 bearings of LP1H were recomputed.
- The key of the stored lobe (`lobeKeyOf`) carries the length of the ground behind the antenna (`S.back`) as well; before, a lobe computed with another length was shown as if it were current. Test in `tests/ui/test_lobe90.py`.
- The steep-foot warning (`steepW`, both languages, Terrain and 3D lobe) also says what shows at such a site: a step between 35.5 and 40 degrees and jumps between bearings in the 3D lobe. D4C is the case (`validation/README.md`, known limits): there the rays are right within 0.3 dB from 34 to 42 degrees and the full wave is 4 to 8 dB off. For the accuracy version: on bearings with a steep foot, try letting the rays start lower down. The warning gives no figure for the error ("several dB, above 20 degrees most of all"): the measured ones (the slopes, PR1T, D4C: 3.4 to 6.5 dB from 27.5 degrees on) stay in `validation/README.md`.
- After v0.90: on opening, ask whether there is a newer `index.html` and say so (a browser can go on showing a cached page). A checkbox in the 3D lobe to see it over flat ground.

### 3D lobe averaged over 1.25 degrees

- `index.html`: `lobeRow(lo, hi)` = `avg90(join90(lo, hi), 0)` at whole degrees; `lobeFill` asks the full wave for `G_PE` and the rays for `G_HI`, the angles of the Terrain tab; `lobeMix` returns the field, not dB. `LOBE_PE`, `LOBE_HI` and `lobeJoin` are gone. `LOBE_REV = 7`. The note of the lobe says that each value is the 1.25 degree average.
- `tests/ui/test_lobe_terrain.py`: the lobe on the bearing of the path is the Terrain curve. `test_below_35.py` compares the lobe table of v0.89 with a tolerance (0.3 dB, 2 degrees), no longer as text: the lobe changed below 35 degrees too, on purpose.
- Numbers (El Junco, LP1H, cost): `validation/README.md`, "The 3D lobe averaged over 1.25 degrees".
- 3D lobe, the rays off the page: `pe-worker.js` takes a job with `ray: true` (the rays above the join, `elevationPattern` with `ANTENNAS[type].high`) beside the full wave; `lobeFill` sends, for each pass and antenna, one batch to `peBatch` with the 36 full-wave jobs and the 36 ray jobs, and pauses between its own steps. Same function and same inputs as before, so the lobe is the same to the last digit (`test_lobe_terrain.py`). Measured on a 2-core machine with one worker, time of the page's main thread in long tasks during a whole lobe: D4C 38 s (longest 5.4 s) before, 0.4 s after; El Junco 11.4 s before, 0.3 s after. The total work is the same, shared among the workers: with fewer than about five workers a lobe on steep ground is slower than it was before the 1.25 degree average (36cc37c), which made the rays four times as many.
- 3D lobe, notice: `v3Calc(percent, stage)`, 'first' or 'refine', each from 0 to 100 over its full-wave and ray jobs; "refining" comes after the lobe of every 10 degrees is drawn and `lobePut` has finished. A lobe of another antenna or height is taken away (`LOBE.mesh = null`, table and chart hidden) until there is one of the antenna chosen. `lobePut` and `lobeGet` say their failures in `#v3Store` (`lobeStoreSay`) and in the console; `lobeTx` now ends its promise on a request that throws and on an aborted transaction.
- Workers: the lobe, the Destinations sweep and the guided report share `PEW.pool`, min(8, cores - 1); the Terrain tab has `PATW.pool`, min(6, cores - 1). One full-wave run on a 10 km profile on 10 m takes about 18 MB over the bare process (node, 28.5 MHz, 162 angles), 10 MB on 20 m: memory is not what limits the number of workers. Not changed in v0.90. To do: measure whether raising the cap of 8 pays (on a 24-core machine the D4C lobe, 144 jobs, takes 8 s with 8 workers), for instance cores - 2 with a cap of 16.
- Terrain chart, band "variation between neighbouring angles": `span90` gives, for each point of a curve, the lowest and the highest of the five 0.25 degree samples `avg90` averages; kept as `span` beside `real90` (antennas, stack). Drawn in `renderPattern` (`path.pband`): every curve with one or two antennas in view, otherwise only the curve nearest to the pointer (`#pbandH`, filled on `pointermove`). Box `#patSpread`, remembered in `localStorage` (`ta-spread`). Not in the guided report nor in the unrolled lobe, which draw their own charts. It is the spread of the samples, not the envelope: on a steep flank it is mostly the slope of the curve within 1.25 degrees, and the first two points (0.25 and 0.5 degrees) take in the samples at the horizon. Test: `tests/ui/test_spread.py`.
- 3D lobe off the bearing of the antenna (dipoles and Yagis): `lobeOff` in `index.html`, G = A(u) E(c) [cos2 p H + sin2 p sin2 e V]. H is the bearing itself, V flat ground (`lobeVert`), A(u) the engine pattern ahead and `LOBE_BACK` (NEC-2 designs of `validation/nec/az_cuts.py`) behind, joined over `LOBE_JOIN` degrees. The stored lobes did not change (no new `LOBE_REV`). Measured in `validation/README.md`; test `tests/ui/test_lobe_sides.py`, which reads `validation/nec/az_cuts_nec.json`.
- Left as they are in v0.90: the delta loop in azimuth (not measured against NEC), and the gain of the 2-element Yagi (5.5 dBi in the page, 6.1 to 6.3 in NEC; changing it moves everything below 35 degrees).
- For the accuracy version: check against reference models the level across the boom (`zenith`) of the 4 and 6-element Yagis (-11 and -13 dB in the page, -13.6 and -16.2 in the designs of `az_cuts.py`), the front of the 6 and 8-element Yagis at 40 and 60 degrees (2.2 to 3.2 dB off), and the gains of the 2 and 3-element Yagis. The vertically polarised part of the lobe is flat ground: the full wave does not take a source with an odd pattern (-4.9 dB at 5 degrees, +6.1 at 30 on flat ground when tried), the rays do.
- For the accuracy version: the output angles of the full wave are most of the extra cost (some 4.5 ms each against 850 ms of marching, estimated from two timings at El Junco); making them cheap touches the engine below 35 degrees.

- D4C on 10 m (5-element Yagi 20 m up, 14 km, rocky ground): blades in the 3D lobe above 36 degrees. Four bearings with their referee in `validation/fullwave/steep_small/cases_d4c.json` (`d4c.js`, `results_d4c.txt`): a large steep far face (185 and 170, rays 5 to 9 dB too much; not small against its Fresnel zone, so the rule for small steep stretches rightly leaves it) and small rises inside the near limit (80, 260; 10 to 15 dB too much). The rule taken from 200 m on cures 80 and breaks 260 between 36 and 40 degrees: measured, not adopted. A summit was missing among the cases with a referee; any change to the rays has to pass these four as well.

For the accuracy version, to be measured before adopting any of them:

1. Continuous terrain in the full wave. The ground is a staircase of steps of an eighth of
   a wavelength, and where it falls the cells that come into view start at zero. That is a
   standard way and it is known to lose accuracy on steep falling ground, which is the
   steep-foot limit (D4C: 3.4 to 6.5 dB between 21 and 35.5 degrees). To try: a
   terrain-following change of coordinates instead of steps, against the slope cases and
   D4C with the referee. Hypothesis, not measured: how much of the steep-foot error comes
   from the steps and how much from the source filter at 42 degrees.

2. The terrain is two-dimensional: each bearing treats what is ahead as a wall with no end
   to the sides. An isolated hill or a knife ridge comes out stronger than it is. To try:
   averaging the terrain across the first Fresnel zone at each distance. It may help most
   at summit sites, where the results are worst today.

3. Antenna patterns imported from NEC (amplitude and phase against elevation), besides the
   built-in ones. The built-in shape smooths the high lobes of the long Yagis: 2 to 3 dB
   at 60 degrees for 6 and 8 elements against the NEC designs.

4. A local survey of high resolution for the first hundreds of metres around the tower.
   The elevation data have a point every 30 m and errors of metres, and 0.7 m under the
   antenna already moves the lobes (LP1H az 270 and 290).


## The version after v0.90: accuracy, with a new baseline

Everything that changes values below 35 degrees goes together in one version, with `tests/ui/baseline_v089.json` saved again at the end and each change set against a referee first:

1. The engine on ground that falls steeply from the foot of the antenna (source filter of 42 degrees and stepped ground; item 1 of the list of pending work). It changes the order of heights on those sites.
   - Candidate fix, to be measured: a hybrid at the source. The engine fails because its source carries nothing that leaves the antenna steeper than 42 degrees, and over falling ground that is what ends between 21 and 35 degrees. Those rays land within one or two heights of the foot, with a single reflection: the easy case for the ray method. The full wave would keep everything that leaves below 42 degrees; the steeper part would be worked out with rays over the ground close to the foot and added to the far field. It is not the same as widening the filter (tried: exact over flat ground up to 80 degrees, 1 to 3.5 dB off on slopes, so the propagation of the steep part is at fault too, and the hybrid never propagates it) nor as the join by final angle. To be measured against the referee on the PR1T cases and on the synthetic ones (`steep_foot/foot_cases.js`, `lead_cases.js`, `slope_cases.js`).
   - What to check first, because any of these can spoil it: (a) the two parts have to be added as fields, with the same phase reference, and the rays weighted with the exact complement of the taper of the filter (42 to 50 degrees), or the sum counts something twice or leaves a gap; today the two methods are only ever mixed in power, and their phases have never been compared. (b) Antennas low in wavelengths: at a quarter of a wavelength the ground that counts is much larger than the height and reaches behind the tower, and a ray with one reflection says little; those cases (80 and 160 m) were 3 dB off and may stay so. (c) A steep ray that after its reflection travels low and meets ground again further on (a hill in front) would need to be handed back to the full wave, not followed as a ray. (d) Within one or two heights of the foot the elevation data have one to five samples: the slope the rays reflect on is known that roughly, with any method. (e) Whether the full wave is right for what leaves below 42 degrees over ground of 15 to 20 degrees (stepped ground): between 5 and 20 degrees it is within 2 dB on those slopes, which says mostly yes.
   - For the interface: when the warning shows, the Ray Tracer could draw the rays that cause it (those that leave steeper than 42 degrees and end below 35), with where they land and what they add up to, so that the warning is seen and not only read.
5. The ray method below 35.5 degrees and far ground. Each straight stretch of the profile reflects like a mirror whatever its size, and a stretch of 30 to 60 m several kilometres away is far smaller than its Fresnel zone: its reflection is overstated about twenty times, with a phase that turns once every fraction of a degree. LP1H, azimuth 300, mountains from 4 km on, ray method over the whole range: on 80 m with "simplify the profile" at 1 m, teeth at every angle and peaks of 23 to 25 dBi at 4 to 6 degrees with a 2-element Yagi (176 stretches, 123 of them beyond 3 km, 30 m long); at 20 m, 23 stretches and smooth curves. On 20 m the same (24.8 dBi with 1 m, 15.6 with 20 m). An isolated far stretch shows as a square step about a degree wide (the angle it subtends from the antenna). Published like this since before v0.89. For this version: a physical limit in the ray engine (a stretch reflects in proportion to how much of its Fresnel zone it covers) or, at least, a warning for the ray method with a fine tolerance and far relief. Above 35.5 degrees v0.90 deals with it by keeping the far ground coarse (see the section on far ground).
6. Near the zenith over ground that is not level at the foot: LP1H azimuth 300 (ground rising 6 degrees in the first 30 m, falling behind), dipole at 45 m on 20 m, the null of the rays is at 75 degrees and that of the referee at 77, up to 2.7 dB between 70 and 80 degrees, with the ground cut at 3 km on both sides. It is the ground close to the foot, not the teeth. Not looked into yet: the tolerance of a sixteenth of a wavelength against the 30 m of the data, and the ground behind, are the two things to try first.
7. The proper cure for far ground in the ray engine: each stretch reflecting in proportion to how much of its Fresnel zone it covers, instead of simplifying the profile by distance (v0.90, above 35.5 degrees only). It would serve the ray method at every angle (item 5) and remove the empirical two-hundredth.
2. Gain against height for horizontal antennas under half a wavelength. For a dipole the feed resistance explains it to 0.1 dB (`validation/README.md`, "The same antennas low over the ground"); the Yagis need their own table. Not measured over sloping ground.
3. Elevated vertical with the base at a quarter of a wavelength: largest gain 2.5 dB under NEC.
4. The floor in the pattern itself (form B), so that the full wave has it too: on sloping ground it moves values below 35 degrees.

Apart, any time: the pattern of the 4 Square from the LU5DX Four Square Array Designer instead of the ideal array factor plus a floor.

