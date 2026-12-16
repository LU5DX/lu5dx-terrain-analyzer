# El reporte guiado

La pestaña **Reporte guiado** (la última) junta todo en un solo documento: cómo rinde tu estación, tal como está
hoy, hacia cada destino.

## Qué necesita primero

Corré primero la pestaña Destinos, con los archivos .PRN de tu lugar y las bandas que te interesan. El reporte se arma
a partir de ese resultado.

## Qué trae

El reporte tiene cuatro partes:

1. **Recomendación** — una antena por banda, a la única altura que menos pierde contra el mejor caso de cada
   destino, con los pesos de la tabla de destinos.
2. **El terreno** — la altura del sitio, la pendiente en los primeros 500 m y a 2 km, el horizonte y a qué distancia está el mar,
   para cada destino.
3. **Por banda** — para cada banda y destino: el diagrama de elevación de lo instalado sobre las barras de ángulos
   necesarios, y una tabla con la figura de mérito. También lista los **agujeros**: ángulos que hacen falta más del 5 %
   del tiempo y donde lo instalado cae más de 3 dB bajo lo que daría la mejor altura.
4. **Antenas comparadas** — lo que está cargado en el diagrama de elevación de la pestaña Terreno en ese momento.

La última sección son los **Límites del cálculo**, así el reporte dice claramente qué sabe y qué no.

## Imprimilo

El reporte se abre en una ventana aparte, con **Imprimir / guardar PDF** para guardar una copia. El texto es corto; la lectura es
tuya.

## Límites de este paso

Los agujeros se calculan solo para antenas horizontales — una vertical no tiene altura para barrer, así que no hay referencia
contra la cual comparar.

Los análisis muy largos — muchas bandas y muchos destinos — dependen de lo potente que sea tu computadora y pueden tardar un rato.
Empezá con una banda y unos pocos destinos, y corré el análisis completo recién cuando los números te cierren.