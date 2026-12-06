/* LU5DX Terrain Analyzer: full-wave runs off the main thread (GPL v3). One message = one antenna height on one profile. */
importScripts('engine.js' + self.location.search);
self.onmessage = e => {
  const { id, o, type } = e.data;
  try {
    const r = TA_ENGINE.pePattern({ ...o, pattern: TA_ENGINE.ANTENNAS[type].pattern }), n = r.phasor.length, re = new Float64Array(n), im = new Float64Array(n);
    for (let i = 0; i < n; i++) { re[i] = r.phasor[i][0]; im[i] = r.phasor[i][1]; }
    self.postMessage({ id, re, im }, [re.buffer, im.buffer]);
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
