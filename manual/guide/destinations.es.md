# Destinos

La pestaña Destinos responde la pregunta de verdad: ¿a qué altura va cada antena, para los lugares con los que quiero
trabajar?

## Cargar la estadística

Debajo de **Estadísticas .PRN**, tocá **Elegir archivos** y elegí un archivo por destino (por ejemplo HC8-US.PRN,
HC8-EU.PRN), o **Elegir carpeta** y apuntá a la carpeta que los tiene a todos. El origen tiene que ser el tuyo — los
archivos pertenecen a un lugar, no a una estación.

Después **Elegir destinos…** y tildá los que vas a analizar. Cada destino lleva un **peso** de 0 a 10: cuanto más alto,
más cuenta cuando la herramienta tiene que decidir una sola altura para todos.

## Fijar bandas y alturas

Tildá las **bandas** que te importan. Para cada banda elegís la antena, y las **Alturas a probar** — **Desde**, **Hasta**
y **Paso**. Un rango más ancho con un paso fino tarda más, así que arrancá grueso.

## Calcular

Tocá **Calcular**. La herramienta trabaja cada destino sobre el perfil de su propio azimut. Por cada banda tenés dos
cosas:

- **Mejor altura para cada destino** — una curva de figura de mérito contra altura, y la altura recomendada arriba.
- Un **resumen por banda** — una sola altura que pierde lo menos posible contra el mejor caso de cada destino, con los
  pesos.

## Leer el resultado

- **Altura recomendada** es la cima de la primera loma dentro de 0,5 dB del máximo. Las otras lomas se listan al lado,
  con cuánto quedan por debajo del máximo.
- Un **≥** o **≤** delante de una altura significa que el máximo cayó en el borde de las alturas que probaste: el óptimo
  real puede estar más allá.
- Si tenés varias torres, la herramienta también calcula la mejor torre para cada destino, y la mejor torre y altura
  únicas para todos.

## Límites de este paso

La figura de mérito suma todos los ángulos de 1° a 90°. Para destinos cercanos parte del tiempo cae por encima de 35°,
así que la altura recomendada puede diferir de la que daría HFTA — donde difieren, se muestran las dos figuras.
