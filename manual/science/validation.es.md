# Validación

El motor no se cree por fe. Se verifica de tres maneras: contra teoría de forma cerrada, contra una reimplementación de
HFTA corrida como caja negra, y contra un árbitro independiente de onda completa que no usa rayos ni coeficientes de
difracción. Los números de abajo están medidos, no declarados.

## Contra la teoría

`tests/engine.test.js` guarda casos con solución exacta: suelo plano, una pendiente, dos rayos sobre el mar, el
semiplano conductor de Sommerfeld y la continuidad del diagrama. Son las verificaciones de cordura que corren en cada
cambio.

## Contra OpenHFTA

OpenHFTA, una reimplementación de HFTA (N6BV), se corre como caja negra. 162 diagramas: 9 perfiles, un dipolo a 10, 20 y
30 m, en 7,1, 14,2 y 28,4 MHz, con y sin difracción. Para comparar mecánica de rayos y no convenciones, el motor activa
las simplificaciones propias de HFTA (las reflexiones conservan toda la amplitud, los bordes difractan como conductores
perfectos, el perfil de trabajo se decima a `λ/8`, un dipolo `cos(2/3·ángulo)`, un promedio de `1,25°`). El motor de la
herramienta no usa esas simplificaciones en la corrida normal: aplica el coeficiente de reflexión completo del suelo y
trata cada borde con sus dos caras.

## El árbitro

Cuando el motor y HFTA no coinciden, ¿quién tiene razón? `fullwave/mom.py` resuelve el mismo problema con el método de
momentos: el terreno es una lámina conductora y la ecuación integral del campo eléctrico se resuelve directo, unas 10
incógnitas por longitud de onda. Es la referencia para polarización horizontal sobre conductor perfecto, y sobre suelo
plano y en pendiente reproduce la fórmula exacta a `0,1 dB`.

Diferencia rms respecto de la referencia de onda completa, en dB (2 a 35°, 14,2 MHz a 10 y 20 m, 7,1 MHz a 20 m):

| Perfil | Motor, crudo | Motor, simplificado | OpenHFTA |
|---|---|---|---|
| plano | 0,12 | 0,12 | 0,37 |
| loma | 0,13 | 0,13 | 1,77 |
| barranco | 0,19 | 0,19 | 2,32 |
| pendiente abajo | 0,45 | 0,25 | 0,56 |
| pendiente arriba | 1,02 | 0,03 | 1,90 |
| ondulado | 2,39 | 1,98 | 2,79 |
| todos | 1,42 | 1,15 | 2,01 |

Con uno o pocos quiebres marcados el motor coincide con la solución de onda completa a `0,3 dB` o mejor. Con muchos
quiebres seguidos queda en unos `2 dB`, que es el límite del método de rayos — OpenHFTA no lo hace mejor ahí.

## Por qué la onda completa es el método por defecto

El método de rayos tiene una falla que lo decidió. Barriendo la altura de la antena de a 1 m sobre un perfil real de
14 km, los rayos saltaban hasta `19 dB` en ángulos bajos en 80 m, mientras la solución de onda completa es suave. La
causa: con una tolerancia de `λ/8` los quiebres quedaban a 2 a 5 longitudes de onda de distancia, fuera de la validez de
la difracción por aristas. La onda completa no tiene ese problema, y además pone el primer nulo donde lo pone la
referencia. En El Junco, azimut 24°, el primer nulo en 20 m a 40 m queda en `11,0°` por momentos, `11,25°` por onda
completa y `8,25°` por los rayos. Por eso las antenas horizontales corren onda completa por defecto.

## La marcha de onda completa

El método de ecuación parabólica se verifica contra el mismo árbitro sobre una loma, un barranco, pendientes, costas y
perfiles reales:

- Horizontal, suelo real: `0,03` a `0,42 dB` ponderada por potencia de `5°` a `35°`.
- Vertical, suelo real: `0,2` a `0,8 dB` rms; `1,7 dB` en un barranco a una longitud de onda.
- El mar como tramos: `0,03` a `0,30 dB` en casos planos y de bahía.
- Sobre suelo plano la marcha iguala la fórmula de dos rayos dentro de `0,05 dB` de `1,8` a `28,4 MHz` y de `5` a `60 m`
  de altura.

## Curvatura de la Tierra

La curvatura es una corrección chica dentro de las distancias de la herramienta — sobre todo cuán alto queda una loma
lejana en el horizonte. Los números completos están en `validation/README.md`.

## Las antenas en ángulos altos

Cada antena de la herramienta se pone al lado de un modelo NEC-2 de `35°` a `89°`. Dipolo, delta loop y verticales solas
quedan dentro de `1,4 dB`. La forma `cos^p` de las Yagi va a nada en el cenit, donde una Yagi real de 2 a 4 elementos está
`5` a `11 dB` por debajo de su ganancia de frente; el piso agregado por encima de `35,5°` la deja dentro de `1 dB`. Para 6
y 8 elementos los ángulos altos son lóbulos laterales que se mueven con el diseño. El lóbulo 3D también se pone al lado
de esferas NEC de antena completa sobre suelo plano; frente, costado y espalda quedan dentro de los números de
`validation/README.md`.

## Qué significa esto

El motor es bueno a una fracción de dB en el suelo donde vive la mayoría de las estaciones, y a unos `2 dB` en el peor
terreno ondulado. El único lugar donde es genuinamente débil —terreno que cae empinado desde el pie de la antena— está
medido, se avisa en pantalla y es el primer punto del trabajo pendiente.
