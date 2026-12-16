# Modelos de antena

Cada antena de la herramienta es una fuente puntual a una altura, con una ganancia en espacio libre y un diagrama en el
plano vertical. Las ganancias de las Yagi son las que usa HFTA, así que los resultados se pueden comparar con él
directamente.

| Tipo | Polarización | Ganancia en espacio libre (dBi) | Diagrama |
|---|---|---|---|
| Dipolo | horizontal | 2,15 | uniforme en el plano vertical |
| Delta loop (onda completa, vértice arriba) | horizontal | 2,93 | cae despacio a 0,76 en el cenit |
| Yagi, 2 el | horizontal | 5,5 | cos^p, media potencia a 120° |
| Yagi, 3 el | horizontal | 7,0 | cos^p, media potencia a 100° |
| Yagi, 4 el | horizontal | 8,5 | cos^p, media potencia a 90° |
| Yagi, 5 el | horizontal | 9,5 | cos^p, media potencia a 80° |
| Yagi, 6 el | horizontal | 11,0 | cos^p, media potencia a 72° |
| Yagi, 8 el | horizontal | 12,0 | cos^p, media potencia a 62° |
| Vertical (al piso o elevada) | vertical | −0,86 | cos(ángulo) |
| 4 Square (radiales elevados) | vertical | 4,69 | cos(ángulo) × factor de arreglo |

## El dipolo horizontal

Visto de frente, un dipolo horizontal es uniforme en el plano vertical, así que su diagrama es plano y su ganancia es
`2,15 dBi`. También es la referencia contra la que se escalan los valores del campo: `1,0` en la salida es este dipolo
en espacio libre.

## La delta loop

Una delta loop de onda completa, vértice arriba, alimentada en el centro de la base, polarización horizontal, de frente
al azimut. Los números salen de un modelo NEC-2 en espacio libre (perímetro `1,05` longitudes de onda, triángulo `0,30`
longitudes de onda de alto): `2,93 dBi`, un diagrama que cae a `0,76` en el cenit, y un centro de radiación `0,081`
longitudes de onda sobre la base. La altura que cargás es la de la base; el motor le suma el centro encima.

## Las Yagi

Cada Yagi es una forma `cos^p` ajustada a un ancho de haz de media potencia: el diagrama cae a mitad de potencia en el
ángulo de la tabla, y a cero en el cenit. Las ganancias `5,5` a `12,0 dBi` son las de HFTA. La ganancia de 6 y 8
elementos y el ancho de haz de 8 son estimaciones, no un diseño concreto.

Una Yagi real no irradia nada hacia arriba, así que por encima de `35,5°` se agrega un piso en potencia que sube hasta un
nivel en el cenit —`-5`, `-8`, `-11`, `-13`, `-13` y `-14 dB` por debajo de frente, para 2 a 8 elementos, sacados de
modelos NEC con la misma ganancia. Hasta `35,5°` el diagrama no cambia. Este piso deja los lóbulos altos dentro de
`1 dB` de NEC para 2 a 4 elementos; para 6 y 8 elementos los ángulos altos son lóbulos laterales que se mueven con el
diseño, y ninguna curva única sirve para dos diseños.

## Las verticales

Una vertical de cuarto de onda y su imagen en el suelo forman un dipolo que irradia a la mitad del espacio, así que la
ganancia es `2,15 − 3,01 = −0,86 dBi` y el diagrama es `cos(ángulo)`. La vertical al piso y la de radiales elevados
comparten el mismo modelo; la diferencia entre las dos es real pero no está metida en el diagrama.

## El 4 Square

Cuatro verticales en un cuadrado de cuarto de onda, disparando por la diagonal con fases `0 / −90 / −90 / −180` grados.
Visto por la diagonal el factor de arreglo es `2 (1 + sin(k d cos a))` con `d = λ/(4√2)`, que es real, así que el arreglo
mantiene un único centro de fase. La ganancia es `5,4 dB` sobre una vertical a `20°` de elevación con corrientes ideales
— la cifra del LU5DX Four Square Array Designer. No se modela acoplamiento mutuo; el aviso de espaciado chico cubre lo
que eso deja afuera.

## El lóbulo 3D

En la vista 3D el diagrama del plano vertical se multiplica por una forma en azimut: un ancho de haz y un frente/espalda
para los dipolos y las Yagi, una forma `cos²` para la delta loop, omnidireccional para las verticales, y los `100°` /
`22,8 dB` del Designer para el 4 Square. Fuera del haz principal es una aproximación, no un diagrama tridimensional
exacto.

## Referencias

- HFTA y el ARRL Antenna Book — las ganancias de las Yagi.
- NEC-2 — la delta loop, los niveles del cenit y las formas en azimut.
- El LU5DX Four Square Array Designer — la ganancia del 4 Square.
