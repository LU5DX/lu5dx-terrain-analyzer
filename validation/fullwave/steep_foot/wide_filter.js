// The engine with the angular filter of its source moved, without touching engine.js.
// The stock source passes everything up to 42 degrees from the horizontal and nothing beyond 50 (pePattern, "s0" and "s1").
// wide(80, 89) gives the same engine with the filter at 80 and 89 degrees. Used only to measure what the filter costs.
const fs = require('fs'), path = require('path'), Module = require('module');
module.exports = function (pass, stop) {
  const file = path.join(__dirname, '..', '..', '..', 'engine.js'), a = 'Math.sin(42 * RAD)', b = 'Math.sin(50 * RAD)';
  let src = fs.readFileSync(file, 'utf8');
  if (src.split(a).length !== 3 || src.split(b).length !== 3) throw new Error('the source filter is not where this script expects it in engine.js');
  src = src.split(a).join(`Math.sin(${pass} * RAD)`).split(b).join(`Math.sin(${stop} * RAD)`);
  const m = new Module(file); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)); m._compile(src, file); return m.exports;
};
