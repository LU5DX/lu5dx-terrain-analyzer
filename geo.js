// @ts-check
const GEO = (() => {
  const R = 6371008.8, RAD = Math.PI / 180, TS = 256;
  // initial great-circle bearing from point 1 to point 2, degrees from north
  function bearing(lat1, lon1, lat2, lon2) {
    const p1 = lat1 * RAD, p2 = lat2 * RAD, dl = (lon2 - lon1) * RAD;
    return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / RAD + 360) % 360;
  }
  // great-circle destination from (lat, lon) along azimuth az (deg) at distance d (m)
  function dest(lat, lon, az, d) {
    const p1 = lat * RAD, l1 = lon * RAD, t = az * RAD, a = d / R;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(a) + Math.cos(p1) * Math.sin(a) * Math.cos(t));
    const l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(a) * Math.cos(p1), Math.cos(a) - Math.sin(p1) * Math.sin(p2));
    return [p2 / RAD, ((l2 / RAD + 540) % 360) - 180];
  }
  // global Web-Mercator pixel coordinates at zoom z
  function pixel(lat, lon, z) {
    const n = TS * 2 ** z, p = lat * RAD;
    return [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(p)) / Math.PI) / 2 * n];
  }
  // ground size of one pixel (m) at latitude lat, zoom z
  function pixelSize(lat, z) { return 2 * Math.PI * 6378137 * Math.cos(lat * RAD) / (TS * 2 ** z); }
  // sample points along the path: [{d, lat, lon, px, py}]
  function path(lat, lon, az, dist, step, z) {
    const n = Math.max(2, Math.round(dist / step) + 1), out = [];
    for (let i = 0; i < n; i++) {
      const d = dist * i / (n - 1), [la, lo] = dest(lat, lon, az, d), [px, py] = pixel(la, lo, z);
      out.push({ d, lat: la, lon: lo, px, py });
    }
    return out;
  }
  // tiles needed for bilinear sampling of those points: Set of "x/y"
  function tilesFor(pts, z) {
    const n = 2 ** z, s = new Set();
    for (const p of pts) {
      const x0 = Math.floor(p.px - 0.5), y0 = Math.floor(p.py - 0.5);
      for (const dx of [0, 1]) for (const dy of [0, 1]) {
        const tx = (((x0 + dx) >> 8) % n + n) % n, ty = Math.min(n - 1, Math.max(0, (y0 + dy) >> 8));
        s.add(tx + '/' + ty);
      }
    }
    return s;
  }
  // bilinear elevation at global pixel (px, py); get(ix, iy) returns the height of one pixel
  function bilinear(px, py, get) {
    const fx = px - 0.5, fy = py - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0;
    return get(x0, y0) * (1 - u) * (1 - v) + get(x0 + 1, y0) * u * (1 - v) + get(x0, y0 + 1) * (1 - u) * v + get(x0 + 1, y0 + 1) * u * v;
  }
  // Terrarium decoding: metres = R*256 + G + B/256 - 32768
  function terrarium(r, g, b) { return r * 256 + g + b / 256 - 32768; }
  // index of the first sample at sea level (h <= thr) that stays there for `run` samples; -1 if none.
  // 1.5 m and two samples (60 m): the land data ends at the shore within a metre of zero, and just beyond it the
  // coarse ocean data can show a false rise of 10 to 20 m before settling below zero (seen at San Cristobal, Galapagos).
  function firstSea(hs, thr = 1.5, run = 2) {
    for (let i = 0; i < hs.length; i++) {
      if (hs[i] > thr) continue;
      if (i + run > hs.length) break;                        // the last samples alone are not enough to call it sea
      let ok = true; for (let k = 1; k < run; k++) if (!(hs[i + k] <= thr)) { ok = false; break; }
      if (ok) return i;
    }
    return -1;
  }
  // circular runs of true values -> [[firstIndex, lastIndex], ...]
  function arcs(flags) {
    const n = flags.length, out = []; if (flags.every(Boolean)) return [[0, n - 1]];
    let start = flags.findIndex((f, i) => f && !flags[(i + n - 1) % n]); if (start < 0) return out;
    for (let k = 0, i = start, a = -1; k < n; k++, i = (i + 1) % n) {
      if (flags[i] && a < 0) a = i;
      if (a >= 0 && !flags[(i + 1) % n]) { out.push([a, i]); a = -1; }
    }
    return out;
  }
  // local flat projection in metres around (lat0, lon0): x east, y north (fine for a few km)
  function toXY(lat, lon, lat0, lon0) { return [(lon - lon0) * RAD * R * Math.cos(lat0 * RAD), (lat - lat0) * RAD * R]; }
  function fromXY(x, y, lat0, lon0) { return [lat0 + y / R / RAD, lon0 + x / (R * Math.cos(lat0 * RAD)) / RAD]; }
  function inPoly(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function polyArea(poly) { let a = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]; return Math.abs(a) / 2; }
  function pathLength(path, closed) { let d = 0; for (let i = 1; i < path.length; i++) d += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); if (closed && path.length > 2) d += Math.hypot(path[0][0] - path[path.length - 1][0], path[0][1] - path[path.length - 1][1]); return d; }
  // shortest distance from point p to an open path
  function distToPath(p, path) {
    let best = Infinity;
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      const u = L2 ? Math.min(1, Math.max(0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2)) : 0;
      best = Math.min(best, Math.hypot(p[0] - ax - u * dx, p[1] - ay - u * dy));
    }
    return best;
  }
  // antenna footprint in metres around its centre; rot = degrees clockwise from north
  //   vg / ve: one quarter-wave vertical, radials of a quarter wave
  //   sq: four verticals on a quarter-wave square, each with quarter-wave radials
  //   vda: two vertical dipoles 1/8 wave apart, firing towards rot; clear area of 0.15 wavelengths
  function footprint(type, lambda, rot) {
    const q = lambda / 4, a = (rot || 0) * RAD, tr = ([x, y]) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
    if (type === 'sq') { const els = [[-q / 2, q / 2], [q / 2, q / 2], [q / 2, -q / 2], [-q / 2, -q / 2]].map(tr); return { els, circles: els.map(([x, y]) => ({ x, y, r: q })) }; }
    if (type === 'vda') return { els: [[0, lambda / 16], [0, -lambda / 16]].map(tr), circles: [{ x: 0, y: 0, r: 0.15 * lambda }], aim: tr([0, 0.15 * lambda]) };
    return { els: [[0, 0]], circles: [{ x: 0, y: 0, r: q }] };
  }
  // true when every element and every radial field lies inside the polygon (same local frame)
  function fits(fp, poly) {
    if (poly.length < 3) return null;
    for (const e of fp.els) if (!inPoly(e, poly)) return false;
    for (const c of fp.circles) for (let k = 0; k < 24; k++) { const t = k * Math.PI / 12; if (!inPoly([c.x + c.r * Math.cos(t), c.y + c.r * Math.sin(t)], poly)) return false; }
    return true;
  }
  // Maidenhead grid locator, 2 to 8 characters
  function toLocator(lat, lon, len = 6) {
    let x = ((lon + 180) % 360 + 360) % 360, y = Math.min(179.999999, Math.max(0, lat + 90));
    let s = String.fromCharCode(65 + Math.floor(x / 20)) + String.fromCharCode(65 + Math.floor(y / 10)); x %= 20; y %= 10;
    if (len >= 4) { s += Math.floor(x / 2) + '' + Math.floor(y); x %= 2; y %= 1; }
    if (len >= 6) { s += String.fromCharCode(97 + Math.floor(x * 12)) + String.fromCharCode(97 + Math.floor(y * 24)); x = (x * 12) % 1; y = (y * 24) % 1; }
    if (len >= 8) s += Math.floor(x * 10) + '' + Math.floor(y * 10);
    return s;
  }
  // centre of the locator cell, or null when the text is not a locator
  function fromLocator(q) {
    const m = /^([A-R]{2})(?:(\d{2})(?:([A-X]{2})(\d{2})?)?)?$/i.exec(q.trim()); if (!m) return null;
    const F = m[1].toUpperCase(); let lon = (F.charCodeAt(0) - 65) * 20 - 180, lat = (F.charCodeAt(1) - 65) * 10 - 90, w = 20, h = 10;
    if (m[2]) { lon += +m[2][0] * 2; lat += +m[2][1]; w = 2; h = 1; }
    if (m[3]) { const u = m[3].toUpperCase(); lon += (u.charCodeAt(0) - 65) / 12; lat += (u.charCodeAt(1) - 65) / 24; w = 1 / 12; h = 1 / 24; }
    if (m[4]) { lon += +m[4][0] / 120; lat += +m[4][1] / 240; w = 1 / 120; h = 1 / 240; }
    return { lat: lat + h / 2, lon: lon + w / 2, len: q.trim().length };
  }
  // a locator, or "lat, lon" (decimal point), or "lat lon" / "lat; lon" (decimal comma); null when not understood
  function parsePlace(q) {
    const l = fromLocator(q); if (l) return l;
    let m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q);
    if (!m) { m = /^\s*(-?\d+,\d+)\s*[;\s]\s*(-?\d+,\d+)\s*$/.exec(q); if (m) m = [0, m[1].replace(',', '.'), m[2].replace(',', '.')]; }
    if (!m) return null;
    const lat = +m[1], lon = +m[2];
    return Math.abs(lat) > 85 || Math.abs(lon) > 180 ? null : { lat, lon, len: 0 };
  }
  // ----- elevation-angle statistics (the .PRN files that N6BV made for HFTA)
  // Layout: a title line, a header line "Elev 80m 40m ...", then one row per elevation angle with the percentage of
  // the time each band is open at that angle. Returns { title, bands: { '20': [pct at 0 deg, 1 deg, ...] } } or null.
  // The files of lu5dx-prn-generator end with two more rows, kept as { band: number } when they are there: "Modes" (how many
  // propagation modes stand behind each band) and "Added" (of those, the ones that come from hours seen open on the air and
  // not opened by the model; 80 m only).
  function parsePRN(text) {
    const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean), hi = lines.findIndex(l => /^elev/i.test(l));
    if (hi < 0) return null;
    const names = lines[hi].split(/[\s,;]+/).slice(1).map(n => (/^(\d+)\s*m?$/i.exec(n) || [])[1]), bands = {};
    names.forEach(n => { if (n) bands[n] = new Array(91).fill(0); });
    let rows = 0; const extra = {};
    for (const l of lines.slice(hi + 1)) {
      const tok = l.split(/[\s,;]+/), v = tok.map(Number), a = v[0];
      if (/^(modes|added)$/i.test(tok[0])) { const o = {}; names.forEach((n, i) => { if (n && tok[i + 1] !== undefined && isFinite(v[i + 1]) && v[i + 1] >= 0) o[n] = v[i + 1]; }); extra[tok[0].toLowerCase()] = o; continue; }
      if (!Number.isInteger(a) || a < 0 || a > 90) continue;
      names.forEach((n, i) => { const x = v[i + 1]; if (n && isFinite(x) && x >= 0 && x <= 100) bands[n][a] = x; }); rows++;
    }
    return rows && Object.keys(bands).length ? { title: hi > 0 ? lines[0].slice(0, 120) : '', bands, ...extra } : null;
  }
  // Figure of merit, as HFTA defines it: the gain at each whole degree from 1 to 35, weighted in power by the share of
  // the time that angle is needed. gainAt(angle) in dBi; pct[angle] in percent. Returns dBi, or null when the band never opens.
  // top = 90 gives the same sum over the whole range of the statistics, 1 to 90 degrees: the figure the tool ranks by since
  // v0.90. The two are the same number whenever the statistics have nothing above 35 degrees.
  function figureOfMerit(gainAt, pct, top = 35) {
    let sum = 0, w = 0; for (let a = 1; a <= top; a++) { const q = (pct[a] || 0) / 100; sum += q * 10 ** (gainAt(a) / 10); w += q; }
    return w > 0 && sum > 0 ? 10 * Math.log10(sum) : null;
  }
  function sanitizeAoa(a) {
    if (!a || typeof a !== 'object' || !a.bands || typeof a.bands !== 'object') return null;
    const bands = {};
    for (const k of Object.keys(a.bands).slice(0, 12)) if (/^\d{1,3}$/.test(k) && Array.isArray(a.bands[k])) bands[k] = a.bands[k].slice(0, 91).map(v => (typeof v === 'number' && isFinite(v) && v >= 0 && v <= 100 ? v : 0));
    const counts = o => { const r = {}; if (o && typeof o === 'object') for (const k of Object.keys(bands)) if (typeof o[k] === 'number' && isFinite(o[k]) && o[k] >= 0) r[k] = o[k]; return Object.keys(r).length ? r : null; };
    const modes = counts(a.modes), added = modes && counts(a.added);
    return Object.keys(bands).length ? { name: typeof a.name === 'string' ? a.name.slice(0, 120) : '', title: typeof a.title === 'string' ? a.title.slice(0, 120) : '', bands, ...(modes ? { modes } : {}), ...(added ? { added } : {}) } : null;
  }
  // most destinations a project holds, and the form of a destination code: A-Z, 0-9 and underscore, 12 characters (LU_ANT_NORTH)
  const DEST_MAX = 24, destCode = c => String(c || '').toUpperCase().replace(/-/g, '_').replace(/[^A-Z0-9_]/g, '').slice(0, 12);
  // ----- projects: validation and the compact form used in share links
  const twId = v => (typeof v === 'string' && /^[a-z0-9]{1,12}$/.test(v) ? v : '');
  function sanitizeProject(p, types, bands) {
    if (!p || typeof p !== 'object') return null;
    const ok = v => typeof v === 'number' && isFinite(v), num = (v, lo, hi, d) => (ok(v) ? Math.min(hi, Math.max(lo, v)) : d);
    const pts = a => (Array.isArray(a) ? a : []).filter(v => Array.isArray(v) && ok(v[0]) && ok(v[1]) && Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 180).slice(0, 200).map(v => [v[0], v[1]]);
    const st = p.site && typeof p.site === 'object' ? p.site : {};
    return {
      id: typeof p.id === 'string' ? p.id.slice(0, 40) : '', name: (typeof p.name === 'string' ? p.name : '').trim().slice(0, 80),
      site: { lat: num(st.lat, -85, 85, 0), lon: num(st.lon, -180, 180, 0), lock: !!st.lock, az: Math.round(num(st.az, 0, 359, 0)), dist: num(st.dist, 0.5, 50, 5), back: [0, 250, 500, 1000, -1].includes(st.back) ? st.back : 250, aoa: sanitizeAoa(st.aoa),
        dests: (Array.isArray(st.dests) ? st.dests : []).slice(0, DEST_MAX).map(d => { const a = d && sanitizeAoa(d); return a && { code: destCode(d.code), name: a.name, title: a.title, bands: a.bands, ...(a.modes ? { modes: a.modes } : {}), ...(a.added ? { added: a.added } : {}), az: Math.round(num(d.az, 0, 359, 0)), edited: !!d.edited, w: Math.round(num(d.w, 0, 10, 1)) }; }).filter(Boolean),
        sweep: (w => ({ h0: num(w.h0, 1, 300, 3), h1: num(w.h1, 1, 300, 40), hs: num(w.hs, 0.5, 10, 1), bands: (Array.isArray(w.bands) ? w.bands : []).map(String).filter(b => Object.prototype.hasOwnProperty.call(bands, b)).slice(0, 12),
          ants: Object.fromEntries(Object.entries(w.ants && typeof w.ants === 'object' ? w.ants : {}).filter(([b, ty]) => Object.prototype.hasOwnProperty.call(bands, b) && ['dip', 'dl', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8', 'vg', 've', 'sq'].includes(ty))),
          tw: Object.fromEntries(Object.entries(w.tw && typeof w.tw === 'object' ? w.tw : {}).filter(([b, v]) => Object.prototype.hasOwnProperty.call(bands, b) && (v === 'best' || v === '' || twId(v)))),
          ref: Object.fromEntries(Object.entries(w.ref && typeof w.ref === 'object' ? w.ref : {}).filter(([b, v]) => Object.prototype.hasOwnProperty.call(bands, b) && twId(v))) }))(st.sweep && typeof st.sweep === 'object' ? st.sweep : {}),
        ant: (a => ({ type: ['dip', 'dl', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8', 'vg', 've', 'sq'].includes(a.type) ? a.type : 'dip', band: Object.prototype.hasOwnProperty.call(bands, a.band) ? String(a.band) : '20', h: num(a.h, 1, 300, 15), tol: [0, 1, 2, 3, 5, 10, 20].includes(a.tol) ? a.tol : 0, st: !!a.st, hide: !!a.hide, ph: Math.round(num(a.ph, 0, 180, 0)), tw: twId(a.tw), method: ['ray', 'pe', 'both'].includes(a.method) ? a.method : 'pe' }))(st.ant && typeof st.ant === 'object' ? st.ant : {}),
        more: (Array.isArray(st.more) ? st.more : []).filter(a => a && ['dip', 'dl', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8', 'vg', 've', 'sq'].includes(a.type)).slice(0, 5).map(a => ({ type: a.type, h: num(a.h, 1, 300, 15), st: !!a.st, hide: !!a.hide, ph: Math.round(num(a.ph, 0, 180, 0)), tw: twId(a.tw) })), oop: !!st.oop,
        sets: (o => { const ELS = ['dip', 'dl', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8', 'vg', 've', 'sq'], row = a => ({ type: a.type, h: num(a.h, 1, 300, 15), st: !!a.st, hide: !!a.hide, ph: Math.round(num(a.ph, 0, 180, 0)), tw: twId(a.tw) }), out = {}; for (const [b, v] of Object.entries(o)) { if (!Object.prototype.hasOwnProperty.call(bands, b) || !v || typeof v !== 'object' || !v.ant || !ELS.includes(v.ant.type)) continue; out[b] = { ant: row(v.ant), more: (Array.isArray(v.more) ? v.more : []).filter(a => a && ELS.includes(a.type)).slice(0, 5).map(row), oop: !!v.oop }; } return out; })(st.sets && typeof st.sets === 'object' ? st.sets : {}), flat: !!st.flat, gnd: (g => (g && typeof g === 'object' && isFinite(+g.eps) && isFinite(+g.sigma) ? { k: /^[a-z]{1,8}$/.test(g.k) ? g.k : 'custom', eps: num(g.eps, 1, 100, 13), sigma: num(g.sigma, 0.0001, 10, 0.005) } : { k: 'avg', eps: 13, sigma: 0.005 }))(st.gnd), rays: (Array.isArray(st.rays) ? st.rays : []).filter(r => r && ['dip', 'dl', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8', 'vg', 've', 'sq'].includes(r.type) && isFinite(+r.a) && isFinite(+r.az)).slice(0, 60).map(r => ({ az: num(r.az, 0, 360, 0), a: num(r.a, -89, 89, 0), type: r.type, h: num(r.h, 1, 300, 15), tw: twId(r.tw), band: String(bands[r.band] ? r.band : 20) })),
        inv: (v => ({ bands: (Array.isArray(v.bands) ? v.bands : []).map(String).filter(b => Object.prototype.hasOwnProperty.call(bands, b)).slice(0, 12), combos: (Array.isArray(v.combos) ? v.combos : []).filter(c => typeof c === 'string' && /^[a-z0-9+]{3,120}$/.test(c)).slice(0, 12),
          ants: (Array.isArray(v.ants) ? v.ants : []).filter(a => a && ['dip', 'dl', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8', 'vg', 've', 'sq'].includes(a.type) && Object.prototype.hasOwnProperty.call(bands, a.band)).slice(0, 100).map(a => ({ id: twId(a.id) || 'a' + Math.random().toString(36).slice(2, 8), band: String(a.band), type: a.type, tw: a.tw === 'best' ? 'best' : twId(a.tw), h: a.h == null ? null : num(a.h, 0, 300, 20) })) }))(st.inv && typeof st.inv === 'object' ? st.inv : {}) },
      lot: pts(p.lot), cliff: pts(p.cliff),
      ants: (Array.isArray(p.ants) ? p.ants : []).filter(a => a && types.includes(a.type) && Object.prototype.hasOwnProperty.call(bands, a.band) && ok(a.lat) && ok(a.lon) && Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180)
        .slice(0, 50).map(a => ({ type: a.type, band: String(a.band), lat: a.lat, lon: a.lon, rot: Math.round(num(a.rot, 0, 359, 0)), ...(a.type === 'tw' ? { id: twId(a.id) || 't' + Math.random().toString(36).slice(2, 8), name: String(a.name || '').slice(0, 24) } : { id: twId(a.id) || 'p' + Math.abs(Math.round(a.lat * 1e5) * 31 + Math.round(a.lon * 1e5)).toString(36).slice(0, 9) }) })),
      updated: num(p.updated, 0, 1e15, 0)
    };
  }
  const r6 = v => Math.round(v * 1e6) / 1e6;
  function packProject(p) {
    const o = { n: p.name, s: [r6(p.site.lat), r6(p.site.lon), p.site.az, p.site.dist, p.site.back, [p.site.ant.type, p.site.ant.band, p.site.ant.h, p.site.ant.tol, p.site.ant.st ? 1 : 0, p.site.ant.hide ? 1 : 0, p.site.ant.ph || 0, p.site.ant.tw || '', p.site.ant.method || 'pe'], (p.site.more || []).map(a => [a.type, a.h, a.st ? 1 : 0, a.hide ? 1 : 0, a.ph || 0, a.tw || '']), p.site.oop ? 1 : 0, p.site.flat ? 1 : 0, p.site.gnd ? [p.site.gnd.k, p.site.gnd.eps, p.site.gnd.sigma] : 0], l: p.lot.map(v => v.map(r6)), c: p.cliff.map(v => v.map(r6)), a: p.ants.map(a => [a.type, a.band, r6(a.lat), r6(a.lon), a.rot, a.id || '', a.name || '']) };
    const bytes = new TextEncoder().encode(JSON.stringify(o)); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unpackProject(str, types, bands) {
    try {
      const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/')), o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))));
      if (!o || !Array.isArray(o.s)) return null;
      return sanitizeProject({ name: o.n, site: { lat: o.s[0], lon: o.s[1], az: o.s[2], dist: o.s[3], back: o.s[4], ant: Array.isArray(o.s[5]) ? { type: o.s[5][0], band: o.s[5][1], h: o.s[5][2], tol: o.s[5][3], st: !!o.s[5][4], hide: !!o.s[5][5], ph: o.s[5][6], tw: o.s[5][7], method: o.s[5][8] } : null, more: Array.isArray(o.s[6]) ? o.s[6].filter(Array.isArray).map(a => ({ type: a[0], h: a[1], st: !!a[2], hide: !!a[3], ph: a[4], tw: a[5] })) : [], oop: !!o.s[7], flat: !!o.s[8], gnd: Array.isArray(o.s[9]) ? { k: o.s[9][0], eps: o.s[9][1], sigma: o.s[9][2] } : null }, lot: o.l, cliff: o.c, ants: (Array.isArray(o.a) ? o.a : []).map(a => Array.isArray(a) ? { type: a[0], band: a[1], lat: a[2], lon: a[3], rot: a[4], id: a[5], name: a[6] } : null) }, types, bands);
    } catch (e) { return null; }
  }
  // best height for one destination: index of the maximum and the contiguous stretch within `slack` dB of it
  function bestHeight(fom, slack = 0.5) {
    let ib = 0; fom.forEach((v, i) => { if (v > fom[ib]) ib = i; });
    let lo = ib, hi = ib; while (lo > 0 && fom[lo - 1] >= fom[ib] - slack) lo--; while (hi < fom.length - 1 && fom[hi + 1] >= fom[ib] - slack) hi++;
    return { ib, lo, hi };
  }
  // one height for several destinations: the one that loses least on average against each destination's own best
  // weights: how much each destination counts (0 = ignore it); the worst case only looks at destinations that count
  // A geometric ray over a terrain profile, for the Ray Tracer (a teaching aid; the patterns come from the wave methods).
  // pts: [{d, z}] ahead of the antenna, d rising from 0, z already lowered for Earth curvature. Source at d = 0, height zs. a0: launch angle, degrees above the horizontal.
  // On each hit the ray is mirrored on the local slope (least squares over +-win metres): out = 2*slope - in.
  // Returns { path: [[d, z]...], hits: [{ d, z, inc (grazing, deg), slope (deg), out (deg), fz: [d1, d2] first Fresnel zone on the ground, first hit only }], end: 'free' | 'back' | 'max', af (final angle, deg), dEnd }
  function rayTrace(pts, zs, a0, lam, win = 60, maxHits = 8) {
    const R = Math.PI / 180, n = pts.length, dEnd = pts[n - 1].d, path = [[0, zs]], hits = [];
    const slopeAt = dh => { let sx = 0, sz = 0, sxx = 0, sxz = 0, m = 0; for (const q of pts) { if (q.d < dh - win) continue; if (q.d > dh + win) break; sx += q.d; sz += q.z; sxx += q.d * q.d; sxz += q.d * q.z; m++; } const den = m * sxx - sx * sx; return m > 1 && den > 0 ? Math.atan((m * sxz - sx * sz) / den) / R : 0; };
    let d0 = 0, z0 = zs, a = a0, i0 = 0;
    for (;;) {
      if (Math.abs(a) >= 89.9) { path.push([d0, z0 + (a > 0 ? 1 : -1) * 1e4]); return { path, hits, end: a > 0 ? 'free' : 'back', af: a, dEnd }; }
      const m = Math.tan(a * R); let hit = null;
      for (let i = i0; i < n - 1; i++) { const p = pts[i], q = pts[i + 1]; if (q.d <= d0 + 1e-6) continue;
        const sg = (q.z - p.z) / (q.d - p.d), den = m - sg; if (Math.abs(den) < 1e-12) continue;
        const d = (p.z - sg * p.d - z0 + m * d0) / den;
        if (d > d0 + 0.5 && d >= p.d - 1e-9 && d <= q.d + 1e-9) { hit = { d, z: z0 + m * (d - d0), i }; break; } }
      if (!hit) { path.push([dEnd, z0 + m * (dEnd - d0)]); return { path, hits, end: 'free', af: a, dEnd }; }
      const slope = slopeAt(hit.d), out = 2 * slope - a, inc = slope - a, h = { d: hit.d, z: hit.z, inc, slope, out };
      if (!hits.length && lam > 0 && inc > 0.05) {   // first Fresnel zone of the reflection, seen from far away: half a wavelength of extra path
        const L = Math.hypot(hit.d - d0, hit.z - z0), ps = inc * R, hp = L * Math.sin(ps), c = hp * Math.sin(ps) + lam / 2, rt = Math.sqrt(Math.max(0, c * c - hp * hp * Math.sin(ps) ** 2)), x0 = L * Math.cos(ps), cb = Math.cos(slope * R);
        h.fz = [(c * Math.cos(ps) - rt) / Math.sin(ps) ** 2, (c * Math.cos(ps) + rt) / Math.sin(ps) ** 2].map(x => Math.max(0, Math.min(dEnd, hit.d + (x - x0) * cb)));
      }
      path.push([hit.d, hit.z]); hits.push(h);
      if (out >= 90 || out <= -90) return { path, hits, end: 'back', af: out, dEnd };
      if (hits.length >= maxHits) return { path, hits, end: 'max', af: out, dEnd };
      d0 = hit.d; z0 = hit.z + 0.02; a = out; i0 = Math.max(0, hit.i - 1);
    }
  }
  function compromise(foms, weights) {
    if (!foms.length) return null;
    let w = foms.map((_, k) => (weights && weights[k] >= 0 ? +weights[k] : 1)); if (!w.some(v => v > 0)) w = w.map(() => 1);
    const best = foms.map(f => Math.max(...f)), n = foms[0].length, wsum = w.reduce((a, b) => a + b, 0); let pick = null;
    for (let i = 0; i < n; i++) {
      const loss = foms.map((f, k) => best[k] - f[i]), mean = loss.reduce((a, b, k) => a + b * w[k], 0) / wsum, worst = Math.max(...loss.filter((_, k) => w[k] > 0));
      if (!pick || mean < pick.mean - 1e-9 || (Math.abs(mean - pick.mean) < 1e-9 && worst < pick.worst)) pick = { i, mean, worst, worstAt: loss.findIndex((v, k) => w[k] > 0 && v === worst) };
    }
    return pick;
  }
  return { DEST_MAX, destCode, bearing, bestHeight, compromise, rayTrace, parsePRN, figureOfMerit, sanitizeAoa, sanitizeProject, packProject, unpackProject, toLocator, fromLocator, parsePlace, dest, pixel, pixelSize, path, tilesFor, bilinear, terrarium, firstSea, arcs, toXY, fromXY, inPoly, polyArea, pathLength, distToPath, footprint, fits, TS };
})();

export { GEO };
