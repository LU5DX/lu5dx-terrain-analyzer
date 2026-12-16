# Inventariar la estación

Todo empieza acá. Antes de que la herramienta te diga algo, necesita saber qué tenés y dónde está: el lote, las torres y
mástiles, y las antenas que van encima. Esta es la pestaña **Estación**, la primera.

## El lote y el barranco

A la izquierda, debajo de **Lote**, tocá **Dibujar lote** y marcá las esquinas de tu sitio en el mapa. Un clic en un
lado agrega una esquina ahí. Cuando terminás, el área y el perímetro aparecen debajo del botón, y después podés arrastrar
cualquier esquina.

El lote es opcional, pero hace dos cosas: te dice si cada antena entra dentro de los límites del lugar de emplazamiento,
y les da a las torres un lugar donde caer cuando las agregás.

Si tu terreno baja hacia el mar, marcá el **borde del barranco** del mismo modo. Le dice a la herramienta dónde cae el
suelo, lo que cambia qué entra y a qué distancia del borde podés poner una vertical.

## Torres, mástiles y verticales

Esto es lo que tiene su propio lugar en el suelo: una torre, un mástil, una vertical o un 4 Square. Elegí el tipo a la
izquierda y tocá **Agregar**. Cae en el medio del lote (o del mapa, si todavía no dibujaste uno); arrastralo a su lugar
real.

Las Yagi y los dipolos *no* van acá. Cuelgan de una torre, así que van en la tabla que sigue.

<figure markdown="span">
  ![La pestaña Estación con una torre en el mapa](../assets/screenshots/es/plan-map-coastal.png)
  <figcaption>La pestaña Estación, con una torre en el mapa. v0.91.</figcaption>
</figure>

## Antenas de la estación

La tabla de abajo, **Antenas de la estación**, es el inventario real: cada antena con su banda, tipo, lugar y altura. De
acá leen la pestaña Terreno y el Reporte guiado.

Una vertical o un 4 Square que ponés en el mapa se agrega acá solo. Una Yagi o un dipolo lo agregás a mano: banda, tipo,
la torre de la que cuelga y la altura.

<figure markdown="span">
  ![La tabla Antenas de la estación](../assets/screenshots/es/plan-inventory-coastal.png)
  <figcaption>El inventario, una antena por línea. v0.91.</figcaption>
</figure>

Dos cosas que vale la pena saber:

- La columna **Rumbo (°)** solo importa para el 4 Square y la VDA. En el 4 Square gira el cuadrado; en la VDA es la
  dirección de disparo.
- El punto naranja es el **emplazamiento** —el punto que usa la pestaña Terreno. Arrastralo y se mueve en las dos
  pestañas.

## Qué verificar antes de seguir

- Cada antena que de verdad va a estar instalada tiene una línea en la tabla, con su altura real.
- Las torres están donde van a pararse de verdad, no en el medio del mapa.
- El punto del sitio está donde vas a medir.

## Límites de este paso

La huella supone radiales de un cuarto de onda. El rendimiento por sector no está en esta versión.
