# DOCS_STYLE — convención del manual del LU5DX Terrain Analyzer

Este archivo es el contrato de estilo de toda página del manual. Lo sigue quien escribe a mano y lo sigue el
pipeline de mantenimiento automático. Si una página no cumple estas reglas, se corrige antes de publicar.

## Reglas globales

1. **Estado actual, no historial.** Se describe cómo funciona la herramienta HOY (v0.91). Nada de "desde la
   versión tal" ni de contar cómo se llegó. Si algo es nuevo, se describe como es, sin fecha.
2. **Unidades siempre explícitas.** m, km, MHz, dBi, dB, grados (°). Nunca "altura 20" sin unidad. Decimales con
   el formato de la interfaz (coma en español, punto en inglés).
3. **Voz.** Escribe Martín, radioaficionado, explicando a otro radioaficionado. Sin "delve", sin "en esta sección
   veremos", sin listas de más de ~7 bullets, sin pasiva impersonal. Frases cortas. Primero la idea, después el detalle.
4. **Nombres de la interfaz.** Botones, pestañas y campos se toman SOLO de las tablas de textos de `index.html`
   (claves `T.es.*` / `T.en.*`). Nunca se inventa ni se retraduce un nombre. Si un texto no está en la tabla, no se
   escribe: se anota como pregunta para Martín.
5. **Límites.** La sección de límites repite lo que la app ya avisa (las advertencias de las tablas de textos) más la
   lista vigente de `HANDOFF.md` ("Límites vigentes del cálculo"). Ni más ni menos. Nada de "esto es mejor que HFTA".
6. **Nada despectivo** hacia N6BV, la ARRL ni otras herramientas. Comparaciones técnicas concretas, con números.
7. **Capturas.** Por tarjeta (elemento), no la pantalla entera. Regeneradas con `tools/screenshots.py`, nunca a mano.
   Cada captura lleva la versión en el pie de la figura.
8. **Figuras y ecuaciones.** Figuras con glightbox (clic para ampliar). Ecuaciones con MathJax: `\( ... \)` en línea,
   `\[ ... \]` en bloque.
9. **Idiomas.** Archivos con sufijo `.en.md` / `.es.md`. El inglés es el original; el español se traduce con caché por
   hash (`tools/translation_cache.py`). Misma estructura en ambos.

## Esqueleto por tipo de página

### A. Paso a paso (guía de usuario)
```
# <Título>
(<un párrafo: qué vas a lograr acá>)
## Qué necesitás antes
## Paso 1 — <verbo>
   qué hacer · qué mirar en pantalla · qué número importa
## Paso 2 — ...
...
## Límites de este paso
   (advertencias tal como la app las muestra)
```

### B. Explicación (concepto)
```
# <Título>
(<la idea en una frase>)
## El detalle
## Cuándo importa
## Límites
(<1 figura mínimo>)
```

### C. Referencia (tabla de controles)
```
# <Título>
| Campo | Qué significa | Unidad |
|---|---|---|
...
```

### D. Ejemplo de punta a punta
```
# <Título>
## El objetivo
## Inventario → terreno → destinos → 3D → reporte
## Qué concluye
(<captura de cada pestaña>)
```

### E. Método y validación (documentación científica)
```
# <Título>
## El problema
## El método (ecuaciones, referencias)
## Validez (error esperado)
## Límites
## Referencias
```

## Convenciones menores

- Títulos: H1 en mayúsculas (el CSS ya los pone), H2 con regla inferior, H3 en color acento.
- Tablas con encabezado en IBM Plex Mono (el CSS lo hace solo).
- Los ejemplos usan las tres estaciones de ejemplo (ver `guide/examples/`): Junín (plano), Sierras de San Luis
  (serrano) y Valparaíso (costero). Todas ficticias, sin callsigns reales.
- El pie de página y la portada dicen la versión (v0.91) y "en desarrollo".
