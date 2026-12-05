// reads cases.json [{id, xs, zs, h, f, angles}] and writes the engine's fields over perfect ground to engine_out.json
const E = require('../../engine.js'), fs = require('fs'), path = require('path');
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8')), out = {};
for (const c of cases) out[c.id] = E.elevationPattern({ xs: c.xs, zs: c.zs, h: c.h, fMHz: c.f, pol: 'h', grounds: { eps: 1, sigma: 1e7 }, angles: c.angles }).field;
fs.writeFileSync(path.join(__dirname, 'engine_out.json'), JSON.stringify(out));
