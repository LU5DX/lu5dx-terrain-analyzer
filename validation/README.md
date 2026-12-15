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

## Árbitro independiente: solución de onda completa / Independent referee: full-wave solution

Cuando el motor y OpenHFTA no coinciden, ¿quién tiene razón? `fullwave/mom.py` resuelve el mismo problema sin rayos ni
coeficientes de difracción: trata el terreno como una lámina conductora y resuelve la ecuación integral del campo
eléctrico por el método de momentos (unas 10 incógnitas por longitud de onda). Sirve de referencia para polarización
horizontal sobre suelo conductor perfecto. Sobre suelo plano y en pendiente reproduce la fórmula exacta a 0,1 dB.
When the engine and OpenHFTA disagree, who is right? `fullwave/mom.py` solves the same problem with no rays and no
diffraction coefficients: the terrain is a conducting sheet and the electric-field integral equation is solved by the
method of moments (about 10 unknowns per wavelength). It is the reference for horizontal polarisation over perfectly
conducting ground. Over flat and sloping ground it reproduces the exact formula to 0.1 dB.

    python3 validation/fullwave/compare_fullwave.py     # numpy, scipy, node; unos minutos / a few minutes

Diferencia rms respecto de la solución de onda completa, en dB (2 a 35°, 14,2 MHz a 10 y 20 m, 7,1 MHz a 20 m):
Rms difference from the full-wave solution, in dB (2 to 35 deg, 14.2 MHz at 10 and 20 m, 7.1 MHz at 20 m):

| Perfil / Profile | Motor, perfil crudo / Engine, raw profile | Motor, perfil simplificado / Engine, simplified | OpenHFTA |
|---|---|---|---|
| flat | 0.12 | 0.12 | 0.37 |
| hill | 0.13 | 0.13 | 1.77 |
| cliff | 0.19 | 0.19 | 2.32 |
| bluff_loanco | 0.20 | 0.20 | 1.71 |
| slope_down3 | 0.45 | 0.25 | 0.56 |
| slope_up2 | 1.02 | 0.03 | 1.90 |
| rolling | 2.39 | 1.98 | 2.79 |
| PR1T-torre1-270 | 2.55 | 1.93 | 2.47 |
| PR1T-torre1-30 | 2.11 | 2.01 | 2.63 |
| todos / all | 1.42 | 1.15 | 2.01 |

"Simplificado" = se descartan los puntos que se apartan menos de λ/8 de la recta entre sus vecinos (Douglas-Peucker).
"Simplified" = points deviating less than λ/8 from the line through their neighbours are dropped (Douglas-Peucker).

Lectura / Reading: con uno o pocos quiebres marcados (loma, barranco, pendiente) el motor coincide con la solución de onda
completa a 0,3 dB o menos. Con muchos quiebres seguidos (terreno ondulado, perfiles reales) el error es de unos 2 dB, y es
el límite del método de rayos: tampoco OpenHFTA lo resuelve mejor.
With one or a few sharp bends (hill, cliff, slope) the engine matches the full-wave solution to 0.3 dB or better. With many
bends in a row (rolling ground, real profiles) the error is about 2 dB, which is the limit of the ray method: OpenHFTA does
no better there.

## Caso real: El Junco (HC8), 21,2 MHz / A real case: El Junco (HC8), 21.2 MHz

`cases/hd8r-el-junco-az355-caso.json` es un caso exportado desde la herramienta: 5 km de ladera volcánica hacia el
azimut 355°. Se comparó el motor contra la solución de onda completa (dipolo, suelo conductor perfecto) para alturas de
10 a 50 m en pasos de 0,5 m.
`cases/hd8r-el-junco-az355-caso.json` is a case exported from the tool: 5 km of volcanic slope towards azimuth 355 deg.
The engine was compared with the full-wave solution (dipole, perfect ground) for heights from 10 to 50 m in 0.5 m steps.

| Tolerancia de simplificación / Simplification tolerance | Quiebres / Bends | Error de la figura de mérito, rms (peor) / Figure-of-merit error, rms (worst) | Mayor salto por 0,5 m de altura / Largest jump per 0.5 m of height |
|---|---|---|---|
| 2 m | 39 | 0.41 dB (0.87) | 0.67 dB |
| 5 m | 18 | 0.33 dB (0.53) | 0.31 dB |
| 10 m | 12 | 0.28 dB (0.46) | 0.07 dB |
| onda completa / full wave | — | — | 0.08 dB |

(Figura de mérito con pesos parecidos a los de HC8 hacia USA, y la curva promediada sobre 1,25°.)
(Figure of merit with weights shaped like HC8 to USA, and the curve averaged over 1.25 deg.)

Conclusiones / Conclusions:
- Los nulos profundos del diagrama (a 4° y entre 12° y 14° con la antena a 44 m) son reales: la onda completa también los da.
  The deep nulls in the pattern (at 4 deg and between 12 and 14 deg with the antenna at 44 m) are real: the full-wave solution has them too.
- Los picos por encima de +6 dB sobre el espacio libre en ángulos muy bajos son un artefacto del motor: la onda completa llega a +5,9 dB.
  The spikes above +6 dB over free space at very low angles are an artefact of the engine: the full-wave solution reaches +5.9 dB.
- Los saltos al variar poco la altura vienen de usar demasiados quiebres. Por eso la tolerancia automática es de 10 m como mínimo.
  The jumps for small height changes come from using too many bends. Hence the automatic tolerance is at least 10 m.

## Barrido de altura contra onda completa / Height sweep against the full-wave solution (v0.28)

Caso: `cases/lp1h-la-escondida-az40-80m-caso.json` (sierras de Córdoba, azimut 40°, 14 km). Al barrer la altura de la antena
de a 1 m, el motor de rayos daba saltos de hasta 19 dB en ángulos bajos en 80 m; la solución de onda completa
(`fullwave/height_sweep.py`, misma matriz para todas las alturas) es suave. Causa: con la tolerancia de λ/8 quedaban quiebres
separados por 2 a 5 longitudes de onda, fuera de la validez de la difracción por aristas.

Case: `cases/lp1h-la-escondida-az40-80m-caso.json` (Córdoba hills, azimuth 40°, 14 km). Sweeping the antenna height in 1 m steps,
the ray engine jumped by up to 19 dB at low angles on 80 m; the full-wave solution (`fullwave/height_sweep.py`, one matrix for
every height) is smooth. Cause: with a λ/8 tolerance the bends were 2 to 5 wavelengths apart, outside the validity of edge diffraction.

`python3 height_sweep.py 3.65 40 70 && node height_sweep_compare.js 3.65 10.3 20 41`

| banda / band | tolerancia / tolerance | error rms (dB) | saltos falsos / false jumps |
|---|---|---|---|
| 160 m | 10 m (0.06 λ) | 2.22 | 100 |
| 160 m | 41 m (λ/4) | 0.28 | 0 |
| 80 m | 10.3 m (λ/8) | 1.77 | 43 |
| 80 m | 20 m (λ/4) | 0.73 | 0 |
| 40 m | 5 m (λ/8) | 1.61 | 27 |
| 40 m | 10 m (λ/4) | 2.04 | 25 |
| 40 m | 20 m (λ/2) | 1.68 | 16 |

Desde v0.28 la tolerancia automática es max(10 m, λ/4). En 160 y 80 m el problema desaparece; en 40 m, sobre este terreno,
ninguna tolerancia lo resuelve: es el límite del método de rayos, y la salida es el modo de onda completa.
From v0.28 the automatic tolerance is max(10 m, λ/4). On 160 and 80 m the problem goes away; on 40 m, over this terrain,
no tolerance fixes it: that is the limit of the ray method, and the way out is the full-wave mode.

v0.29: en 40 m la tolerancia automática pasa a 20 m (λ/2). Sobre el mismo perfil, error rms entre 1° y 3° contra onda completa,
con la antena a 30 / 45 / 60 m: 8,5 / 4,1 / 4,8 dB con 10,6 m y 2,2 / 1,9 / 1,7 dB con 20 m. En 30 m (10,1 MHz) ninguna tolerancia
entre 5 y 30 m baja de 1,35 dB rms ni elimina los saltos.
v0.29: on 40 m the automatic tolerance becomes 20 m (λ/2). On the same profile, rms error between 1° and 3° against the full-wave
solution, antenna at 30 / 45 / 60 m: 8.5 / 4.1 / 4.8 dB with 10.6 m and 2.2 / 1.9 / 1.7 dB with 20 m. On 30 m (10.1 MHz) no
tolerance between 5 and 30 m gets under 1.35 dB rms or removes the jumps.

## Modo de onda completa (ecuación parabólica) / Full-wave mode (parabolic equation), v0.30

`engine.js` → `pePattern`: ecuación parabólica de ángulo ancho, paso partido (split-step), suelo en escalera de λ/8, pasos de λ/2,
polarización horizontal sobre conductor perfecto, solo terreno hacia adelante. Es el método estándar para propagación sobre terreno
irregular (Barrios 1994; Donohue y Kuttler 2000; Levy 2000). Comparación contra el método de momentos (`fullwave/height_sweep.py`
genera `mom_<f>.json`; `node pe_compare.js` compara), mismo perfil de Córdoba, barrido de alturas de a 1 m:

`pePattern` in `engine.js`: wide-angle split-step parabolic equation, staircase ground of λ/8, λ/2 steps, horizontal polarisation over
a perfect conductor, forward terrain only. It is the standard method for propagation over irregular terrain. Against the method of
moments, same Córdoba profile, height swept in 1 m steps:

| banda / band | rayos: rms / saltos | onda completa: rms 2°–35° | 1°–3° | saltos / jumps | ms por antena |
|---|---|---|---|---|---|
| 160 m | 0.28 dB / 0 | 0.18 dB | 0.90 dB | 0 | 20 |
| 80 m | 0.73 dB / 0 | 0.43 dB | 0.40 dB | 0 | 35 |
| 40 m | 1.68 dB / 16 | 0.71 dB | 0.41 dB | 0 | 150 |
| 30 m | 1.35–2.2 dB / 12+ | 1.04 dB | 0.35 dB | 0 | 215 |

(saltos contados fuera de los nulos / jumps counted away from the nulls). Con escalones de λ/16 y pasos de λ/4 el error en 40 m baja a
0,45 dB, a cinco veces el tiempo. Sobre terreno plano el resultado es exacto (3e-4) y los fasores coinciden con los del motor de rayos.
Límites: suelo perfecto (los máximos quedan unos 0,3–0,5 dB por encima de los de suelo real y los nulos más profundos), sin terreno
hacia atrás, sin polarización vertical.
With λ/16 stairs and λ/4 steps the 40 m error drops to 0.45 dB, at five times the run time. Over flat ground the result is exact (3e-4)
and the phasors equal those of the ray engine. Limits: perfect ground (peaks about 0.3–0.5 dB above those over real ground, deeper
nulls), no terrain behind, no vertical polarisation.

### El Junco, azimut 24° (v0.31)

Caso `cases/hd8r-el-junco-az24-20m-caso.json`: ladera que baja unos 4° hacia el mar. Tres métodos sobre el mismo perfil (hasta 12 km en
20 m y 8 km en 15 m, suelo perfecto), error rms entre 3° y 35° contra el método de momentos, antena a 20 / 30 / 40 m:
Case: a slope falling about 4° towards the sea. Three methods on the same profile, rms error from 3° to 35° against the method of
moments, antenna at 20 / 30 / 40 m:

| banda / band | onda completa / full wave | rayos, tolerancia 10 m / rays, 10 m | rayos 5 m / rays 5 m |
|---|---|---|---|
| 20 m | 1.28 / 0.67 / 0.67 dB | 4.04 / 2.62 / 4.23 dB | 1.95 / 1.00 / 2.09 dB |
| 15 m | 0.86 / 1.17 / 1.34 dB | 3.74 / 4.17 / 4.69 dB | 2.26 / 2.12 / 2.00 dB |

Primer nulo en 20 m con la antena a 40 m: momentos 11,0°, onda completa 11,25°, rayos (10 m) 8,25°. Desde v0.31 el método por defecto
para antenas horizontales es la onda completa.
First null on 20 m, antenna at 40 m: moments 11.0°, full wave 11.25°, rays (10 m) 8.25°. From v0.31 full wave is the default method for
horizontal antennas.


## Vertical polarisation, full wave over real ground (v0.49)

Until v0.48 verticals were calculated with rays only. On the user's site (La Escondida, 4 Square on 80 m, base at 3 m) the
ray result changed by 15 dB at 1–4° of elevation between azimuths 329° and 330°: with the profile simplified to 20 m a
small rise near the antenna was kept on one azimuth and dropped on the other.

`pePattern` now accepts `pol: 'v'`. The ground is an impedance boundary (Leontovich), land up to `farFrom` and sea
beyond, solved with the discrete mixed Fourier transform of Dockery and Kuttler on the same staircase and with the same
staged reading as the horizontal case. The source includes the surface wave of its ground with its own weight: without
it the field is exact over a uniform flat ground but wrong as soon as the ground changes.

Reference: `fullwave/mom_v.py`, a boundary integral equation for the magnetic field with the same impedance condition
(pulse basis, point matching, 10 unknowns per wavelength), checked on flat ground against the two-ray formula
(0.1 dB above 5° over land; the cut ends of the surface leave about 0.5 dB of ripple below 10° over sea).

`node fullwave/vertical_dump.js && python3 fullwave/vertical_compare.py` — isotropic source, rms and maximum difference
against the reference from 5° to 35°:

| Case | MHz | Source height | Full wave rms / max | Rays rms / max |
|---|---|---|---|---|
| Flat, shore at 300 m | 14.15 | 5 m | 0.20 / 0.77 | 0.69 / 1.49 |
| Flat, shore at 300 m | 3.65 | 11 m | 0.44 / 1.48 | 2.31 / 7.83 |
| Flat, shore at 100 m | 7.1 | 7 m | 0.36 / 0.81 | 2.56 / 6.99 |
| Bluff 60 m, edge at 100 m, sea | 7.1 | 7 m | 0.77 / 1.93 | 1.26 / 2.78 |
| Bluff 60 m, edge at 100 m, sea | 3.65 | 11 m | 1.69 / 4.32 | 2.02 / 5.97 |
| Slope down 3°, 3 km | 7.1 | 7 m | 0.19 / 0.54 | 0.23 / 0.83 |
| Slope up 2°, 2 km | 7.1 | 7 m | 0.32 / 0.53 | 0.66 / 2.42 |
| Hill 40 m at 600 m | 7.1 | 7 m | 0.31 / 0.60 | 0.75 / 1.44 |
| La Escondida az 40° | 3.65 | 11 m | 0.55 / 1.56 | 0.62 / 1.15 |
| La Escondida az 40° | 7.1 | 7 m | 0.36 / 0.76 | 0.59 / 1.25 |
| El Junco az 24° | 3.65 | 11 m | 0.49 / 1.12 | 0.77 / 2.46 |
| Low source, shore at 100 m | 7.1 | 2.1 m | 0.40 / 0.85 | 2.51 / 6.92 |
| Low source, hill 40 m at 600 m | 7.1 | 2.1 m | 0.28 / 0.53 | 5.29 / 13.04 |
| Low source, La Escondida az 40° | 3.65 | 4.1 m | 0.54 / 1.50 | 0.67 / 1.00 |

What it shows: with the sea in front the ray method misses the gain at low angles (it decides land or sea at the
reflection point; the sea acts over the whole Fresnel zone). The weak case of the full wave is the bluff one wavelength
from the antenna (a 60 m step in one range step). Above 30° the full wave runs up to 1.5 dB high on some profiles.
Not checked: 17 m and above, sea followed by land again, and the 4 Square array factor (only the single source).


## Earth curvature (v0.50)

The profile handed to both methods is lowered by d² / 2R, R = 4/3 of the Earth's radius (12 m at 14 km, 30 m at 22.5 km,
147 m at 50 km). Elevation angles stay measured from the horizontal at the antenna. Beyond the last point of the profile
the ground still continues flat. Full wave over flat ground, with and without the curvature (dB, isotropic source):

| Case | 0.5° | 1° | 2° | 3° and above |
|---|---|---|---|---|
| Dipole at 20 m, 14.15 MHz, 22.5 km | −19.6 → −19.1 | −13.8 → −13.4 | −7.8 → −7.9 | same |
| Dipole at 20 m, 14.15 MHz, 50 km | −19.7 → −18.2 | same | −7.7 → −7.8 | same |
| Dipole at 60 m, 3.65 MHz, 14 km | −21.9 → −21.8 | −15.9 → −15.8 | −9.9 → −9.8 | same |
| Vertical over sea, 7.1 MHz, 22.5 km | 0.5 → 0.7 | same | 4.4 → 4.3 | within 0.1 |

So within the distances the tool uses, the curvature is a small correction; what it mainly changes is how high a far
ridge stands on the horizon.

## Horizontal polarisation, full wave over real ground (v0.62)

Up to v0.61 the full-wave mode treated the ground as a perfect conductor for horizontal antennas. From v0.62 it uses the
same impedance boundary as for verticals, with `alpha = -j k sqrt(n2 - 1)`, land up to the shore and sea beyond.

Reference: `fullwave/mom_v.py` with `pol='h'` (the same boundary integral equation; on flat ground it reproduces the two-ray
formula within 0.1 dB from 5 degrees up). Run `node fullwave/horizontal_dump.js && python3 fullwave/horizontal_compare.py`.

Error against the reference, 5 to 35 degrees, isotropic source, dB. "Weighted" is weighted by the power of the reference at
each angle, so an error inside a null counts little; "max" is the largest error at any angle.

| Case | MHz | h (m) | real ground: weighted | max | perfect conductor: weighted | max |
|---|---|---|---|---|---|---|
| slope down 3°, 3 km | 14.15 | 15 | 0.26 | 1.05 | 0.85 | 1.96 |
| slope up 2°, 2 km | 14.15 | 15 | 0.14 | 0.39 | 0.64 | 1.01 |
| hill 40 m at 600 m | 14.15 | 15 | 0.05 | 0.14 | 0.83 | 1.43 |
| hill 40 m at 600 m | 14.15 | 30 | 0.10 | 0.44 | 0.86 | 8.07 |
| hill 40 m at 600 m | 14.15 | 45 | 0.16 | 2.72 | 0.69 | 3.54 |
| hill 40 m at 600 m | 7.1 | 20 | 0.07 | 0.13 | 0.69 | 1.02 |
| hill 40 m at 600 m | 3.65 | 20 | 0.14 | 0.37 | 0.29 | 0.72 |
| hill 40 m at 600 m | 21.2 | 20 | 0.07 | 3.07 | 0.81 | 11.85 |
| bluff 60 m, edge at 100 m, sea | 14.15 | 15 | 0.19 | 0.47 | 0.87 | 1.51 |
| flat, shore at 300 m | 7.1 | 20 | 0.03 | 0.10 | 0.70 | 1.07 |
| slope down 3°, 3 km | 28.4 | 20 | 0.38 | 1.65 | 1.01 | 7.03 |
| La Escondida az 40 | 7.1 | 20 | 0.42 | 0.74 | 0.83 | 1.83 |
| La Escondida az 40 | 7.1 | 60 | 0.37 | 3.69 | 0.81 | 5.88 |
| La Escondida az 40 | 14.15 | 30 | 0.37 | 6.20 | 0.93 | 3.56 |
| La Escondida az 40 | 14.15 | 60 | 0.33 | 1.99 | 1.10 | 9.81 |
| El Junco az 24 | 14.15 | 15 | 0.17 | 1.12 | 0.77 | 1.27 |

On flat ground the march equals the two-ray formula with the reflection coefficient of the ground within 0.05 dB, from 1.8 to
28 MHz and from 5 to 60 m of height (tests, group 17). The large "max" values are at the bottom of nulls, where a fraction
of a degree of shift is several dB. Not covered: ground constants other than average land and sea, and the terrain behind.

## Sea followed by land, tall verticals and the 4 Square (v0.66)

**Sea followed by land.** `pePattern` now takes the sea as stretches of the profile (`o.sea`), so the land beyond a bay or on an
island counts. Reference: `mom_v.py` with `sea=[(from, to)]`. `node fullwave/sea_land_dump.js && python3 fullwave/sea_land_compare.py`.
Power-weighted error, 5 to 35 degrees, dB; "before" is the sea going on for ever from the first shore.

| Case | pol | MHz | h (m) | now | before |
|---|---|---|---|---|---|
| flat: land 300 m, sea to 1500 m, land | v | 7.1 | 7 | 0.21 | 0.77 |
| flat: land 300 m, sea to 1500 m, land | v | 3.65 | 11 | 0.23 | 0.91 |
| flat: land 100 m, sea to 400 m, land | v | 7.1 | 7 | 0.24 | 1.19 |
| bay 200..1000 m, then a hill of 80 m at 2 km | v | 7.1 | 7 | 0.30 | 1.16 |
| bay 200..1000 m, then a hill of 80 m at 2 km | v | 14.15 | 5 | 0.26 | 1.01 |
| bluff 40 m, sea 150..2500 m, far shore rising | v | 3.65 | 11 | 1.26 | 1.72 |
| flat: land 300 m, sea to 1500 m, land | h | 14.15 | 20 | 0.03 | 0.03 |
| bay 200..1000 m, then a hill of 80 m at 2 km | h | 14.15 | 20 | 0.21 | 0.64 |

The weighted figure hides where the old model failed: below 7 degrees it gave verticals 2 to 10 dB too much.

**Verticals with the base at 10 m** (radiating centre at 10 m + 0.1 wavelength; `vertical_dump.js`, last eight cases): rms 0.42
(160 m, hill), 0.51 (160 m, shore at 300 m), 0.79 and 0.62 (La Escondida, 160 and 80 m), 0.61 (80 m, hill), 0.55 (40 m, slope),
0.26 (40 m, shore at 100 m), 0.27 (20 m, hill).

**4 Square.** The tool takes the array as one source at its centre with the array factor as elevation pattern. Reference: the
three element positions along the diagonal, each over its own ground, added with their phases
(`node fullwave/foursquare_dump.js && python3 fullwave/foursquare_compare.py`). Weighted error, dB: flat 0.06; hill 0.55 (80 m)
and 0.34 (160 m); slope 0.23; La Escondida 0.58 (80 m) and 0.37 (40 m); shore at 100 m 0.78 (80 m) and 0.36 (40 m); 60 m bluff
100 m away with sea 1.18 (4.3 in a null).

## Very tall horizontal antennas (v0.75)

The height cap went from 100 to 300 m. On flat ground the full wave equals the two-ray formula within 0.04 dB with the
antenna at 240 m from 1.83 to 28.4 MHz. Against `mom_v.py` (`pol='h'`), last eight cases of `horizontal_dump.js`,
5 to 35 degrees, dB:

| Case | MHz | h (m) | weighted | rms | max |
|---|---|---|---|---|---|
| hill 40 m at 600 m | 1.83 | 240 | 0.33 | 0.55 | 1.70 |
| La Escondida az 40 | 1.83 | 240 | 0.32 | 0.39 | 1.25 |
| hill 40 m at 600 m | 3.65 | 240 | 0.51 | 0.71 | 2.17 |
| La Escondida az 40 | 3.65 | 240 | 0.68 | 0.85 | 1.69 |
| ridge 120 m at 3 km | 3.65 | 240 | 0.16 | 0.40 | 1.29 |
| hill 40 m at 600 m | 7.1 | 150 | 0.49 | 0.75 | 2.36 |
| La Escondida az 40 | 7.1 | 120 | 0.43 | 0.84 | 3.83 |
| hill 40 m at 600 m | 14.15 | 120 | 0.41 | 0.43 | 1.15 |

Not covered: more than about 6 wavelengths of height over terrain. A tall antenna also needs a long profile: the
ground that reflects towards 2 degrees is at 29 times the height.

## Ground that falls away from the foot of the antenna, and angles above 35 degrees (after v0.89)

Scripts, cases and results: `fullwave/steep_foot/`. Nothing in the engine changed; this is a measurement of where it
stops being good, made before taking the patterns beyond 35 degrees.

    cd validation/fullwave/steep_foot
    node foot_cases.js && node report.js foot                  # 75 cases, 2 to 40 degrees
    node high_cases.js && node report.js high                  # 30 cases, real profiles, 2 to 88 degrees
    node synthetic_high_cases.js && node report.js synthetic   # 21 cases, simple shapes, 2 to 88 degrees
    python referee.py foot                                     # only to make the reference again (about 15 minutes)

The reference (`ref_*.json`, method of moments of `mom_v.py`) is stored; the cases are made again by the first command of
each line. The printed tables are in `results_*.txt`. Errors are in dB against the reference: plain rms, rms weighted by
power, and the error of the mean power of the band. Sources: an isotropic line source (the pattern of a dipole in the
vertical plane), a vertical, and three line sources in line with no radiation backwards, standing for a Yagi.

### The limit: a slope that starts under the antenna

**Between 21 and 35 degrees the engine loses accuracy when the ground falls away from the very foot of the antenna.**
A slope for 400 m from the foot, then flat; dipole at 20 m on 14.15 MHz; published engine, weighted rms:

| slope from the foot | 5 to 20 deg | 21 to 35 deg | mean power, 21 to 35 |
|---|---|---|---|
| level | 0.0 | 0.1 | 0.0 |
| 3 deg down | 0.1 | 0.6 | +0.5 |
| 6 deg down | 0.2 | 1.3 | +1.1 |
| 10 deg down | 0.5 | 3.1 | -0.3 |
| 15 deg down | 1.3 | 3.2 | -2.0 |
| 20 deg down | 2.3 | 3.8 | -3.1 |
| 25 deg down | 3.5 | 4.0 | -3.4 |
| 6 to 20 deg up | 0.2 | 0.8 to 1.2 | -0.7 to -1.1 |

The same slopes at 7.1 MHz (antenna at half a wavelength) stay within 1.1 dB up to 15 degrees down and 1.6 dB at 25.

What it is and what it is not, on the 10 and 20 degree slopes:

- It is the ground of the first 100 m. With 100 m of level ground before the same slope the error between 21 and 35
  degrees goes from 3.1 and 3.8 dB to 0.5 and 0.4.
- It is not the radiation towards the back: the array with no back lobe gives 2.9 and 3.3 dB, the dipole 3.1 and 3.8.
- It is not the ground behind: with the hillside going on up behind the antenna, 3.1 and 4.3 dB.
- Part of it is the angular filter of the source in `pePattern`, which passes nothing steeper than 42 to 50 degrees: over
  ground that falls by an angle t, the reflected wave that ends at an elevation a leaves the antenna going down at a + 2t.
  With the filter moved to 80-89 degrees (`wide_filter.js`) some cases mend (Loanco bluff, 20 m: 1.3 to 0.2 dB; PR1T on
  80 m: 2.5 to 1.3 and 0.7) and others get worse (PR1T az 270 on 20 m: 1.7 to 2.9). The rest is not explained; the
  stepped ground of the method is the suspect, not shown.

Real profiles, published engine, weighted rms (`results_foot.txt` has each case):

| profile | slope at the foot | 5 to 20 deg, median / worst | 21 to 35 deg, median / worst |
|---|---|---|---|
| PR1T az 30 and az 270 (12 cases) | 14 to 21 deg down | 0.6 / 1.0 | 1.6 / 2.5 |
| El Junco az 24, La Escondida az 40, Loanco bluff (18 cases) | 2 to 6 deg down | 0.2 / 0.6 | 0.8 / 1.7 |

On PR1T the worst cases are the antennas near one wavelength high on 20 m (2.3 and 2.4 dB, mean power +0.7 dB) and the
80 m dipole at 15 m (2.5 dB, mean power 2.4 dB low). On 40 m (dipole at 20 m, vertical at 7 m) the error is 0.4 to 0.7 dB.
Summit or level ground behind makes no difference (within 0.1 dB). Over 5 to 35 degrees the cases that were already in
this file stay where they were: La Escondida 0.4 dB, Loanco 0.6, El Junco 0.6 to 0.7 (20 m, weighted).

Rays over the same profiles are not a way out below 35 degrees on steep ground: between 21 and 35 degrees on PR1T they
give 3.1 dB (median) and 5.8 (worst) with a tolerance of a sixteenth of a wavelength, and 3.7 / 5.9 with the tolerance the
page uses. On the gentle profiles they give 0.3 / 0.7.

### Above 35 degrees: three candidates

The engine gives nothing above 42 to 50 degrees (`high_angles_flat.js`). Candidates, real profiles, weighted rms,
median / worst (`results_high.txt`):

| | PR1T 36-50 | PR1T 51-70 | PR1T 71-88 | gentle 36-50 | gentle 51-70 | gentle 71-88 |
|---|---|---|---|---|---|---|
| rays, tolerance wl/16 | 1.9 / 3.2 | 1.3 / 3.0 | 0.8 / 1.1 | 0.3 / 1.1 | 0.2 / 0.9 | 0.4 / 0.6 |
| rays, tolerance of the page (10 to 20 m) | 3.2 / 8.8 | 2.7 / 5.8 | 1.4 / 2.2 | 0.3 / 3.0 | 0.3 / 0.7 | 0.2 / 0.9 |
| full wave, source filter at 80-89 deg | 2.0 / 2.8 | 1.6 / 2.6 | no | 0.8 / 2.2 | 1.0 / 1.6 | no |
| flat ground | 2.7 / 10.1 | 2.1 / 4.0 | 1.6 / 1.8 | 0.7 / 4.4 | 0.5 / 1.2 | 0.4 / 1.0 |

"Gentle" is El Junco (az 24 and az 355) and La Escondida, first 3 km. On flat ground the full wave with the filter moved is
exact up to 80 degrees (0.34 dB), at 8 to 10 times the computing time of the 1 to 35 degree run; rays take a few
milliseconds. On the 21 simple shapes of `results_synthetic.txt` rays with wl/16 stay within 0.9 dB (worst case) from 21 to
88 degrees. The fine tolerance is for the high angles only: from 5 to 20 degrees it is worse than the full wave on the
real profiles (1.3 / 2.9 against 0.2 / 0.6 on the gentle ones).

Reading: above 35 degrees, rays over the real profile with a fine tolerance are the best of the three or level with the
best; where the ground falls steeply from the foot nothing measured here gets under 2 to 3 dB.

Not covered: the join between the two methods near 35 degrees; stacks; 160 m; verticals beyond these cases. The steep real
profiles are two bearings of one site, sampled every 30 m, without its real ground behind.

### The join at 35 degrees

    node high_cases.js && node synthetic_high_cases.js && node join_report.js        # results_join.txt

How far apart the full wave and the rays (tolerance wl/16) are, in dB, where the referee is within 20 dB of its peak:

| | at 33 deg, median / largest | at 35 deg | at 37 deg | at 40 deg |
|---|---|---|---|---|
| El Junco and La Escondida (18 cases) | 0.8 / 3.1 | 1.0 / 1.9 | 0.9 / 2.6 | 2.2 / 5.8 |
| simple shapes (21 cases) | 0.5 / 3.6 | 0.7 / 4.1 | 1.1 / 4.9 | 2.0 / 5.8 |
| PR1T (12 cases) | 1.8 / 8.6 | 2.9 / 7.8 | 3.6 / 7.0 | 1.8 / 9.2 |

A hard cut would put that gap in the pattern as a step. Ways of passing from one to the other (weight of the rays as a
raised cosine between two angles), weighted rms against the referee from 30 to 42 degrees, median / worst:

| passage | El Junco and La Escondida | simple shapes | PR1T |
|---|---|---|---|
| hard cut at 35 | 0.6 / 1.0 | 0.6 / 2.1 | 2.2 / 3.9 |
| 33 to 37 | 0.6 / 0.9 | 0.6 / 2.1 | 2.1 / 3.6 |
| 35 to 40 | 0.7 / 1.0 | 0.6 / 2.4 | 2.0 / 3.9 |
| 32 to 38 | 0.5 / 0.9 | 0.6 / 2.1 | 2.1 / 3.6 |
| 30 to 40 | 0.5 / 0.8 | 0.5 / 2.0 | 2.0 / 3.5 |

They are all within a few tenths of each other, and mixing in power or in dB gives the same. The tool uses 35 to 40: the
full wave alone up to 35 degrees, so nothing published for 1 to 35 degrees changes, and the rays alone from 40. A raised
cosine over 5 degrees moves the weight by 0.31 per degree at most, so the gap shows as a third of itself per degree at
its steepest. From 30 to 42 degrees the rays alone are closer to the referee than the full wave alone on the gentle
profiles (0.4 / 1.0 against 1.5 / 3.1) and about the same on PR1T (2.7 / 5.7 against 3.1 / 3.8).

The tool has the passage from 35.5 to 40 degrees, not from 35: the page averages its curves over 1.25 degrees, so the point
at 35 degrees takes values up to 35.5, and starting there leaves everything shown up to 35 degrees as it was. The whole
pattern as the tool builds it (`engine.js`: `JOIN`, `joinField`), weighted rms against the referee, median / worst:

| | 5 to 35 deg | 36 to 40 | 41 to 60 | 61 to 88 |
|---|---|---|---|---|
| El Junco and La Escondida (18 cases) | 0.4 / 0.6 | 0.7 / 1.2 | 0.3 / 0.8 | 0.3 / 0.7 |
| simple shapes (21 cases) | 0.4 / 2.9 | 0.6 / 2.7 | 0.1 / 1.0 | 0.1 / 0.5 |
| PR1T (12 cases) | 1.2 / 2.0 | 2.2 / 3.0 | 1.8 / 3.7 | 0.7 / 1.5 |

Not measured: ground that rises steeply from the foot, on real profiles. The simple slopes of 6 to 20 degrees up give 0.8
to 1.2 dB between 21 and 35 degrees; their effect on the figure of merit was not worked out.

### Holes above 40 degrees

    node fom_cases.js && node holes_check.js        # results_holes.txt

The guided report marks a hole where what is installed is more than 3 dB under what the best height would give at an angle
needed 5 % of the time or more. Since v0.90 it looks up to 90 degrees, and above 40 the pattern is rays, whose nulls are
narrower and deeper than the real ones. Do they make holes that are not there? For the 15 grounds and bands of
`fom_cases.js`, each of the four heights in turn as "installed" and the best of the four at each angle as the reference,
every whole degree from 40 to 89 was marked with the rays and with the referee: 3000 points.

| | points |
|---|---|
| hole with both | 1043 |
| hole with the rays only | 102 (3.4 %) |
| hole with the referee only | 79 (2.6 %) |
| no hole with either | 1776 |

Of the 102 holes of the rays alone, 55 have the referee between 2 and 3 dB (the same dip, just under the mark). The rest
are on the sloping grounds: 1 on flat ground, 12 on La Escondida, 27 on El Junco, 27 and 35 on PR1T; the furthest is a
null of the rays 25 dB deep where the referee has 2.8 dB (PR1T az 270, 20 m, 2 wavelengths, 44 degrees). The rays miss
about as many holes as they add. Whole degrees were used, without the 1.25 degree average of the page, which is the harder
case for a narrow null.

### What it does to the figure of merit

    node fom_cases.js && node fom_report.js        # python fom_referee.py makes ref_fom.json again (about 20 minutes, 4 GB)

What the user reads is the figure of merit, so the error was carried to it. A directive antenna (the three sources with no
back lobe, the same on both sides) at 0.5, 1, 1.5 and 2 wavelengths on 40, 20 and 10 m, over five grounds, 60 patterns. The
figure of merit is worked out with the pattern of the engine and with the pattern of the referee, and the table gives the
difference. Weights: real files of lu5dx-prn-generator (`fom_weights.json`), from square FF79 (La Escondida) to a far
destination (Z14, all of it under 20 degrees), a middle one (ZP, Paraguay, 900 km: a third to a half of it between 21
and 35 degrees) and a near one (LU-NEA, 650 km: 59 to 100 percent of it above 35 degrees). The same three are applied to
every ground, only as weights, so that the grounds can be compared; PR1T has no coordinates and flat ground no place. El
Junco also has three of its own square (EI59: Z16, US-FL, Z07).

The engine runs over the same stretch of profile as the referee: flat 3 km; La Escondida 14 km (all of it) on the three
bands; El Junco 22.5 km (all of it) on 40 and 20 m and 12 km on 10 m; PR1T 4.41 km (all of it). The referee is
`mom_many.py`, the equation of `mom_v.py` factorised once per ground and band; it gives the same numbers as `mom_v.py`
(`python mom_many.py`). Its figure of merit moves 0.1 dB at most when its level run-out is made 4 to 12 times longer.

Difference in the figure of merit, engine minus referee, absolute value, median / largest, FF79 weights:

| ground | slope at the foot | 1 to 35 deg (the published figure) | above 1 dB | 1 to 90 deg, preliminary | above 1 dB |
|---|---|---|---|---|---|
| flat | 0 | 0.0 / 0.1 | 0 of 32 | 0.0 / 0.1 | 0 of 36 |
| La Escondida az 40 | 2 deg down, broken ground further out | 0.1 / 0.5 | 0 of 32 | 0.1 / 0.5 | 0 of 36 |
| El Junco az 24 | 5 to 6 deg down | 0.2 / 1.3 | 1 of 32 | 0.2 / 0.8 | 0 of 36 |
| PR1T az 270 | 14 to 20 deg down | 0.6 / 2.4 | 6 of 32 | 0.4 / 1.4 | 3 of 36 |
| PR1T az 30 | 21 deg down | 0.6 / 3.1 | 6 of 32 | 0.4 / 1.9 | 2 of 36 |

"1 to 90, preliminary" is the engine up to 35 degrees and rays with a tolerance of a sixteenth of a wavelength from 36 to
89, with a hard cut at 35 degrees (not the gradual join the tool will have), against the referee from 1 to 89. The near
destination has no figure from 1 to 35 degrees on 10 m: none of its time is there.

On PR1T, by height: 0.5 wavelengths 0.2 / 0.9 dB, 1 wavelength 0.6 / 1.6, 1.5 wavelengths 0.6 / 3.1, 2 wavelengths
0.8 / 1.8. By destination: far 0.6 / 1.9, middle 0.6 / 3.1, near 0.4 / 1.6. With El Junco's own destinations the largest
difference is 1.0 dB (Z16, 20 m, 2 wavelengths).

Reading: the broken ground far from La Escondida costs nothing that shows in the figure of merit (0.5 dB at most); what
moves it is the slope under the antenna. At 5 to 6 degrees it stays within 0.6 dB with three exceptions of 1.0 to 1.3 dB;
at 14 to 21 degrees one figure in five is off by more than 1 dB, and not only towards near destinations: the far one
moves up to 1.9 dB. Antennas at half a wavelength stay within 0.9 dB on every ground. `results_fom.txt` has the 216 lines.

### Where the two PR1T profiles come from

`profiles/PR1T-torre1-30.00.PRO` and `profiles/PR1T-torre1-270.00.PRO` are two of the 80 test profiles of OpenHFTA
(`test/pro/` in https://github.com/RioDXGroup/openhfta), the same numbers with other line endings. They came into this
repository with the first comparison against OpenHFTA (commit 78b99cd, 2026-12-05). OpenHFTA is published under the BSD
Zero Clause License (its `LICENSE` file, as of its commit 7d62e86 of 2026-06-04), which allows using, copying and
distributing it for any purpose and asks for no notice; that file sets no separate terms for the test profiles. The
files carry no coordinates: here they are a shape of ground and nothing else, so whatever needs the place itself
(statistics of arrival angles for that square, the real ground behind the tower) cannot use them.

## The patterns of the antennas at high angles, against NEC-2 (v0.90)

    pip install PyNEC
    python validation/nec/high_angle_models.py     # writes high_angles_nec.json
    node validation/nec/high_angles_compare.js      # high_angles_results.txt

What was checked above 35 degrees against the method of moments is the ground, with a dipole and a plain directive source.
The pattern each antenna of the tool has of its own (`ANTENNAS` in `engine.js`) was set with low angles in mind and is now
used up to 89 degrees. Here each one is set beside a NEC-2 model, in free space (shape relative to straight ahead) and
over flat average ground (shape relative to the largest gain of each, so a different free-space gain does not count).
Largest difference tool - NEC in dB per band of elevation; in brackets, how far down NEC is there.

| antenna, NEC model | 35-50 | 51-65 | 66-80 | 81-89 |
|---|---|---|---|---|
| dipole | 0.0 | 0.0 | 0.0 | 0.0 |
| delta loop (free space; over ground up to 1.1) | +0.3 | +0.3 | +0.3 | +0.3 |
| Yagi 2 el, 6.1 dBi | -0.6 (-1) | -1.4 (-2) | -3.7 (-4) | -12.5 (-5) |
| Yagi 3 el, 7.1 dBi | -0.7 (-2) | -1.8 (-4) | -5.6 (-6) | -19.5 (-8) |
| Yagi 4 el, 8.6 dBi | +0.2 (-3) | -0.7 (-7) | -5.7 (-9) | -24.4 (-11) |
| Yagi 5 el, 9.6 dBi | +1.1 (-6) | +1.4 (-10) | -5.6 (-14) | -32.1 (-14) |
| Yagi 6 el, 10.9 dBi | +4.4 (-11) | +5.1 (-13) | -12.1 (-13) | -44.1 (-13) |
| Yagi 8 el, 12.1 dBi | +6.3 (-12) | -7.8 (-9) | -17.4 (-17) | -60.1 (-19) |
| vertical on the ground (over ground) | +0.7 (-2) | +1.1 (-6) | +1.4 (-14) | +1.4 (-19) |
| elevated vertical, base at 0.05 and 0.12 wl (over ground) | +1.0 (-7) | +1.2 (-12) | +1.1 (-14) | +0.9 (-19) |
| 4 Square, elevated radials, base at 0.05 wl (over ground) | -0.3 (-4) | -2.1 (-8) | -8.1 (-12) | -27.0 (-15) |
| 4 Square, base at 0.12 wl (over ground) | -0.4 (-7) | -4.4 (-11) | -15.7 (-11) | -38.3 (-10) |

The Yagis of the table are plain designs (elements after NBS Technical Note 688) with the boom scaled so that the gain in
free space is the one the tool takes for that number of elements. `high_angles_results.txt` also has the NBS designs as
they are, which have 0.8 to 2.7 dB more gain and a narrower main lobe: against those of 3 to 6 elements the tool is 3 to 13 dB
high between 35 and 65 degrees, where they are 6 to 18 dB down. So for a Yagi the pattern above 35 degrees depends on the design, more
so the more elements it has.

Reading: the dipole, the delta loop and the single verticals keep within 1.4 dB up to the zenith. The Yagi pattern of the
tool, cos^p, goes to nothing at the zenith, where a real Yagi of 2 to 4 elements is 5 to 11 dB under its forward gain: from
about 50 degrees up the tool gives a small Yagi too little. The 4 Square does the same from about 50 degrees. With 6 and 8
elements the high angles are side lobes, and no single curve fits two designs.

Aside, not a matter of high angles: the elevated vertical with its base at a quarter wave (10 m on 40 m) has its largest
gain 2.5 dB under NEC.


### The same antennas low over the ground: what the free-space pattern leaves out

The table above has the Yagis at half a wavelength and more. Near destinations open on 80 and 40 m, where antennas are a
quarter of a wavelength high or less, and there the tool assumes something it does not check: that an antenna over the ground
keeps the pattern and the gain it has in free space. `low_heights_models.py` and `low_heights_compare.js` set the tool beside
a whole antenna in NEC-2 over average ground (Sommerfeld-Norton) on 80 and 40 m, at 0.15, 0.25, 0.35, 0.5 and 1 wavelength;
the full table is in `low_heights_results.txt`. Tool - NEC, gains in dBi, 80 m (40 m is within 0.2 dB of it):

| antenna | height | 1-35, mean | 36-60, mean | 61-89, largest | largest gain |
|---|---|---|---|---|---|
| Dipole | 0.15 / 0.25 / 0.35 / 0.5 / 1 | -0.8 / +0.7 / +0.9 / -0.4 / -0.1 | the same | the same | the same |
| Yagi 2 el | 0.15 / 0.25 / 0.35 / 0.5 / 1 | -1.4 / -0.6 / -0.4 / -0.9 / -0.8 | -1.8 / -0.9 / -0.7 / -1.5 / -1.3 | -13.8 / -12.1 / -11.8 / -13.7 / -3.7 | -1.8 / -0.8 / -0.5 / -0.9 / -0.7 |
| Yagi 3 el | 0.15 / 0.25 / 0.35 / 0.5 / 1 | -0.9 / -0.2 / +0.1 / -0.3 / -0.2 | -1.5 / -0.7 / -0.4 / -1.0 / -0.9 | -20.5 / -18.8 / -18.4 / -3.0 / -3.7 | -1.3 / -0.4 / -0.0 / -0.3 / -0.2 |

- Dipole: the shape is the same at every height, to 0.0 dB; what changes is the gain, by -0.8 to +0.9 dB, the same amount at
  every angle. It is the feed resistance, which the nearness of the ground moves (58, 82, 85, 63 and 67 ohms at those heights,
  69 in free space): 10 log of the ratio gives +0.7, -0.8, -0.9, +0.4 and +0.2 dB, the differences above with the sign
  turned. Two dipoles at 0.15 and 0.35 wavelengths are compared 1.7 dB wrong, at low angles too.
- Yagis: of the differences below 35 degrees, 0.6 dB (2 elements) and 0.1 dB (3 elements) are the gain in free space of these
  designs against the one the tool takes. Without that, the height moves the gain by -0.8 dB at 0.15 wavelengths and by
  +0.2 to -0.3 dB from 0.25 wavelengths up. Above 60 degrees the missing radiation towards the zenith is there at every height.
- A 3-element Yagi of more gain (NBS, 9.7 dBi in free space) is 2.2 to 2.9 dB above the tool below 35 degrees and under it
  above 60: between designs the differences are larger than between heights.

With the floor described below ("floor" in the results file) the largest difference between 61 and 89 degrees comes down to
0.7 to 1.3 dB for both Yagis at the five heights.

Figure of merit over 1-89 degrees with the weights of GF05 to CX (all of the time above 35 degrees) and to LU_COR (a quarter of
it below 35), tool - NEC, 80 and 40 m together, smallest to largest over the five heights:

| antenna | CX, today | CX, with the floor | LU_COR, today | LU_COR, with the floor |
|---|---|---|---|---|
| Dipole | -0.8 to +0.9 | | -0.8 to +0.9 | |
| Yagi 2 el | -2.9 to -1.2 | -1.1 to +0.2 | -2.0 to -0.7 | -1.3 to -0.3 |
| Yagi 3 el | -2.9 to -0.8 | -1.3 to -0.0 | -1.7 to -0.3 | -1.2 to -0.1 |
| Yagi 3 el, NBS design | -0.5 to +1.8 | -0.3 to +3.2 | -1.4 to -0.7 | -1.3 to -0.4 |

The best of the five heights is the same with the three patterns in every case (0.25 wavelengths to CX, 0.35 to LU_COR). The
step between heights is not: from 0.15 to 0.25 wavelengths the 2-element Yagi on 80 m gains 2.0 dB to CX by the tool and 0.9
by NEC, with the floor or without it. Flat ground only; five heights; full-size elements.



### How far from the foot the slope has to start (v0.90)

The warning for steep ground first measured the fall over a fixed 100 m, a figure taken from one test: a dipole at 20 m on
14.15 MHz with 100 m of level ground before the slope. `steep_foot/lead_cases.js` asks the same of other heights and bands:
level ground for 25, 50, 100, 200 and 400 m and then 15 degrees down for 1000 m, with the antenna 0.5, 1, 2 and 4 wavelengths
up on 20 m (dipole and the array that stands for a Yagi) and 0.25 and 0.5 on 80 and 160 m (dipole). 84 cases against the
method of moments; `results_lead.txt`. Engine, weighted rms between 21 and 35 degrees, dB:

| antenna | from the foot | 25 m | 50 m | 100 m | 200 m | 400 m |
|---|---|---|---|---|---|---|
| 20 m, 0.5 wl (10.6 m) | 0.6 | 0.6 | 0.5 | 0.2 | 0.0 | 0.0 |
| 20 m, 1 wl (21.2 m) | 3.0 | 1.6 | 1.1 | 0.6 | 0.2 | 0.1 |
| 20 m, 2 wl (42.4 m) | 4.6 | 1.6 | 0.9 | 0.4 | 0.1 | 0.1 |
| 20 m, 4 wl (84.7 m) | 4.4 | 3.8 | 2.6 | 0.3 | 0.2 | 0.1 |
| 80 m, 0.25 wl (20.5 m) | 3.0 | 1.4 | 1.0 | 1.1 | 0.8 | 0.3 |
| 80 m, 0.5 wl (41.1 m) | 0.7 | 0.6 | 0.4 | 0.6 | 0.5 | 0.2 |
| 160 m, 0.25 wl (40.5 m) | 3.0 | 2.4 | 1.4 | 1.0 | 1.2 | 0.8 |
| 160 m, 0.5 wl (81 m) | 0.9 | 1.2 | 0.7 | 0.5 | 0.6 | 0.5 |

The array gives the same as the dipole within 0.5 dB. Between 5 and 20 degrees the largest figure is 2.0 dB. Figure of merit
over 1-35 degrees (FF79 to Z14, LU-NEA and ZP; 20 and 80 m): within 1 dB wherever the pattern is, with one exception that is
the referee's: at 4 wavelengths the far destination differs by 1.2 dB with 400 m of level ground, from angles of 1 to 4
degrees, whose specular point is beyond the 6 km of ground the referee was given.

- What troubles the engine is the ground close to the foot, not the ground where the wave reflects for these angles. With
  the antenna at 84.7 m the specular points of 21 to 35 degrees are 121 to 221 m away, on the slope, and 100 m of level
  ground are enough (0.3 dB). On a slope the wave that ends at 21 to 35 degrees leaves the antenna 30 degrees steeper, and it
  is those steep rays, which land within one or two heights of the foot, that the source of the engine does not carry.
- The level stretch needed grows with the height (25 to 50 m at one and two wavelengths on 20 m, 50 to 100 m at four) and,
  for the long waves, a tail of about 1 dB lasts further (200 m on 80 m, 400 m on 160 m, at a quarter of a wavelength).
- Antennas half a wavelength up are within 1 dB even with the slope from the foot, on the three bands.
- The first Fresnel zone does not order these results: with the far edge of the zone at 35 degrees as the distance, 16 cases
  are warned that are under 1 dB; with a fraction of it, cases of 2.6 dB are missed.

Distances tried for the measure of the fall (warning when the ground is 8 degrees or more below the foot at that distance,
the threshold of the tool; see below), over the 72 cases with a slope, against "more than 1 dB between 21 and 35 degrees":

| distance | warned | over 1 dB and not warned (largest) | warned and under 1 dB |
|---|---|---|---|
| 100 m, fixed | 24 | 7 (2.6 dB) | 7 |
| 2 x height | 22 | 8 (1.6) | 6 |
| 3 x height | 32 | 4 (1.2) | 12 |
| 4 x height | 32 | 4 (1.2) | 12 |
| 3 x height + 1 wavelength | 36 | 4 (1.2) | 16 |
| 5 wavelengths | 42 | 0 | 18 |
| Fresnel zone at 35 degrees, far edge | 42 | 0 | 18 |
| half of it | 30 | 4 (1.2) | 10 |
| Fresnel zone at 21 degrees, far edge | 56 | 0 | 32 |

One slope (15 degrees), synthetic ground, level stretches a factor of two apart: the distances that follow the height cannot
be told apart with them. The tool measures the fall over 3 x height + 1 wavelength (30 m at least), for each antenna and band.
Of its 16 warnings under 1 dB, 10 are antennas half a wavelength up, which this slope does not trouble, and 2 are cases of
1.0 dB. The four it misses are of 1.1 to 1.2 dB, on 80 and 160 m with the slope starting 100 to 200 m away.

The threshold, with other slopes from the foot (`slope_cases.js`, `results_slope.txt`; dipole 1 and 2 wavelengths up on 20 m
and a quarter of a wavelength on 80 m). Weighted rms between 21 and 35 degrees, and the largest difference in the figure of
merit over 1-35 degrees with the three sets of weights:

| slope from the foot | 20 m, 1 wl | 20 m, 2 wl | 80 m, 0.25 wl |
|---|---|---|---|
| 5 degrees | 0.9 / 0.5 | 1.2 / 0.6 | 0.3 / 0.4 |
| 8 degrees | 1.5 / 0.6 | 1.7 / 1.0 | 1.6 / 0.7 |
| 12 degrees | 2.7 / 3.1 | 2.9 / 1.4 | 2.8 / 1.9 |
| 15 degrees | 3.0 / 2.3 | 4.6 / 2.9 | 3.0 / 1.9 |

The figure of merit stays within 1 dB up to 8 degrees and is 1.4 to 3.1 dB off at 12. The pattern between 21 and 35 degrees
is already 1.5 to 1.7 dB off at 8 degrees, and the pattern is what is looked at: the warning shows from 8 degrees.

### The floor towards the zenith (v0.90)

The rays above 35.5 degrees use `ANTENNAS[type].high`: pattern^2 + z^2 sin^2((a - 35.5) / 54.5 x 90 deg), z the level at the zenith
in dB under straight ahead, from the NEC models with the gain the tool takes: -5, -8, -11, -13, -13 and -14 dB for 2, 3, 4, 5, 6
and 8 elements, -12 dB for the 4 Square. Up to 35.5 degrees it is the pattern as it was, and the full wave keeps that one, so
nothing changes below. `high_angles_results.txt` has a second line for each of these antennas. Largest difference tool - NEC,
36 to 89 degrees, where NEC is not more than 20 dB under its peak:

| antenna | before | with the floor |
|---|---|---|
| Yagi 2 el | -12.5 | +0.6 |
| Yagi 3 el | -19.5 | -0.5 |
| Yagi 4 el | -24.4 | -0.4 |
| Yagi 5 el | -32.1 | +2.6 |
| Yagi 6 el | -44.1 | +5.6 |
| Yagi 8 el | -60.1 | +6.3 |
| 4 Square, base at 0.05 wl | -27.0 | +1.5 |
| 4 Square, base at 0.12 wl | -38.3 | -9.8 |

The floor takes the zero at the zenith away. For 6 and 8 elements what is left between 35 and 65 degrees are side lobes, which
move with the design. For the 4 Square one level does not fit the two heights of the base. Designs of more gain than the tool
takes (the NBS ones) have less at the zenith, and there the floor is too high by up to 14 dB at angles where they are 20 dB down.



### Far ground and the rays above 35 degrees (v0.90)

LP1H, azimuth 300: the profile climbs from 4 km on to 1200 m, with stretches of up to 30 degrees facing the antenna. Above 35.5
degrees, where the rays take over, the curve came out with teeth of 0.5 to 1 dB every fraction of a degree, and the 3D lobe with
needles of several dB on single bearings. `fullwave/far_ground/` has the cases, the referee and the reports
(`lp1h_az300_three_curves.png`, `hillside_in_front.png`, `results_scan.txt`).

What it is. The ray method lets every straight stretch of the profile reflect like a mirror, whatever its size. A stretch of 30
to 60 m several kilometres away sends a level ray up at twice its slope, with a path so long that the phase turns once every
0.15 degrees. The teeth grow with the length of profile used (largest step between points 0.25 degrees apart, rays not
averaged, 36 to 48 degrees): 0.04 dB with the first kilometre, 0.41 with 3 km, 1.37 with 5 km, 4.33 with the 10 km. The referee
over the same 10 km has a ripple of 0.15 dB around its own average (0.6 at most), and averaged over 1.25 degrees it is the
referee over the first 3 km to 0.03 dB: the rays overstate those reflections about twenty times. **A stretch reflects like a
mirror only if it is large beside its Fresnel zone**, and at 4 to 10 km on 20 m that zone is 290 to 460 m.

The same stretch of thought has a second half. A hillside 150 m high rising in front of the antenna at 300, 600 or 1000 m, with
slopes of 20, 30 and 45 degrees (one plane 160 to 440 m long, with a zone of 80 to 145 m): the referee is 0.7 to 2.5 dB rms
from flat ground (up to 9 dB), and the rays over the whole profile follow it to 0.06 dB. That reflection is real, and so are
the ripples it leaves on the curve. Cutting the far ground away loses it.

What v0.90 does (`engine.js`, `highTol`): for the rays above 35.5 degrees the near ground keeps the fine tolerance (a
sixteenth of a wavelength), and beyond it the tolerance is a two-hundredth of the distance. Near is the ground as far as it
lies 5 degrees below the antenna, 200 m at least (a ray that ends above 35.5 degrees after reflecting on gentle ground left
the antenna 15 degrees or more downwards). Small far stretches merge into large ones; a large hillside stays where it is.

Page-like curves (rays, 1.25 degree average) against the referee over the whole profile averaged over 1.25 degrees, 36 to 89.5
degrees, weighted rms in dB, median / worst:

| ground of the rays | hillside in front, 20 m (18) | hillside in front, 80 m (18) | real profiles (21) | LP1H az 300 | its largest tooth |
|---|---|---|---|---|---|
| whole profile, fine (before) | 0.06 / 0.14 | 0.11 / 0.40 | 0.51 / 2.18 | 1.21 / 1.54 | 2.67 dB |
| cut where it is less than 5 degrees below the antenna | 0.83 / 2.55 | 0.82 / 3.66 | | | |
| cut at 1 km | | | 0.47 / 1.98 | 0.55 / 0.71 | 0.18 |
| far tolerance distance / 50 | 0.19 / 1.07 | 0.12 / 0.40 | 0.51 / 1.98 | 0.70 / 0.78 | 0.16 |
| distance / 100 | 0.17 / 0.97 | 0.11 / 0.40 | 0.51 / 1.95 | 0.70 / 0.78 | 0.17 |
| distance / 150 | 0.14 / 0.79 | 0.11 / 0.40 | 0.51 / 1.95 | 0.70 / 0.78 | 0.21 |
| **distance / 200** | 0.09 / 0.34 | 0.11 / 0.40 | 0.51 / 1.95 | 0.70 / 0.78 | 0.26 |
| distance / 300 | 0.07 / 0.26 | 0.11 / 0.40 | 0.51 / 1.93 | 0.78 / 0.85 | 0.72 |
| distance / 400 | 0.06 / 0.14 | 0.11 / 0.40 | 0.51 / 1.90 | 0.78 / 0.84 | 0.67 |

The two-hundredth is empirical. It is where the two demands meet: coarser, and a hillside in front loses up to 1 dB (a
tolerance of 5 m drops the point where the slope meets the plateau, the plane tilts by a degree and its reflection points
elsewhere); finer, and the teeth of LP1H come back. Also tried, and worse: cutting the far ground (first row of the cuts);
fixed far tolerances of 10, 20 and 40 m, one and two wavelengths, and an eighth and a quarter of the Fresnel zone (0.19 to 0.29
median on the hillside, up to 2.1); smoothing the heights over the Fresnel zone before the rays (0.40 to 0.48 on the hillside,
and PR1T goes from 0.78 to 0.97 and more); merging far stretches shorter than a fraction of their zone (the same as a hundredth
of the distance, or worse). A wider average in angle does not do it either: the teeth are 3 dB of noise sampled every 0.25
degrees, and windows of 3 to 5 degrees spoil the real lobes of PR1T. PR1T, steep everywhere, is the same with any of the rows.

- The step between neighbouring points in the passage (35.5 to 42 degrees) on 80 m at LP1H goes from 0.6 to 3.4 dB to 0.06 to
  0.5 (what is left at 60 and 75 m is the side of a real null). The figure of merit to a near destination moves by 0.2 dB at
  most: the teeth averaged out; single values did not (5.8 to 2.5 dBi at 38 degrees for a Yagi at 60 m).
- With vertical polarisation the same far mirrors weigh three to six times less: the ray meets the tilted stretch 10 to 30
  degrees from grazing, near the pseudo-Brewster angle, where the ground reflects 0.15 to 0.38 of a vertical wave against 0.79
  to 0.92 of a horizontal one. That is why the 4 Square came out smooth in the same charts.
- The ray method chosen for the whole range is as it was below 35.5 degrees, with the same defect at every angle (23 to 25 dBi
  at 4 to 6 degrees with a tolerance of 1 m at LP1H; smooth with 20 m). Pending, with the proper cure: that each stretch
  reflects in proportion to how much of its Fresnel zone it covers, in the ray engine, instead of simplifying the profile.
- One real profile with a hillside in front is still to be run (Ushuaia).

### Small steep far stretches: false peaks of the rays (v0.90)

LP1H at azimuth 305, 5-element Yagi 20 m up on 20 m: the page gave 17.7 dBi at 40.25 degrees. With a source without
directivity the rays gave +11.7 dB over free space at 40.5 degrees; the method of moments gives -4.3 dB and physical optics,
independent of both, -4.1 dB. In the 3D lobe it was one bearing sticking out 15 dB above its two neighbours.

The diffraction coefficients are not at fault: the transition function agrees with the Fresnel integrals to 4e-6, the wedge
coefficient with an independent transcription of Kouyoumjian and Pathak to 6e-4 over 456 combinations, and the field is
continuous across shadow and reflection boundaries. It is a limit of the ray method:

- The stretch from 9039 to 9309 m (270 m long, up 106 m) stands 250 to 350 m above the antenna, is seen from it at about 2
  degrees of elevation, and by its slope sends towards 40 degrees whatever reaches it.
- At 2 degrees of elevation the total field of the rays over the near ground is small (0.18 of free space), but it is the
  difference of large families: single diffraction adds up to 3.6 and double diffraction to 3.1, with opposite sign.
- The far stretch intercepts only part of those rays. The cancellation breaks and the remainder is what the stretch
  "reflects": 4.5 times the field of the antenna, where physical optics allows 0.16 at most.
- The stretch is a fraction of its Fresnel zone (about 100 m as the antenna sees it, against a radius of 437 m). Deciding
  ray by ray whether it is hit has no physical meaning at that scale.

What does not work, against the referee on 69 cases (13 real, 36 synthetic hillsides, 8 of LP1H on 80 and 10 m, 12 large
far walls): switching diffraction off (worse in 8 real cases and in all 36 hillsides), dropping families of rays, merging
far stretches one by one by a Fresnel threshold (worse in all hillsides and walls), cutting the ground by distance (a wall
400 m high 2 to 3 km away changes the averaged curve by up to 2.9 dB, and the rays get it right). The rays are right with
large mirrors and wrong with small ones.

What v0.90 does (`engine.js`, `steepSmall`): beyond the near limit, every run of consecutive stretches whose mirror
reflection leaves above 30 degrees is measured as the antenna sees it. A run narrower than 0.35 Fresnel radii (the square
root of wavelength times distance) is taken out of the ground of the rays: its inner points and the end whose removal moves
the profile least. The run is judged as a whole; stretch by stretch, the corner of a hillside counts as small, taking it
out tilts the hillside and four hillsides get up to 0.9 dB worse.

| | Before | With the rule (0.30 to 0.40) |
|---|---|---|
| Real (13): rms median / largest error / tooth excess | 0.71 / 13.09 / +2.05 dB | 0.62 / 5.43 / +0.51 dB |
| LP1H az 305, 20 m up: highest above 36 degrees | 17.7 dBi | 9.3 dBi |
| LP1H az 305, 45 m up: highest above 36 degrees | 16.1 dBi | 11.7 dBi |
| LP1H az 295, 20 m up: tooth excess | +0.80 dB | +0.10 dB |
| Hillsides (36), 80 and 10 m (8), far walls (12) | 0.13 / 1.08 / 0.10 dB | none changes |
| Cases more than 0.1 dB rms worse | | 0 of 69 |

The threshold was chosen on those cases, and its window is not wide: 0.25 leaves the teeth of azimuth 295, and from 0.50 on
seven hillsides on 80 m get worse (they are real mirrors, 0.48 Fresnel radii wide). So it was then tried, at 0.30, 0.35 and
0.40, on cases that had no part in choosing it, with the criterion fixed beforehand (no case more than 0.1 dB rms worse,
the flat control at 0.0 +/- 0.1 dB): PR1T (6 cases, largest change +0.03 dB), El Junco az 24 and 355, La Escondida az 40,
the pampa and LP1H az 300 (15 cases, none changes), the hillsides of `far_ground` (36, none changes), the pampa on 80 m to
CX (terrain effect +0.02 dB before and after). It does no harm there; it hardly fires there either, so those cases say
nothing about other false peaks.

The 72 bearings of the 3D lobe of LP1H, on the real terrain, 5-element Yagi on 20 m (a point against the mean of its two
neighbouring bearings, above 35.5 degrees, where the lobe is within 10 dB of its maximum):

| | Largest jump before | After | Points over 3 dB before / after |
|---|---|---|---|
| 20 m up | +15.3 dB (az 305, 40 degrees) | +1.5 dB (az 265, 45 degrees) | 5 / 0 |
| 45 m up | +4.1 dB (az 305, 40 degrees) | -1.6 dB (az 230, 36 degrees) | 1 / 0 |

The rule changes 11 of the 72 bearings at 20 m (85, 215, 220, 230, 260, 275, 280, 285, 295, 305, 315) and 10 at 45 m;
nothing changes below 35.5 degrees. On four of them besides 295 and 305 (220, 260, 280, 285, antenna 20 m up) the referee
was run: from 41 degrees up the error is the same before and after (0.63, 0.22, 0.89 and 0.88 dB rms).

What is left: the largest error of the real cases, 5.43 dB, is the ground under the antenna at LP1H az 290 (next section of
limits), which this rule does not touch; the tooth excess of +0.51 dB is Ushuaia, whose ripple the referee confirms.

To reproduce: `node evals3.js cases_real.json out.json && python report.py out.json` in `fullwave/steep_small` (and the same
with `cases_hill.json`, `cases_bands.json`, `cases_wall.json`); `ref_305.json` there is what `tests/engine.test.js` uses.

### The 3D lobe off the bearing of the antenna: dipoles and Yagis against NEC (v0.90)

Up to here the 3D lobe took the shape in azimuth from a beamwidth and a front-to-back ratio. Against whole antennas in NEC-2
over flat ground the front was right, the side was 5 to 12 dB too strong (a Yagi has a deep null off the ends of its
elements, 30 to 43 dB down at low angles, and that shape stopped at about 23 dB) and the back of the 2-element Yagi 5 to 7 dB
too strong from 40 degrees up.

The drawing now uses, for dipoles and Yagis, towards azimuth p off the boom and elevation e:

    G = A(u) E(c) [ cos2 p  H(e) + sin2 p sin2 e  V(e) ]      u = cos e cos p,   c = cos e sin p

- The elements are horizontal dipoles: a horizontally polarised part as cos p and a vertically polarised one as sin p sin e,
  each with its own ground reflection (H, V). H is what each bearing already has over its terrain; V is taken over flat ground.
- E = (cos(pi c / 2) / (1 - c2))2 makes the elements half-wave ones in place of short ones. Without it the side of a plain
  dipole comes out 2.2 dB too strong at 5 degrees and 0.5 at 60; with it, within 0.1 dB.
- A(u) is the pattern of the array against the angle to the boom. Ahead of the side it is the pattern the engine works with,
  so the front does not change. Behind, a NEC-2 model of each Yagi in free space, designed for the forward gain and the
  front-to-back the page takes (`nec/az_cuts.py --back`), joined to the front over 20 degrees behind the side so that there
  is no step at u = 0 (spread over azimuth at 89 degrees of the 2-element Yagi: 0.39 dB; NEC 0.36).
- Straight up H and V are the same and every bearing gives one value by itself. Over real terrain the bearings are still
  brought together from 60 degrees up, because each one comes from its own profile, and V goes to the same value.

What is asked of it, and what it gives (`nec/az_cuts.py`, `az_cuts_results.txt`; page against NEC at 5, 10, 20, 40 and 60
degrees, dB under the maximum of each lobe; rms / worst point, leaving out the points where NEC is more than 30 dB under its
maximum):

- **Front:** as before (it is the Terrain curve).
- **Side:** rms of 2 dB or less, but for the 4 and 6-element Yagis (up to 3.6 dB).
- **Back:** a nominal value. The front-to-back of a Yagi of 20 dB or more is a cancellation that moves 3 to 5 dB with the
  height and with another antenna nearby.

| Antenna | Front | Side | Back |
|---|---|---|---|
| 2-element Yagi, 80 m, 30 m up | 0.24 / 0.5 | 1.52 / 1.5 | 1.94 / 2.8 |
| 3-element Yagi, 20 m, 20 m up | 0.37 / 0.7 | 1.01 / 1.1 | 2.83 / 3.3 |
| 3-element Yagi, 20 m, 45 m up | 0.50 / 0.9 | 0.18 / 0.3 | 0.98 / 1.1 |
| 4-element Yagi, 20 m, 20 m up | 0.14 / 0.3 | 3.15 / 3.2 | 1.32 / 1.5 |
| 4-element Yagi, 20 m, 45 m up | 0.22 / 0.4 | 2.27 / 2.3 | 0.14 / 0.2 |
| 5-element Yagi, 20 m, 20 m up | 0.21 / 0.4 | 0.54 / 0.7 | 0.74 / 1.4 |
| 5-element Yagi, 20 m, 45 m up | 0.23 / 0.5 | 0.34 / 0.5 | 0.60 / 0.7 |
| 6-element Yagi, 20 m, 20 m up | 1.06 / 2.2 | 3.55 / 3.6 | 0.47 / 0.6 |
| 6-element Yagi, 20 m, 45 m up | 1.15 / 2.4 | 2.58 / 2.6 | 0.45 / 0.8 |
| 8-element Yagi, 20 m, 20 m up | 1.83 / 3.2 | 0.90 / 0.9 | 0.73 / 1.2 |
| 8-element Yagi, 20 m, 45 m up | 1.80 / 2.8 | 0.44 / 0.5 | 0.83 / 1.3 |
| Stack of two 5-element Yagis, 20 m, 20 and 40 m up | 0.39 / 0.6 | 0.72 / 0.7 | 3.97 / 4.6 |
| Dipole, 20 m, 20 m up | 0.01 / 0.0 | 0.07 / 0.1 | 0.01 / 0.0 |
| Dipole, 80 m, 30 m up | 0.04 / 0.1 | 0.09 / 0.1 | 0.04 / 0.1 |

- The side of the 4 and 6-element Yagis: the side is u = 0, where the page has its own level across the boom (`zenith`: -11
  and -13 dB) and these designs have -13.6 and -16.2 dB. A difference between designs; the levels of the page are not touched
  in v0.90.
- The back of the 3-element Yagi at 20 m: the same model has a front-to-back of 22.7 dB at 20 m, 22.0 at 30 m and 19.0 at
  45 m over the ground (20.0 in free space).
- The back of the stack: two of these 5-element Yagis 20 m apart in free space, fed alike, have 18.8 dB of front-to-back
  against 24.0 for one. Mutual coupling, which the page does not have. Front and side of the stack agree.
- The front of the 6 and 8-element Yagis at 40 and 60 degrees is 2.2 to 3.2 dB off these designs, as it was.
- The 3-element design has 7.21 dBi (the page takes 7.0) and no 2-element Yagi has the 5.5 dBi of the page (6.1 to 6.3 in
  NEC): the gains of the page are not touched in v0.90 either.
- Before the change the side was, over the five points, 7.3 dB rms off (2-element), 9.2 and 11.2 (5-element), 4.0 and 4.3 (dipole).

Not measured: the delta loop, which keeps the shape it had. Verticals and the 4 Square are not touched. It is the drawing
only: the Terrain curves, the figure of merit and the table by bearing do not use the shape in azimuth, and the stored lobes
are the same. Test: `tests/ui/test_lobe_sides.py`.

### The 3D lobe averaged over 1.25 degrees, like the Terrain curves (v0.90)

Up to here the lobe took one sample per whole degree and the Terrain curves the average of five samples a quarter of a
degree apart. With the antenna several wavelengths up there is a lobe every few degrees, and a single sample falls on a
crest or on a null from one bearing to the next. El Junco (0.88579 S, 89.47852 W), 5-element Yagi on 15 m 100 m up
(7 wavelengths), profile of 10 km: bearing 65 stood 5.4 dB above its two neighbours at 36 degrees (9.5 dBi), and over
flat ground that curve is 12.3 dBi at 32 degrees, 4.8 at 35 and 10.3 at 36.

Now every bearing of the lobe is worked out exactly as a Terrain curve (same angles, same joining, same average) and the
lobe keeps the value at every whole degree. `tests/ui/test_lobe_terrain.py`: on the bearing the antenna points at, the 90
values of the lobe are those of the Terrain curve to 0.0000 dB.

The 72 bearings of El Junco, a point against the mean of its two neighbouring bearings, where the lobe is within 10 dB of
its maximum:

| | One sample per degree | 1.25 degree average |
|---|---|---|
| Bearing 65 at 36 degrees: gain / jump | 9.5 dBi / +5.4 dB | 8.6 dBi / +3.1 dB |
| Points over 3 dB | 181, on 54 bearings | 62, on 27 bearings |
| The same at any level | 589 | 135 |
| Largest jump below 35.5 degrees | +19.7 dB (az 250, 23 degrees) | +6.7 dB (az 205, 17 degrees) |
| Maximum of the lobe | 19.7 dBi | 18.4 dBi |

The average takes out two thirds of the jumps, not all of them. Of those left, about half are on the bearings with a
steep foot or next to them (the page marks nine, 60 to 100 degrees). The rest, 28 points on bearings between 170 and 320
degrees, were not looked into: they may be real differences of the ground from one bearing to the next.

One jump is new with the average: bearing 125 at 42 degrees, 9.7 dBi against 3.0 and 2.1 on its neighbours (+7.1 dB),
which the whole-degree samples happened to miss. It is not one stretch of ground (taking out any single point of the
profile leaves it as it is). On that bearing the ground falls all the way to the sea, the near limit is the whole profile
(10 km) and the ground of the rays keeps 101 points; without directivity the rays fill the null that the method of
moments has there (referee, averaged: -5.1 dB at 42 degrees; rays -0.1 to -1.1) and without diffraction the null is back
(-7.0). The same limit as PR1T below: a long near ground made of small stretches.

LP1H (Yagi on 20 m, 20 m up), already with the rule for small steep far stretches: no point over 3 dB before or after;
largest jump +1.5 to +1.4 dB above 35.5 degrees and +3.0 to +2.4 below.

Cost, whole lobe on the page, two runs each on a machine with two cores: LP1H 51 and 52 s before, 59 and 64 s after; El
Junco 86 and 98 s before, 112 and 118 s after (about +20 % and +25 %). Per bearing, engine alone: +27 % and +64 %; two
thirds of it is the full wave, which is asked for 163 angles where it was asked for 39. The lobe is kept in the browser,
so it is paid once. The table of the lobe below 35 degrees moves a little with it (La Escondida, the case of
`test_below_35.py`: 0.1 dB and 1 degree at most), which is why that test compares that table with a tolerance now.

### Known limits of the rays above 35.5 degrees in v0.90

- **The ground under the antenna.** The near ground is simplified to a sixteenth of a wavelength. Where the ground rises
  convex from the foot (LP1H az 270 and 290: the points at 30 and 60 m are dropped, and the straight line from 0 to 90 m
  runs 1.0 to 1.1 m under them) the ground where the rays reflect is left 0.7 m low, which at 60 degrees is 22 degrees of
  phase: the lobes move by 1.2 to 3 degrees, 1.4 to 1.5 dB rms against the referee with the antenna 45 m up, and the
  figure of merit to nearby destinations is off by up to 2.0 dB (LU-CUY at az 270, 45 m up; CE2 and CE3 with the antenna
  at 20 m, 1.1 to 1.3 dB). It is a height error, not a slope error (the same ground lowered 0.7 m gives the whole shift;
  tilted, a fifth of it), and the foot itself is never moved. A sixty-fourth of a wavelength under the antenna cures LP1H
  on 80, 20 and 10 m (0.14 to 0.26 dB rms) and breaks the flat control: on the pampa on 80 m it keeps two stretches of 90
  m, about a wavelength long, under a Fresnel zone of 288 m, and the terrain effect to CX goes from +0.02 to +0.21 dB
  where the referee gives -0.01. A least-squares fit of that ground cures half of it and makes other cases worse. Left
  for the accuracy version; physical optics over the unsimplified profile is the lead (0.36 dB at LP1H az 270, 45 m up).
- **Ushuaia az 29.** The teeth of the curve exceed those of the averaged referee by 0.38 dB (source without directivity)
  and no tolerance removes them. They come from the wall from 2402 to 2973 m (571 m long, up 348 m, 31 degrees): without
  the point at 2973 m the tooth falls from 0.54 to 0.08 dB. The wall covers about half of its Fresnel zone, so the
  reflection is real; the referee shows it as a ripple of +/- 1.5 dB every 0.6 degrees, and sampling that every 0.25
  degrees leaves teeth. Accepted as an exception.
- **D4C (16.871 N, 24.933 W): a summit, with the ground falling steeply from the foot on every bearing.** It is the
  steep-foot case all around: the 3D lobe marks 67 to 72 of its 72 bearings with the steep-foot warning, depending on the
  antenna. Two things show on the page there that can be taken for real and are not reliable:
  - The 3D lobe has a jagged crown above 35 degrees, neighbouring bearings jumping against each other: with a dipole for
    80 m 160 m up, 331 points more than 3 dB away from the mean of their two neighbours, on 50 of the 72 bearings, the
    largest +18.6 dB. The rule for small steep far stretches is not for this and does not change it. There are jumps
    below 35.5 degrees too (up to 17.5 dB), where the calculation is the full wave: it is the steep foot, the known
    limit of the full wave, not the rays alone.
  - On the Terrain tab, with the view from 0 to 90 degrees, the curve has a step inside the band where one method hands
    over to the other (35.5 to 40 degrees). Azimuth 44, profile of 10 km: on 160 m a 2-element Yagi 10 m up goes from
    -5.4 dBi at 35.5 degrees to +0.9 dBi at 40 (over flat ground, -1.1 and -0.5); on 80 m the same Yagi at 20, 40, 60, 80
    and 100 m changes by +3.2, -1.7, +1.9, +4.7 and -7.8 dB across the band, and the order of the five heights by gain
    turns over (100, 40, 20, 80, 60 m at 35.5 degrees; 20, 80, 40, 60, 100 m at 40). The band only joins what each
    method gives, and here they do not agree: from 34 to 42 degrees, source without directivity, the full wave gives
    -10.4 to -8.9 dB over free space and the rays -4.1 to -2.9 (160 m, 10 m up); 0.4 to -1.1 against 3.8 to 4.2 (80 m,
    20 m up); 2.2 to -0.6 against 1.0 to -8.5 (80 m, 100 m up). The method of moments on that profile gives -3.8 to -3.0,
    3.9 to 4.3 and 1.0 to -8.3: in these three it is the rays that are right, within 0.3 dB, and the full wave that is
    4 to 8 dB off, at the top of its range. The steep-foot warning shows on the Terrain tab in all of them.
    Lower down, in the range of the full wave, on those same three cases against the method of moments (averaged over
    1.25 degrees like the page): from 21 to 35.5 degrees the full wave is off by 3.8 dB rms and 6.5 dB at most (160 m,
    10 m up), 3.2 and 4.5 dB (80 m, 20 m up), 2.2 and 3.4 dB (80 m, 100 m up), and in all three it passes 3 dB from
    27.5 to 27.75 degrees on; from 2 to 21 degrees, 1.3, 0.6 and 2.5 dB rms. The full wave marches over the forward
    ground only and the referee has the 250 m behind the antenna as well, which on a summit also fall away; how much
    of the difference is that was not separated.
  - On 10 m (16.87104 N, 24.93329 W; 5-element Yagi 20 m up, profile of 14 km with 1 km behind, rocky ground) the 3D lobe
    has blades above 36 degrees and jagged edges below. 59 of the 72 bearings carry the steep-foot warning (all but 315
    to 15). The bearings themselves, as the table and the unrolled chart have them, within 20 dB of the maximum: above
    36 degrees, 1.82 dB rms away from the mean of their two neighbours, 717 of 3073 points more than 1.5 dB away and 307
    more than 3 dB (LP1H on 20 m: 0.41 dB, 43 of 2781 and 1); up to 35 degrees, 1.18 dB, 424 of 2517 and 70.
    The drawing smooths between bearings above 35.5 degrees, which spreads a peak over three bearings: against the
    bearings 10 degrees away, aimed at 191 it is 0.76 dB rms with 26 points over 3 dB, the largest +9.2 dB on bearing 185
    at 71 degrees (a blade 2.8 dB under the maximum of the lobe); aimed at 5, 0.62 dB and 7 points (the same blade, seen
    through the back of the antenna); aimed at 321, 0.58 dB and 14 points. Up to 35 degrees, against the bearings next
    to each one: aimed at 191, 1.30 dB rms and 25 points over 3 dB, between bearings 140 and 260, all with the warning and
    several within 5 dB of the maximum (the jagged edge of the main lobe); aimed at 321, 1.15 dB and 27 points (bearings
    255 to 310 with the warning, 0 and 5 without); aimed at 5, 0.67 dB and 3 points (bearings 0, 5 and 10, no warning, 16
    to 18 dB under the maximum).
    The peaks above 36 degrees have more than one cause. Against the method of moments, source without directivity,
    averaged over 1.25 degrees (`fullwave/steep_small/cases_d4c.json`, `ref_d4c.json`, `d4c.js`, `results_d4c.txt`):
    - Bearing 185 at 71 degrees (15.3 dBi in the lobe; its neighbours 1.8 and 4.7): the face of a hill 5.6 to 6.0 km away
      that goes from 226 to 600 m in 390 m (38 and 53 degrees of slope). With the ground cut before 5850 m the curve is
      smooth, about 1 dBi at 70 degrees. It is diffraction (7.3 dBi without it, 10.0 without the double one). The rule
      for small steep stretches does not take it, and should not: seen from the antenna the face is 395 m against a
      threshold of 87 m (1.6 Fresnel radii; the stretch of LP1H 305 was 0.24). The referee gives 2.3 dB over free space
      at 71 degrees and the rays 7.8, 5.5 dB too much. With the Yagi the peak is higher because the main beam points at
      the face; how much of that is real was not measured (the referee has no directive source).
    - Bearing 170: the same hill, 6.0 to 6.7 km away; 9.2 dB too much at 47.25 degrees, 5.2 at 51.
    - Bearing 80 at 43 degrees (16.2 dBi; neighbours 1.7 and 1.8): a rise of 22 m between 1829 and 1919 m. The referee
      has a null there: 15.0 dB too much at 43.25 degrees, 2.92 dB rms from 40 to 88. The rule does not look at it
      because on this bearing the near limit takes in all the land (2878 m, then the sea).
    - Bearing 260: 10.2 dB too much at 48.5 degrees, 1.86 dB rms from 40 to 88.
    Taking the rule from 200 m on, in place of beyond the near limit, cures bearing 80 (0.21 dB rms) and the peak of
    bearing 260 (0.91 dB rms from 40 to 88), leaves 170 and 185 as they are, and on bearing 260 makes a new error: 6.0 dB
    too much at 36.25 degrees (2.90 dB rms from 36 to 40, against 1.57), from taking out the rise of 59 m between 6475
    and 6625 m, which there is near ground that counts. On the page the passage from one method to the other would
    cover most of it (about 11.7 dBi in place of 10.3 at 36.5 degrees). Not adopted.
    Towards 298 the land reaches the bay at 8.0 km, all of it near ground, and the rays keep 162 of its 269 points; the
    curve of that bearing, already averaged, has teeth of up to 1.2 dB above 40 degrees: the limit of PR1T and of El
    Junco az 125, a long near ground of small stretches.
  Not cured in v0.90. Every bearing with a jump carries the warning, in the lobe as well, and since this version the
  warning says what can be seen at such a site: a step between 35.5 and 40 degrees and jumps between neighbouring
  bearings (case: `cases/d4c-az44-160m-caso.json`). For the accuracy version: on bearings with a steep foot, try
  letting the rays start lower down.
- **PR1T.** A deep valley takes the near limit 1230 to 1500 m away and the near ground keeps stretches of 30 to 90 m
  where the Fresnel zone is 160 to 225 m wide: 0.5 to 2 dB rms with any ground tried. It is also the site with the steep
  foot.

### The 3D lobe against a whole antenna in NEC (v0.90)

The lobe is one calculation per bearing in the vertical plane, with a shape in azimuth laid over it. With the lobe going up to
90 degrees that shape has to fade towards the zenith, where every bearing is the same direction. `lobe3d_models.py` makes the
whole sphere in NEC-2 over flat average ground (5-element Yagi at 0.75 and 2.12 wavelengths on 20 m, 4 Square on 80 m);
`lobe3d_grab.py` takes from the page the values it draws for the same antennas over flat ground; `lobe3d_compare.py` sets
them side by side (`lobe3d_results.txt`, `lobe3d_*.png`). Difference from NEC, each relative to its own peak, rms / largest
in dB where NEC is within 20 dB of its peak:

| antenna | elevation | shape of the horizon at every elevation (before) | as drawn in v0.90 |
|---|---|---|---|
| Yagi 5 el, 0.75 wl | 36-65 | 9.9 / 18.1 | 3.3 / 6.5 |
| | 66-89 | 17.1 / 23.5 | 1.9 / 4.9 |
| Yagi 5 el, 2.12 wl | 36-65 | 8.8 / 17.6 | 3.5 / 7.2 |
| | 66-89 | 19.3 / 24.0 | 0.7 / 1.5 |
| 4 Square | 36-65 | 3.0 / 12.1 | 1.3 / 4.3 |
| | 66-89 | 10.8 / 20.7 | 0.8 / 1.7 |

At 89 degrees the bearings differ by 0.1 dB (Yagis) and 0.4 dB (4 Square); in NEC, 0.1 to 0.5; before, 23 to 24.

- Horizontal antennas: the beamwidth acts on how far the direction leans towards the ends of the elements, the front-to-back
  on how far it points backwards. Verticals and the 4 Square: the cut at the horizon times the cosine of the elevation.
- Below 35 degrees the Yagis are 5 to 6 dB rms from this NEC model, before and now: the catalogue shape in azimuth has about
  24 dB of front-to-back and the model 10. That is the design, not the fading.
- Above 35 degrees the high lobes of the Yagis come out wider and stronger than in NEC, most of all at 2.12 wavelengths, where
  in NEC they shrink as they go up. Pending: a beamwidth that changes with the elevation, with these three cases as reference.
- Only in the drawing: the table by bearing, the unrolled lobe, the figure of merit and the sweeps do not use the shape in
  azimuth.

### A real flat place as a control

`cases/gf05-pampa-llana-az64-80m-caso.json` is a case exported from the tool in the pampa (GF05hj, azimuth 64, 15 km: 30 m
between the lowest and the highest point). The terrain does nothing there, and the tool has to say so: `tests/engine.test.js`
(group 21) holds the rays from 36 to 89 degrees and the full wave from 1 to 35 to flat ground (0.31 and 0.13 dB for the
2-element Yagi on 80 m at 23 m of the case; 0.28 and 0.17 dB for a dipole on 40 m at 20 m).

The same profile shows what the fine tolerance does with the small ripples of the elevation data (1 to 2 m): with a
sixteenth of a wavelength the rays follow them, and a vertical on 40 m moves up to 1.3 dB away from the method of moments
between 36 and 88 degrees (0.8 dB with an eighth), while the method of moments over that profile stays within 0.6 dB of flat
ground. On 20 m a horizontal antenna at 20 m is 1.9 dB off flat ground at 36 degrees by the method of moments itself: the
first 60 m rise 1 m, and that moves the null next to that angle.

