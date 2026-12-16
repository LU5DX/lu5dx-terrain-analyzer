# Qué creerle y qué no

La herramienta dice claramente dónde se detiene. Esto es lo que no sabe, en sus propios términos.

## El terreno

- El perfil es una sola línea por azimut. No hay efectos laterales: una loma que queda a un costado no cuenta.
- Los datos de elevación tienen unos 30 m por punto. Árboles y construcciones no figuran. Torres a menos de unos 30 m
  entre sí caen en el mismo punto y son indistinguibles.

## El cálculo

- Onda completa sobre el suelo real (el que elegiste, y mar donde lo haya), solo terreno hacia adelante. Más allá del
  último punto del perfil el suelo es plano.
- Error típico de menos de 0,5 dB contra una solución de referencia en los ángulos que llevan potencia; mayor dentro de
  los nulos.
- Por debajo de 2° los valores no son confiables.
- El diagrama promedia sobre 1,25°, así que por encima de unas seis longitudes de onda de altura los lóbulos se ven
  suavizados.
- Los stacks se suman sin acoplamiento mutuo. Las antenas son fuentes puntuales con su propio diagrama.
- El lóbulo 3D es el diagrama de elevación de cada rumbo vestido con una forma típica de azimut; no es exacto fuera del
  haz principal.

## Qué está validado, y dónde se pone difícil

Validado contra una solución de onda completa: antenas horizontales de 3,65 a 28,4 MHz hasta 240 m de altura (unas seis
longitudes de onda); verticales con la base hasta 10 m; el 4 Square como una fuente en su centro.

Los casos difíciles, donde el error crece:

- Un barranco a menos de una longitud de onda de la antena: 1,2 a 1,7 dB.
- Una pendiente de 20° a 35° debajo de la antena: 1,6 a 1,7 dB por encima de 20° de elevación.
- Terreno que cae desde el mismo pie de la antena: entre 21° y 35° el error crece con la pendiente de los primeros
  100 m.

## Las antenas

- Los modelos son genéricos. "Yagi" es una antena genérica de tamaño completo con esa ganancia, no un diseño concreto.
- La delta loop sale de un modelo NEC; el 4 Square supone corrientes ideales y apunta exacto al azimut.

## La estadística

La estadística de ángulos es la de N6BV (ARRL), que vos cargás. La herramienta no la distribuye.

## El balance

Tomalo como una guía para decidir, no como una medición.
