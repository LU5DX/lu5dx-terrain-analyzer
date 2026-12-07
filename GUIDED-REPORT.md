# Reporte guiado · esquema para revisar

Diseño acordado el 7 de diciembre de 2026 y programado en su primera versión en la v0.51.

Decisiones de Martin: altura "sin decidir" sí; umbrales de agujeros 5 % y 3 dB sí; versión resumida no; reemplaza al reporte anterior; texto por reglas corto en el PDF y la interpretación queda para el paso de la IA.

Cambio hecho al programar: un agujero es un ángulo que se necesita más del 5 % del tiempo donde lo instalado queda más de 3 dB debajo de **lo que daría la mejor altura en esa torre para ese ángulo** (no debajo del máximo del diagrama, que marcaba como agujero toda la subida de los ángulos bajos). Solo para antenas horizontales.

No hecho todavía: el mapa de la estación dentro del reporte; "dos destinos por página" (el PDF corta por bloque de destino).

## 1. Idea

Una pestaña nueva, "Reporte guiado" / "Guided report", que pide los datos de la estación en pocos pasos y genera de una
vez un reporte de cómo rinde esa estación hacia cada destino.

Texto de entrada de la pestaña:

> Genera un reporte de una sola vez con los datos que cargues. No reemplaza todas las combinaciones que se pueden
> explorar a mano en las pestañas Terreno y Destinos: cada sección tiene un botón para abrir ese caso allí y seguir probando.

## 2. El wizard

| Paso | Qué pide | De dónde sale |
|---|---|---|
| 1. Bandas | Una, algunas o todas | Casillas, como en Destinos |
| 2. Lugares | Torres y lugares de la estación | Se leen de Planificación. Sin lugares: botón para ir a cargarlos; si no se carga ninguno, se usa el punto del sitio |
| 3. Antenas | Por cada antena: banda, tipo, lugar, altura | Lista nueva (el inventario). Botón "Traer las de Terreno" |
| 4. Stacks | Qué combinaciones mostrar donde hay 2 o más antenas en la misma torre y banda | Por defecto: cada una sola + todas en fase. Hasta 2 combinaciones más por torre y banda |
| 5. Destinos | Archivos `.PRN` y peso de cada destino | Los mismos de Destinos, compartidos |
| 6. Generar | — | Reporte en pantalla, PDF, y datos + prompt para una IA |

Detalles del paso 3:

- El lugar de una antena puede ser **"sin decidir"**: el reporte compara todos los lugares posibles para esa antena.
- La altura puede ser **"sin decidir"** **(?)**: el reporte busca la altura recomendada en ese lugar, como hace Destinos hoy.
- Verticales y 4 Square: sin altura (o base hasta 10 m con radiales elevados).
- Tope sugerido: 12 antenas en total **(?)**.

El inventario se guarda con el proyecto. No cambia lo que hay en Terreno ni en Destinos.

## 3. El reporte

### 3.1 Portada y resumen

- Nombre del proyecto, coordenadas, locator, fecha, versión, método de cálculo.
- **Matriz banda × destino**: en cada celda, la mejor opción instalada (antena o stack), su figura de mérito y el
  efecto del terreno en dB. Color por lo que se pierde contra lo mejor que se puede lograr en ese lugar.
- Tres a cinco conclusiones en texto, armadas por reglas: la banda y el destino mejor y peor servidos, dónde un stack
  aporta, dónde conviene otra altura u otro lugar.

### 3.2 La estación

- Mapa con el lote, las torres y las antenas.
- Tabla del inventario: lugar, banda, antena, altura, stacks.

### 3.3 El terreno

Por cada destino:

- Perfil del terreno desde cada lugar que tenga antenas para alguna banda con datos hacia ese destino (superpuestos, un
  color por lugar).
- Tabla: altura del suelo, pendiente a 500 m y a 2 km, horizonte, distancia al mar.
- Una frase por lugar, por reglas ("el terreno baja 3° en los primeros 2 km: favorece los ángulos bajos").

### 3.4 Por banda

Por cada banda elegida, una sección; dentro, por cada destino con datos en esa banda:

- **Gráfico**: diagrama de elevación de lo instalado (cada antena, y los stacks elegidos) sobre las barras de ángulos
  necesarios. Es el mismo gráfico de Terreno.
- **Tabla**: por cada opción, figura de mérito, efecto del terreno, "es la mejor" % y "a menos de 1 dB" %.
- **Agujeros**: los ángulos que se necesitan más del 5 % del tiempo **(?)** y donde la mejor opción instalada queda más de
  3 dB **(?)** debajo de su propio máximo. Se listan con su porcentaje.
- **Referencia**: la altura recomendada en esa torre para ese destino y cuánto se gana con respecto a lo instalado.
- Si la antena tiene lugar "sin decidir": ranking de lugares, como en Destinos hoy.
- Botón "Ver en Terreno" (solo en pantalla).

Al final de la banda: una tabla resumen destino × opción, con el peso de cada destino y la opción que conviene en conjunto.

### 3.5 Límites

La lista fija de límites de la herramienta (los mismos del README) y la leyenda de la altura única.

### Tamaño

Con 5 bandas, 7 destinos y 2 o 3 antenas por banda son unas 35 figuras. Para que no sea interminable:

- En el PDF, dos destinos por página dentro de cada banda.
- Opción "solo destinos con peso mayor que 0".
- Opción "resumido": solo 3.1, 3.2 y las tablas de 3.4, sin gráficos por destino **(?)**.

## 4. Datos y prompt para una IA

Dos botones al final: **"Descargar datos"** (un `.json`) y **"Copiar prompt"**.

Contenido del JSON:

- Herramienta, versión, método, fecha.
- Sitio, lugares e inventario.
- Por destino: nombre, azimut, peso, y por banda los porcentajes de cada ángulo de 1° a 35°.
- Por lugar y destino: datos del perfil (suelo, pendientes, horizonte, mar) y el perfil reducido a unos 60 puntos.
- Por banda, destino y opción: ganancia de 1° a 35° en pasos de 1°, la misma sobre terreno plano, figura de mérito,
  efecto del terreno, porcentajes, agujeros, altura recomendada.
- Los límites de la herramienta, en texto.

Tamaño estimado: 100 a 300 kB para una estación completa.

El prompt (en el idioma de la interfaz) le pide a la IA:

- Escribir un informe para el dueño de la estación con lo que los datos muestran.
- Explicar por qué el terreno favorece o no cada dirección, usando los datos del perfil.
- Proponer cambios concretos (altura, lugar, stack) solo cuando los números los respalden, y decir cuántos dB.
- No afirmar nada que no esté en los datos, y respetar los límites listados.

El PDF se vale solo: el paso de la IA es un complemento.

## 5. Qué hay que programar

1. Inventario: estado, guardado en el proyecto, validación.
2. La pestaña y los seis pasos.
3. Cálculo por lotes de diagramas: antenas × destinos (más los barridos de altura de referencia). Usa los workers que ya existen.
4. Detección de agujeros y conclusiones por reglas.
5. Armado del reporte y su versión para imprimir.
6. JSON y prompt.

El reporte actual (botón "Report") quedaría reemplazado por este **(?)**.

## 6. Decisiones abiertas

1. ¿Altura "sin decidir" en el inventario, o el reporte siempre parte de alturas fijas?
2. Umbrales de los agujeros: 5 % del tiempo y 3 dB.
3. ¿Hace falta la versión "resumida"?
4. ¿Se reemplaza el reporte actual o conviven?
5. Tope de antenas en el inventario.
6. ¿El texto por reglas alcanza para el PDF, o se deja corto y se apuesta al paso de la IA?
