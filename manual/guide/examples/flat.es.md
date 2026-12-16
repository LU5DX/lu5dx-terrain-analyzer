# Ejemplo: terreno plano (Junín)

La primera estación de ejemplo está en la pampa, cerca de Junín, Buenos Aires. Locator FF95mk, a unos 80 m sobre el
nivel del mar, y plano — la elevación se mueve solo unos metros a lo largo de kilómetros.

## Qué muestra la herramienta

Fijá el sitio ahí, apuntá cualquier azimut, y el **Perfil de elevación** es una línea casi recta.

<figure markdown="span">
  ![El perfil sobre el ejemplo plano](../../assets/screenshots/es/terrain-profile-flat.png)
  <figcaption>El perfil sobre terreno plano: nada en el camino. v0.91.</figcaption>
</figure>

Las ondulaciones chicas son el ruido de 1-2 m de los datos de elevación (unos 30 m por punto). El terreno acá es
realmente plano — el perfil simplemente auto-escala a los pocos metros de desnivel que tiene. En una distancia más corta
se lee más plano todavía:

<figure markdown="span">
  ![El perfil sobre terreno plano, a 5 km](../../assets/screenshots/es/terrain-profile-flat5.png)
  <figcaption>El mismo terreno, a 5 km. v0.91.</figcaption>
</figure>

## Qué significa

Sin nada en el camino, el diagrama de elevación es casi el de suelo plano. La línea sólida se apoya sobre la de puntos.
La figura de mérito es la misma que la de HFTA de 1° a 35°, porque el suelo plano no tiene nada que cambiar en ningún
ángulo.

Esta es la línea de base: lo que tu antena haría si el suelo no existiera. Cualquier otro sitio se mide contra esto.

## Cuándo el terreno plano te importa

Si vivís en la pampa, el suelo no es tu problema — la altura de la antena sí. Mové la altura para arriba y para abajo en
la pestaña Terreno y mirá el lóbulo de ángulo bajo. Eso, no el suelo, es lo que estás afinando.
