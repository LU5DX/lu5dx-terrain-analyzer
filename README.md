# LU5DX Terrain Analyzer

Herramienta web de una sola página para analizar el efecto del terreno real sobre antenas de HF.
Hermana del [LU5DX Four Square Array Designer](https://github.com/LU5DX/lu5dx-4square-designer).

A single-page web tool to analyse the effect of real terrain on HF antennas.
Sister project of the [LU5DX Four Square Array Designer](https://github.com/LU5DX/lu5dx-4square-designer).

**Abrir / Open:** https://lu5dx.github.io/lu5dx-terrain-analyzer/

**Estado / Status:** v0.69, en desarrollo / work in progress. Español e inglés / Spanish and English.

---

## Español

### Qué hace

Elegís un punto en el mapa y la herramienta baja la elevación del terreno, calcula cómo ese terreno cambia el diagrama de
elevación de tus antenas y lo compara con los ángulos que la propagación realmente necesita hacia cada destino.

**Terreno**

- Mapa (calles o satélite), punto del sitio por clic, coordenadas o locator Maidenhead.
- Vista 360° del relieve alrededor del sitio y perfil del terreno en cualquier azimut, con la distancia al mar.
- Diagrama de elevación de hasta 6 antenas en la misma banda: dipolo, Yagis de 2 a 8 elementos, verticales con radiales
  en el piso o elevados y 4 Square. Cada una con su altura y su torre.
- Stacks: antenas en fase o con la fase que elijas por antena.
- Carga de archivos `.PRN` de N6BV (estadística de ángulos de llegada, los mismos que usa HFTA) y figura de mérito:
  la ganancia ponderada por el tiempo en que se necesita cada ángulo.

**Destinos**

- Varios `.PRN` a la vez (un destino por archivo), varias bandas, con la antena y el lugar de cada banda.
- Barrido de alturas: altura recomendada por destino, las lomas de la curva y una altura única de compromiso, con un peso
  por destino.
- "Determinar el mejor lugar": compara las torres (o los lugares de las verticales) para cada destino.
- Exportación a PDF.

**Planificación**

- Dibujo del lote, torres y antenas sobre el mapa. Cada torre o antena queda como lugar elegible en las otras pestañas,
  con su propio perfil de terreno.

**Reporte guiado**

- Cargás las antenas que hay en cada torre (banda, tipo, altura) y genera de una vez un reporte de cómo rinde la estación
  hacia cada destino: resumen, terreno, diagramas por banda, stacks, agujeros de cobertura y altura recomendada.
- Sale en pantalla y en PDF, con un archivo de datos y un prompt para pasarle a una IA.

Los proyectos se guardan en el navegador; se pueden exportar, importar y compartir con un enlace.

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
- La "Yagi de N elementos" es una antena genérica de tamaño completo con esa ganancia (las de HFTA), igual en todas las bandas; no es un diseño concreto. Por encima de 35° el diagrama de una Yagi depende del diseño: con 6 y 8 elementos puede diferir unos 5 dB entre 35° y 65°. La ganancia del 4 Square es provisoria.
- Por encima de 35,5° el cálculo es con rayos. El terreno cercano (hasta donde queda 5° por debajo de la antena, 200 m como mínimo) se toma con todo el detalle; más lejos se simplifica con una tolerancia de una ducentésima de la distancia. El motivo: un tramo de terreno refleja como un espejo solo si es grande frente a su zona de Fresnel. Una ladera de cientos de metros a menos de un kilómetro lo es, y sus reflejos (y las ondulaciones que dejan en la curva) son reales; los tramos de 30 a 60 m de una montaña a varios kilómetros no lo son, y tratados como espejos llenaban la curva de dientes de varios dB. La ducentésima es empírica: es la que mejor conserva una ladera enfrente y a la vez saca los dientes, entre las que se probaron (cortar el terreno, tolerancias fijas, fracciones de la distancia y de la zona de Fresnel, suavizar el perfil); está medida en `validation/README.md`.
- Más allá de la zona cercana, un tramo empinado que mira hacia la antena y es chico frente a su zona de Fresnel (menos de 0,35 radios de Fresnel visto desde la antena) se saca del terreno de los rayos: no puede hacer de espejo, y el método de rayos le atribuía reflejos falsos de muchos dB. Una ladera grande queda como está.
- Con antenas horizontales a menos de media onda de altura, la ganancia real cambia con la altura por la cercanía del suelo y el cálculo no lo incluye: la diferencia entre alturas puede errar cerca de 1 dB (hasta 1,7 dB con dipolos).
- Sin validar: horizontales por encima de 15 m, verticales por encima de 20 m.
- Una antena a una sola altura es un compromiso. Nada supera tener antenas a distintas alturas.

### Uso local

No hay nada que compilar. Hace falta servir la carpeta por HTTP para que el cálculo corra en paralelo:

```
python -m http.server 8000
```

y abrir `http://localhost:8000`. Abriendo `index.html` con doble clic también funciona, más lento.

Pruebas del motor: `node tests/engine.test.js`.

### Archivos

| Archivo | Contenido |
|---|---|
| `index.html` | La interfaz completa |
| `engine.js` | Motor de cálculo (rayos y onda completa), sin dependencias |
| `pe-worker.js` | Cálculo en paralelo |
| `tests/` | Pruebas del motor |
| `validation/` | Comparaciones contra método de momentos y openhfta, casos reales |
| `HANDOFF.md` | Estado del proyecto, decisiones y hoja de ruta |

---

## English

### What it does

Pick a point on the map and the tool fetches the terrain elevation, works out how that terrain changes the elevation
pattern of your antennas, and compares it with the angles propagation actually needs towards each destination.

**Terrain**

- Map (streets or satellite), site point by click, coordinates or Maidenhead locator.
- 360° view of the relief around the site and the terrain profile on any azimuth, with the distance to the sea.
- Elevation pattern of up to 6 antennas on the same band: dipole, 2 to 8 element Yagis, verticals with ground or elevated
  radials, and a 4 Square. Each with its own height and tower.
- Stacks: antennas in phase, or with a phase of your choice per antenna.
- Loads N6BV `.PRN` files (arrival-angle statistics, the same ones HFTA uses) and gives the figure of merit: the gain
  weighted by the share of the time each angle is needed.

**Destinations**

- Several `.PRN` files at once (one destination per file), several bands, with the antenna and the place of each band.
- Height sweep: recommended height per destination, the humps of the curve and a single compromise height, with a weight
  per destination.
- "Find the best place": compares the towers (or the places of the verticals) for each destination.
- PDF export.

**Planning**

- Draw the lot, towers and antennas on the map. Each tower or antenna becomes a selectable place in the other tabs, with
  its own terrain profile.

**Guided report**

- Enter the antennas on each tower (band, type, height) and it generates in one go a report of how the station performs
  towards each destination: summary, terrain, patterns per band, stacks, coverage holes and recommended height.
- On screen and as a PDF, with a data file and a prompt to hand to an AI.

Projects are saved in the browser; they can be exported, imported and shared with a link.

### How it calculates

Two methods, selectable so that they can be compared:

- **Full wave** (default): wide-angle parabolic equation over the profile as it is. Every antenna over
  real ground, land, and sea on every stretch where there is any (a bay or an island on the way included).
- **Rays**: reflection and diffraction (geometrical optics + UTD) over the simplified profile.

Earth curvature is applied to the profile with a 4/3 effective radius.

### Validation

Both methods are compared against a two-dimensional method of moments, which uses neither rays nor a marching solution.
Rms error of the full wave:

- Horizontal antennas, over two real profiles (Córdoba hills and El Junco, Galápagos), 160 to 15 m: 0.2 to 1.3 dB.
  The ray method reaches 2–4 dB on the same cases.
- Verticals, on 80, 40 and 20 m, over slopes, a hill, a shore at 100 and 300 m and the same real profiles: 0.2 to 0.8 dB.
  With the sea near, the ray method is wrong by up to 8 dB.

Details, cases and the scripts to repeat it are in [`validation/`](validation/README.md).

### Limits worth knowing

- Only the terrain in front is used. Beyond the end of the profile the ground is taken as flat: below 1° the values are
  not reliable.
- The ground is chosen per site (seven kinds, or ε and σ by hand) and applies to all the land of the profile; the sea is found on its own. It cannot be set per stretch.
- Stacks do not include the coupling between antennas.
- Elevation data of about 30 m: two towers less than 30 m apart cannot be told apart.
- The "N-element Yagi" is a generic full-size antenna with that gain (those of HFTA), the same on every band; it is not one particular design. Above 35° the pattern of a Yagi depends on the design: with 6 and 8 elements it can differ by about 5 dB between 35° and 65°. The 4 Square gain is provisional.
- Above 35.5° the calculation is done with rays. The near ground (as far as it lies 5° below the antenna, 200 m at least) is taken in full detail; further away it is simplified with a tolerance of a two-hundredth of the distance. The reason: a stretch of ground reflects like a mirror only if it is large beside its Fresnel zone. A hillside hundreds of metres long less than a kilometre away is, and its reflections (and the ripples they leave on the curve) are real; the 30 to 60 m stretches of a mountain several kilometres away are not, and treated as mirrors they filled the curve with teeth of several dB. The two-hundredth is empirical: of the rules tried (cutting the ground, fixed tolerances, fractions of the distance and of the Fresnel zone, smoothing the profile) it is the one that best keeps a hillside in front while taking the teeth out; it is measured in `validation/README.md`.
- Beyond the near zone, a steep stretch that faces the antenna and is small beside its Fresnel zone (less than 0.35 Fresnel radii as the antenna sees it) is taken out of the ground of the rays: it cannot act as a mirror, and the ray method gave it false reflections of many dB. A large hillside stays as it is.
- With horizontal antennas less than half a wavelength high, the real gain changes with height because the ground is close, and the calculation leaves that out: the difference between heights can be off by about 1 dB (up to 1.7 dB with dipoles).
- Not validated: horizontal antennas above 15 m, verticals above 20 m.
- One antenna at one height is a compromise. Nothing beats antennas at several heights.

### Running it locally

Nothing to build. Serve the folder over HTTP so that the calculation runs in parallel:

```
python -m http.server 8000
```

and open `http://localhost:8000`. Opening `index.html` with a double click also works, more slowly.

Engine tests: `node tests/engine.test.js`.

### Files

| File | Contents |
|---|---|
| `index.html` | The whole interface |
| `engine.js` | Calculation engine (rays and full wave), no dependencies |
| `pe-worker.js` | Parallel calculation |
| `tests/` | Engine tests |
| `validation/` | Comparisons against method of moments and openhfta, real cases |
| `HANDOFF.md` | Project state, decisions and roadmap |

---

## Datos y créditos / Data and credits

- Elevación / Elevation: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles) en AWS Open Data (formato Terrarium),
  leídos desde el navegador, sin cuenta ni clave / read straight from the browser, no account or key.
- Mapas / Maps: [Leaflet](https://leafletjs.com), OpenStreetMap, Esri World Imagery.
- Ángulos de llegada y figura de mérito / Arrival angles and figure of merit: Dean Straw, N6BV (HFTA, ARRL Antenna Book).

## Licencia / Licence

GNU GPL v3. Ver / see [LICENSE](LICENSE).

73, Martin LU5DX
