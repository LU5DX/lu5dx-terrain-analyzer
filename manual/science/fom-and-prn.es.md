# Figura de mérito y .PRN

Un diagrama de elevación pelado te dice dónde están los lóbulos. No te dice si esos lóbulos sirven. La estadística de
ángulos de llegada —los archivos `.PRN`— cierra esa brecha, y la figura de mérito convierte ambas cosas en un número.

## Los archivos .PRN

Un archivo `.PRN` es la estadística de ángulos de llegada de HFTA (N6BV) para un cuadrado de origen: 91 valores por
banda, el porcentaje del tiempo en que las señales llegan a cada grado entero de elevación de `0°` a `90°`. Salen de los
archivos de ARRL / N6BV; la herramienta los lee pero no los distribuye — cada operador carga los suyos.

La herramienta lee las filas `0` a `90`, saltea las filas `Modes` y `Added` de los archivos nuevos, y toma el código de
destino del nombre del archivo. Se puede cargar una carpeta entera de una vez, un archivo por destino.

## La figura de mérito

La figura de mérito es la suma ponderada por potencia del diagrama contra esa estadística. Para cada grado entero, la
ganancia en dBi se pasa a potencia lineal, se multiplica por la parte del tiempo en que ese ángulo hace falta, y los
productos se suman:

\[
\text{FOM} = 10 \log_{10}\left( \sum_{a} p_a \cdot 10^{\,G(a)/10} \right)
\]

`G(a)` es la ganancia a la elevación `a` en dBi y `p_a` la parte del tiempo en ese ángulo. El resultado está en dBi. Es
una suma de potencia, no un promedio: la suma no se divide por la parte total, tal como lo hace HFTA.

## Dos rangos

La herramienta lleva dos figuras lado a lado:

- **1 a 35 grados** — la convención de HFTA. Es lo que HFTA reporta, y lo que la herramienta usaba para ordenar.
- **1 a 90 grados** — la propia de la herramienta, desde la v0.90, la que ahora usa para ordenar.

Son el mismo número siempre que la estadística no tenga nada por encima de `35°`. Difieren solo para destinos cercanos,
donde parte del tiempo cae por encima de `35°`. Donde difieren, se muestran las dos.

## Para qué se usa la figura

En todo lugar donde la herramienta ordena algo —la tabla de comparación, la mejor altura, el ranking de torres, los
agujeros del reporte guiado— usa la figura de mérito. Los pesos por destino son los tuyos, de `0` a `10`, así que "la
mejor altura" significa "la mejor para los destinos con los que de verdad trabajás".

## Qué vigilar

- Una figura de mérito puede errar `1` a `3 dB` en terreno que cae empinado desde el pie de la antena, y la comparación
  entre alturas también se ve afectada. La herramienta avisa de eso.
- Un destino sin nada por debajo de `35°` ahora tiene figura igual; antes no tenía fila.
