# Método de onda completa

La onda completa es una marcha de ecuación parabólica: el campo avanza paso a paso sobre el terreno, sin rayos y sin
coeficientes de difracción. Es el método por defecto para antenas horizontales y el de confianza de `1°` a `35°`.

## La grilla de marcha

El terreno se representa como una escalera, con escalones verticales de altura `λ/8`, mientras el campo se propaga en
incrementos horizontales de `λ/2`. En cada paso de propagación el operador de propagación en espacio libre se evalúa de
forma exacta, para todo ángulo de propagación. El campo lejano se obtiene después con una transformada seno referida al
nivel del suelo local. Cada ángulo de elevación se evalúa en el último paso de propagación para el que su componente de
campo sigue dentro de la ventana de cálculo y despejada del terreno que queda por delante. Este es el método estándar de
ecuación parabólica de ángulo ancho, split-step, para propagación sobre terreno irregular.

Solo se modela el terreno *delante de* la antena; más allá del último punto del terreno se supone que el suelo sigue
plano. El cuarto superior de la ventana es una capa absorbente que suprime las reflexiones del borde de arriba.

## Dos polarizaciones, dos tratamientos del suelo

**Horizontal.** El campo es cero sobre un conductor perfecto, y sobre suelo real el borde es una condición de impedancia
`du/dz + αu = 0` con `α = -j k √(n² - 1)`. La marcha se hace con la transformada mixta discreta de Dockery y Kuttler: una
cantidad `w` que es cero sobre el suelo para toda onda que el suelo refleja con su propio coeficiente, de modo que `w`
marcha con la misma transformada seno que el campo horizontal.

**Vertical.** El mismo borde de impedancia (Leontovich), con `α = -j k √(n² - 1) / n²`. La fuente incluye la onda de
superficie de su propio suelo con su propio peso. Sin ese término el campo es exacto sobre suelo plano uniforme pero
queda mal apenas el suelo cambia, porque las ondas de arriba llevan una lámina de energía que baja al ángulo
pseudo-Brewster y que solo ese suelo deshace.

El mar se trata como tramos del perfil: tierra hasta la costa, mar en su tramo, tierra de nuevo después de una bahía o
una isla. Cada tramo marcha con su propio borde.

## Dónde se detiene

La fuente de la onda completa no lleva nada que salga de la antena más empinado que unos `42°` a `50°` desde la
horizontal. Es una propiedad del método tal como está construido, no una cuestión de pedir más ángulos. Es exactamente
por qué el método de rayos toma el control por encima de `35,5°`: la onda completa físicamente no puede producir un
diagrama ahí arriba.

## Validez

Contra la referencia de método de momentos la onda completa queda cerca:

- Suelo plano y en pendiente reproducen la fórmula exacta de dos rayos a `0,1 dB` o mejor.
- Sobre una loma, un barranco, una pendiente o una costa, la polarización horizontal queda dentro de `0,03` a `0,42 dB`
  (ponderada por potencia) de `5°` a `35°`.
- Polarización vertical, `0,2` a `0,8 dB` rms sobre las mismas formas.
- Los casos difíciles son un barranco a una longitud de onda de la antena (`1,2` a `1,7 dB`) y el terreno que cae
  empinado desde el pie de la antena.

Ahí la escalera y el filtro de la fuente cuestan precisión: en una pendiente de `14°` a `21°` desde el pie, el error
entre `21°` y `35°` es `1,6 dB` de mediana y `2,5 dB` de peor caso. Es el único límite que la onda completa no arregla
sola, y la herramienta avisa de él. Los números completos están en la página de Validación.

## Referencias

- Barrios, "A terrain parabolic equation model for propagation in the troposphere", *IEEE Trans. Antennas and
  Propagation*, 1994.
- Donohue and Kuttler, "Propagation modeling over terrain using the parabolic wave equation", *IEEE Trans. Antennas and
  Propagation*, 2000.
- Levy, *Parabolic Equation Methods for Electromagnetic Wave Propagation*, IEE, 2000.
- Dockery and Kuttler, "An improved impedance-boundary algorithm for Fourier split-step solutions of the parabolic wave
  equation", *IEEE Trans. Antennas and Propagation*, 1996.
