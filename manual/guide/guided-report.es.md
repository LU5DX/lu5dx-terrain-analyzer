# El reporte guiado

La pestaña **Reporte guiado** (la última) junta todo en un solo documento: cómo tu estación, tal como está hoy, rinde
hacia cada destino.

## Qué necesita primero

Corré la pestaña Destinos primero, con los archivos .PRN de tu lugar y las bandas que te importan. El reporte se
construye con ese resultado.

## Qué trae

El reporte tiene cuatro partes:

1. **Recomendación** — una antena por banda, a la única altura que pierde lo menos posible contra el mejor caso de cada
   destino, con los pesos de la tabla de destinos.
2. **El terreno** — la altura del sitio, la pendiente sobre los primeros 500 m y 2 km, el horizonte, y a qué distancia
   está el mar, para cada destino.
3. **Por banda** — para cada banda y destino: el diagrama de elevación de lo instalado sobre las barras de ángulos
   necesarios, y una tabla con la figura de mérito. También lista los **agujeros**: ángulos que se necesitan más del 5 %
   del tiempo donde lo instalado cae más de 3 dB por debajo de lo que daría la mejor altura.
4. **Antenas comparadas** — lo que está cargado en el diagrama de elevación de la pestaña Terreno en ese momento.

La última sección es **Límites del cálculo**, para que el reporte diga claramente lo que sabe y lo que no.

## Imprimirlo

El reporte se abre en una ventana propia, con **Imprimir / guardar PDF** para quedarte una copia. El texto es corto; la
lectura es tuya.

## Límites de este paso

Los agujeros se calculan solo para antenas horizontales — una vertical no tiene altura para barrer, así que no hay
referencia contra la cual comparar.
