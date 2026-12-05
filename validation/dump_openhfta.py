#!/usr/bin/env python3
"""Runs OpenHFTA (https://github.com/RioDXGroup/openhfta) as a black box over the test profiles in ./profiles
and writes its elevation patterns to openhfta_results.csv, to compare with engine.js (see compare.js).

Usage:  python3 dump_openhfta.py /path/to/openhfta
OpenHFTA must be built first (run `make` in its folder)."""
import sys, os, glob, csv, importlib.util

if len(sys.argv) != 2:
    sys.exit(__doc__)
oh = os.path.abspath(sys.argv[1]); here = os.path.dirname(os.path.abspath(__file__))
libs = [p for p in glob.glob(os.path.join(oh, '**', 'libopenytwcore.*'), recursive=True)]
if not libs:
    sys.exit('libopenytwcore not found: run `make` inside ' + oh)
spec = importlib.util.spec_from_file_location('hfta', os.path.join(oh, 'hfta.py'))
hfta = importlib.util.module_from_spec(spec); spec.loader.exec_module(hfta)

profiles = sorted(glob.glob(os.path.join(here, 'profiles', '*.PRO')))
# two real profiles shipped with OpenHFTA
profiles += [p for p in (os.path.join(oh, 'test', 'pro', n) for n in ('PR1T-torre1-270.00.PRO', 'PR1T-torre1-30.00.PRO')) if os.path.exists(p) and os.path.basename(p) not in {os.path.basename(q) for q in profiles}]
M2FT = 3.28084
rows = 0
with open(os.path.join(here, 'openhfta_results.csv'), 'w', newline='') as fh:
    out = csv.writer(fh); angles_written = False
    for prof in profiles:
        for freq in (7.1, 14.2, 28.4):
            for h in (10.0, 20.0, 30.0):
                for nodiff in (False, True):
                    angles, db = hfta.analyze(profile_path=prof, frequency_mhz=freq, antenna_heights=[h * M2FT], antenna_phases=[1],
                                              soil_epsr=13.0, soil_sigma=0.005, diffraction_disable=nodiff, lib_path=libs[0], antenna_pattern_type=1)
                    if not angles_written:
                        out.writerow(['profile', 'freq_mhz', 'height_m', 'diffraction'] + [f'{a:.2f}' for a in angles]); angles_written = True
                    out.writerow([os.path.basename(prof), freq, h, 0 if nodiff else 1] + [f'{v:.3f}' for v in db]); rows += 1
    print(f'{rows} patterns written to openhfta_results.csv')
# keep copies of the two real profiles next to the others so compare.js can read them
for p in profiles:
    if not p.startswith(here):
        with open(p) as a, open(os.path.join(here, 'profiles', os.path.basename(p)), 'w') as b:
            b.write(a.read())
