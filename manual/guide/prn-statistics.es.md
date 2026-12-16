# Estadísticas de ángulos de llegada (.PRN)

El diagrama de elevación solo no te dice qué altura de antena es la mejor. También tenés que saber qué ángulos usás de
verdad — y para eso la herramienta lee un archivo de estadística.

## Qué es un archivo .PRN

Un archivo .PRN dice, para un origen y un destino, cuánto del tiempo hace falta cada ángulo de llegada, banda por banda.
La **Figura de mérito** (FOM) se construye con esto: ganancia en cada ángulo, ponderada por cuán seguido hace falta ese
ángulo. Un lóbulo alto que casi nunca se necesita cuenta poco; un lóbulo modesto en el ángulo que usás todas las noches
cuenta mucho.

## De dónde salen los archivos

La fuente clásica es N6BV (el ARRL Antenna Book), los archivos que vienen con HFTA. Existen para una lista fija de
orígenes y siete regiones de destino, y la herramienta no puede distribuirlos — vos cargás los que tengas.

También podés generar los tuyos. Un proyecto compañero, el **LU5DX PRN Generator**, produce la misma estadística para
cualquier origen y destino.

## Tu propia estadística: el PRN Generator

El [LU5DX PRN Generator](https://github.com/LU5DX/lu5dx-prn-generator) produce estadística .PRN abierta para cualquier
origen. Los ángulos salen de VOACAP (método 25, todos los modos, antenas isotrópicas en ambos extremos, las ocho bandas
de HFTA, 12 meses × 24 horas × varios números de manchas solares), y después el modelo se coteja contra lo que de verdad
se escuchó:

- los logs públicos de CQ WW y CQ WPX, contados por banda, hora UTC y zona CQ — solo conteos, sin callsigns;
- los 2.400 millones de spots de CW y RTTY de la Reverse Beacon Network, todos los días desde febrero de 2009.

La corrida de 2026 cubre **9.631 cuadrículas de origen, cada una hacia 146 destinos** (las 40 zonas CQ, con las grandes
divididas — Estados Unidos por estado, Sudamérica en detalle). En 80 m los spots observados completan lo que el modelo no
abre; esas horas agregadas quedan marcadas como de menor confianza en cada archivo, en la fila `Added`.

Cómo conseguirlos: los datos se publican como un **release, separado del código** — el generador es un repositorio, los
archivos otro, en su página de [releases](https://github.com/LU5DX/lu5dx-prn-generator/releases). Un archivo por campo
(las dos primeras letras de tu locator: `GF.zip` para GF05), y adentro, una carpeta por cuadrícula de 4 caracteres con
sus 146 archivos `<origen>-<destino>.PRN` y un README. Bajá tu campo, descomprimilo, abrí tu cuadrícula y cargá los
destinos que quieras en el Terrain Analyzer.

El método y los límites conocidos están escritos en el `docs/METHOD.md` del repositorio.

## Cargar uno

En la pestaña Terreno, debajo de **Ángulos necesarios**, tocá **Cargar .PRN** y elegí el archivo. El gráfico dibuja las
barras de ángulos de llegada detrás del diagrama, y la tabla suma una columna **Figura de mérito**.

## FOM 1–35° y FOM 1–90°

La figura principal suma todos los ángulos de 1° a 90°. HFTA suma solo de 1° a 35°. Para un destino lejano las dos dan lo
mismo, porque todo llega por debajo de 35°. Para uno cercano, buena parte del tiempo los ángulos que necesitás están por
encima de 35°, y las dos figuras difieren. Donde difieren, la herramienta muestra las dos: la de 1° a 35° aparece en la
columna **FOM 1–35°**, y la herramienta ordena por la de rango completo.

## Límites de este paso

Los archivos de N6BV son una lista fija de orígenes y regiones: si tu origen está lejos de un punto de referencia, leé
los resultados con eso en mente. Los archivos del generador tienen sus límites también —ninguno de los dos juegos está
cotejado contra ángulos de llegada medidos, y en 80 m el modelo se sabe que pierde algunos caminos largos entre
hemisferios.
