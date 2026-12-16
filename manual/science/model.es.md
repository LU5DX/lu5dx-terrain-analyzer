# El modelo

La herramienta reduce el mundo a un corte en dos dimensiones. Un eje es la distancia a lo largo del azimut hacia el que
querés trabajar; el otro es la altura. Todo lo que hace el motor ocurre en ese plano.

## Geometría

El terreno es una polilínea: una lista de puntos `(x, z)` con `x` la distancia horizontal desde la antena en metros y `z`
la altura en metros. `x` siempre crece alejándose de la antena. La antena está parada en `x = 0`, `h` metros sobre el
suelo de ese punto. No hay tercera dimensión: lo que haya a lo largo del azimut se trata como una pared que sigue de
largo hacia los costados.

El suelo es recto entre puntos consecutivos. Una reflexión o una difracción solo puede ocurrir en una faceta —un tramo
recto— o en un vértice donde se juntan dos facetas.

## Elevación y ángulo rasante

Todo se mide como *ángulo de elevación*: grados por encima de la horizontal en la antena, `0°` en el horizonte y `90°`
hacia arriba. Cuando un rayo toca el suelo, el ángulo útil es el *ángulo rasante*: el ángulo chico entre el rayo y la
faceta, `0°` cuando corre pegado al suelo.

## Curvatura de la Tierra

El suelo se baja a medida que se aleja, para que el perfil siga la Tierra redonda en vez de una tangente plana:

\[
\Delta h = \frac{d^2}{2R}, \qquad R = \frac{4}{3} R_E
\]

`d` es la distancia desde la antena y `R_E` el radio de la Tierra. El factor `4/3` es el valor estándar de
radio-horizonte. A 14 km el suelo queda 12 m más abajo; a 50 km, 147 m más abajo. Los ángulos de elevación se siguen
midiendo desde la horizontal en la antena, no desde el suelo curvo.

Dentro de las distancias con las que trabaja la herramienta esto es una corrección chica —fracciones de dB—, pero cambia
a qué altura queda una loma lejana en el horizonte.

## El campo

El motor devuelve el campo lejano como un número relativo a la misma antena en espacio libre:

- `1,0` = la antena en espacio libre, sin suelo.
- `2,0` = la antena sobre una reflexión de suelo perfecta y en fase.

Junto con la magnitud devuelve el *fasor*: el mismo campo con su fase, referida al suelo debajo de la antena. Esa
referencia importa, porque permite sumar dos antenas de un mismo mástil como un stack. Los fasores de antenas a distinta
altura son comparables; las magnitudes solas, no.

## Dos métodos, un resultado

La herramienta corre dos motores distintos y los une:

- La **onda completa** (una marcha de ecuación parabólica) se usa de `1°` a `35°` y es el método por defecto para antenas
  horizontales.
- El **método de rayos** (óptica geométrica más difracción) toma el control de `40°` hacia arriba.
- Entre `35,5°` y `40°` los dos se mezclan en potencia con un coseno elevado, así que el traspaso es una pendiente suave
  y no un escalón.

La onda completa directamente no llega a los ángulos altos —su fuente no lleva nada más empinado que unos `42°`— y el
método de rayos pierde precisión en terreno quebrado a ángulos bajos. Cada método se usa donde es el mejor; esa elección
está medida, no supuesta. Los detalles están en las dos páginas que siguen.

## Suelo y polarización

El motor distingue polarizaciones. Las antenas horizontales y verticales reflejan y difractan distinto, así que `h` y `v`
son cálculos separados en todo. El suelo tiene constantes eléctricas —permitividad `ε` y conductividad `σ`— que usan
tanto la reflexión como la marcha de onda completa. Tierra y mar son juegos de constantes distintos, y el mar puede
ocupar tramos del perfil.

## Límites del modelo

- Solo dos dimensiones. Una loma aislada o una cresta filosa sale más fuerte de lo que es, porque la tercera dimensión
  no está para repartir la energía.
- El suelo es una escalera en el método de onda completa (escalones de un octavo de longitud de onda). En terreno que
  cae empinado desde el pie de la antena eso cuesta precisión.
- Los datos de elevación llegan cada ~30 m; el modelo no es más fino que los datos.
