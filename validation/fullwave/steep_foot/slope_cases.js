// The threshold of the warning: slopes of 5, 8 and 12 degrees down from the foot (1000 m long, then level), beside the level
// ground and the 15 degrees of lead_cases.js. Dipole 1 and 2 wavelengths up on 20 m and 0.25 on 80 m.
//   node slope_cases.js && python referee.py slope && node slope_report.js
const { run, save } = require('./common.js');
const ang = []; for (let a = 1; a <= 40; a++) ang.push(a);
const C = [];
for (const [band, f, total, hws] of [['20', 14.15, 6000, [1, 2]], ['80', 3.65, 12000, [0.25]]]) for (const hw of hws) for (const th of [5, 8, 12]) { const h = Math.round(hw * 299.792458 / f * 10) / 10, drop = 1000 * Math.tan(th * Math.PI / 180);
  C.push({ set: 'slope', name: `${th} degrees down from the foot`, slope: th, band, hw, th: -th, xs: [0, 1000, total], zs: [drop, 0, 0], f, h, src: 'dip', back: 'flat' }); }
save('cases_slope.json', C.map(c => ({ ...run(c, ang), slope: c.slope, band: c.band, hw: c.hw })));
