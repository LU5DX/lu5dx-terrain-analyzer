// How far from the foot a slope has to start for the engine not to mind: level ground for a while, then 15 degrees down.
//   node lead_cases.js            writes cases_lead.json (84 cases)
//   python referee.py lead        writes ref_lead.json (about 20 minutes; the file is in the repository)
//   node lead_report.js
// Grounds: level (control), the slope from the foot, and 25, 50, 100, 200 and 400 m of level ground before it. The slope is
// 1000 m long (268 m down) and then the ground is level again, so the only thing that changes is where it starts.
// Antennas: 0.5, 1, 2 and 4 wavelengths up on 20 m, 0.25 and 0.5 on 80 m and on 160 m. A dipole seen end on in every case,
// and on 20 m also the three sources in line that stand for a Yagi.
const { run, save } = require('./common.js');
const ang = []; for (let a = 1; a <= 40; a++) ang.push(a);
const DROP = 1000 * Math.tan(15 * Math.PI / 180), C = [];
const ground = (lead, total) => (lead === null ? { xs: [0, total], zs: [0, 0] } : lead === 0 ? { xs: [0, 1000, total], zs: [DROP, 0, 0] } : { xs: [0, lead, lead + 1000, total], zs: [DROP, DROP, 0, 0] });
for (const [band, f, total, hws, srcs] of [['20', 14.15, 6000, [0.5, 1, 2, 4], ['dip', 'arr']], ['80', 3.65, 12000, [0.25, 0.5], ['dip']], ['160', 1.85, 20000, [0.25, 0.5], ['dip']]])
  for (const src of srcs) for (const hw of hws) for (const lead of [null, 0, 25, 50, 100, 200, 400]) { const h = Math.round(hw * 299.792458 / f * 10) / 10;
    C.push({ set: 'lead', name: lead === null ? 'level' : lead === 0 ? 'slope from the foot' : `level for ${lead} m, then the slope`, lead, band, hw, th: lead === null ? 0 : -15, ...ground(lead, total), f, h, src, back: 'flat' }); }
save('cases_lead.json', C.map(c => ({ ...run(c, ang), lead: c.lead, band: c.band, hw: c.hw })));
