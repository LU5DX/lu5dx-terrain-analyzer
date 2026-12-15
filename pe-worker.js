/* LU5DX Terrain Analyzer: the calculations that run off the main thread (GPL v3). One message = one antenna height on one
   profile: the full wave (pePattern), or with o.ray the rays above the join (elevationPattern with the pattern that has its floor
   towards the zenith), as the 3D lobe asks for them. */
importScripts('engine.js' + self.location.search);
self.onmessage = e => {
  const { id, o, type } = e.data;
  try {
    const A = TA_ENGINE.ANTENNAS[type], r = o.ray ? TA_ENGINE.elevationPattern({ ...o, pattern: A.high }) : TA_ENGINE.pePattern({ ...o, pattern: A.pattern }), n = r.phasor.length, re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) { re[i] = r.phasor[i][0]; im[i] = r.phasor[i][1]; }
    self.postMessage({ id, re, im }, [re.buffer, im.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
