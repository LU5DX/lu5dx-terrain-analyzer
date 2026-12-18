# Arquitectura y API

La herramienta es una página HTML con tres módulos ES, un motor y un worker. Sin build, sin servidor, sin framework. Todo corre en el navegador.

## Los archivos

| Archivo | Qué es |
|---|---|
| `index.html` | El marcado y los estilos de la interfaz. Carga `vendor/leaflet`, `engine.js`, `vendor/purify/purify.min.js`, después `app.js` como módulo ES. |
| `app.js` | La interfaz, el estado y los pools de workers. Importa `GEO` de `geo.js` y los textos de `i18n.js`. |
| `geo.js` | Las ayudas de `GEO` — geodesia, Maidenhead, mar y figura de mérito. |
| `i18n.js` | Las tablas de idioma (`T.es` / `T.en`) y las constantes compartidas. |
| `engine.js` | `TA_ENGINE`: los motores de terreno, los modelos de antena y la geometría. Sin dependencias; corre también en Node. |
| `pe-worker.js` | El web worker que ejecuta `pePattern` fuera del hilo principal. |
| `vendor/leaflet/` | Leaflet 1.9.4, servido desde el mismo sitio. |
| `vendor/purify/` | DOMPurify, usado para limpiar el HTML de los reportes antes de que entre en la página. |

`index.html` carga `engine.js` con `?v=0.90e`. Ese query es el que rompe la caché: cuando cambia `engine.js`, sube el `?v=` para que ningún navegador siga corriendo un motor viejo. Los workers leen la versión de ese mismo `<script src>`, así que no pueden quedar desfasados respecto del motor. La página dice `v0.91` mientras el motor queda en `0.90e` — la v0.91 fue solo interfaz, el motor no se tocó.

## TA_ENGINE

La superficie exportada de `engine.js`:

- `elevationPattern({ xs, zs, h, fMHz, pol, grounds, angles, pattern, ... })` — el método de rayos. Devuelve `{ angles, field, phasor }`.
- `pePattern({ xs, zs, h, fMHz, pol, angles, pattern, sea, farFrom, ground, groundFar, ... })` — el método de onda completa. Misma forma de salida, más `info` con la ventana y el número de pasos.
- `simplify(xs, zs, tol)` — Douglas–Peucker.
- `fresnel`, `transitionF`, `utdD` — las piezas de reflexión y difracción.
- `ANTENNAS`, `GROUND`, `PATTERNS`, `JOIN`, `HIGH` — las tablas y constantes.
- `joinWeight`, `joinField`, `highKeep`, `steepSmall` — el empalme y las reglas del suelo de ángulos altos.

`field[i]` es la magnitud relativa a espacio libre (`1` = espacio libre, `2` = reflexión de suelo perfecta en fase); `phasor[i]` es el mismo campo con su fase, referida al suelo debajo de la antena, de modo que se pueden sumar antenas de un mismo mástil.

## Workers y pools

El trabajo pesado —la onda completa, el lóbulo, el barrido— corre en un pool de web workers, con tope de `min(8, núcleos − 1)` para el lóbulo y el barrido, y `min(6, núcleos − 1)` para la pestaña Terreno. Los resultados se cachean por perfil, antena, altura y frecuencia. El barrido de Destinos aprovecha un hecho del campo lejano: es de banda limitada en la altura de la antena, así que se calcula en nodos de Chebyshev y se interpolan los fasores (error de `0,023 dB` como máximo). Eso es lo que hace viable un barrido de 96 alturas.

## Estado y proyectos

Todo el proyecto es un objeto `S`. Se guarda en el navegador —IndexedDB para los reportes y lóbulos guardados, `localStorage` para las preferencias y los handles de archivo. En Chrome y Edge un proyecto puede quedar atado a un archivo del disco, escrito en cada cambio con la File System Access API; en Firefox y Safari vive en el navegador y se exporta a mano.

## Agregar una antena

Para agregar un tipo: una fila en `ANTENNAS` con `pol`, `gain` y `pattern` (y `zenith` si debe llevar el piso de ángulos altos), más los textos de la interfaz en las tablas de idioma y una entrada en el selector de tipo. La ganancia y el diagrama tienen que salir de un modelo real —NEC, o el Designer—, no de una suposición; la suite de validación es la que los mantiene honestos.

## Agregar una banda

La lista de bandas, la frecuencia, el parseo de `.PRN` y los rangos del barrido tienen que coincidir. Las bandas se identifican por su nombre en metros; `GEO.parsePRN` lee las filas `0` a `90`, así que una banda nueva es sobre todo su frecuencia y su lugar en el barrido.

## Versionado

Cada versión sube el número en `index.html` (cabecera, pie, ambos idiomas) y, si el motor cambió, el `?v=` de `engine.js`. Los workers toman la misma versión de ese `<script src>`, así que hay un solo lugar donde subirla. Las versiones solo de interfaz mantienen el `?v=` del motor — ese es el caso v0.90 / v0.91.