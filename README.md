# LU5DX Terrain Analyzer

A single-page web tool to analyse the effect of real terrain on HF antennas.

**Try the tool:** [lu5dx.github.io/lu5dx-terrain-analyzer](https://lu5dx.github.io/lu5dx-terrain-analyzer/)

**Status:** v0.91, in development. English and Spanish.

## Sister apps

- **[LU5DX PRN Generator](https://lu5dx.github.io/lu5dx-prn-generator/)** — the `.PRN` arrival-angle statistics this
  tool loads, generated with VOACAP and checked against contest logs and the Reverse Beacon Network. The Terrain
  Analyzer reads its files directly.
  · [Open the app](https://lu5dx.github.io/lu5dx-prn-generator/) · [The method, end to end](https://github.com/LU5DX/lu5dx-prn-generator/blob/main/docs/METHOD.md) · [Repo](https://github.com/LU5DX/lu5dx-prn-generator)
- **[LU5DX Four Square Array Designer](https://lu5dx.github.io/lu5dx-4square-designer/)** — designs a 4-Square array.
  · [Open the app](https://lu5dx.github.io/lu5dx-4square-designer/) · [Repo](https://github.com/LU5DX/lu5dx-4square-designer)

---

## What it does

Pick a point on the map and the tool fetches the terrain elevation, works out how that terrain changes the elevation
pattern of your antennas, and compares it with the angles propagation actually needs towards each destination.

**Terrain**

- Map (streets or satellite), site point by click, coordinates or Maidenhead locator.
- 360° view of the relief around the site and the terrain profile on any azimuth, with the distance to the sea.
- Elevation pattern of up to 6 antennas on the same band: dipole, 2 to 8 element Yagis, verticals with ground or elevated
  radials, and a 4 Square. Each with its own height and tower.
- Stacks: antennas in phase, or with a phase of your choice per antenna.
- Patterns and charts go up to 90° of elevation; the view is 0° to 35° or 0° to 90°.
- Loads `.PRN` files of arrival-angle statistics: those of N6BV (1° to 35°, the same ones HFTA uses) and the 90-row ones
  of the [PRN Generator](https://lu5dx.github.io/lu5dx-prn-generator/). Figure of merit: the gain weighted by the share
  of the time each angle is needed, over the whole range; when it differs, the same figure from 1° to 35° is shown beside it.
- A band of variation around each curve: how much the calculation changes between neighbouring angles, within the 1.25°
  each point averages.

**Destinations**

- Several `.PRN` files at once (one destination per file), several bands, with the antenna and the place of each band.
- Knows the 146 destinations of the PRN Generator files and places each one with its azimuth; up to 24 per project.
- Height sweep: recommended height per destination, the humps of the curve and a single compromise height, with a weight
  per destination.
- "Find the best place": compares the towers (or the places of the verticals) for each destination.
- PDF export.

**Station**

- Draw the lot, towers, masts and verticals on the map. Each one becomes a selectable place in the other tabs, with
  its own terrain profile.
- The antennas of the station, per band. One set of antennas per band in Terrain and in 3D, brought from the Station
  or taken to it; from Destinations, the recommended height is taken to the Station with a button.

**3D**

- The terrain in 3D around the site, with the paths towards the destinations.
- 3D lobe of an antenna or a stack over the real terrain: 72 bearings, 1° to 90° of elevation, with the antenna aimed at
  one azimuth or turned to each bearing. Table of the peak gain per bearing, the unrolled lobe and a comparison between
  antennas.

**Guided report**

- Enter the antennas on each tower (band, type, height) and it generates in one go a report of how the station performs
  towards each destination: summary, terrain, patterns per band, stacks, coverage holes and recommended height.
- On screen and as a PDF, with a data file and a prompt to hand to an AI.

Projects are saved in the browser and shared with a link. In Chrome and Edge each project can be tied to a file on the
disk, where every change is written by itself; in Firefox and Safari they are exported and imported by hand. Opening a
file never doubles or replaces a project without asking.

The elevation pattern, and the chart and table of the lobe, can be moved to a window of their own, for a second monitor.

## How it calculates

Two methods, selectable so that they can be compared:

- **Full wave** (default): wide-angle parabolic equation over the profile as it is. Every antenna over
  real ground, land, and sea on every stretch where there is any (a bay or an island on the way included).
- **Rays**: reflection and diffraction (geometrical optics + UTD) over the simplified profile.

Earth curvature is applied to the profile with a 4/3 effective radius.

## Validation

Both methods are compared against a two-dimensional method of moments, which uses neither rays nor a marching solution.
Rms error of the full wave:

- Horizontal antennas, over two real profiles (Córdoba hills and El Junco, Galápagos), 160 to 15 m: 0.2 to 1.3 dB.
  The ray method reaches 2–4 dB on the same cases.
- Verticals, on 80, 40 and 20 m, over slopes, a hill, a shore at 100 and 300 m and the same real profiles: 0.2 to 0.8 dB.
  With the sea near, the ray method is wrong by up to 8 dB.

Details, cases and the scripts to repeat it are in [`validation/`](validation/README.md).

## Limits worth knowing

- Only the terrain in front is used. Beyond the end of the profile the ground is taken as flat: below 1° the values are
  not reliable.
- The ground is chosen per site (seven kinds, or ε and σ by hand) and applies to all the land of the profile; the sea is found on its own. It cannot be set per stretch.
- Stacks do not include the coupling between antennas.
- Elevation data of about 30 m: two towers less than 30 m apart cannot be told apart.
- The "N-element Yagi" is a generic full-size antenna with that gain (those of HFTA), the same on every band; it is not one particular design. Above 35° the pattern of a Yagi depends on the design: against a NEC model of the same gain, between 35° and 65° it differs by up to 0.5 dB with 2, 3 and 4 elements, 2.4 dB with 5, 5.6 dB with 6 and 6.3 dB with 8. Against a design with more gain than the generic one the difference is larger: 8.6 to 13 dB from 3 to 8 elements (0.4 dB with 2 elements). The 4 Square gain is provisional.
- Above 35.5° the calculation is done with rays. The near ground (as far as it lies 5° below the antenna, 200 m at least) is taken in full detail; further away it is simplified with a tolerance of a two-hundredth of the distance. The reason: a stretch of ground reflects like a mirror only if it is large beside its Fresnel zone. A hillside hundreds of metres long less than a kilometre away is, and its reflections (and the ripples they leave on the curve) are real; the 30 to 60 m stretches of a mountain several kilometres away are not, and treated as mirrors they filled the curve with teeth of several dB. The two-hundredth is empirical: of the rules tried (cutting the ground, fixed tolerances, fractions of the distance and of the Fresnel zone, smoothing the profile) it is the one that best keeps a hillside in front while taking the teeth out; it is measured in `validation/README.md`.
- Beyond the near zone, a steep stretch that faces the antenna and is small beside its Fresnel zone (less than 0.35 Fresnel radii as the antenna sees it) is taken out of the ground of the rays: it cannot act as a mirror, and the ray method gave it false reflections of many dB. A large hillside stays as it is.
- With horizontal antennas less than half a wavelength high, the real gain changes with height because the ground is close, and the calculation leaves that out: the difference between heights can be off by about 1 dB (up to 1.7 dB with dipoles).
- Steep foot: where the ground falls 8° or more close to the foot of the antenna, the calculation loses accuracy. The pattern and the figure of merit can be off by several dB, above 20° most of all, and so can the comparison between heights. The tool says so in Terrain and in the 3D lobe.
- From a summit with mountains around, the lobe above 36° can show false peaks of several dB. They come from a large steep face several kilometres away, or from a small rise inside the near ground: there the ray method gives 5 to 15 dB too much against the method of moments (D4C, on 10 m). It is measured in [`validation/README.md`](validation/README.md), "Known limits of the rays above 35.5 degrees".
- Off the bearing of the antenna, the 3D lobe of a dipole or a Yagi uses the shape of an antenna of half-wave elements, with the vertically polarised part over flat ground and a nominal front-to-back ratio. Verticals, the 4 Square and the delta loop use another shape: their cut at the horizon, fading towards the zenith.
- No validation cases: the full wave with horizontal antennas on 12 and 10 m, and with verticals on the bands above 20 m. On 10 m there are cases against the method of moments only for the rays above 36° (D4C).
- One antenna at one height is a compromise. Nothing beats antennas at several heights.

## Running it locally

Nothing to build. Serve the folder over HTTP so the ES modules and the parallel calculation load:

```
python -m http.server 8000
```

and open `http://localhost:8000`. (The app is ES modules, so it no longer runs by double-clicking `index.html`.)

Engine tests: `node tests/engine.test.js`. Interface tests, offline, in `tests/ui/` (how to run them, in
[`tests/ui/README.md`](tests/ui/README.md)); one of them compares patterns, figures of merit and the height sweep below
35° with the numbers of v0.89.

## Files

| File | Contents |
|---|---|
| `index.html` | The interface markup and styles |
| `app.js` | The interface, the state and the worker pools |
| `geo.js` | Geodesy, Maidenhead, sea and figure-of-merit helpers |
| `i18n.js` | The language tables (English and Spanish) |
| `engine.js` | Calculation engine (rays and full wave), no dependencies |
| `pe-worker.js` | Parallel calculation |
| `vendor/` | Vendored Leaflet and DOMPurify |
| `tests/` | Engine and interface tests |
| `validation/` | Comparisons against method of moments and openhfta, real cases |

---

<details>
<summary>Español</summary>

## Qué hace

Elegís un punto en el mapa y la herramienta baja la elevación del terreno, calcula cómo ese terreno cambia el diagrama de
elevación de tus antenas y lo compara con los ángulos que la propagación realmente necesita hacia cada destino.

**Terreno**

- Mapa (calles o satélite), punto del sitio por clic, coordenadas o locator Maidenhead.
- Vista 360° del relieve alrededor del sitio y perfil del terreno en cualquier azimut, con la distancia al mar.
- Diagrama de elevación de hasta 6 antenas en la misma banda: dipolo, Yagis de 2 a 8 elementos, verticales con radiales
  en el piso o elevados y 4 Square. Cada una con su altura y su torre.
- Stacks: antenas en fase o con la fase que elijas por antena.
- Los diagramas y los gráficos llegan a 90° de elevación; la vista se elige de 0° a 35° o de 0° a 90°.
- Carga de archivos `.PRN` de estadística de ángulos de llegada: los de N6BV (1° a 35°, los mismos que usa HFTA) y los
  de 90 filas del [PRN Generator](https://lu5dx.github.io/lu5dx-prn-generator/). Figura de mérito: la ganancia ponderada por el tiempo en que se necesita
  cada ángulo, sobre todo el rango; cuando difiere, se muestra al lado la misma cuenta de 1° a 35°.
- Franja de variación alrededor de cada curva: cuánto cambia el cálculo entre ángulos vecinos, dentro de los 1,25° que
  promedia cada punto.

**Destinos**

- Varios `.PRN` a la vez (un destino por archivo), varias bandas, con la antena y el lugar de cada banda.
- Reconoce los 146 destinos de los archivos del PRN Generator y ubica cada uno con su azimut; hasta 24 por proyecto.
- Barrido de alturas: altura recomendada por destino, las lomas de la curva y una altura única de compromiso, con un peso
  por destino.
- "Determinar el mejor lugar": compara las torres (o los lugares de las verticales) para cada destino.
- Exportación a PDF.

**Estación**

- Dibujo del lote, torres, mástiles y verticales sobre el mapa. Cada uno queda como lugar elegible en las otras pestañas,
  con su propio perfil de terreno.
- Las antenas que hay en la estación, por banda. Un juego de antenas por banda en Terreno y en 3D, que se trae de la
  Estación o se lleva a ella; desde Destinos, la altura recomendada se lleva a la Estación con un botón.

**3D**

- El terreno en 3D alrededor del sitio, con los trayectos hacia los destinos.
- Lóbulo 3D de una antena o de un stack sobre el terreno real: 72 rumbos, de 1° a 90° de elevación, con la antena
  apuntada a un azimut o girándola a cada rumbo. Tabla de la ganancia máxima por rumbo, el lóbulo desenrollado y
  comparación entre antenas.

**Reporte guiado**

- Cargás las antenas que hay en cada torre (banda, tipo, altura) y genera de una vez un reporte de cómo rinde la estación
  hacia cada destino: resumen, terreno, diagramas por banda, stacks, agujeros de cobertura y altura recomendada.
- Sale en pantalla y en PDF, con un archivo de datos y un prompt para pasarle a una IA.

Los proyectos se guardan en el navegador y se comparten con un enlace. En Chrome y Edge cada proyecto puede quedar atado
a un archivo del disco, donde cada cambio se escribe solo; en Firefox y Safari se exportan e importan a mano. Abrir un
archivo nunca duplica ni pisa un proyecto sin preguntar.

El diagrama de elevación y el gráfico y la tabla del lóbulo se pueden sacar a una ventana propia, para un segundo monitor.

### Cómo calcula

Dos métodos, elegibles para comparar:

- **Onda completa** (por defecto): ecuación parabólica de ángulo ancho sobre el perfil tal como es. Todas las
  antenas sobre suelo real, con tierra, y mar en cada tramo donde lo hay (una bahía o una isla en el camino incluidas).
- **Rayos**: reflexión y difracción (óptica geométrica + UTD) sobre el perfil simplificado.

La curvatura terrestre se aplica al perfil con radio efectivo 4/3.

### Validación

Los dos métodos se comparan contra un método de momentos en dos dimensiones, que no usa rayos ni marcha por pasos.
Error rms de la onda completa:

- Horizontales, sobre dos perfiles reales (sierras de Córdoba y El Junco, Galápagos), de 160 a 15 m: 0,2 a 1,3 dB.
  El método de rayos llega a 2–4 dB en los mismos casos.
- Verticales, en 80, 40 y 20 m, sobre pendientes, una loma, costa a 100 y 300 m y los mismos perfiles reales: 0,2 a
  0,8 dB. Con mar cerca el método de rayos se equivoca hasta 8 dB.

El detalle, los casos y los scripts para repetirlo están en [`validation/`](validation/README.md).

### Límites que conviene conocer

- Usa solo el terreno hacia adelante. Más allá del final del perfil el suelo se supone plano: por debajo de 1° los valores
  son poco confiables.
- El suelo se elige por lugar (siete tipos o ε y σ a mano) y vale para toda la tierra del perfil; el mar se detecta solo. No se puede cambiar por tramo.
- Los stacks no incluyen el acoplamiento entre antenas.
- Datos de elevación de unos 30 m: dos torres a menos de 30 m entre sí son indistinguibles.
- La "Yagi de N elementos" es una antena genérica de tamaño completo con esa ganancia (las de HFTA), igual en todas las bandas; no es un diseño concreto. Por encima de 35° el diagrama de una Yagi depende del diseño: contra un modelo NEC de la misma ganancia, entre 35° y 65° difiere hasta 0,5 dB con 2, 3 y 4 elementos, 2,4 dB con 5, 5,6 dB con 6 y 6,3 dB con 8. Contra un diseño de más ganancia que la genérica la diferencia es mayor: de 8,6 a 13 dB entre 3 y 8 elementos (con 2 elementos, 0,4 dB). La ganancia del 4 Square es provisoria.
- Por encima de 35,5° el cálculo es con rayos. El terreno cercano (hasta donde queda 5° por debajo de la antena, 200 m como mínimo) se toma con todo el detalle; más lejos se simplifica con una tolerancia de una ducentésima de la distancia. El motivo: un tramo de terreno refleja como un espejo solo si es grande frente a su zona de Fresnel. Una ladera de cientos de metros a menos de un kilómetro lo es, y sus reflejos (y las ondulaciones que dejan en la curva) son reales; los tramos de 30 a 60 m de una montaña a varios kilómetros no lo son, y tratados como espejos llenaban la curva de dientes de varios dB. La ducentésima es empírica: es la que mejor conserva una ladera enfrente y a la vez saca los dientes, entre las que se probaron (cortar el terreno, tolerancias fijas, fracciones de la distancia y de la zona de Fresnel, suavizar el perfil); está medida en `validation/README.md`.
- Más allá de la zona cercana, un tramo empinado que mira hacia la antena y es chico frente a su zona de Fresnel (menos de 0,35 radios de Fresnel visto desde la antena) se saca del terreno de los rayos: no puede hacer de espejo, y el método de rayos le atribuía reflejos falsos de muchos dB. Una ladera grande queda como está.
- Con antenas horizontales a menos de media onda de altura, la ganancia real cambia con la altura por la cercanía del suelo y el cálculo no lo incluye: la diferencia entre alturas puede errar cerca de 1 dB (hasta 1,7 dB con dipolos).
- Pie en pendiente: donde el terreno cae 8° o más cerca del pie de la antena, el cálculo pierde exactitud. El diagrama y la figura de mérito pueden errar varios dB, sobre todo por encima de 20°, y la comparación entre alturas también. La herramienta lo avisa en Terreno y en el lóbulo 3D.
- Desde una cumbre con montañas alrededor, el lóbulo por encima de 36° puede mostrar picos falsos de varios dB. Aparecen con una cara empinada grande a varios kilómetros o con una subida chica dentro del terreno cercano: ahí el método de rayos da entre 5 y 15 dB de más contra el método de momentos (D4C, en 10 m). Está medido en [`validation/README.md`](validation/README.md), "Known limits of the rays above 35.5 degrees".
- Fuera del rumbo de la antena, el lóbulo 3D de un dipolo o de una Yagi usa la forma de una antena de elementos de media onda, con la parte de polarización vertical sobre suelo plano y una relación frente/espalda nominal. Las verticales, el 4 Square y la delta loop usan otra forma: su corte en el horizonte, que se apaga hacia el cenit.
- Sin casos de validación: la onda completa con antenas horizontales en 12 y 10 m, y con verticales en las bandas por encima de 20 m. En 10 m hay casos contra el método de momentos solo para los rayos por encima de 36° (D4C).
- Una antena a una sola altura es un compromiso. Nada supera tener antenas a distintas alturas.

### Uso local

No hay nada que compilar. Hace falta servir la carpeta por HTTP para que los módulos ES y el cálculo corran en paralelo:

```
python -m http.server 8000
```

y abrir `http://localhost:8000`. (La app son módulos ES, así que ya no abre con doble clic en `index.html`.)

Pruebas del motor: `node tests/engine.test.js`. Pruebas de la interfaz, sin red, en `tests/ui/` (cómo correrlas, en
[`tests/ui/README.md`](tests/ui/README.md)); una de ellas compara diagramas, figuras de mérito y barrido de alturas por
debajo de 35° contra los números de la v0.89.

### Archivos

| Archivo | Contenido |
|---|---|
| `index.html` | El marcado y los estilos de la interfaz |
| `app.js` | La interfaz, el estado y los pools de workers |
| `geo.js` | Geodesia, Maidenhead, mar y ayudas de figura de mérito |
| `i18n.js` | Las tablas de idioma (inglés y español) |
| `engine.js` | Motor de cálculo (rayos y onda completa), sin dependencias |
| `pe-worker.js` | Cálculo en paralelo |
| `vendor/` | Leaflet y DOMPurify vendedados |
| `tests/` | Pruebas del motor y de la interfaz |
| `validation/` | Comparaciones contra método de momentos y openhfta, casos reales |

</details>

---

## Data and credits

- Elevation: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles) on AWS Open Data (Terrarium format),
  read straight from the browser, no account or key.
- Maps: [Leaflet](https://leafletjs.com), OpenStreetMap, Esri World Imagery.
- Arrival angles and figure of merit: Dean Straw, N6BV (HFTA, ARRL Antenna Book).

## Licence

GNU GPL v3. See [LICENSE](LICENSE).

73, Martin LU5DX
