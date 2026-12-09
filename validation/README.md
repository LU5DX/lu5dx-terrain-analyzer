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
