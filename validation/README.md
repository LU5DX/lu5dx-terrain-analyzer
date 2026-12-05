# Validación del motor / Engine validation

`engine.js` se verifica de dos maneras. / `engine.js` is checked in two ways.

1. **Contra teoría / Against theory** — `node tests/engine.test.js`: casos con solución exacta (suelo plano, pendiente,
   dos rayos sobre el mar, semiplano conductor de Sommerfeld) y continuidad del diagrama.
   Closed-form cases (flat ground, slope, two rays over the sea, Sommerfeld's conducting half-plane) and pattern continuity.
2. **Contra OpenHFTA / Against OpenHFTA** — una reimplementación de HFTA (N6BV), usada como caja negra.
   A reimplementation of HFTA (N6BV), run as a black box.

## Reproducir / Reproduce

    # en Linux o WSL / on Linux or WSL
    sudo apt-get install -y gfortran make git python3-numpy python3-matplotlib
    git clone --depth 1 https://github.com/RioDXGroup/openhfta.git ~/openhfta && make -C ~/openhfta
    python3 validation/dump_openhfta.py ~/openhfta     # escribe / writes openhfta_results.csv
    node validation/compare.js                          # igual a igual / like for like
    node validation/compare.js --physical               # el motor tal como lo usa la herramienta / the engine as the tool uses it

162 diagramas: 9 perfiles, dipolo a 10, 20 y 30 m, en 7,1, 14,2 y 28,4 MHz, con y sin difracción.
162 patterns: 9 profiles, dipole at 10, 20 and 30 m, at 7.1, 14.2 and 28.4 MHz, with and without diffraction.

## Qué significa "igual a igual" / What "like for like" means

HFTA simplifica varias cosas, según la documentación de OpenHFTA (`docs/THEORY.md`). `compare.js` las activa también de
nuestro lado para comparar la mecánica de rayos y no las convenciones:
HFTA simplifies several things, as OpenHFTA's documentation describes. `compare.js` switches them on in our engine too, so
that the comparison is about the ray mechanics and not about conventions:

- perfil de trabajo: solo puntos que difieren λ/8 en altura del anterior, más un punto lejano plano a 100000 pies
  working profile: only points differing by λ/8 in height from the previous one, plus a flat far point at 100000 ft
- las reflexiones conservan toda la amplitud (solo cambia la fase) / reflections keep full amplitude (phase only)
- los bordes difractan como conductores perfectos / edges diffract as perfect conductors
- dipolo con diagrama cos(2/3·ángulo) / dipole pattern cos(2/3·angle)
- promedio de 5 muestras (1,25°) sobre la magnitud / 5-sample (1.25°) average of the magnitude

El motor de la herramienta no usa esas simplificaciones: aplica el coeficiente de reflexión completo del suelo y trata cada
borde con las propiedades de sus dos caras.
The tool's engine does not use those simplifications: it applies the full ground reflection coefficient and treats every
edge with the properties of its two faces.
