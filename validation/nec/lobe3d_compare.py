"""The 3D lobe as the page draws it beside the sphere of NEC-2, flat ground: pictures (lobe3d_*.png) and differences.
      python lobe3d_models.py && python lobe3d_grab.py && python lobe3d_compare.py > lobe3d_results.txt"""
import os, json, numpy as np, matplotlib
HERE = os.path.dirname(os.path.abspath(__file__))
matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib import cm
T = json.load(open(os.path.join(HERE, 'lobe3d_tool.json'))); N = json.load(open(os.path.join(HERE, 'lobe3d_nec.json')))
PAIR = {'y5 0.75': ('y5m 0.75', '5-element Yagi, 20 m, 0.75 wl up'), 'y5 2.12': ('y5m 2.12', '5-element Yagi, 20 m, 2.12 wl up'), 'sq 0.05': ('sq 0.05', '4 Square, 80 m, base 0.05 wl up')}
el = np.arange(1, 90)
def surf(ax, g, title):
    g = np.array(g); g = np.vstack([g.T, g.T[:1]]).T      # close the turn
    ph = np.radians(np.arange(0, 365, 5)); E, P = np.meshgrid(np.radians(el), ph, indexing='ij'); u = np.clip((g - g.max() + 30) / 30, 0, 1)
    X = u * np.cos(E) * np.cos(P); Y = u * np.cos(E) * np.sin(P); Z = u * np.sin(E)
    ax.plot_surface(X, Y, Z, facecolors=cm.jet(u), rstride=1, cstride=1, linewidth=0.15, edgecolor=(1, 1, 1, .35), antialiased=True, shade=False)
    ax.set_xlim(-.75, .75); ax.set_ylim(-.75, .75); ax.set_zlim(0, 1.0); ax.set_box_aspect((1.5, 1.5, 1.0)); ax.view_init(18, -62); ax.set_axis_off(); ax.set_title(title, fontsize=10)
rows = []
for k, (nk, label) in PAIR.items():
    t = T[k]; order = np.argsort(t['az']); mesh = np.array(t['mesh'])[order].T[:89]; raw = np.array(t['raw'])[order].T[:89]; nec = np.array(N[nk])
    # the drawing before: the values of each bearing plus the cut at the horizon at every elevation (taken from the mesh at 1 degree)
    az1 = mesh[0] - raw[0]; before = raw + az1[None, :]
    fig = plt.figure(figsize=(15, 5.2)); fig.suptitle(label + ' over flat ground: 30 dB from the maximum to the centre, antenna aimed to the right', fontsize=11)
    for i, (g, tt) in enumerate(((before, 'tool, horizon cut at every elevation (before)'), (mesh, 'tool, now'), (nec, 'NEC-2, whole antenna'))): surf(fig.add_subplot(1, 3, i + 1, projection='3d'), g, tt + '   peak %.1f dBi' % np.max(g))
    fig.tight_layout(); fig.savefig(os.path.join(HERE, 'lobe3d_%s.png' % k.replace(' ', '_')), dpi=110); plt.close(fig)
    w = nec > nec.max() - 20
    def e(g, lo, hi):
        s = w & (el[:, None] >= lo) & (el[:, None] <= hi); d = (g - g.max()) - (nec - nec.max()); return '%.1f / %.1f' % (np.sqrt(np.mean(d[s] ** 2)), np.abs(d[s]).max())
    print(label); print('   before: 1-35 %s | 36-65 %s | 66-89 %s | spread over azimuth at 89 deg %.1f dB' % (e(before, 1, 35), e(before, 36, 65), e(before, 66, 89), before[88].max() - before[88].min()))
    print('   now:    1-35 %s | 36-65 %s | 66-89 %s | spread over azimuth at 89 deg %.1f dB   (NEC: %.1f)' % (e(mesh, 1, 35), e(mesh, 36, 65), e(mesh, 66, 89), mesh[88].max() - mesh[88].min(), nec[88].max() - nec[88].min()))
