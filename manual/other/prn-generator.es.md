# LU5DX PRN Generator

Estadística de ángulos de llegada (.PRN) abierta para el Terrain Analyzer — para cualquier origen, hacia 146 destinos.

El Terrain Analyzer pondera el diagrama de elevación por cuán seguido hace falta cada ángulo de llegada. El PRN Generator
hace esa estadística como dato abierto: no estás atado a orígenes y destinos fijos — podés generar la tuya, para
cualquier cuadrícula y cualquier destino.

- **Ángulos de VOACAP**, después cotejados contra la realidad: los logs de CQ WW y CQ WPX y los 2.400 millones de spots
  de la Reverse Beacon Network desde 2009.
- **9.631 cuadrículas de origen × 146 destinos** — las 40 zonas CQ, con las grandes divididas (Estados Unidos por
  estado, Sudamérica en detalle).
- **Publicado como release, separado del código**: un archivo por campo (las dos primeras letras del locator), cada uno
  con una carpeta por cuadrícula de 4 caracteres y sus 146 archivos.

Repositorio: <https://github.com/LU5DX/lu5dx-prn-generator>

Archivos: <https://github.com/LU5DX/lu5dx-prn-generator/releases>

Método y límites: `docs/METHOD.md` en el repositorio.
