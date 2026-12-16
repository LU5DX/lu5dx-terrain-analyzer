# Método de rayos

El método de rayos es óptica geométrica con dos agregados: un coeficiente de reflexión que sabe que el suelo no es un
espejo, y un término de difracción para los bordes del terreno. Funciona en cualquier ángulo de elevación, que es por qué
toma el control por encima de `35,5°`.

## Los rayos

Un rayo sale de la antena y llega al campo lejano por una de estas rutas:

- **Directo** — derecho al cielo, si el terreno no lo corta.
- **Reflejado** — un rebote en una faceta.
- **Reflejado dos veces** — dos rebotes, que es lo que produce un valle o un escalón que mira a la antena.
- **Difractado** — doblado en un vértice.
- **Reflejado y después difractado**, y **difractado y después reflejado** — un rebote y un borde.
- **Doble difracción** — vértice a vértice, que lleva el campo a la sombra detrás de dos crestas.
- **Segundo orden mixto** — reflejado–difractado–difractado y difractado–difractado–reflejado.

Un rayo solo cuenta cuando el terreno no lo corta: la sombra se prueba en cada tramo. Tres o más difracciones no están
incluidas, ni una reflexión entre dos difracciones. Sobre terreno con muchas curvas juntas ese es el límite del método;
el error ahí es de 1 a 3 dB.

## Reflexión

Cada faceta refleja como un plano. El coeficiente de reflexión sale de las fórmulas de Fresnel, con las constantes del
propio suelo:

\[
R_h = \frac{\sin\psi - \sqrt{n^2 - \cos^2\psi}}{\sin\psi + \sqrt{n^2 - \cos^2\psi}},
\qquad
R_v = \frac{n^2 \sin\psi - \sqrt{n^2 - \cos^2\psi}}{n^2 \sin\psi + \sqrt{n^2 - \cos^2\psi}}
\]

\[
n^2 = \varepsilon - j\,60\,\lambda\,\sigma
\]

`ψ` es el ángulo rasante, `λ` la longitud de onda en metros y `σ` la conductividad en S/m. `R_h` es el coeficiente
horizontal y `R_v` el vertical. La convención es que el campo total es el directo más `R` por la imagen, así que un
conductor perfecto da `-1` en horizontal y `+1` en vertical.

## Difracción

En cada vértice donde el terreno dobla, el rayo se difracta por la teoría uniforme de la difracción (UTD) para una cuña.
El coeficiente de cuña es la suma estándar de cuatro términos, cada uno una cotangente por una función de transición de
Fresnel `F(k L a)`. La extensión de conductividad finita de Luebbers es lo que lo hace funcionar sobre suelo real: los
dos términos de cara de la cuña llevan los coeficientes de reflexión de sus caras, así que un vértice sobre el mar
difracta distinto de uno sobre roca.

La función de transición se evalúa sobre una grilla logarítmica y se interpola; sus formas asintóticas cubren los
extremos. El resultado es finito y continuo a través de las fronteras de sombra y de reflexión, que es lo que significa
"uniforme".

## El perfil que ven los rayos

El método de rayos está en su mejor punto con pocos quiebres reales. El ruido del DEM y el redondeo crean quiebres que
no están, así que el perfil se simplifica con Douglas–Peucker (Douglas y Peucker, 1973): se descartan puntos hasta que
ninguno queda más lejos de la línea que pasa por sus vecinos que una tolerancia.

Hay dos tolerancias en juego:

- Cerca de la antena, el suelo mantiene un **dieciseisavo de longitud de onda** —bastante fino para el suelo cercano que
  refleja los rayos de ángulo alto.
- Lejos, la tolerancia crece a un **doscientosavo de la distancia**. Un tramo de una montaña a varios kilómetros refleja
  como un espejo solo si es grande al lado de su zona de Fresnel; los tramos chicos lejanos exageran su reflexión unas
  veinte veces y ponen dientes de varios dB en la curva. Fusionarlos es la cura.

Encima de eso, una corrida lejana de tramos que refleja por encima de `30°` y es más angosta que `0,35` radios de Fresnel
se saca entera. Esa regla quita los picos falsos que un tramo chico y empinado lejano producía sin tocar las laderas
reales.

## Validez

Medido contra la referencia de onda completa: con uno o pocos quiebres marcados —una loma, un barranco, una pendiente—
el método de rayos queda dentro de `0,3 dB`. Con muchos quiebres seguidos llega a unos `2 dB`, que es el límite de
cualquier método de rayos. En terreno que cae empinado desde el pie de la antena no es la herramienta correcta en ángulos
bajos; ahí se usa la onda completa.

## Referencias

- Kouyoumjian y Pathak, "A uniform geometrical theory of diffraction for an edge in a perfectly conducting surface",
  *Proc. IEEE*, vol. 62, 1974.
- Luebbers, "Finite conductivity uniform GTD versus knife edge diffraction in prediction of propagation path loss",
  *IEEE Trans. Antennas and Propagation*, vol. AP-32, 1984.
- Douglas y Peucker, "Algorithms for the reduction of the number of points required to represent a digitized line or
  its caricature", *The Canadian Cartographer*, vol. 10, no. 2, 1973.
