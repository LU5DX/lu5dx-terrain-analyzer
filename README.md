# LU5DX Terrain Analyzer

Herramienta web de una sola página para analizar el efecto del terreno real sobre antenas de HF.
Hermana del [LU5DX Four Square Array Designer](https://github.com/LU5DX/lu5dx-4square-designer).

A single-page web tool to analyse the effect of real terrain on HF antennas.
Sister project of the [LU5DX Four Square Array Designer](https://github.com/LU5DX/lu5dx-4square-designer).

**Estado / Status:** en desarrollo, etapa 1 / in development, stage 1.

## Etapas / Roadmap

1. **Lector de perfil / Profile reader** — elegir un punto en el mapa, bajar la elevación, mostrar perfiles por azimut, extraer distancia al mar, altura y pendiente, y aplicar las tablas del capítulo "El mar y el terreno" de la guía.
   Pick a point on the map, fetch elevation, show per-azimuth profiles, extract distance to the sea, height and slope, and apply the tables from the guide's "The sea and the terrain" chapter.
2. **Antenas horizontales / Horizontal antennas** — reflexión y difracción sobre el perfil, validado contra HFTA.
   Reflection and diffraction over the profile, validated against HFTA.
3. **Verticales / Verticals** — sobre perfil real, experimental.
   Over the real profile, experimental.
4. **Editor 3D y optimizador / 3D editor and optimiser** — arrastrar y soltar antenas, y optimizador de emplazamiento.
   Drag-and-drop antennas and a siting optimiser.

## Datos de elevación / Elevation data

Los mosaicos de elevación provienen de Terrain Tiles en AWS Open Data (formato Terrarium), leídos directamente desde el navegador, sin cuenta ni clave.
Elevation tiles come from Terrain Tiles on AWS Open Data (Terrarium format), read straight from the browser with no account or key.

Terrain Tiles: https://registry.opendata.aws/terrain-tiles

## Licencia / Licence

GNU GPL v3. Ver / see [LICENSE](LICENSE).

73, Martin LU5DX
