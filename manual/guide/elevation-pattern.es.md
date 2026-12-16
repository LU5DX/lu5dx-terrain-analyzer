# Leer el diagrama de elevación

La tarjeta **Diagrama de elevación** es el corazón de la herramienta: ganancia en dBi contra el ángulo de elevación,
sobre tu suelo real.

## La curva

El eje vertical es la ganancia, el horizontal el ángulo de elevación en grados. Los ángulos bajos —cerca del horizonte—
están a la izquierda, y son los que llevan señal a los lugares lejanos. La línea sólida es la antena sobre el terreno
real; la de puntos es la misma antena sobre suelo plano. La distancia entre las dos es lo que el suelo te hace.

<figure markdown="span">
  ![El diagrama de elevación con dos antenas comparadas](../assets/screenshots/es/terrain-pattern-coastal.png)
  <figcaption>Dos antenas comparadas sobre el ejemplo costero. v0.91.</figcaption>
</figure>

## El método

Debajo de **Método** elegís cómo se calcula la curva:

- **Onda completa** — el método por defecto para antenas horizontales. El campo avanza paso a paso sobre el perfil tal
  como es. Usá este.
- **Rayos** — el método geométrico, rápido. Usalo para comparar, o para una mirada rápida.
- **Onda completa + rayos** — dibuja los dos uno sobre otro.

## Comparar antenas

Agregá hasta seis con **+ Agregar antena**, cada una con su tipo, torre y altura. La tabla debajo de la curva las lista
con la ganancia máxima, el promedio de 2° a 12°, y la figura de mérito (esa última necesita un .PRN cargado).

Tildá **Stack** en dos o más antenas horizontales para verlas alimentadas juntas.

## Qué mirar

- El lóbulo de ángulo bajo: ese es tu DX. Mové la altura para arriba y para abajo y mirá cómo se corre.
- La ganancia en los ángulos que de verdad necesitás — cargá un .PRN para ver esos ángulos dibujados en el gráfico.
- La columna **Figura de mérito**, una vez que tenés estadística: ganancia ponderada por cuán seguido se necesita cada
  ángulo.

## Límites de este paso

Por debajo de 2° los valores no son confiables. Los modelos de antena son genéricos. Por debajo de media longitud de onda
de altura los números se ablandan — la herramienta te avisa cuando pasa.
