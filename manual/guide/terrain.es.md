# Definir el terreno

La pestaña Terreno convierte un punto del mapa en un corte del suelo. Todo lo demás —el diagrama, los destinos, el
reporte— se construye sobre esto.

## Fijar el emplazamiento

A la izquierda, debajo de **Emplazamiento**, poné la **Latitud (°)** y la **Longitud (°)**. Podés tipearlas, pegar un
locator en el buscador de arriba, o hacer clic en el mapa. Tildá **Bloquear el punto del sitio** para que no se mueva por
accidente.

El emplazamiento es donde está parada la antena. Ponelo donde va a ir la torre de verdad.

## Apuntar y llegar

Debajo de **Trayecto**, fijá el **Azimut (°)** (0° = norte, en sentido horario) y la **Distancia (km)**. El azimut es la
dirección hacia la que querés mirar; la distancia es hasta dónde llega el perfil. En **Hacia atrás** elegís si también se
dibuja el suelo detrás de la antena.

<figure markdown="span">
  ![El mapa con el punto del sitio](../assets/screenshots/es/terrain-map-coastal.png)
  <figcaption>El emplazamiento en el mapa, sobre el ejemplo costero. v0.91.</figcaption>
</figure>

## Leer el perfil

La tarjeta **Perfil de elevación** dibuja el suelo a lo largo de ese azimut: altura sobre el nivel del mar contra
distancia. Las fichas de arriba te dan la altura del sitio, el punto más alto y el más bajo, qué hay al final y a qué
distancia está el mar.

Qué mirar:

- El suelo que sube en los primeros cientos de metros te cuesta los ángulos bajos.
- El suelo que baja —una pendiente hacia el mar, por ejemplo— los ayuda.

<figure markdown="span">
  ![El perfil de elevación sobre el ejemplo costero](../assets/screenshots/es/terrain-profile-coastal.png)
  <figcaption>La tarjeta del perfil: una pendiente que baja hacia el mar. v0.91.</figcaption>
</figure>

La **Vista 360°** muestra lo mismo en todas las direcciones: la altura del terreno respecto del sitio, con el norte
arriba. Hacé clic en cualquier dirección para ver su perfil.

## El suelo debajo de la antena

**Suelo del lugar** fija las constantes eléctricas del suelo (ε y σ). Para una antena horizontal casi no mueve los
ángulos útiles; para una vertical o un 4 Square pesa mucho. Si no sabés, dejá **Promedio (pastoril, arcilla)**.

## Qué verificar

- El punto del sitio está en el lugar correcto (bloqueado si lo movés por accidente).
- El azimut apunta adonde querés trabajar.
- La distancia llega lo bastante lejos —más allá de las primeras lomas, al menos hasta el horizonte que te importa.

## Límites de este paso

Los datos de elevación tienen unos 30 m por punto; árboles y construcciones no figuran. Torres a menos de unos 30 m entre
sí son indistinguibles.
