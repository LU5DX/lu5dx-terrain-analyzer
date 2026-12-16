# Suelo y mar

El suelo no es un espejo. Tiene dos constantes eléctricas —permitividad `ε` y conductividad `σ`— y cambian tanto la
reflexión como la marcha de onda completa. El mar es otro suelo, y la herramienta lo trata como uno.

## Las constantes

Los dos suelos que trae el motor:

| Suelo | ε | σ (S/m) |
|---|---|---|
| Tierra (promedio) | 13 | 0,005 |
| Mar | 81 | 5 |

La alta conductividad del mar es lo que lo hace tan buen reflector en ángulos bajos; la baja de la tierra es lo que hace
perder ganancia a las verticales ahí.

## El suelo que elegís

La herramienta te deja elegir uno de siete tipos de suelo para toda la tierra del perfil (ε / σ, σ en mS/m):

| Tipo | ε | σ (mS/m) |
|---|---|---|
| Urbano | 5 | 1 |
| Arenoso, seco | 10 | 2 |
| Rocoso | 13 | 2 |
| Promedio (pastoril, arcilla) | 13 | 5 |
| Húmedo, bajo, arbolado | 12 | 7,5 |
| Agrícola, lomas bajas | 15 | 10 |
| Agrícola muy fértil | 20 | 30 |

No hay un mapa de constantes de suelo para HF, así que el suelo se elige por tipo, no por coordenadas. Un tipo cubre
toda la tierra del perfil; el mar se sigue detectando desde el perfil mismo. No hay dependencia con la frecuencia ni
detección de agua dulce (un lago por encima del nivel del mar lee como tierra, y la tierra a `1,5 m` o menos lee como
mar).

## Qué hace el suelo

Para una antena **horizontal** el suelo casi no mueve los ángulos útiles — décimas de dB. Para una **vertical** o un 4
Square pesa mucho: a `5°` de elevación la diferencia entre el suelo más pobre y el más rico es de unos `±5 dB`. El
ángulo pseudo-Brewster —la elevación donde el coeficiente de reflexión vertical es más chico— se muestra debajo del
selector de suelo, para el suelo en uso y para el mar en la banda en uso.

## El ángulo pseudo-Brewster

Para polarización vertical el coeficiente de reflexión tiene un mínimo en un ángulo rasante concreto. Ese ángulo depende
de las constantes del suelo y de la frecuencia, y es donde una vertical pierde más contra un suelo pobre. Se calcula con
los mismos coeficientes de Fresnel que usa el motor, así que lo que muestra el selector y lo que hace el cálculo son el
mismo número.

## El mar como tramos

El mar no es "todo lo que sigue a la primera costa". Se recorre el perfil, y cada corrida de dos o más puntos a `1,5 m` o
menos se marca como mar; la tierra que sigue —una bahía, una isla, la costa de enfrente— sigue siendo tierra. Cada tramo
marcha con su propio borde en el método de onda completa. Esto importa para las verticales cerca de la costa: con tierra
después del mar, el viejo modelo de mar infinito exageraba los ángulos bajos en `2` a `10 dB`.

## Límites

- Un solo tipo de suelo para toda la tierra; sin mapa, sin suelo por tramos, sin dependencia de la frecuencia.
- El agua dulce no se detecta.
- El umbral de `1,5 m` también agarra pólders y salares.
- El método de rayos sigue tratando al mar como si empezara en la primera costa.
