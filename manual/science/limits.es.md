# Límites de validez

Esta página es la lista honesta. Es lo que la app ya te dice, todo en un lugar. Si algo no está cubierto por el cálculo,
está acá.

## El método de onda completa

- Suelo real para todas las antenas, pero un solo tipo de suelo para toda la tierra del perfil; el mar se maneja como
  tramos.
- Solo terreno hacia adelante. El terreno detrás de la antena no se modela; la herramienta avisa cuando sube lo bastante
  como para importar.
- Más allá del último punto del perfil el suelo sigue plano, así que por debajo de `1°` los valores son poco confiables.

## Qué está validado

- Antenas horizontales de `3,65` a `28,4 MHz` y hasta `240 m` de altura (unas 6 longitudes de onda).
- Verticales con la base hasta `10 m`.
- El 4 Square como una fuente en su centro.
- Casos difíciles, conocidos y medidos: un barranco a menos de una longitud de onda (`1,2` a `1,7 dB`), una ladera de
  `20°` a `35°` debajo de la antena (`1,6` a `1,7 dB` por encima de `20°`).

## Terreno que cae empinado desde el pie

Este es el punto débil. Cuando el suelo cae `8°` o más en los primeros `3 × altura + 1 longitud de onda` (30 m como
mínimo), el diagrama entre `21°` y `35°` y la figura de mérito pierden precisión —hasta `3 dB`, y la comparación entre
alturas también se ve afectada. En una pendiente de `14°` a `21°` el error es `1,6 dB` de mediana, `2,5 dB` de peor caso.
La herramienta avisa donde sea que aplique: la pestaña Terreno, el barrido de alturas, el reporte guiado y el lóbulo 3D.

## El empalme entre los métodos

La onda completa y los rayos se traspasan entre `35,5°` y `40°`. Donde el terreno es empinado al pie, los dos métodos no
coinciden ahí, y la curva puede mostrar un escalón dentro de esa franja. El aviso lo nombra; es un límite conocido, no un
bug.

## Los rayos por encima de 35,5°

- El suelo lejano se simplifica a un doscientosavo de la distancia. Una ladera real de frente refleja y queda; un tramo
  chico de una montaña a varios kilómetros se fusiona, porque pondría dientes de varios dB en la curva.
- Una corrida lejana de tramos más angosta que `0,35` radios de Fresnel se saca entera. Esto quita picos falsos pero no
  agarra todo: en un sitio en la cima el lóbulo puede mostrar hojas por encima de `36°` en algunos rumbos.
- El diagrama de las Yagi por encima de `35,5°` es una forma `cos^p` con un piso hacia el cenit; para 6 y 8 elementos los
  ángulos altos son lóbulos laterales que se mueven con el diseño.

## Las antenas

- Los stacks se suman como fasores sin acoplamiento mutuo. El aviso arranca en `0,67` longitudes de onda de espaciado.
- Las antenas son fuentes puntuales con su propio diagrama. La delta loop sale de NEC; las demás son formas analíticas.
- La ganancia de la Yagi de 2 elementos es `5,5 dBi` (la cifra de HFTA); los diseños reales van de `6,1` a `6,3 dBi`.
- El lóbulo 3D es un diagrama de plano vertical por una forma típica de azimut; fuera del haz principal es aproximado.

## Los datos y la plataforma

- Los datos de elevación llegan cada ~30 m. Torres a menos de ~30 m entre sí son indistinguibles, y los primeros cientos
  de metros alrededor de la torre se conocen a esa resolución.
- La herramienta depende de AWS Terrain Tiles para la elevación. Leaflet se sirve desde el mismo sitio, así que el mapa
  no necesita otro servidor. Sin red, no hay elevación.
- La estadística de llegada `.PRN` es la de los archivos de ARRL / N6BV, cargada por el usuario; la herramienta no la
  distribuye.

## Lo que la herramienta no es

No es un predictor de propagación. Te dice cómo el terreno moldea el diagrama de elevación de tu antena y qué ángulos
sobreviven; no te dice la intensidad de señal en el otro extremo. Los "agujeros" del reporte guiado solo se calculan para
antenas horizontales, contra la mejor altura en la misma torre.