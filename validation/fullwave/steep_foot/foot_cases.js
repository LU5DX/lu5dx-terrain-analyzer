// Ground that falls away from the foot of the antenna: the engine between 5 and 35 degrees.
//   node foot_cases.js            writes cases_foot.json (75 cases)
//   python referee.py foot        writes ref_foot.json (about 15 minutes; the file is in the repository)
//   node report.js foot
// Three sets: "sweep" (a slope of -25 to +20 degrees for 400 m from the foot, then flat), "mech" (the same slopes with what
// could explain the error changed one thing at a time) and "real" (profiles of validation/, three kinds of source).
const { pro, cas, run, save } = require('./common.js');
const ang = []; for (let a = 2; a <= 40; a++) ang.push(a);
const C = [], tan = th => Math.tan(th * Math.PI / 180);
const slope = (th, len) => { const dz = len * tan(th); return th >= 0 ? { xs: [0, len, 3000], zs: [0, dz, dz] } : { xs: [0, len, 3000], zs: [-dz, 0, 0] }; };
for (const th of [0, -3, -6, -10, -15, -20, -25, 6, 10, 15, 20]) for (const [f, h] of [[14.15, 20], [7.1, 20]]) C.push({ set: 'sweep', name: `slope ${th} deg for 400 m, then flat`, th, ...slope(th, 400), f, h, src: 'dip', back: 'flat' });
for (const th of [-10, -20]) {
  C.push({ set: 'mech', name: `slope ${th} deg, array without back lobe`, th, ...slope(th, 400), f: 14.15, h: 20, src: 'arr', back: 'flat' });
  C.push({ set: 'mech', name: `slope ${th} deg, flat for 100 m first`, th, xs: [0, 100, 500, 3000], zs: [400 * tan(-th), 400 * tan(-th), 0, 0], f: 14.15, h: 20, src: 'dip', back: 'flat' });
  C.push({ set: 'mech', name: `slope ${th} deg, hillside going on up behind`, th, ...slope(th, 400), f: 14.15, h: 20, src: 'dip', back: 'up' });
  C.push({ set: 'mech', name: `slope ${th} deg, hillside going on up behind, array`, th, ...slope(th, 400), f: 14.15, h: 20, src: 'arr', back: 'up' });
  C.push({ set: 'mech', name: `slope ${th} deg, vertical`, th, ...slope(th, 400), f: 7.1, h: 7, src: 'ver', back: 'flat' });
}
C.push({ set: 'mech', name: 'flat, array without back lobe', th: 0, ...slope(0, 400), f: 14.15, h: 20, src: 'arr', back: 'flat' });
const REAL = [['PR1T az 30 (21 deg down from the foot)', pro('PR1T-torre1-30.00.PRO'), ['flat', 'mirror']], ['PR1T az 270 (14 to 20 deg down)', pro('PR1T-torre1-270.00.PRO'), ['flat', 'mirror']],
  ['El Junco az 24 (5 to 6 deg down)', cas('hd8r-el-junco-az24-20m-caso.json', 4000), ['real']], ['La Escondida az 40 (2 deg down)', cas('lp1h-la-escondida-az40-80m-caso.json', 4000), ['real']], ['Loanco bluff', pro('bluff_loanco.PRO'), ['flat']]];
for (const [name, P, backs] of REAL) for (const back of backs) for (const [f, h, src] of [[14.15, 20, 'dip'], [14.15, 20, 'arr'], [21.2, 15, 'arr'], [7.1, 20, 'dip'], [7.1, 7, 'ver'], [3.65, 15, 'dip']]) C.push({ set: 'real', name, ...P, f, h, src, back });
save('cases_foot.json', C.map(c => run(c, ang)));
