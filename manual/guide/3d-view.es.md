# La vista 3D

La pestaña Terreno muestra un azimut por vez. La pestaña 3D muestra la antena en todas las direcciones a la vez.

## Qué ves

**Terreno en 3D** dibuja el suelo alrededor del sitio como un cuenco, con la antena arriba. Arrastrá para girar, la
ruedita para acercar.

<figure markdown="span">
  ![El terreno en 3D sobre el ejemplo costero](../assets/screenshots/es/v3-coastal.png)
  <figcaption>Terreno en 3D: el suelo alrededor del sitio. v0.91.</figcaption>
</figure>

Tocá **Lóbulo 3D** para envolver el diagrama de elevación alrededor de la antena en cada rumbo, así que ves adónde va la
señal de verdad.

<figure markdown="span">
  ![El lóbulo 3D sobre el ejemplo costero](../assets/screenshots/es/v3-lobe-coastal.png)
  <figcaption>El lóbulo 3D, con el gráfico desenrollado y la tabla a la derecha. v0.91.</figcaption>
</figure>

## El lóbulo desenrollado

El gráfico del costado es la **Vista del lóbulo desenrollado**: la ganancia en cada rumbo y cada ángulo de elevación,
extendida en plano. Cada fila es la antena apuntada a ese rumbo — la ganancia máxima sobre el suelo real, y el ángulo
donde ocurre.

## Qué mirar

- Adónde apunta el lóbulo. Sobre una pendiente que baja al mar, el lóbulo de ángulo bajo hacia el mar se enciende — esa
  es la dirección que merece la buena antena.
- El rumbo donde el lóbulo es más alto no siempre es donde esperás. Comparalo con las direcciones en las que de verdad
  trabajás.

## Límites de este paso

El lóbulo 3D es el diagrama de elevación de cada rumbo vestido con una forma típica de azimut; no es exacto fuera del haz
principal. Por encima de 65° el resultado del 4 Square es aproximado.
