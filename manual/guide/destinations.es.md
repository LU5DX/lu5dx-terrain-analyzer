# Destinos

La pestaña Destinos responde la pregunta de verdad: ¿a qué altura va cada antena, para los lugares que quiero trabajar?

## Cargá las estadísticas

En **Estadísticas .PRN**, tocá **Elegir archivos** y elegí un archivo por destino (por ejemplo HC8-US.PRN,
HC8-EU.PRN), o **Elegir carpeta** y apuntá a la carpeta que los tiene a todos. El origen tiene que ser tuyo — los archivos
son de un lugar, no de una estación cualquiera. El **?** al lado de **Estadísticas .PRN** te dice de dónde sacar los archivos.

Después **Elegir destinos…** y tildá los que querés analizar. Cada destino lleva un **peso** de 0 a 10: cuanto más alto,
más cuenta cuando la herramienta tiene que decidir una sola altura para todos.

## Fijá las bandas y las alturas

Tildá las **bandas** que te interesan. Para cada banda elegís la antena, y las **Alturas a probar** — **Desde**, **Hasta**
y **Paso**. Un rango más ancho con paso fino tarda más, así que arrancá grueso.

## Calculá

Tocá **Calcular**. La herramienta trabaja cada destino sobre el perfil de su propio azimut. Por cada banda obtenés dos
cosas:

- **Mejor altura por destino** — una curva de figura de mérito según la altura, y la altura recomendada arriba.
- Un **resumen por banda** — una altura que pierde lo menos posible contra el mejor caso de cada destino, con los pesos.

Los análisis muy largos — muchas bandas y muchos destinos — dependen de lo potente que sea tu computadora y pueden tardar.
Arrancá con una banda y unos pocos destinos, y corré el análisis completo recién cuando los números te cierren.

## Leé el resultado

- La **altura recomendada** es la cima de la primera loma dentro de 0,5 dB del máximo. Las otras lomas aparecen al lado,
  con cuánto quedan bajo el máximo.
- Un **≥** o **≤** antes de una altura significa que el máximo cayó en el borde de las alturas que probaste: el óptimo
  real puede estar más allá.
- Si tenés varias torres, la herramienta también calcula la mejor torre para cada destino y la mejor torre y altura
  única para todos.

## Límites de este paso

La figura de mérito suma todos los ángulos de 1° a 90°. Para destinos cercanos parte del tiempo se pasa por encima de 35°, así que la
altura recomendada puede diferir de lo que daría HFTA — donde difieren, se muestran las dos cifras.