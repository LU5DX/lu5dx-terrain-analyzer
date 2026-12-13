"""NEC-2 models of the dipole and of the Yagis of 2 and 3 elements low over the ground (pip install PyNEC).

The tool gives an antenna over the ground the pattern it has in free space and adds the reflection. A whole antenna in NEC
over the Sommerfeld-Norton ground also has what that leaves out: the currents of the elements change with the nearness of
the ground (coupling with the image) and part of the power is lost in the ground under the antenna. This file writes
low_heights_nec.json: gain in dBi from 1 to 89 degrees of elevation, forward, for each antenna, band and height in
wavelengths. low_heights_compare.js sets the tool beside it.

The Yagis are the "m" designs of high_angle_models.py (full-size elements, forward gain in free space near the one the tool
takes) and the plain NBS-like ones, for the spread between designs.
"""
import json, os
from high_angle_models import C, yagi, dipole, gains
HEIGHTS = (0.15, 0.25, 0.35, 0.5, 1.0); BANDS = {'80': 3.65, '40': 7.1}
if __name__ == '__main__':
    out = {}; el = list(range(1, 90))
    for band, f in BANDS.items():
        lam = C / f
        for key, make in [('dip', dipole), ('y2m', lambda f, h=None: yagi('2m', f, h)), ('y3m', lambda f, h=None: yagi('3m', f, h)), ('y2', lambda f, h=None: yagi(2, f, h)), ('y3', lambda f, h=None: yagi(3, f, h))]:
            fs0 = gains(make(f), [0])[0]
            for hw in HEIGHTS:
                g = gains(make(f, hw * lam), el); out['%s %s %.2f' % (key, band, hw)] = dict(gain=g, fs=fs0, f=f, h=hw * lam)
                print(key, band, hw, 'free space %.2f dBi, largest over ground %.2f dBi at %d deg' % (fs0, max(g), el[g.index(max(g))]))
    json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'low_heights_nec.json'), 'w'))
