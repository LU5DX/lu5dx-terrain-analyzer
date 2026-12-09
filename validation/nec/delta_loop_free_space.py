"""Full-wave delta loop, apex up, fed at the centre of the base, with NEC-2 (pip install PyNEC): free-space gain, pattern in the
broadside plane and height of the radiating centre. These are the figures of ANTENNAS.dl in engine.js.
delta_loop_over_ground.py runs the same triangle over average ground for the comparison in tests/engine.test.js (group 19)."""
import numpy as np, PyNEC as N
c=299.792458
def delta(f, base_h, perim_wl=1.05, ground=None, nseg=21, feed='base'):
    lam=c/f; s=perim_wl*lam/3; H=s*np.sqrt(3)/2
    ctx=N.nec_context(); g=ctx.get_geometry(); r=0.001
    A=(-s/2,0,base_h); B=(s/2,0,base_h); C=(0,0,base_h+H)
    g.wire(1,nseg,*A,*B,r,1,1); g.wire(2,nseg,*B,*C,r,1,1); g.wire(3,nseg,*C,*A,r,1,1)
    ctx.geometry_complete(1 if ground else 0)
    if ground: ctx.gn_card(2,0,ground[0],ground[1],0,0,0,0)   # Sommerfeld-Norton
    ctx.fr_card(0,1,f,0)
    ctx.ex_card(0,1,(nseg+1)//2,0,1,0,0,0,0,0)
    return ctx, s, H, lam
def pattern_fs(f, perim=1.05):
    ctx,s,H,lam=delta(f,0.0,perim)
    # theta from 0 (zenith) to 180, phi=90 (broadside, +y)
    ctx.rp_card(0,181,1,0,5,0,0,0.0,90.0,1.0,0,0,0); rp=ctx.get_radiation_pattern(0)
    eth=np.array(rp.get_e_theta()).ravel(); eph=np.array(rp.get_e_phi()).ravel(); gain=np.array(rp.get_gain()).ravel()
    z=ctx.get_input_parameters(0).get_impedance()[0]
    return np.arange(181.), eth, eph, gain, s, H, lam, z
if __name__ == '__main__':
    for perim in [1.0,1.03,1.05,1.07]:
        th,eth,eph,gain,s,H,lam,z=pattern_fs(14.15,perim)
        print('perimeter %.2f wl: side %.2f m, height %.2f m (%.3f wl) | Z = %.0f %+.0fj | max gain %.2f dBi at theta %d | horizontal/vertical field at horizon: %.3f / %.3f'%(perim,s,H,H/lam,z.real,z.imag,gain.max(),th[gain.argmax()],abs(eph[90]),abs(eth[90])))
    th,eth,eph,gain,s,H,lam,z=pattern_fs(14.15,1.05)
    el=90-th; k=2*np.pi/lam
    # amplitude and phase of the horizontal field against elevation; phase centre: slope of phase vs k sin(el)
    amp=np.abs(eph)/np.abs(eph[90]); ph=np.unwrap(np.angle(eph))-np.angle(eph[90])
    sel=(np.abs(el)<=60)
    zc=np.polyfit(k*np.sin(np.radians(el[sel])), ph[sel], 1)[0]
    print('radiating centre above the base: %.2f m = %.3f wl = %.2f of the triangle height'%(zc, zc/lam, zc/H))
    res=ph-zc*k*np.sin(np.radians(el))
    print('phase residual after removing that centre, |el|<=60: max %.1f deg'%np.degrees(np.abs(res[sel]).max()))
    for e in [0,10,20,30,40,50,60,70,80,90]:
        print('el %3d: amp up %.3f down %.3f  gain up %.2f dBi  (cos el = %.3f)'%(e, amp[90-e], amp[90+e], gain[90-e], np.cos(np.radians(e))))
    np.save('fs.npy', np.c_[el, amp, gain])
