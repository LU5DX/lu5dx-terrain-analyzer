// Simple shapes and two real profiles from 2 to 88 degrees, isotropic source: the first look at the candidates above 35 degrees.
//   node synthetic_high_cases.js ; python referee.py synthetic ; node report.js synthetic
const { cas, run, save } = require('./common.js');
const ang = []; for (let a = 2; a <= 88; a++) ang.push(a);
const esc = cas('lp1h-la-escondida-az40-80m-caso.json', 3000), jun = cas('hd8r-el-junco-az24-20m-caso.json', 3000), E = { xs: esc.xs, zs: esc.zs }, J = { xs: jun.xs, zs: jun.zs };
const C = [
  { name: 'flat', xs: [0, 3000], zs: [0, 0], h: 20, f: 14.15 }, { name: 'slope down 3 deg', xs: [0, 3000], zs: [157, 0], h: 15, f: 14.15 }, { name: 'slope up 2 deg 2 km', xs: [0, 2000, 3000], zs: [0, 70, 70], h: 15, f: 14.15 },
  { name: 'slope down 10 deg 500 m', xs: [0, 500, 3000], zs: [88, 0, 0], h: 20, f: 14.15 }, { name: 'slope down 10 deg 500 m', xs: [0, 500, 3000], zs: [88, 0, 0], h: 20, f: 7.1 }, { name: 'slope down 10 deg 500 m', xs: [0, 500, 3000], zs: [88, 0, 0], h: 15, f: 3.65 },
  { name: 'slope up 10 deg 300 m', xs: [0, 300, 3000], zs: [0, 53, 53], h: 20, f: 14.15 }, { name: 'slope up 10 deg 300 m', xs: [0, 300, 3000], zs: [0, 53, 53], h: 20, f: 7.1 },
  { name: 'hillside down 20 deg 200 m', xs: [0, 200, 3000], zs: [73, 0, 0], h: 15, f: 14.15 }, { name: 'hillside down 20 deg 200 m', xs: [0, 200, 3000], zs: [73, 0, 0], h: 15, f: 7.1 },
  { name: 'hill 40 m at 600 m', xs: [0, 300, 600, 900, 3000], zs: [0, 0, 40, 0, 0], h: 30, f: 14.15 },
  { name: 'cliff 30 m, edge at 20 m', xs: [0, 20, 25, 3000], zs: [30, 30, 0, 0], h: 15, f: 14.15 }, { name: 'cliff 30 m, edge at 20 m', xs: [0, 20, 25, 3000], zs: [30, 30, 0, 0], h: 15, f: 7.1 },
  { name: 'bluff 60 m, edge at 100 m', xs: [0, 100, 130, 3000], zs: [60, 60, 0, 0], h: 15, f: 14.15 },
  { name: 'La Escondida az 40, first 3 km', ...E, h: 30, f: 14.15 }, { name: 'La Escondida az 40, first 3 km', ...E, h: 20, f: 7.1 },
  { name: 'El Junco az 24, first 3 km', ...J, h: 15, f: 14.15 }, { name: 'El Junco az 24, first 3 km', ...J, h: 20, f: 28.4 }, { name: 'El Junco az 24, first 3 km', ...J, h: 15, f: 3.65 },
  { name: 'slope down 10 deg 500 m', xs: [0, 500, 3000], zs: [88, 0, 0], h: 7, f: 7.1, src: 'ver' }, { name: 'El Junco az 24, first 3 km', ...J, h: 7, f: 7.1, src: 'ver' },
];
save('cases_synthetic.json', C.map(c => run({ set: 'synthetic', src: 'dip', back: 'flat', ...c }, ang)));
