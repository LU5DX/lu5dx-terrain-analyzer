# Contribuir / Contributing

Gracias por querer aportar. Este archivo dice cómo hacerlo sin pisar lo que ya está andando.

Thank you for contributing. This file says how to do it without stepping on what already works.

---

## Español

### Cómo reportar un problema

Abrí un [issue](https://github.com/LU5DX/lu5dx-terrain-analyzer/issues) y contá:

- qué hiciste (paso a paso),
- qué esperabas y qué pasó,
- si es un cálculo raro: la banda, la antena, la altura, el lugar (coordenadas o locator) y el método
  (rayos u onda completa).

Cuanto más concreto el reporte, más rápido se reproduce.

### Cómo proponer un cambio

Trabajá en una rama, no directo en `main`. Un cambio por commit, con el mensaje en inglés. Antes de
tocar la interfaz o el motor, abrí un issue o comentá: hay reglas que no son evidentes (las de abajo).

### Reglas que conviene conocer

- **Nombres de la interfaz.** Botones, pestañas y campos se toman SOLO de las tablas de textos de
  `index.html` (`T.es` / `T.en`). Nunca se inventa ni se retraduce un nombre. Todo texto visible va en
  esas dos tablas y lo lee la función `t()`.
- **Los tres archivos del corazón.** `index.html`, `engine.js` y `pe-worker.js` son la app. Cuando uno de
  ellos cambia, un workflow actualiza el manual y abre un PR automático (`docs-maintain`); revisalo y
  mergealo, no lo ignores.
- **Documentación.** El manual vive en `manual/` y sus reglas de estilo están en
  [`DOCS_STYLE.md`](DOCS_STYLE.md) — se siguen tanto para escribir a mano como para el mantenimiento
  automático. El inglés es el original (`*.en.md`); el español es la traducción (`*.es.md`), con caché por
  hash. Las capturas se generan con `tools/screenshots.py`, nunca a mano.

### Cómo correr la app

No hay nada que compilar. Serví la carpeta por HTTP para que el cálculo corra en paralelo:

```
python -m http.server 8000
```

y abrí `http://localhost:8000`. Con doble clic sobre `index.html` también anda, más lento.

### Pruebas

- Motor de cálculo: `node tests/engine.test.js`.
- Interfaz (Playwright, sin red): ver [`tests/ui/README.md`](tests/ui/README.md). Setup, una sola vez:

  ```
  pip install playwright pillow
  python -m playwright install chromium
  cd tests/ui
  npm install
  ```

  Después, cada archivo corre solo: `python test_prn_format.py`, `python test_3d_lobe.py`, etc. La interfaz se
  prueba en español, su idioma por defecto.

### Documentación (manual)

Previsualizar en local:

```
pip install -r requirements.txt
mkdocs serve
```

El manual se publica en `/docs/` del mismo sitio, junto con la app.

### Publicación

No hay que pushear nada a `gh-pages` a mano. Un push a `main` dispara `ci.yml`, que corre los tests
(del motor y de interfaz) y, si pasan, arma el sitio (app en la raíz, manual en `/docs/`) y lo publica solo.

### Licencia

GNU GPL v3 ([LICENSE](LICENSE)). Al contribuir, lo hacés bajo esa licencia.

---

## English

### Reporting a problem

Open an [issue](https://github.com/LU5DX/lu5dx-terrain-analyzer/issues) and say:

- what you did, step by step,
- what you expected and what happened,
- if it is an odd calculation: the band, the antenna, the height, the place (coordinates or locator) and the
  method (rays or full wave).

The more concrete the report, the faster it reproduces.

### Proposing a change

Work on a branch, not straight on `main`. One change per commit, message in English. Before touching the
interface or the engine, open an issue or comment: some rules are not obvious (those below).

### Rules worth knowing

- **Interface names.** Buttons, tabs and fields are taken ONLY from the text tables of `index.html`
  (`T.es` / `T.en`). Never invent or re-translate a name. Every visible text lives in those two tables and is
  read by the `t()` function.
- **The three core files.** `index.html`, `engine.js` and `pe-worker.js` are the app. When one of them
  changes, a workflow updates the manual and opens a PR automatically (`docs-maintain`); review it and merge
  it, do not ignore it.
- **Documentation.** The manual lives in `manual/` and its style rules are in
  [`DOCS_STYLE.md`](DOCS_STYLE.md) — followed both for writing by hand and for the automatic maintenance.
  English is the original (`*.en.md`); Spanish is the translation (`*.es.md`), with a hash cache. Screenshots
  are generated with `tools/screenshots.py`, never by hand.

### Running the app

Nothing to build. Serve the folder over HTTP so the calculation runs in parallel:

```
python -m http.server 8000
```

and open `http://localhost:8000`. Double-clicking `index.html` also works, more slowly.

### Tests

- Calculation engine: `node tests/engine.test.js`.
- Interface (Playwright, offline): see [`tests/ui/README.md`](tests/ui/README.md). Setup, once:

  ```
  pip install playwright pillow
  python -m playwright install chromium
  cd tests/ui
  npm install
  ```

  Then each file runs on its own: `python test_prn_format.py`, `python test_3d_lobe.py`, etc. The interface is
  tested in Spanish, its default language.

### Documentation (the manual)

Preview locally:

```
pip install -r requirements.txt
mkdocs serve
```

The manual is published under `/docs/` of the same site, alongside the app.

### Publishing

Nothing is pushed to `gh-pages` by hand. A push to `main` triggers `ci.yml`, which runs the tests
(engine and UI) and, when they pass, assembles the site (app at the root, manual under `/docs/`) and publishes it by itself.

### Licence

GNU GPL v3 ([LICENSE](LICENSE)). By contributing, you do so under that licence.

---

73, Martin LU5DX
