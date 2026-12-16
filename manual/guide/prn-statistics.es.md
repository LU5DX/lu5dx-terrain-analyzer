# Estadísticas de ángulo de llegada (.PRN)

El diagrama de elevación solo no te dice qué altura de antena es la mejor. También necesitás saber qué ángulos usás
de verdad — y para eso la herramienta lee un archivo de estadísticas.

## Qué es un archivo .PRN

Un archivo .PRN dice, para un origen y un destino, qué porcentaje del tiempo hace falta cada ángulo de llegada, banda por banda.
La **Figura de mérito** (FOM) se arma con esto: ganancia en cada ángulo, ponderada por cuánto se necesita ese ángulo. Un
lóbulo alto que casi nunca hace falta cuenta poco; un lóbulo modesto en el ángulo que usás todas las noches cuenta mucho.

## De dónde salen los archivos

La fuente clásica es N6BV (el ARRL Antenna Book), los archivos que vienen con HFTA. Existen para una lista fija de
orígenes y siete regiones de destino, y la herramienta no los puede incluir — cargá los que tengas.

También podés generar los tuyos. Un proyecto compañero, el **LU5DX PRN Generator**, produce las mismas estadísticas para
cualquier origen y destino.

## Tus propias estadísticas: el PRN Generator

El [LU5DX PRN Generator](https://github.com/LU5DX/lu5dx-prn-generator) produce estadísticas .PRN abiertas para cualquier origen.
Los ángulos salen de VOACAP (Método 25, todos los modos, antenas isotrópicas en ambos extremos, las ocho bandas de HFTA, 12 meses ×
24 horas × varios números de manchas solares), y después el modelo se contrasta contra lo que realmente se escuchó:

- los logs públicos de CQ WW y CQ WPX, contados por banda, hora UTC y zona CQ — solo conteos, sin indicativos;
- los 2.400 millones de spots de CW y RTTY del Reverse Beacon Network, todos los días desde febrero de 2009.

La corrida 2026 cubre **9.631 cuadrados de origen, cada uno hacia 146 destinos** (las 40 zonas CQ, con las grandes divididas
más — Estados Unidos por estado, Sudamérica en detalle). En 80 m los spots observados completan lo que el modelo no abre; esas horas
agregadas están marcadas como de menor confianza en cada archivo, en la fila `Added`.

Cómo conseguirlos: los datos se publican como un **release, separado del código** — el generador es un repositorio, los
archivos otro, en su página de [releases](https://github.com/LU5DX/lu5dx-prn-generator/releases). Un archivo por campo
(las dos primeras letras de tu locator: `GF.zip` para GF05), y adentro, una carpeta por cuadrado de 4 caracteres con sus 146
archivos `<origin>-<destination>.PRN` y un README. Bajá tu campo, descomprimilo, abrí tu cuadrado y cargá los
destinos que quieras en el Terrain Analyzer.

El método y los límites conocidos están escritos en el `docs/METHOD.md` del repositorio.

## Cargá uno

En el tab Terreno, bajo **Ángulos necesarios**, tocá **Cargar .PRN** y elegí el archivo. El gráfico dibuja las barras de ángulo de llegada
detrás del diagrama, y la tabla suma una columna **Figura de mérito**. El **?** al lado de **Ángulos necesarios** abre
las mismas dos fuentes.

## FOM 1–35° y FOM 1–90°

La figura principal suma todos los ángulos de 1° a 90°. HFTA suma solo de 1° a 35°. Para un destino lejano las dos dan la misma
respuesta, porque todo llega por debajo de 35°. Para uno cercano, buena parte del tiempo los ángulos que necesitás están por encima de
35°, y las dos figuras difieren. Donde difieren, la herramienta muestra las dos: la figura de 1° a 35° aparece en la columna **FOM
1–35°**, y la herramienta ordena por la de rango completo.

## Límites de este paso

Los archivos N6BV son una lista fija de orígenes y regiones: si tu origen está lejos de un punto de referencia, leé los resultados
con eso en mente. Los archivos del generador también tienen sus límites — ninguno de los dos juegos se contrasta contra ángulos de llegada
medidos, y en 80 m se sabe que el modelo pierde algunos trayectos largos interhemisféricos.