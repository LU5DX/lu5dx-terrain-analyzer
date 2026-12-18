// @ts-check
import { T, STEEP_DEG } from './i18n.js';
import { GEO } from './geo.js';

/* the engine and its worker are versioned together; the version lives once (in the <script src> just above),
   and the workers read it from there, so a bump cannot leave them out of step */
const ENGINE_V = (document.querySelector('script[src*="engine.js"]')?.getAttribute('src')?.match(/[?&]v=([^&]+)/)?.[1]) || '';

const Z = 12;                       // ~30 m per pixel at mid latitudes, matches SRTM 1 arc-second
const TILE_URL = (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
const OUT = {};      // cards shown in a window of their own, by key: { win, node, mark }. The card itself is moved there, so nothing is drawn or calculated twice
const outDocs = () => Object.values(OUT).filter(o => o.win && !o.win.closed).map(o => o.win.document);
const $ = id => document.getElementById(id) || outDocs().map(d => d.getElementById(id)).find(Boolean) || null;
const $$ = sel => [document, ...outDocs()].flatMap(d => [...d.querySelectorAll(sel)]);

/* ---------- language ---------- */
let lang = 'es';
try { const s = localStorage.getItem('ta-lang'); if (s === 'en' || s === 'es') lang = s; } catch (e) {}
const t = k => T[lang][k];
function applyLang() {
  if (window.sideLabels) window.sideLabels();
  document.documentElement.lang = lang;
  $$('[data-i]').forEach(el => { el.textContent = t(el.dataset.i); });
  $$('.hq').forEach(b => { b.setAttribute('aria-label', t('hqMore')); b.title = t('hqMore'); });
  $('tFomLab').title = t('fomTip');
  document.querySelectorAll('input[name=lang]').forEach(r => { r.checked = r.value === lang; });
  $('btnDocs').href = lang === 'es' ? 'docs/es/' : 'docs/';
  roseControls(); render(); drawRose(); renderPlan(); popSync(); patControls(); renderPattern(); renderDest(); if (!$('tabGuide').hidden) renderGuide(); $('q').placeholder = t('qPh'); $('q').setAttribute('aria-label', t('qPh')); showHere(); planCursor(); renderProj();
  $('back').replaceChildren(new Option(t('backNone'), 0), new Option('250 m', 250), new Option('500 m', 500), new Option('1 km', 1000), new Option(t('backSame'), -1)); $('back').value = S.back;
}
document.querySelectorAll('input[name=lang]').forEach(r => r.addEventListener('change', () => {
  lang = r.value; try { localStorage.setItem('ta-lang', lang); } catch (e) {} applyLang();
}));
const fmt = (x, d = 0) => (Math.round(x * 10 ** d) / 10 ** d + 0).toLocaleString(lang === 'es' ? 'es-AR' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = x => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x));

/* ---------- state ---------- */
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const tdc = (tr, text, cls) => { const td = mk('td', cls, text); tr.append(td); return td; };
const thead = (tb, cols) => { const hr = tb.createTHead().insertRow(); cols.forEach(([txt, c, tip]) => { const th = mk('th', c, txt); if (tip) th.title = tip; hr.append(th); }); };
const S = { lat: -37.3217, lon: -59.1332, az: 0, dist: 5, back: 250, ant: { type: 'dip', band: '20', h: 15, tol: 0, st: false, hide: false, ph: 0, tw: '' }, more: [], oop: false, aoa: null, dests: [], sweep: { h0: 3, h1: 40, hs: 1, bands: [], ants: {}, tw: {} } };
const siteNow = () => ({ lat: S.lat, lon: S.lon, lock: !!S.lock, az: S.az, dist: S.dist, back: S.back, ant: { ...S.ant }, more: S.more.map(a => ({ ...a })), oop: S.oop, sets: JSON.parse(JSON.stringify(setsNow())), flat: !!S.flat, gnd: { ...gndNow() }, rays: (S.rays || []).map(r => ({ ...r })), inv: clone(inv()), aoa: S.aoa, dests: S.dests, sweep: { ...S.sweep, bands: [...S.sweep.bands], ants: { ...(S.sweep.ants || {}) }, tw: { ...(S.sweep.tw || {}) }, ref: { ...(S.sweep.ref || {}) } } });
const backDist = () => (S.back < 0 ? S.dist * 1000 : S.back);
let profile = null, profileBack = [], sources = [], runId = 0;

/* ---------- elevation tiles ---------- */
const TILE_CACHE_MAX = 200;      // a tile is a 256 x 256 Float32Array (256 KB); bound the cache so a long session cannot grow it without limit
const cache = new Map();          // key -> { use: last touch, p: promise }
function loadTile(z, xy) {
  const key = z + '/' + xy;
  const hit = cache.get(key);
  if (hit) { hit.use = Date.now(); return hit.p; }
  const [x, y] = xy.split('/');
  const p = (async () => {
    let last;
    for (let attempt = 0; attempt < 2; attempt++) {           // one retry, so a transient drop does not fail the analysis
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000);   // a hung request must not stall the analysis forever
      try {
        const r = await fetch(TILE_URL(z, x, y), { mode: 'cors', signal: ctl.signal });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const src = (r.headers.get('x-amz-meta-x-imagery-sources') || '').split(',').map(s => s.trim().split('/')[0]).filter(Boolean);
        const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const c = document.createElement('canvas'); c.width = c.height = GEO.TS;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
        const d = g.getImageData(0, 0, GEO.TS, GEO.TS).data, h = new Float32Array(GEO.TS * GEO.TS);
        for (let i = 0; i < h.length; i++) h[i] = GEO.terrarium(d[4 * i], d[4 * i + 1], d[4 * i + 2]);
        return { h, src };
      } catch (e) { last = e; } finally { clearTimeout(timer); }
    }
    throw last;
  })();
  cache.set(key, { use: Date.now(), p }); p.catch(() => cache.delete(key));
  if (cache.size > TILE_CACHE_MAX) {   // drop the least-recently-used entries beyond the limit
    for (const [k] of [...cache.entries()].sort((a, b) => a[1].use - b[1].use).slice(0, cache.size - TILE_CACHE_MAX)) cache.delete(k);
  }
  return p;
}
// fills p.h for every point {px, py} (global pixels at zoom z); returns the list of data sources
async function elevate(pts, z) {
  const keys = [...GEO.tilesFor(pts, z)], tiles = await Promise.all(keys.map(k => loadTile(z, k)));
  const byKey = new Map(keys.map((k, i) => [k, tiles[i]])), n = 2 ** z;
  const get = (ix, iy) => {
    const tx = ((ix >> 8) % n + n) % n, ty = Math.min(n - 1, Math.max(0, iy >> 8));
    return byKey.get(tx + '/' + ty).h[(Math.min(255, Math.max(0, iy - ty * 256))) * 256 + (ix & 255)];
  };
  for (const p of pts) p.h = GEO.bilinear(p.px, p.py, get);
  return [...new Set(tiles.flatMap(x => x.src))];
}
async function compute() {
  const id = ++runId;
  $('status').textContent = t('loading'); $('errNote').hidden = true;
  const dist = S.dist * 1000, step = Math.max(30, dist / 2000);
  const pts = GEO.path(S.lat, S.lon, S.az, dist, step, Z), bd = backDist();
  // terrain behind the antenna: same sampling, distances negative, nearest point first
  const bpts = bd > 0 ? GEO.path(S.lat, S.lon, (S.az + 180) % 360, bd, step, Z).slice(1) : [];
  for (const q of bpts) q.d = -q.d;
  try {
    const src = await elevate(pts.concat(bpts), Z);
    if (id !== runId) return;
    profile = pts; profileBack = bpts; sources = src; profSeq++;
    $('status').textContent = t('ready')(pts.length);
    computePattern();
  } catch (e) {
    if (id !== runId) return;
    profile = null; profileBack = []; sources = []; pat = null;
    $('status').textContent = ''; $('errNote').hidden = false; $('errNote').textContent = t('err') + e.message;
  }
  render();
}

/* ---------- chart ---------- */
const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs, text) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
// a chart inside a popped-out card takes most of the screen height
const popH = (svg, def) => (svg.closest('.card.pop') ? Math.max(def, Math.min(900, window.innerHeight - 250)) : def);
let W = 900, H = 320; const M = { l: 62, r: 16, t: 14, b: 40 };
function niceStep(span, target) {
  const raw = span / target, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}
let scale = null;
// places whose profile is drawn: the site point (ticked at the start) and each tower of the Planning tab (unticked). Not saved.
const twCol = k => ['var(--ok)', 'var(--warn)', '#a274e0', 'var(--hot)', 'var(--ink)', '#e06aa8', '#7d8a96'][k % 7];   // none of them the blue of the site point
let cmpSite = true, cmpSig = null; const cmpSel = new Set();
function cmpList() {
  const TL = towers(), sig = lang + '|' + TL.map(T => T.id + ':' + twName(T)).join('|'); if (sig === cmpSig) return; cmpSig = sig;
  for (const id of [...cmpSel]) if (!TL.some(T => T.id === id)) cmpSel.delete(id);
  const item = (name, col, on, set) => { const l = mk('label', 'inline'), c = mk('input'), sw = mk('i', 'sw'); c.type = 'checkbox'; c.checked = on; sw.style.background = col; c.addEventListener('change', () => { set(c.checked); render(); }); l.append(c, sw, mk('span', null, name)); return l; };
  $('cmpTwList').replaceChildren(item(t('twSite'), 'var(--accent)', cmpSite, v => { cmpSite = v; }), ...TL.map((T, k) => item(twName(T), twCol(k), cmpSel.has(T.id), v => { if (v) cmpSel.add(T.id); else cmpSel.delete(T.id); })));
}
function render() {
  const svg = $('chart'); svg.replaceChildren(); scale = null;
  W = Math.max(420, Math.round(svg.parentElement.clientWidth || 900)); H = popH(svg, 320); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  for (const id of ['vSite', 'vMax', 'vMin', 'vEnd', 'vSea']) $(id).textContent = '—';
  for (const id of ['vMaxS', 'vMinS', 'vEndS', 'vSeaS']) $(id).textContent = '';
  $('srcNote').hidden = true; $('readout').textContent = '';
  $('cmpTwRow').hidden = !towers().length; $('twFacts').hidden = true; cmpList();
  if (!profile) { $('backWarn').hidden = true; return; }
  const P = profile, h0 = P[0].h, DF = P[P.length - 1].d, PB = profileBack, BF = PB.length ? -PB[PB.length - 1].d : 0; let D = DF, B = BF;
  rtControls();
  let iMax = 0, iMin = 0;
  P.forEach((p, i) => { if (p.h > P[iMax].h) iMax = i; if (p.h < P[iMin].h) iMin = i; });
  $('vSite').textContent = fmt(h0) + ' m';
  $('vMax').textContent = fmt(P[iMax].h) + ' m'; $('vMaxS').textContent = `${t('at')} ${fmt(P[iMax].d / 1000, 2)} km`;
  $('vMin').textContent = fmt(P[iMin].h) + ' m'; $('vMinS').textContent = `${t('at')} ${fmt(P[iMin].d / 1000, 2)} km`;
  $('vEnd').textContent = fmt(P[P.length - 1].h) + ' m'; $('vEndS').textContent = `${signed(Math.round(P[P.length - 1].h - h0))} m ${t('vsSite')}`;
  // sea on this azimuth: from the profile itself, else from the 360 degree scan
  let seaD = -1; const ks = GEO.firstSea(P.map(p => p.h));
  if (ks >= 0) seaD = P[ks].d;
  else if (sea && D < SEA.range) { const v = sea.d[Math.round(S.az / 360 * SEA.rays) % SEA.rays]; if (isFinite(v)) seaD = v; }
  if (seaD >= 0) { $('vSea').textContent = fmt(Math.round(seaD / 10) * 10) + ' m'; $('vSeaS').textContent = t('seaS'); }
  else $('vSeaS').textContent = t('seaFar')(fmt(Math.max(D, sea ? SEA.range : D) / 1000, 1));
  if (sources.length) { $('srcNote').hidden = false; $('srcNote').textContent = t('src') + sources.map(s => s.toUpperCase()).join(', '); }

  // y range: at least 50 m tall so flat ground does not look like mountains
  if (rt.view > 0 && rt.view < DF) { D = rt.view; B = Math.min(BF, D * 0.08); }
  const inV = q => q.d <= D + 1 && q.d >= -B - 1, need = rtNeed();
  let lo = Infinity, hi = -Infinity; for (const q of P.concat(PB)) if (inV(q)) { lo = Math.min(lo, q.h); hi = Math.max(hi, q.h); }
  // the same azimuth seen from every tower of the Planning tab
  const TW = towers().map((T, k) => ({ T, k })).filter(x => cmpSel.has(x.T.id) || need.tw.has(x.T.id)).map(x => ({ ...x, e: towerProfile(x.T) })).filter(x => x.e.data);
  // the site point can be hidden once another profile is on the chart
  const showSite = cmpSite || !TW.length || need.site;
  if (!showSite) { lo = Infinity; hi = -Infinity; }
  for (const x of TW) for (const q of x.e.data.P.concat(x.e.data.PB)) if (inV(q)) { lo = Math.min(lo, q.h); hi = Math.max(hi, q.h); }
  // the Ray Tracer needs the antennas inside the picture
  const srcs = rt.on ? rtSources(TW) : []; for (const q of srcs) hi = Math.max(hi, q.z + 3);
  const mid = (lo + hi) / 2, span = Math.max(rt.one ? 1 : 50, (hi - lo) * 1.15); let ys;
  if (rt.one) { const sp = (D + B) * (H - M.t - M.b) / (W - M.l - M.r), top = sp >= hi - lo ? mid + sp / 2 : hi + sp * 0.08; hi = top; lo = top - sp; ys = niceStep(sp, 5); }   // same scale on both axes: angles look as they are
  else { ys = niceStep(span, 5); lo = Math.floor((mid - span / 2) / ys) * ys; hi = Math.ceil((mid + span / 2) / ys) * ys; }
  const xs = niceStep((D + B) / 1000, 8);
  const X = d => M.l + (W - M.l - M.r) * (d + B) / (D + B), Y = h => H - M.b - (H - M.t - M.b) * (h - lo) / (hi - lo);
  scale = { X, D, B, DF, BF, lo, hi };
  { const cp = el('clipPath', { id: 'pclip' }); cp.append(el('rect', { x: M.l, y: M.t, width: W - M.l - M.r, height: H - M.t - M.b })); svg.append(cp); }
  const CLIP = { 'clip-path': 'url(#pclip)' };
  for (let v = Math.ceil(lo / ys - 1e-9) * ys; v <= hi + 1e-6; v += ys) {
    svg.append(el('line', { x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v), stroke: 'var(--soft)' }));
    svg.append(el('text', { x: M.l - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12 }, fmt(v)));
  }
  for (let v = -Math.floor(B / 1000 / xs + 1e-6) * xs; v <= D / 1000 + 1e-6; v += xs) {
    svg.append(el('line', { x1: X(v * 1000), x2: X(v * 1000), y1: H - M.b, y2: H - M.b + 5, stroke: 'var(--muted)' }));
    svg.append(el('text', { x: X(v * 1000), y: H - M.b + 19, 'text-anchor': 'middle', 'font-size': 12 }, fmt(v, xs < 1 ? 1 : 0)));
  }
  const line = PB.slice().reverse().concat(P).map((p, i) => (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.h).toFixed(1)).join('');
  if (B > 0) svg.append(el('line', { x1: X(0), x2: X(0), y1: M.t, y2: H - M.b, stroke: 'var(--line)' }));
  if (showSite) svg.append(el('path', { d: `${line}L${X(DF)} ${H - M.b}L${X(-BF)} ${H - M.b}Z`, fill: 'var(--accent)', 'fill-opacity': .14, ...CLIP }));
  if (lo < 0 && hi > 0) svg.append(el('line', { x1: M.l, x2: W - M.r, y1: Y(0), y2: Y(0), stroke: 'var(--accent)', 'stroke-dasharray': '5 4' }));
  if (showSite) svg.append(el('path', { d: line, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-linejoin': 'round', ...CLIP }));
  svg.append(el('line', { x1: M.l, x2: W - M.r, y1: H - M.b, y2: H - M.b, stroke: 'var(--muted)' }));
  if (seaD > 0 && seaD <= D) {
    svg.append(el('line', { x1: X(seaD), x2: X(seaD), y1: M.t + 20, y2: H - M.b, stroke: 'var(--ink)', 'stroke-dasharray': '4 3' }));
    svg.append(el('text', { x: X(seaD) + 5, y: M.t + 30, 'font-size': 12 }, t('seaLab')));
  }
  if (pat && showSite) for (let i = 0; i < pat.xs.length; i++) if (pat.xs[i] >= -B - 1 && pat.xs[i] <= D + 1 && pat.xs[i] !== 0 && !rt.on) svg.append(el('circle', { cx: X(pat.xs[i]), cy: Y(pat.zs[i]), r: 2.6, fill: 'var(--ink)' }));
  for (const x of TW) { const col = twCol(x.k), pts = x.e.data.PB.slice().reverse().concat(x.e.data.P);
    svg.append(el('path', { d: pts.map((q, i) => (i ? 'L' : 'M') + X(q.d).toFixed(1) + ' ' + Y(q.h).toFixed(1)).join(''), fill: 'none', stroke: col, 'stroke-width': 1.5, 'stroke-linejoin': 'round', ...CLIP }), el('circle', { cx: X(0), cy: Y(x.e.data.P[0].h), r: 3.5, fill: col, ...CLIP })); }
  if (TW.length) {
    const tb = $('twTable'); tb.replaceChildren(); $('twFacts').hidden = false;
    thead(tb, [[t('scTw')], [t('ctH'), 'n'], [t('ctD'), 'n'], [t('ct500'), 'n'], [t('ct2k'), 'n'], [t('ctHor'), 'n'], [t('ctSea'), 'n']]); const body = tb.createTBody();
    const row = (name, col, Pq) => { const F = terrainFacts(Pq), tr = body.insertRow(), c0 = tdc(tr), sw = mk('i', 'sw'), sl = a => (Math.abs(a) < 0.05 ? '0°' : (a < 0 ? '−' : '+') + fmt(Math.abs(a), 1) + '°'); sw.style.background = col; c0.append(sw, name);
      tdc(tr, fmt(Pq[0].h) + ' m', 'n'); tdc(tr, signed(Math.round(Pq[0].h - h0)) + ' m', 'n'); tdc(tr, sl(F.s500), 'n'); tdc(tr, sl(F.s2k), 'n'); tdc(tr, F.hor > 0.05 ? `${fmt(F.hor, 1)}° (${fmt(F.dh / 1000, 1)} km)` : t('ctFree'), 'n'); tdc(tr, F.sea != null ? fmt(F.sea / 1000, 1) + ' km' : '—', 'n'); };
    if (showSite) row(t('twSite'), 'var(--accent)', P); for (const x of TW) row(twName(x.T), twCol(x.k), x.e.data.P);
  }
  if (showSite) svg.append(el('circle', { cx: X(0), cy: Y(h0), r: 4.5, fill: 'var(--hot)', ...CLIP }));
  svg.append(el('text', { x: (M.l + W - M.r) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:var(--muted)' }, t('xAxis')));
  svg.append(el('text', { x: 14, y: (M.t + H - M.b) / 2, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:var(--muted)', transform: `rotate(-90 14 ${(M.t + H - M.b) / 2})` }, t('yAxis')));
  const ex = ((H - M.t - M.b) / (hi - lo)) / ((W - M.l - M.r) / (D + B));
  svg.append(el('text', { x: W - M.r - 4, y: M.t + 12, 'text-anchor': 'end', 'font-size': 12, style: 'fill:var(--muted)' }, `${t('exag')} ×${fmt(ex, ex < 10 ? 1 : 0)}`));
  svg.append(el('line', { id: 'cur', x1: 0, x2: 0, y1: M.t, y2: H - M.b, stroke: 'var(--hot)', visibility: 'hidden' }));
  svg.append(el('circle', { id: 'curDot', r: 4, fill: 'var(--hot)', visibility: 'hidden' }));
  scale.Y = Y;
  rtDraw(svg, TW); backCheck();
}
function hover(ev) {
  if (!scale || !profile) return;
  const r = $('chart').getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width;
  const d = Math.min(scale.D, Math.max(-scale.B, (x - M.l) / (W - M.l - M.r) * (scale.D + scale.B) - scale.B));
  if (rt.on) { rtMove(ev, x); return; }
  const kb = d < 0 ? Math.min(profileBack.length - 1, Math.round(-d / scale.BF * profileBack.length) - 1) : -1;
  const p = kb >= 0 ? profileBack[kb] : profile[Math.round(Math.max(0, d) / scale.DF * (profile.length - 1))];
  const cur = $('cur'), dot = $('curDot');
  cur.setAttribute('x1', scale.X(p.d)); cur.setAttribute('x2', scale.X(p.d)); cur.setAttribute('visibility', 'visible');
  dot.setAttribute('cx', scale.X(p.d)); dot.setAttribute('cy', scale.Y(p.h)); dot.setAttribute('visibility', 'visible');
  $('readout').textContent = t('hover')(fmt(p.d / 1000, 2), fmt(p.h), signed(Math.round(p.h - profile[0].h)));
  if (probe) probe.setLatLng([p.lat, p.lon]).setStyle({ opacity: 1, fillOpacity: 1 });
}
function unhover() {
  if (rt.on) { const g = $('rtLive'); if (g) g.replaceChildren(); rt.hot = -1; rtMark(); }
  for (const id of ['cur', 'curDot']) { const e = $(id); if (e) e.setAttribute('visibility', 'hidden'); }
  $('readout').textContent = ''; if (probe) probe.setStyle({ opacity: 0, fillOpacity: 0 });
}
/* ---------- Ray Tracer: geometric rays drawn on the profile (a teaching aid, not the calculation) ---------- */
// rt.on: tracer active · rt.i: antenna of the Terrain tab it uses · rt.h: height typed here (null = that antenna's) · rt.view: metres shown (0 = all) · rt.one: 1:1 scale
const rt = { on: false, band: null, i: 0, h: null, view: 0, one: false, hot: -1, sig: '', shown: [] };
const RCOL = ['#a274e0', 'var(--ok)', 'var(--warn)', 'var(--accent)', '#e06aa8', 'var(--ink)', '#7d8a96'];
const rtAntNow = () => { const L = antList(), A = L[Math.min(rt.i, L.length - 1)]; return { type: A.type, h: rt.h == null ? A.h : rt.h, tw: twId(A), band: rt.band || S.ant.band }; };
const rtCentre = r => { const lam = 299.792458 / BANDS[r.band]; return r.type === 'vg' ? 0.05 * lam : isVE(r.type) ? Math.min(VE_MAX, r.h) + 0.1 * lam : r.h + (TA_ENGINE.ANTENNAS[r.type].centre || 0) * lam; };
const rtHere = () => (S.rays || []).map((r, k) => ({ r, k })).filter(x => Math.abs(x.r.az - S.az) < 0.01 && (!x.r.tw || towers().some(T => T.id === x.r.tw)));
// which profiles the tracer needs on the chart: the one under its antenna and those of the rays kept on this azimuth
function rtNeed() { const tw = new Set(); let site = false; if (rt.on) for (const r of [rtAntNow(), ...rtHere().map(x => x.r)]) { if (r.tw) tw.add(r.tw); else site = true; } return { tw, site }; }
const rtProf = (r, TW) => { if (!r.tw) return profile; const x = TW.find(x => x.T.id === r.tw); return x ? x.e.data.P : null; };
function rtSources(TW) { return [rtAntNow(), ...rtHere().map(x => x.r)].map(r => { const P = rtProf(r, TW); return P ? { z: P[0].h + rtCentre(r) } : null; }).filter(Boolean); }
// the stretch of ground whose slope mirrors the ray: two wavelengths to each side of the hit, and never less than 60 m (two cells of the elevation data)
const rtWin = lam => Math.max(60, 2 * lam);
function rtRun(r, TW) {
  const P = rtProf(r, TW); if (!P) return null;
  const pts = P.map(q => ({ d: q.d, z: q.h - drop(q.d) })), zs = P[0].h + rtCentre(r), lam = 299.792458 / BANDS[r.band], win = rtWin(lam), R = GEO.rayTrace(pts, zs, r.a, lam, win);
  // the companion: the direct ray at the angle the bounced one ends with, to see whether that one gets through too
  if (R.hits.length && R.end !== 'back' && R.af > -89 && R.af < 89) { const Dr = GEO.rayTrace(pts, zs, R.af, 0, 60, 1); R.direct = { path: Dr.path.slice(0, 2), blocked: Dr.hits.length ? Dr.hits[0].d : null }; }
  // the other way round: for a ray aimed at the sky, the ray sent to the ground that ends at that same angle after bouncing (on flat ground, the mirror angle).
  // Found by sweeping the launch angle; of several, the one nearest the mirror angle. None: no reflection feeds that angle.
  if (!R.hits.length && r.a > 0.05 && r.a < 80) { const f = b => { const Q = GEO.rayTrace(pts, zs, b, lam, win); return Q.hits.length && Q.end === 'free' ? Q : null; }; let best = null, pb = null, pq = null;
    for (let b = -0.1; b >= -75; b -= 0.1) { const Q = f(b); if (Q && pq && (pq.af - r.a) * (Q.af - r.a) <= 0) { let lo = pb, hi = b, ql = pq, m = Q; for (let k = 0; k < 18; k++) { const c = (lo + hi) / 2, qc = f(c); if (!qc) break; m = qc; if ((ql.af - r.a) * (qc.af - r.a) <= 0) hi = c; else { lo = c; ql = qc; } m.b = c; } if (m.b != null && Math.abs(m.af - r.a) < 0.1 && (!best || Math.abs(m.b + r.a) < Math.abs(best.b + r.a))) best = m; } pb = b; pq = Q; }
    R.mate = best || false; }
  for (const h of R.hits) if (h.fz) h.band = [[h.fz[0], null], ...pts.filter(q => q.d > h.fz[0] && q.d < h.fz[1]).map(q => [q.d, q.z]), [h.fz[1], null]].map(([d, z], i, L) => [d, z != null ? z : (L[i ? i - 1 : 1] || [0, h.z])[1]]);
  // what the band adds, for a single bounce: how rough the ground is inside the first Fresnel zone compared with what a mirror
  // may be (Rayleigh: height differences under lambda / (8 sin grazing)), and, when the direct ray at the final angle is clear,
  // whether the bounced ray arrives in step with it: extra path in wavelengths plus the phase turn of the reflection on that ground
  { const h = R.hits[0]; if (h && h.fz && h.inc > 0.05) { const Z = pts.filter(q => q.d >= h.fz[0] && q.d <= h.fz[1]); if (Z.length > 2) { let sx = 0, sz = 0, sxx = 0, sxz = 0; for (const q of Z) { sx += q.d; sz += q.z; sxx += q.d * q.d; sxz += q.d * q.z; } const m = Z.length, den = m * sxx - sx * sx, b = den > 0 ? (m * sxz - sx * sz) / den : 0, a = (sz - b * sx) / m; let lo = Infinity, hi = -Infinity; for (const q of Z) { const e = q.z - a - b * q.d; lo = Math.min(lo, e); hi = Math.max(hi, e); }
      h.rough = { dh: hi - lo, lim: lam / (8 * Math.sin(h.inc * Math.PI / 180)), cut: h.fz[1] >= R.dEnd - 1 }; } }
    if (h && R.hits.length === 1 && R.end === 'free' && R.af > 0.05 && R.direct && R.direct.blocked == null) { const u = R.af * Math.PI / 180, ex = Math.hypot(h.d, h.z - zs) - (h.d * Math.cos(u) + (h.z - zs) * Math.sin(u));
      const near = P.reduce((best, q) => (Math.abs(q.d - h.d) < Math.abs(best.d - h.d) ? q : best), P[0]), g = near.h <= 1.5 ? TA_ENGINE.GROUND.sea : TA_ENGINE.GROUND.land, rho = TA_ENGINE.fresnel(TA_ENGINE.ANTENNAS[r.type].pol, h.inc * Math.PI / 180, g.eps, g.sigma, BANDS[r.band]);
      const mag = Math.hypot(rho[0], rho[1]), turn = Math.atan2(rho[1], rho[0]), ph = turn - 2 * Math.PI * ex / lam; R.wave = { dl: ex / lam, turn: turn * 180 / Math.PI, db: 20 * Math.log10(Math.max(1e-3, Math.hypot(1 + mag * Math.cos(ph), mag * Math.sin(ph)))), sea: near.h <= 1.5 }; } }
  R.zs = zs; R.g0 = P[0].h; R.band = r.band; return R;
}
const rtDeg = a => (a > 0 ? '+' : a < 0 ? '−' : '') + fmt(Math.abs(a), 1) + '°', rtKm = d => (d < 1000 ? fmt(d) + ' m' : fmt(d / 1000, 2) + ' km');
function rtText(R, a0) {
  const chain = Q => Q.hits.map(h => ' → ' + t('rtHit')(rtKm(h.d), fmt(h.inc, 1), rtDeg(h.slope)) + ' → ' + rtDeg(h.out)).join('');
  let s = t('rtBandOf')(R.band) + ' · ' + t('rtOut')(rtDeg(a0)) + chain(R);
  s += ' · ' + (R.end === 'back' ? t('rtBack') : R.end === 'max' ? t('rtMax') : R.af <= 0 && R.hits.length ? t('rtDown')(rtKm(R.dEnd)) : t('rtFree')(rtKm(R.dEnd)));
  if (R.mate) s += ' · ' + t('rtMate')(rtDeg(a0)) + t('rtOut')(rtDeg(R.mate.b)) + chain(R.mate); else if (R.mate === false) s += ' · ' + t('rtMate')(rtDeg(a0)) + t('rtNoMate');
  if (R.direct) s += ' · ' + t('rtDir')(rtDeg(R.af)) + (R.direct.blocked != null ? t('rtBlk')(rtKm(R.direct.blocked)) : t('rtClear2'));
  const h = R.hits[0]; if (h && h.fz) s += ' · ' + t('rtFz')(rtKm(h.fz[0]), rtKm(h.fz[1])) + (h.rough ? (h.rough.cut ? ' ' + t('rtFzCut') : '') + ', ' + t(h.rough.dh <= h.rough.lim ? 'rtSmooth' : 'rtRough')(fmt(h.rough.dh, h.rough.dh < 10 ? 1 : 0), fmt(h.rough.lim, h.rough.lim < 10 ? 1 : 0)) : '');
  if (R.wave) s += ' · ' + t('rtWave')(fmt(R.wave.dl, 2), fmt(R.wave.turn), (R.wave.db >= 0 ? '+' : '−') + fmt(Math.abs(R.wave.db), 1), t(R.wave.db >= 3 ? 'rtAdd' : R.wave.db <= -3 ? 'rtCancel' : 'rtPart'), R.wave.sea);
  return s;
}
// a path of the tracer on the chart: straight in the flattened frame, so sampled (it bends up slightly on the true-altitude axis)
const rtPath = path => { const o = []; for (let i = 0; i < path.length - 1; i++) { const [d0, z0] = path[i], [d1, z1] = path[i + 1], n = Math.max(1, Math.min(60, Math.ceil(Math.abs(d1 - d0) / Math.max(50, scale.D / 80)))); for (let j = i ? 1 : 0; j <= n; j++) { const d = d0 + (d1 - d0) * j / n, z = z0 + (z1 - z0) * j / n; o.push((o.length ? 'L' : 'M') + scale.X(d).toFixed(1) + ' ' + scale.Y(z + drop(d)).toFixed(1)); } } return o.join(''); };
function rtShape(g, R, r, col, wide, labels) {
  const P0 = { fill: 'none', stroke: col, 'stroke-linejoin': 'round' };
  g.append(el('line', { x1: scale.X(0), x2: scale.X(0), y1: scale.Y(R.g0), y2: scale.Y(R.zs), stroke: col, 'stroke-width': 1.5 }), el('circle', { cx: scale.X(0), cy: scale.Y(R.zs), r: 3, fill: col }));
  for (const h of R.hits) if (h.band && h.band.length > 1) g.append(el('path', { d: rtPath(h.band), ...P0, 'stroke-width': 6, 'stroke-opacity': .28, 'stroke-linecap': 'round' }));
  if (R.direct) g.append(el('path', { d: rtPath(R.direct.path), ...P0, 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }));
  if (R.mate) { g.append(el('path', { d: rtPath(R.mate.path), ...P0, 'stroke-width': 1.2, 'stroke-dasharray': '5 4' })); for (const h of R.mate.hits) g.append(el('circle', { cx: scale.X(h.d), cy: scale.Y(h.z + drop(h.d)), r: 2.5, fill: col })); }
  g.append(el('path', { d: rtPath(R.path), ...P0, 'stroke-width': wide }));
  for (const h of R.hits) g.append(el('circle', { cx: scale.X(h.d), cy: scale.Y(h.z + drop(h.d)), r: 3, fill: col }));
  if (R.direct && R.direct.blocked != null) { const q = R.direct.path[1], x = scale.X(q[0]), y = scale.Y(q[1] + drop(q[0])); g.append(el('path', { d: `M${x - 4} ${y - 4}L${x + 4} ${y + 4}M${x - 4} ${y + 4}L${x + 4} ${y - 4}`, stroke: col, 'stroke-width': 2 })); }
  if (labels) for (const h of R.hits.concat(R.mate ? R.mate.hits : [])) g.append(el('text', { x: Math.min(W - M.r - 70, scale.X(h.d) + 7), y: Math.max(M.t + 12, Math.min(H - M.b - 6, scale.Y(h.z + drop(h.d)) + 16)), 'font-size': 11.5, style: 'fill:var(--ink);paint-order:stroke;stroke:var(--panel, var(--bg));stroke-width:3px' }, `${fmt(h.inc, 1)}° → ${rtDeg(h.out)}`));
}
// the zoom list: fixed steps shorter than the profile, plus the current value when the wheel left it in between
function rtZoomOpts() {
  const DF = profile ? profile[profile.length - 1].d : 0, zs = $('rtZoomSel'); if (rt.view >= DF) rt.view = 0;
  const L = [100, 250, 500, 1000, 2000, 5000, 10000, 20000, 30000, 40000].filter(v => v < DF); if (rt.view > 0 && !L.includes(rt.view)) { L.push(rt.view); L.sort((a, b) => a - b); }
  zs.replaceChildren(new Option(t('rtAll')(rtKm(DF)), 0), ...L.map(v => new Option(rtKm(v), v))); zs.value = rt.view;
}
function rtControls() {
  const L = antList(), sig = [lang, rt.on, rt.i, L.map(A => A.type + A.h + twId(A)).join(), S.ant.band, rt.band, towers().map(twName).join(), profile ? profile[profile.length - 1].d : 0].join('|');
  if (sig === rt.sig) return; rt.sig = sig; rt.i = Math.min(rt.i, L.length - 1);
  $('rtNote').textContent = t('rtNote')(fmt(rtWin(299.792458 / BANDS[rt.band || S.ant.band])), rt.band || S.ant.band);
  $('rtBand').replaceChildren(...[...$('elBand').options].map(o => new Option(o.textContent, o.value))); $('rtBand').value = rt.band || S.ant.band;
  rtZoomOpts();
  $('rtBtn').setAttribute('aria-pressed', rt.on); $('rtCtl').hidden = !rt.on; $('rtNote').hidden = !rt.on; $('chart').classList.toggle('rt', rt.on);
  const A = L[rt.i], T = twOf(A); $('rtAnt').replaceChildren(...L.map((a, i) => { const tw = twOf(a); return new Option(`${i + 1} · ${antLabel(a)} · ${tw ? twName(tw) : t('twSite')}`, i); })); $('rtAnt').value = rt.i;
  $('rtHLab').textContent = isVE(A.type) || A.type === 'dl' ? t('rtBase') : t('rtHgt'); $('rtH').disabled = A.type === 'vg'; $('rtH').max = isVE(A.type) ? VE_MAX : H_MAX; $('rtH').value = A.type === 'vg' ? '' : rt.h == null ? A.h : rt.h;
}
function rtDraw(svg, TW) {
  const list = $('rtList'); list.replaceChildren(); rt.shown = []; rt.TW = TW; list.hidden = true; if (!rt.on || !scale) return;
  const g = el('g', { 'clip-path': 'url(#pclip)' }); svg.append(g);
  for (const { r, k } of rtHere()) { const R = rtRun(r, TW); if (!R) continue; const n = rt.shown.length, col = RCOL[n % RCOL.length], gg = el('g', { 'data-ray': n }); g.append(gg); rtShape(gg, R, r, col, 1.8, false); rt.shown.push({ k, R, r, g: gg });
    { const a = R.path[0], b = R.path[1], dl = Math.min(b[0], scale.D) * 0.5, zl = a[1] + (b[1] - a[1]) * (dl - a[0]) / ((b[0] - a[0]) || 1); gg.append(el('text', { x: scale.X(dl) + 3, y: Math.max(M.t + 12, Math.min(H - M.b - 4, scale.Y(zl + drop(dl)) - 5)), 'font-size': 12, 'font-weight': 600, style: `fill:${col};paint-order:stroke;stroke:var(--bg);stroke-width:3px` }, String(n + 1))); }
    const row = mk('div'), sw = mk('i'), b = mk('button', null, '×'), tw = r.tw ? towers().find(T => T.id === r.tw) : null; sw.style.borderTopColor = col; b.type = 'button'; b.title = t('rtDel'); b.addEventListener('click', () => rtRemove(k));
    row.append(sw, mk('b', null, String(n + 1)), mk('span', null, `${antLabel(r)} · ${tw ? twName(tw) : t('twSite')} · ${rtText(R, r.a)}`), b); list.append(row); }
  list.hidden = !rt.shown.length; $('rtClear').disabled = !rt.shown.length;
  svg.append(el('g', { id: 'rtLive', 'clip-path': 'url(#pclip)', 'pointer-events': 'none' }));
}
function rtRemove(k) { S.rays.splice(k, 1); saveProject(); render(); }
function rtMark() { for (const [n, x] of rt.shown.entries()) x.g.setAttribute('opacity', rt.hot < 0 || rt.hot === n ? 1 : .35); }
// pointer -> launch angle from the tracer's antenna; near a kept ray, that ray lights up (right click removes it)
function rtAim(ev) {
  const r = $('chart').getBoundingClientRect(), x = (ev.clientX - r.left) * W / r.width, y = (ev.clientY - r.top) * H / r.height;
  const d = (x - M.l) / (W - M.l - M.r) * (scale.D + scale.B) - scale.B, alt = scale.lo + (H - M.b - y) / (H - M.t - M.b) * (scale.hi - scale.lo), A = rtAntNow(), P = rtProf(A, rt.TW || []);
  if (!P || d < 2) return null; const zs = P[0].h + rtCentre(A); return { ...A, az: S.az, a: Math.max(-89, Math.min(89, Math.round(Math.atan2(alt - drop(d) - zs, d) * 1800 / Math.PI) / 10)), x, y };
}
function rtNear(x, y) { let best = -1, bd = 7; for (const [n, s] of rt.shown.entries()) { const P = s.R.path; for (let i = 0; i < P.length - 1; i++) { const m = 24; for (let j = 0; j <= m; j++) { const d = P[i][0] + (P[i + 1][0] - P[i][0]) * j / m; if (d > scale.D) break; const z = P[i][1] + (P[i + 1][1] - P[i][1]) * j / m, dx = scale.X(d) - x, dy = scale.Y(z + drop(d)) - y; if (j < m) { const d2 = P[i][0] + (P[i + 1][0] - P[i][0]) * (j + 1) / m, z2 = P[i][1] + (P[i + 1][1] - P[i][1]) * (j + 1) / m, ex = scale.X(d2) - scale.X(d), ey = scale.Y(z2 + drop(d2)) - scale.Y(z + drop(d)), L2 = ex * ex + ey * ey, u = L2 ? Math.max(0, Math.min(1, -(dx * ex + dy * ey) / L2)) : 0, q = Math.hypot(dx + u * ex, dy + u * ey); if (q < bd) { bd = q; best = n; } } } } } return best; }
function rtMove(ev) {
  for (const id of ['cur', 'curDot']) { const e = $(id); if (e) e.setAttribute('visibility', 'hidden'); }
  const g = $('rtLive'); if (!g) return; g.replaceChildren(); const aim = rtAim(ev);
  if (aim) { rt.hot = rtNear(aim.x, aim.y); rtMark(); }
  if (!aim) { $('readout').textContent = t('rtHint'); return; }
  if (rt.hot >= 0) { $('readout').textContent = `${rt.hot + 1} · ${rtText(rt.shown[rt.hot].R, rt.shown[rt.hot].r.a)} · ${t('rtRight')}`; return; }
  const R = rtRun(aim, rt.TW || []); if (!R) return; rtShape(g, R, aim, 'var(--hot)', 2, true); $('readout').textContent = rtText(R, aim.a);
}
$('chart').addEventListener('click', ev => { if (!rt.on || !scale || !profile) return; const aim = rtAim(ev); if (!aim || rtNear(aim.x, aim.y) >= 0) return; if (!S.rays) S.rays = []; if (S.rays.length >= 60) S.rays.shift(); S.rays.push({ az: S.az, a: aim.a, type: aim.type, h: aim.h, tw: aim.tw, band: aim.band }); saveProject(); render(); });
$('chart').addEventListener('contextmenu', ev => { if (!rt.on || !scale) return; ev.preventDefault(); const aim = rtAim(ev), n = aim ? rtNear(aim.x, aim.y) : -1; if (n >= 0) rtRemove(rt.shown[n].k); });
$('rtBtn').addEventListener('click', () => { rt.on = !rt.on; render(); });
$('rtZoomSel').addEventListener('change', () => { rt.view = +$('rtZoomSel').value; rtZoomOpts(); render(); });
// mouse wheel over the profile: zoom in and out, the antenna stays at the left
$('chart').addEventListener('wheel', ev => { if (!profile || !ev.deltaY) return; ev.preventDefault(); const DF = profile[profile.length - 1].d, cur = rt.view > 0 ? rt.view : DF, raw = cur * (ev.deltaY < 0 ? 1 / 1.25 : 1.25), st = 10 ** Math.floor(Math.log10(raw)) / 20, v = Math.max(50, Math.round(raw / st) * st); rt.view = v >= DF ? 0 : v; rtZoomOpts(); render(); hover(ev); }, { passive: false });
$('rtOne').addEventListener('change', () => { rt.one = $('rtOne').checked; render(); });
$('rtAnt').addEventListener('change', () => { rt.i = +$('rtAnt').value; rt.h = null; render(); });
$('rtBand').addEventListener('change', () => { rt.band = $('rtBand').value; rt.sig = ''; render(); });
$('rtH').addEventListener('change', () => { const A = antList()[rt.i], v = +$('rtH').value; rt.h = isFinite(v) && v >= 1 ? Math.min(isVE(A.type) ? VE_MAX : H_MAX, v) : null; rt.sig = ''; render(); });
$('rtClear').addEventListener('click', () => { const ks = new Set(rtHere().map(x => x.k)); S.rays = S.rays.filter((_, k) => !ks.has(k)); saveProject(); render(); });
$('chart').addEventListener('pointermove', hover);
$('chart').addEventListener('pointerleave', unhover);
if (window.ResizeObserver) { let lastW = 0; new ResizeObserver(() => { const w = Math.round($('chart').parentElement.clientWidth); if (w !== lastW) { lastW = w; render(); } }).observe($('chart').parentElement); }

/* ---------- elevation pattern (engine.js) ---------- */
const EL = ['dip', 'dl', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8', 'vg', 've', 'sq'], PANG = (() => { const a = []; for (let v = 0.25; v <= 35.001; v += 0.25) a.push(v); return a; })();
// the engine is run on two extra bins each side; the curve shown is the power average over 5 bins (1.25 degrees),
// which is what the angle statistics can resolve and removes the needle-thin lobes of a perfectly coherent sum
// The whole pattern, 0.25 to 90 degrees: G90 is the grid it is calculated on (PGRID is its beginning, so nothing changes up to
// 35 degrees). The full wave is asked for the points up to JOIN.to (G_PE), the rays for the ones from JOIN.from on (G_HI); see engine.js.
const PANG90 = (() => { const a = []; for (let i = 1; i <= 360; i++) a.push(i / 4); return a; })(), G90 = [0.01, 0.01, ...PANG90, 90, 90];
const JOIN = typeof TA_ENGINE !== 'undefined' ? TA_ENGINE.JOIN : { from: 35.5, to: 40, tolWl: 1 / 16 }, HI0 = G90.findIndex(a => a >= JOIN.from), G_PE = G90.slice(0, G90.findIndex(a => a > JOIN.to)), G_HI = G90.slice(HI0);
const avg90 = (fld, gain) => PANG90.map((_, i) => { let q = 0; for (let j = i; j < i + 5; j++) q += fld[j] * fld[j]; return 10 * Math.log10(Math.max(q / 5, 1e-10)) + gain; });
// the five samples each point of a curve is the average of (one every 0.25 degrees): the lowest and the highest, in dB. The band of the Terrain chart
const span90 = (fld, gain) => { const lo = [], hi = []; PANG90.forEach((_, i) => { let a = Infinity, b = 0; for (let j = i; j < i + 5; j++) { const q = fld[j] * fld[j]; if (q < a) a = q; if (q > b) b = q; } lo.push(10 * Math.log10(Math.max(a, 1e-10)) + gain); hi.push(10 * Math.log10(Math.max(b, 1e-10)) + gain); }); return { lo, hi }; };
const SPREAD = { on: true }; try { if (localStorage.getItem('ta-spread') === '0') SPREAD.on = false; } catch (e) {}
// The two figures of merit of a curve of 360 points: the one the tool ranks by (1 to 90 degrees) and the one of HFTA (1 to 35).
// They are shown side by side only where they differ.
const FOM_TOP = 90, fomFull = (c90, pct) => GEO.figureOfMerit(a => c90[a * 4 - 1], pct, FOM_TOP), fomHfta = (c, pct) => GEO.figureOfMerit(a => c[a * 4 - 1], pct);
const fomDiff = (a, b) => (a == null || b == null ? (a == null) !== (b == null) : Math.abs(a - b) >= 0.05), above35 = pct => !!pct && pct.some((v, a) => a > 35 && v > 0);
// one curve over G90 from the part of each method: low[k] for the points of G_PE, high[k - HI0] for the points of G_HI
const join90 = (low, high) => G90.map((a, k) => (k < HI0 ? low[k] : k >= low.length ? high[k - HI0] : TA_ENGINE.joinField(a, low[k], high[k - HI0])));
const PGRID = [0.01, 0.01, ...PANG, 35.25, 35.5], avg5 = (fld, gain) => PANG.map((_, i) => { let q = 0; for (let j = i; j < i + 5; j++) q += fld[j] * fld[j]; return 10 * Math.log10(Math.max(q / 5, 1e-10)) + gain; });
let pat = null, patTimer = 0, patScale = null;
const elFreq = () => BANDS[S.ant.band], elLam = () => 299.792458 / elFreq();
// automatic tolerance: an eighth of a wavelength, but never finer than the elevation data deserves (10 m).
// Against the full-wave reference, finer profiles gave no better averages and made the result jump with small height changes.
// automatic simplification: a quarter wave, never under 10 m, and never under 20 m from 40 m down (checked against the full-wave solution)
const autoTol = lam => Math.max(lam > 35 ? 20 : 10, Math.round(lam / 4 * 10) / 10);
const elTol0 = () => autoTol(elLam());
const elTol = () => (S.ant.tol > 0 ? S.ant.tol : elTol0());
// height of the radiating centre above the ground under the antenna
// (an elevated-radial vertical has its base a few metres up: more than 10 m is a different antenna, so it is capped there)
const VE_MAX = 10, H_MAX = 300;   // tallest horizontal antenna the fields take (a 240 m mast on 160 m, a balloon); validated up to about 6 wavelengths of height
function elHeight(A = S.ant) { const lam = elLam(); return A.type === 'vg' ? 0.05 * lam : isVE(A.type) ? Math.min(VE_MAX, A.h) + 0.1 * lam : A.h + (TA_ENGINE.ANTENNAS[A.type].centre || 0) * lam; }   // the height typed is the centre of the antenna, or its base when it has a centre above it (verticals with elevated radials, the delta loop)
// the antennas being compared: the first one (also used by the Destinations tab) and up to five more, same band and same profile
const ACOL = ['var(--hot)', 'var(--accent)', 'var(--ok)', 'var(--warn)', '#a274e0', 'var(--ink)'], ADASH = ['', '', '', '', '', '7 4'];
const antList = () => [S.ant, ...S.more];
const INV_MAX = 100, invAnts = () => (S.inv && Array.isArray(S.inv.ants) ? S.inv.ants : []);   // the antennas of the Station (S.inv), up to INV_MAX
// One set of antennas for each band. S.ant, S.more and S.oop are the set of the band in view; the sets of the other bands wait in S.sets.
const setRow = a => ({ type: a.type, h: a.h, st: !!a.st, hide: !!a.hide, ph: a.ph || 0, tw: a.tw || '' });
const setsNow = () => ({ ...(S.sets || {}), [S.ant.band]: { ant: setRow(S.ant), more: S.more.map(setRow), oop: !!S.oop } });
// a band never opened before starts with what the inventory has on that band (fixed places only); with nothing there, the antennas in view stay
const setFromInv = b => { const L = invAnts().filter(a => a.band === b && a.tw !== 'best').slice(0, 6).map(a => ({ type: a.type, h: a.type === 'vg' ? 15 : a.h == null ? 20 : Math.max(1, a.h), st: false, hide: false, ph: 0, tw: twOf(a) ? a.tw : '' })); return L.length ? { ant: L[0], more: L.slice(1), oop: false } : null; };
function setBand(b) {
  b = String(b); if (!Object.prototype.hasOwnProperty.call(BANDS, b) || b === S.ant.band) return null;
  S.sets = setsNow(); const kept = S.sets[b], next = kept || setFromInv(b);
  S.ant.band = b; if (next) { Object.assign(S.ant, setRow(next.ant)); S.more = next.more.map(setRow); S.oop = !!next.oop; }
  S.sets = setsNow(); return kept ? 'kept' : next ? 'inv' : 'same';
}
// Is the set of a band what the Station has on that band? Compared as lists of type, height and place; an antenna of the Station with its place or height undecided never matches.
const invKey = (type, h, tw) => [type, type === 'vg' ? 0 : isVE(type) ? Math.max(1, Math.min(VE_MAX, h)) : h, tw || ''].join('/');
const setRows = b => (b === S.ant.band ? antList() : S.sets && S.sets[b] ? [S.sets[b].ant, ...S.sets[b].more] : null);
const setDiffers = b => { const R = setRows(b); if (!R || !invAnts().some(a => a.band === b)) return false; const vert = ty => TA_ENGINE.ANTENNAS[ty].pol === 'v';
  return R.map(A => invKey(A.type, A.h, twId(A))).sort().join('|') !== invAnts().filter(a => a.band === b).map(a => (a.tw === 'best' || (a.h == null && !vert(a.type)) ? '?' : invKey(a.type, a.h, twOf(a) ? a.tw : ''))).sort().join('|'); };
function bandPick(b) { const how = setBand(b); if (!how) return; patControls(); computePattern(); saveProject(); renderDest(); if (!$('tab3d').hidden) v3Show(); if (how === 'inv') say(t('bandNew')(b)); }
function bandButtons() {
  const keys = Object.keys(BANDS).sort((a, b) => b - a);
  for (const [id, nm] of [['elBands', 'elband'], ['v3Bands', 'v3band']]) $(id).replaceChildren(...keys.map(b => { const has = b === S.ant.band || !!(S.sets && S.sets[b]), dif = has && setDiffers(b), l = mk('label', has ? (dif ? 'has dif' : 'has') : ''), x = mk('input'); x.type = 'radio'; x.name = nm; x.value = b; x.checked = b === S.ant.band; if (has) l.title = t(dif ? 'bandDif' : 'bandHas'); x.addEventListener('change', () => { if (x.checked) bandPick(b); }); l.append(x, mk('span', null, b)); return l; }));
  const b = S.ant.band, n = invAnts().filter(a => a.band === b).length, tk = $('setTake');
  $('setState').textContent = !invAnts().length ? '' : !n ? t('setNone')(b) : setDiffers(b) ? t('setDif') : t('setSame');
  $('setBring').disabled = !invAnts().some(a => a.band === b && a.tw !== 'best'); tk.classList.remove('on'); tk.textContent = t('setTake');
}
// the set in view replaced by what the Station has on the band, and the other way round (the Station only changes when this button is pressed)
function setBring() {
  const b = S.ant.band, nx = setFromInv(b); if (!nx) return;
  Object.assign(S.ant, setRow(nx.ant)); S.more = nx.more.map(setRow); S.oop = false; patControls(); computePattern(); saveProject(); renderDest(); if (!$('tab3d').hidden) v3Show();
  say(t(invAnts().filter(a => a.band === b && a.tw !== 'best').length > 6 ? 'setMore' : 'setBrought'));
}
function setTake() {
  const tk = $('setTake'); if (!tk.classList.contains('on')) { tk.classList.add('on'); tk.textContent = t('setTakeSure'); setTimeout(() => { tk.classList.remove('on'); tk.textContent = t('setTake'); }, 4000); return; }
  const b = S.ant.band, I = inv(), keep = I.ants.filter(a => a.band !== b), rows = antList().map(A => ({ id: 'a' + Math.random().toString(36).slice(2, 8), band: b, type: A.type, tw: twId(A), h: A.type === 'vg' ? 0 : isVE(A.type) ? Math.min(VE_MAX, A.h) : A.h }));
  if (keep.length + rows.length > INV_MAX) { say(t('setFull')(INV_MAX)); bandButtons(); return; }
  I.ants = [...keep, ...rows]; if (!I.bands.includes(b)) I.bands = Object.keys(BANDS).sort((x, y) => y - x).filter(q => q === b || I.bands.includes(q));
  saveProject(); patControls(); renderStation(); say(t('setTaken')(b));
}
// towers come from the Planning tab; an antenna with no tower (or a tower that no longer exists) stands on the site point
// places: the towers of the Planning tab and every other antenna placed there (a 4 Square, a vertical...)
const towers = () => plan.ants.filter(a => a.id), twOf = A => (A.tw && towers().find(a => a.id === A.tw)) || null, twName = T => (T.type === 'tw' ? T.name || t('twDef')(plan.ants.filter(a => a.type === 'tw').indexOf(T) + 1) : TAG[T.type] + ' ' + T.band);
// "find the best": towers for a horizontal antenna, the other places for a vertical one (all of them when there are none of its kind)
const bestPlaces = ty => { const all = towers(), v = TA_ENGINE.ANTENNAS[ty].pol === 'v', mine = all.filter(a => (a.type === 'tw') !== v); return mine.length ? mine : all; };
const twId = A => { const T = twOf(A); return T ? T.id : ''; };
function isVE(ty) { return ty === 've' || ty === 'sq'; }   // base height up to VE_MAX: single vertical or 4 Square on elevated radials
const canStack = A => TA_ENGINE.ANTENNAS[A.type].pol === 'h';
// a stack joins the ticked antennas that stand on the same tower as the first ticked one
const stackIdx = () => { const L = antList(), c = L.map((A, i) => (A.st && canStack(A) ? i : -1)).filter(i => i >= 0); return c.length ? c.filter(i => twId(L[i]) === twId(L[c[0]])) : c; };
const twCache = new Map();
function towerProfile(T) {
  const k = [T.lat.toFixed(6), T.lon.toFixed(6), S.az, S.dist, S.back].join(), c = twCache.get(k); if (c) return c;
  if (twCache.size > 60) twCache.clear();
  const e = { data: null, err: false, k }; twCache.set(k, e);
  fetchProfile(S.az, T.lat, T.lon).then(d => { e.data = d; computePattern(); }).catch(() => { e.err = true; computePattern(); setTimeout(() => twCache.delete(k), 5000); });
  return e;
}
const antLabel = A => t('el_' + A.type) + ' · ' + (A.type === 'vg' ? t('hGnd') : isVE(A.type) ? t('hBaseOf')(fmt(Math.min(VE_MAX, A.h), 1)) : A.type === 'dl' ? t('hBaseOf')(fmt(A.h, 1)) : fmt(A.h, 1) + ' m');
// terrain for the engine: behind and ahead of the antenna, sea flattened to zero, simplified separately on each stretch of land
// profile for the full-wave method: the forward points as they are, down to the shore if there is one (flat beyond the last point)
// Earth curvature: seen from the antenna the ground falls away by d^2 / 2R (R = 4/3 of the real radius, for refraction).
// Applied to the profile handed to both methods; the elevation angle stays measured from the horizontal at the antenna.
const EARTH_R = 6371000 * 4 / 3, drop = d => (S.flat ? 0 : d * d / (2 * EARTH_R)), curvKey = () => (S.flat ? 'f' : 'c') + 'g' + gndNow().eps + '/' + gndNow().sigma;
// Ground of the site: one kind of soil for all the land of the profile (the sea is found from the profile). The engine reads
// TA_ENGINE.GROUND.land, so the choice is written there; the workers get it with each job (peProfile).
const GNDS = { city: [5, 0.001], sand: [10, 0.002], rock: [13, 0.002], avg: [13, 0.005], marsh: [12, 0.0075], farm: [15, 0.01], rich: [20, 0.03] };
function gndNow() { const g = S.gnd; if (g && g.k === 'custom') return g; const k = g && GNDS[g.k] ? g.k : 'avg'; return { k, eps: GNDS[k][0], sigma: GNDS[k][1] }; }
function applyGround() { const g = gndNow(); TA_ENGINE.GROUND.land.eps = g.eps; TA_ENGINE.GROUND.land.sigma = g.sigma; }
const gndText = () => { const g = gndNow(); return `${t('gnd_' + g.k)} (ε ${fmt(g.eps, g.eps % 1 ? 1 : 0)}, σ ${fmt(g.sigma * 1000, g.sigma * 1000 % 1 ? 1 : 0)} mS/m)`; };
function gndControls() { const g = gndNow(), sel = $('elGnd'); if (sel.options.length !== Object.keys(GNDS).length + 1 || sel.dataset.l !== lang) { sel.dataset.l = lang; sel.replaceChildren(...[...Object.keys(GNDS), 'custom'].map(k => new Option(t('gnd_' + k) + (GNDS[k] ? ` · ε ${GNDS[k][0]}, σ ${fmt(GNDS[k][1] * 1000, GNDS[k][1] * 1000 % 1 ? 1 : 0)} mS/m` : ''), k))); }
  sel.value = g.k; $('gndCustom').hidden = g.k !== 'custom'; $('elEps').value = g.eps; $('elSig').value = Math.round(g.sigma * 1e5) / 100; }
function peProfile(P = profile) {
  // sea: every run of two or more points at sea level (the rule of GEO.firstSea, all along the profile). A profile that ends in
  // the sea is cut at that last shore (flat sea beyond); sea with land after it (a bay, an island, the far shore) keeps its stretch.
  const n = P.length, wet = new Array(n).fill(false); for (let i = 0; i < n - 1; i++) if (P[i].h <= 1.5 && P[i + 1].h <= 1.5) wet[i] = wet[i + 1] = true;
  let end = n; if (wet[n - 1]) { end = n - 1; while (end > 0 && wet[end - 1]) end--; end++; }
  const sea = []; for (let i = 0; i < end; i++) if (wet[i]) { let k = i; while (k + 1 < end && wet[k + 1]) k++; sea.push([P[i].d, k === end - 1 && end < n || k === n - 1 ? Infinity : P[k].d]); i = k; }
  const land = P.slice(0, end), last = sea.length ? sea[sea.length - 1] : null;
  return { ground: { eps: TA_ENGINE.GROUND.land.eps, sigma: TA_ENGINE.GROUND.land.sigma }, xs: land.map(q => q.d), zs: land.map((q, i) => (wet[i] ? 0 : q.h) - drop(q.d)), sea, farFrom: sea.length === 1 && last[1] === Infinity ? last[0] : null };
}
const usePE = A => S.ant.method !== 'ray' && !!TA_ENGINE.pePattern;
const PEC = { eps: 1, sigma: 1e7 };
// tol: metres, or { h, lam } for the ground of the rays above JOIN.from: fine near the antenna (which stands h above the foot) and
// coarser with the distance beyond, without the small steep far stretches that cannot act as mirrors (TA_ENGINE.highKeep)
function engineProfile(P = profile, PB = profileBack, tol = elTol()) {
  const xs = [], zs = [], sea = [];
  const side = (pts, sign) => {            // pts ordered away from the antenna, antenna point first
    const ks = GEO.firstSea(pts.map(q => q.h)), land = ks < 0 ? pts : pts.slice(0, ks + 1), X = land.map(q => Math.abs(q.d)), Z = land.map((q, i) => (ks >= 0 && i === ks ? 0 : q.h) - drop(q.d));
    const out = (typeof tol === 'object' ? TA_ENGINE.highKeep(X, Z, tol.h, tol.lam) : TA_ENGINE.simplify(X, Z, tol)).map(i => ({ x: sign * X[i], z: Z[i], sea: ks >= 0 && i === ks }));
    if (ks >= 0 && ks < pts.length - 1) out.push({ x: sign * Math.abs(pts[pts.length - 1].d), z: -drop(pts[pts.length - 1].d), sea: true });
    return out;
  };
  const fwd = side(P, 1), back = PB.length ? side([P[0], ...PB], -1).slice(1).reverse() : [];
  for (const q of back.concat(fwd)) { xs.push(q.x); zs.push(q.z); sea.push(q.sea); }
  // flat continuation at both ends, with the ground of the last point
  if (back.length) { xs.unshift(xs[0] - 50000); zs.unshift(zs[0]); sea.unshift(sea[0]); }
  xs.push(xs[xs.length - 1] + 200000); zs.push(zs[zs.length - 1]); sea.push(sea[sea.length - 1]);
  const grounds = []; for (let i = 0; i < xs.length - 1; i++) grounds.push(sea[i] && sea[i + 1] ? TA_ENGINE.GROUND.sea : TA_ENGINE.GROUND.land);
  return { xs, zs, grounds };
}
// results already computed, by terrain profile, antenna, height and frequency: nothing is calculated twice
let profSeq = 0, patRun = 0;
const patMemo = new Map(), patFly = new Map(), PATW = { pool: null, tried: false, q: [], seq: 0, wait: new Map() };
function patPool() {
  if (PATW.tried) return PATW.pool; PATW.tried = true;
  try { if (location.protocol === 'file:' || !window.Worker) throw 0;
    const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
    const dead = () => { const P = PATW.pool; PATW.pool = null; if (P) for (const w of P) { try { w.terminate(); } catch (e) {} } for (const j of [...PATW.wait.values(), ...PATW.q]) j.no(new Error('worker')); PATW.wait.clear(); PATW.q = []; };
    PATW.pool = Array.from({ length: n }, () => { const w = new Worker('pe-worker.js?v=' + ENGINE_V); w.busy = false;
      w.onmessage = e => { const m = e.data, j = PATW.wait.get(m.id); PATW.wait.delete(m.id); w.busy = false; if (m.error) { if (j) j.no(new Error(m.error)); } else if (j) j.ok(m); patFeed(); };
      w.onerror = dead; return w; });
  } catch (e) { PATW.pool = null; }
  return PATW.pool;
}
function patFeed() { if (!PATW.pool) return; for (const w of PATW.pool) { if (w.busy) continue; const j = PATW.q.shift(); if (!j) return; w.busy = true; PATW.wait.set(j.id, j); w.postMessage({ id: j.id, o: j.o, type: j.type }); } }
// the full-wave calculation away from the page (so the page stays alive); rejects when there are no workers
const peAsync = (o, type) => new Promise((ok, no) => { if (!patPool()) { no(new Error('no workers')); return; } PATW.q.push({ id: ++PATW.seq, o, type, ok, no }); patFeed(); })
  .then(m => { const n = m.re.length, field = new Array(n), phasor = new Array(n); for (let i = 0; i < n; i++) { phasor[i] = [m.re[i], m.im[i]]; field[i] = Math.hypot(m.re[i], m.im[i]); } return { field, phasor }; });
function computePattern() {
  clearTimeout(patTimer); const run = ++patRun;
  if (!profile || typeof TA_ENGINE === 'undefined') { pat = null; renderPattern(); return; }
  $('patStatus').textContent = t(antList().some(usePE) ? 'peCalc' : 'patCalc');
  patTimer = setTimeout(async () => {
    try {
      const g0 = engineProfile(), f = elFreq(), lamHi = 299.792458 / f, gs = new Map([['', g0]]), ghP = new Map([['', { P: profile, PB: profileBack }]]), ghs = new Map(), raws = new Map([['', peProfile()]]), pks = new Map([['', 's' + profSeq + curvKey()]]);
      // one terrain profile per tower in use; wait for the ones still on their way
      for (const A of antList()) { const T = twOf(A); if (!T || gs.has(T.id)) continue; const e = towerProfile(T);
        if (e.err) { $('patStatus').textContent = t('twErr'); return; } if (!e.data) { $('patStatus').textContent = t('twWait'); return; }
        gs.set(T.id, engineProfile(e.data.P, e.data.PB)); ghP.set(T.id, e.data); raws.set(T.id, peProfile(e.data.P)); pks.set(T.id, e.k + curvKey()); }
      if (patMemo.size > 300) patMemo.clear();
      const keyOf = (A, m) => [m, pks.get(twId(A)), A.type, elHeight(A), f, m === 'ray' || m === 'ray90' || m === 'ray90hi' ? elTol() : ''].join('|');
      const peArgs = A => ({ ...raws.get(twId(A)), h: elHeight(A), fMHz: f, angles: G_PE, pol: TA_ENGINE.ANTENNAS[A.type].pol });
      // full-wave runs still missing: sent to the workers, all at once; the page keeps answering meanwhile
      { const need = new Map(); for (const A of antList()) if (usePE(A) && !patMemo.has(keyOf(A, 'pe'))) need.set(keyOf(A, 'pe'), A);
        if (need.size && patPool()) {
          // runs queued by an earlier request and not started yet are dropped; the ones already running are reused
          for (const j of PATW.q.splice(0)) j.no(new Error('stale'));
          const fly = ([k, A]) => { let pr = patFly.get(k); if (!pr) { pr = peAsync(peArgs(A), A.type).then(r => { patMemo.set(k, r); }).finally(() => patFly.delete(k)); patFly.set(k, pr); } return pr; };
          try { await Promise.all([...need].map(fly)); } catch (e) { /* no workers after all: calculated here below */ }
          if (run !== patRun) return;
        } }
      const memo = (k, fn) => { let r = patMemo.get(k); if (!r) { r = fn(); patMemo.set(k, { field: r.field, phasor: r.phasor }); } return r; };
      const one = A => { const a = TA_ENGINE.ANTENNAS[A.type], h = elHeight(A), g = gs.get(twId(A)), pe = usePE(A), flatP = { xs: [-50000, 0, 200000], zs: [0, 0, 0], h, fMHz: f, pol: a.pol, pattern: a.pattern, angles: PGRID };
        const rays = () => memo(keyOf(A, 'ray'), () => TA_ENGINE.elevationPattern({ xs: g.xs, zs: g.zs, grounds: g.grounds, h, fMHz: f, pol: a.pol, pattern: a.pattern, angles: PGRID }));
        // full wave: the raw profile, perfect ground (and the flat reference over perfect ground too, to compare like with like)
        const r = pe ? memo(keyOf(A, 'pe'), () => TA_ENGINE.pePattern({ ...peArgs(A), pattern: a.pattern })) : rays(), fl = TA_ENGINE.elevationPattern(flatP);
        // up to 90 degrees. Full wave: its points up to JOIN.to, and above JOIN.from rays over the profile simplified to a sixteenth of
        // a wavelength, whatever the tolerance chosen for the ray method. Ray method: rays all the way, with its own tolerance.
        // The rays above JOIN.from take a.high: the pattern with its floor towards the zenith, where the antenna has one. Up to 35 degrees
        // a.high is a.pattern, and the part below JOIN.from always comes from a.pattern: nothing changes there.
        // the ground of the rays above JOIN.from depends on the height of the antenna (what counts as near): one for each place and height
        const ghK = twId(A) + '|' + h; if (!ghs.has(ghK)) { const e = ghP.get(twId(A)); ghs.set(ghK, engineProfile(e.P, e.PB, { h, lam: lamHi })); }
        const gh = ghs.get(ghK), ray90 = (k, G, an, pat) => memo(keyOf(A, k), () => TA_ENGINE.elevationPattern({ xs: G.xs, zs: G.zs, grounds: G.grounds, h, fMHz: f, pol: a.pol, pattern: pat || a.pattern, angles: an }));
        const top = q => { const u = a.high === a.pattern ? q : ray90('ray90hi', g, G_HI, a.high); return u === q ? { field: q.field.slice(HI0), phasor: q.phasor.slice(HI0) } : u; };
        const lo = pe ? r : ray90('ray90', g, G90), hi = pe ? ray90('hi', gh, G_HI, a.high) : top(lo), fl90 = TA_ENGINE.elevationPattern({ ...flatP, pattern: a.high, angles: G90 });
        return { ant: { ...A, tw: twId(A) }, pe, real: avg5(r.field, a.gain), flat: avg5(fl.field, a.gain), alt: pe && S.ant.method === 'both' ? avg5(rays().field, a.gain) : null, pr: r.phasor, pf: fl.phasor, amp: 10 ** (a.gain / 20),
          real90: avg90(join90(lo.field, hi.field), a.gain), span: span90(join90(lo.field, hi.field), a.gain), flat90: avg90(fl90.field, a.gain), alt90: pe && S.ant.method === 'both' ? (q => avg90(join90(q.field, top(q).field), a.gain))(ray90('ray90', g, G90)) : null, lo: lo.phasor, hi: hi.phasor, pf90: fl90.phasor }; };
      const all = antList().map(one), idx = stackIdx();
      // stack: phasors added with equal power in every antenna, then the same 1.25 degree average as the single curves
      const sum = (key, ph) => { const n = idx.length, rot = idx.map(q => { const a = ph ? -(all[q].ant.ph || 0) * Math.PI / 180 : 0; return [Math.cos(a), Math.sin(a)]; });
        return avg5(PGRID.map((_, i) => { let re = 0, im = 0; idx.forEach((q, j) => { const v = all[q][key][i], A = all[q].amp; re += A * (v[0] * rot[j][0] - v[1] * rot[j][1]); im += A * (v[0] * rot[j][1] + v[1] * rot[j][0]); }); return Math.hypot(re, im) / Math.sqrt(n); }), 0); };
      // the stack uses the phase of each row; with any phase other than 0, the same stack all in phase can be shown beside it
      const anyPh = idx.some(q => all[q].ant.ph > 0);
      // the same up to 90 degrees: the phasors are added within each method (full wave with full wave, rays with rays) and the two sums joined
      const tot = (key, ph, n) => { const m = idx.length, rot = idx.map(q => { const a = ph ? -(all[q].ant.ph || 0) * Math.PI / 180 : 0; return [Math.cos(a), Math.sin(a)]; }), out = new Array(n);
        for (let i = 0; i < n; i++) { let re = 0, im = 0; idx.forEach((q, j) => { const v = all[q][key][i], A = all[q].amp; re += A * (v[0] * rot[j][0] - v[1] * rot[j][1]); im += A * (v[0] * rot[j][1] + v[1] * rot[j][0]); }); out[i] = Math.hypot(re, im) / Math.sqrt(m); } return out; };
      const j90 = ph => join90(tot('lo', ph, all[idx[0]].lo.length), tot('hi', ph, G_HI.length)), sum90 = ph => avg90(j90(ph), 0), spanS = ph => span90(j90(ph), 0), flat90 = ph => avg90(tot('pf90', ph, G90.length), 0);
      const stack = idx.length > 1 ? { idx, anyPh, real: sum('pr', true), flat: sum('pf', true), real90: sum90(true), span: spanS(true), flat90: flat90(true), oop: S.oop && anyPh ? { real: sum('pr'), flat: sum('pf'), real90: sum90(false), span: spanS(false), flat90: flat90(false) } : null } : null;
      const g1 = gs.get(twId(S.ant)), mine = !twId(S.ant) && !all[0].pe;
      pat = { real: all[0].real, flat: all[0].flat, real90: all[0].real90, flat90: all[0].flat90, all, stack, xs: mine ? g0.xs : [], zs: mine ? g0.zs : [], n: all[0].pe ? null : g1.xs.length - 2 - (profileBack.length ? 1 : 0) };
    } catch (e) { if (run !== patRun) return; pat = null; $('patStatus').textContent = String(e.message || e); }
    render(); renderPattern();
  }, 30);
}
// The destination whose statistics are in view in the Terrain tab and the azimuth towards it: the one of the Destinations tab when the
// file is one of its destinations (it may have been typed there), else the reference point of the code in the name of the file.
function aoaDest() {
  if (!S.aoa) return null; const d = S.dests.find(x => x.name === S.aoa.name), stem = String(S.aoa.name || '').replace(/\.prn$/i, ''), cut = stem.lastIndexOf('-'), code = d ? d.code : GEO.destCode(cut > 0 ? stem.slice(cut + 1) : stem), q = !d && destPoint(code);
  return { code, az: d ? d.az : q ? Math.round(GEO.bearing(S.lat, S.lon, q[0], q[1])) % 360 : null, label: destLabel({ title: S.aoa.title }) || S.aoa.title || S.aoa.name };
}
function aoaBar() {
  const bar = $('aoaBar'), D = aoaDest(); bar.hidden = !D; if (!D) return;
  const on = D.az != null && D.az === S.az, bits = [mk('span', null, t('aoaTo')), mk('b', null, D.label), mk('span', null, '· ' + (D.az == null ? t('aoaNoAz') : t('aoaAz')(D.az) + ' · ' + (on ? t('aoaOn') : t('aoaOff')(S.az))))];
  if (!S.aoa.bands[S.ant.band]) bits.push(mk('span', null, '· ' + t('aoaNoBandS')(S.ant.band)));
  if (D.az != null && !on) { const b = mk('button', 'btn x', t('aoaPoint')); b.type = 'button'; b.id = 'aoaPoint'; b.addEventListener('click', () => azSet(D.az)); bits.push(b); }
  bar.classList.toggle('off', D.az != null && !on); bar.replaceChildren(...bits);
}
// the long explanations, in a box
const hqLink = (href, text) => { const a = mk('a', null, text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
const HELP = { gnd: () => [t('gSoil'), [t('pGndNote'), $('gndPB').textContent]], curv: () => [t('pCurv'), [t('pCurvHelp')]], stack: () => [t('hqStack'), [t('stNeed'), t('twNote'), t('elAddHint')]], cmp: () => [t('foldCmp'), [!$('cmpLow').hidden && $('cmpLow').textContent, !$('cmpNote').hidden && $('cmpNote').textContent]], prn: () => [t('hqPrn'), [t('prnIntro'), t('prnSrc'), hqLink('https://www.arrl.org/files/file/Antenna%20Book%20Supplemental%20Files/24th%20Edition/HFTA_HF%20Terrain%20Assessment%20for%20Windows.zip', t('prnN6')), hqLink('https://github.com/LU5DX/lu5dx-prn-generator/releases/tag/data-2026-12-12', t('prnGen')), t('prnUnzip')]] };
function helpOpen(key) { const h = HELP[key] && HELP[key](); if (!h) return; $('helpT').textContent = h[0]; $('helpB').replaceChildren(...h[1].filter(Boolean).map(x => { const p = mk('p', null); if (typeof x === 'string') p.textContent = x; else p.append(x); return p; })); const d = $('helpDlg'); d.dataset.key = key; if (!d.open) d.showModal(); }
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-help]'); if (b) { e.preventDefault(); helpOpen(b.dataset.help); } });
$('helpX').addEventListener('click', () => $('helpDlg').close()); $('helpDlg').addEventListener('click', e => { if (e.target === $('helpDlg')) $('helpDlg').close(); });
// The parts of the elevation pattern card that fold: where the antennas are set, and the table that compares them. Folded, the
// antennas are one line that says what there is. The page remembers how each one was left.
const FOLD = (() => { try { return JSON.parse(localStorage.getItem('ta-fold')) || {}; } catch (e) { return {}; } })();
function foldShow() {
  for (const [k, btn, body] of [['ant', 'antFoldBtn', 'antBody'], ['cmp', 'cmpFoldBtn', 'cmpBody']]) { const shut = !!FOLD[k]; $(btn).setAttribute('aria-expanded', String(!shut)); $(btn).title = t(shut ? 'foldOpen' : 'foldShut'); $(body).hidden = shut; }
  $('antSum').hidden = !FOLD.ant;
  $('antSum').replaceChildren(...(FOLD.ant ? antList().map((A, i) => { const x = mk('span', A.hide ? 'off' : null), sw = mk('i', 'sw'); sw.style.background = ACOL[i]; x.append(sw, (i + 1) + ' · ' + t('el_' + A.type) + (A.type === 'vg' ? '' : ' · ' + fmt(A.h, 1) + ' m') + (A.st && canStack(A) ? ' · ' + t('pStack').toLowerCase() : '')); return x; }) : []));
}
for (const [k, btn] of [['ant', 'antFoldBtn'], ['cmp', 'cmpFoldBtn']]) $(btn).addEventListener('click', () => { FOLD[k] = !FOLD[k]; try { localStorage.setItem('ta-fold', JSON.stringify(FOLD)); } catch (e) {} foldShow(); });
function patControls() {
  $('elType').replaceChildren(...EL.map(k => new Option(t('el_' + k), k))); $('elType').value = S.ant.type;
  $('elBand').replaceChildren(...Object.keys(BANDS).sort((a, b) => b - a).map(b => new Option(b + ' m', b))); $('elBand').value = S.ant.band; bandButtons();
  $('elTol').replaceChildren(new Option(t('tolAuto')(fmt(elTol0(), 1)), 0), ...[1, 2, 3, 5, 10, 20].map(v => new Option(v + ' m', v))); $('elTol').value = S.ant.tol;
  $('elH').max = isVE(S.ant.type) ? VE_MAX : H_MAX; $('elH').value = isVE(S.ant.type) ? Math.min(VE_MAX, S.ant.h) : S.ant.h; $('elH').disabled = S.ant.type === 'vg';
  $('elHLab').textContent = t(S.ant.type === 'vg' ? 'pHNone' : isVE(S.ant.type) || S.ant.type === 'dl' ? 'pHBase' : 'pH');
  $('patNote').textContent = (antList().some(usePE) ? t('patNotePE') + ' ' : '') + (antList().some(A => /^y\d/.test(A.type)) ? t('patNoteY') + ' ' : '') + (antList().some(A => A.type === 'sq') ? t('patNoteSq') + ' ' : '') + (antList().some(A => TA_ENGINE.ANTENNAS[A.type].pol === 'v') ? t('patNoteV') : antList().every(usePE) ? '' : t('patNoteH'));
  const twOpts = () => [new Option(t('twSite'), ''), ...towers().map(T => new Option(twName(T), T.id))];
  $('elTw').replaceChildren(...twOpts()); $('elTw').value = twId(S.ant);
  $('elMeth').replaceChildren(...['pe', 'ray', 'both'].map(m => new Option(t('m_' + m), m))); $('elMeth').value = S.ant.method || 'pe'; $('elTol').disabled = antList().every(usePE);   // the simplification only matters to the antennas that use rays
  $('elDel1').style.visibility = S.more.length ? 'visible' : 'hidden';
  $('elSt').checked = !!S.ant.st && canStack(S.ant); $('elSt').disabled = !canStack(S.ant); $('elShow').checked = !S.ant.hide; $('elPh').value = S.ant.ph || 0; $('elPh').disabled = !(S.ant.st && canStack(S.ant)); $('elOop').checked = !!S.oop; gndControls(); $('elCurv').checked = !S.flat; $('elOop').disabled = !stackIdx().some(i => antList()[i].ph > 0);
  // the stack in wavelengths: spacing between neighbours and height of its middle (half way between the lowest and the highest)
  { const ix = stackIdx(), L = antList(), lam = elLam(), hs = ix.map(i => elHeight(L[i])).sort((a, b) => a - b), gaps = hs.slice(1).map((h, k) => h - hs[k]), mid = hs.length ? (hs[0] + hs[hs.length - 1]) / 2 : 0;
    $('stInfo').textContent = (ix.length > 1 ? t('stHave')(ix.map(i => i + 1).join(' + ')) + ' ' + t('stGeo')(gaps.map(g => `${fmt(g / lam, 2)} λ (${fmt(g, 1)} m)`).join(' · '), fmt(mid, 1), fmt(mid / lam, 2), S.ant.band) : ''); }
  // pseudo-Brewster angle of the ground in use, on this band: where the reflection of a vertically polarised wave is weakest and turns over
  { const f = elFreq(), pb = g => { let best = 0, m = Infinity; for (let a = 0.1; a < 89; a += 0.1) { const r = TA_ENGINE.fresnel('v', a * Math.PI / 180, g.eps, g.sigma, f), v = Math.hypot(r[0], r[1]); if (v < m) { m = v; best = a; } } return best; };
    $('gndPB').textContent = t('gndPB')(S.ant.band, fmt(pb(TA_ENGINE.GROUND.land), 1), fmt(pb(TA_ENGINE.GROUND.sea), 1)); }
  { const ix = stackIdx(), L = antList(), half = 0.67 * elLam(), close = [];
    for (let i = 0; i < ix.length; i++) for (let j = i + 1; j < ix.length; j++) if (Math.abs(L[ix[i]].h - L[ix[j]].h) < half - 1e-9) close.push(`${ix[i] + 1} y ${ix[j] + 1}`.replace(' y ', lang === 'es' ? ' y ' : ' and '));
    $('stWarn').hidden = !close.length; $('stWarn').textContent = close.length ? t('stClose')(close.join(', '), fmt(half, 1)) : ''; }
  drawMini();
  $('elMore').replaceChildren(...S.more.map((A, k) => {
    const row = mk('div', 'ctl arow'), l1 = mk('label', 'c1'), s1 = mk('span'), sw = mk('i', 'sw'), sel = mk('select'), l2 = mk('label', 'c2'), inp = mk('input'), del = mk('button', 'btn', t('elDel'));
    const num = mk('span', 'anum'); sw.style.background = ACOL[k + 1]; num.append(sw, String(k + 2)); s1.append(t('pAnt') + ' ' + (k + 2)); sel.append(...EL.map(x => new Option(t('el_' + x), x))); sel.value = A.type; l1.append(s1, sel);
    inp.type = 'number'; inp.min = 1; inp.max = isVE(A.type) ? VE_MAX : H_MAX; inp.step = 0.5; inp.value = isVE(A.type) ? Math.min(VE_MAX, A.h) : A.h; inp.disabled = A.type === 'vg';
    { const lab = t(A.type === 'vg' ? 'pHNone' : isVE(A.type) ? 'pHBase' : 'pH'); l2.append(mk('span', lab !== $('elHLab').textContent ? 'own' : null, lab), inp); inp.setAttribute('aria-label', lab + ' · ' + t('pAnt') + ' ' + (k + 2)); } del.type = 'button';
    const done = () => { patControls(); computePattern(); saveProject(); };
    sel.addEventListener('change', () => { A.type = sel.value; done(); });
    inp.addEventListener('change', () => { A.h = Math.min(isVE(A.type) ? VE_MAX : H_MAX, Math.max(1, +inp.value || 15)); done(); });
    del.addEventListener('click', () => { S.more.splice(k, 1); done(); });
    const l3 = mk('label', 'stk'), cb = mk('input'); cb.type = 'checkbox'; cb.checked = !!A.st && canStack(A); cb.disabled = !canStack(A); l3.append(mk('span', null, t('pStack')), cb);
    cb.addEventListener('change', () => { A.st = cb.checked; done(); });
    const l0 = mk('label', 'stk'), sh = mk('input'); sh.type = 'checkbox'; sh.checked = !A.hide; l0.append(mk('span', null, t('pShow')), sh); sh.addEventListener('change', () => { A.hide = !sh.checked; renderPattern(); saveProject(); foldShow(); });
    const l5 = mk('label', 'c5'), ph = mk('input'); ph.type = 'number'; ph.min = 0; ph.max = 180; ph.step = 5; ph.value = A.ph || 0; ph.disabled = !(A.st && canStack(A)); l5.append(mk('span', null, t('pPhase')), ph);
    ph.addEventListener('change', () => { A.ph = Math.round(Math.min(180, Math.max(0, +ph.value || 0))); done(); });
    const l6 = mk('label', 'c6'), ts = mk('select'); ts.append(...twOpts()); ts.value = twId(A); l6.append(mk('span', null, t('pTower')), ts); ts.addEventListener('change', () => { A.tw = ts.value; done(); });
    const c4 = mk('span', 'c4'); c4.append(del); row.append(num, l1, l6, l2, l0, l3, l5, c4); return row;
  }));
  foldShow();
  $('elAdd').hidden = S.more.length >= 5;
  $('aoaClr').hidden = !S.aoa;
  aoaBar();
  $('aoaInfo').textContent = S.aoa ? t('aoaHave')(S.aoa.name, S.aoa.title) + (S.aoa.bands[S.ant.band] ? '' : t('aoaNoBand')(S.ant.band)) : '';
  if (!S.aoa) { const a = document.createElement('a'); a.href = 'https://github.com/LU5DX/lu5dx-prn-generator'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'lu5dx-prn-generator'; $('aoaInfo').append(t('aoaNone')[0], a, t('aoaNone')[1]); }   // the files of the generator, with a link to it
}
const aoaPct = () => (S.aoa && S.aoa.bands[S.ant.band]) || null;
// How far up the charts go. On their own: to 35 degrees, or to 90 when the statistics loaded have some of their time above 35.
// A choice made by hand in the Terrain tab holds until the statistics or the band change.
const autoTop = pct => (above35(pct) ? 90 : 35), VIEW = { top: 0, key: '' }, viewKey = () => (S.aoa ? S.aoa.name || S.aoa.title || 'aoa' : '') + '|' + S.ant.band, viewTop = () => (VIEW.top && VIEW.key === viewKey() ? VIEW.top : autoTop(aoaPct()));
// exports: the forward profile in HFTA's .PRO format, and the whole calculation case for diagnosis
const fileSlug = () => { const pr = curProj(); return ((pr ? pr.name : 'perfil').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'perfil') + '-az' + S.az; };
$('expPro').addEventListener('click', () => {
  if (!profile) return;
  download(fileSlug() + '.PRO', 'meters\n' + profile.map(q => `${String(Math.round(q.d)).padStart(10)} ${q.h.toFixed(1).padStart(9)}`).join('\n') + '\n', 'text/plain');
});
$('expCase').addEventListener('click', () => {
  if (!profile || !pat) return;
  const g = engineProfile(), r1 = a => a.map(v => Math.round(v * 100) / 100);
  download(fileSlug() + '-caso.json', JSON.stringify({ app: 'lu5dx-terrain-analyzer', kind: 'case', version: t('foot').match(/v[\d.]+/)[0], site: { lat: S.lat, lon: S.lon, az: S.az, dist: S.dist, back: S.back },
    antenna: { ...S.ant }, more: S.more.map(a => ({ ...a })), freqMHz: elFreq(), centreHeight: elHeight(), tolerance: elTol(),
    profile: { forward: profile.map(q => [Math.round(q.d * 10) / 10, Math.round(q.h * 100) / 100]), back: profileBack.map(q => [Math.round(q.d * 10) / 10, Math.round(q.h * 100) / 100]) },
    // what the calculation of antenna 1 really used: for the full wave, the forward profile of its place with the sea on its stretches; for rays, the simplified profile
    engine: usePE(S.ant) ? (() => { const T = twOf(S.ant), e = T ? towerProfile(T) : null, q = peProfile(e && e.data ? e.data.P : profile); return { method: 'full wave', xs: q.xs, zs: q.zs.map(v => Math.round(v * 100) / 100), seaStretches: q.sea.map(x => [x[0], x[1] === Infinity ? 'to the end, and beyond' : x[1]]), groundLand: q.ground, groundSea: { ...TA_ENGINE.GROUND.sea }, earthCurvature: !S.flat, note: 'forward terrain only; zs already lowered for Earth curvature when it is on; flat beyond the last point' }; })()
      : { method: 'rays', xs: g.xs, zs: g.zs, ground: g.grounds.map(x => (x === TA_ENGINE.GROUND.sea ? 'sea' : 'land')), groundLand: { ...TA_ENGINE.GROUND.land } }, result: { angles: PANG90, real: r1(pat.real90), flat: r1(pat.flat90) } }, null, 1));
});
$('aoaLoad').addEventListener('click', () => $('aoaFile').click());
$('aoaFile').addEventListener('change', async () => {
  const fl = [...$('aoaFile').files], f = fl[0]; $('aoaFile').value = ''; if (!f) return;
  // several files at once: they are the destinations (they replace the list of the Destinations tab); here stays the one whose azimuth is nearest the path
  if (fl.length > 1) { const read = await loadPRNs(fl); if (!S.dests.length) { $('aoaInfo').textContent = read === false ? t('aoaBad') : ''; return; }
    for (const d of S.dests) { const q = !d.edited && destPoint(d.code); if (q) d.az = Math.round(GEO.bearing(S.lat, S.lon, q[0], q[1])) % 360; }
    const off = d => Math.abs(((d.az - S.az) % 360 + 540) % 360 - 180), d = S.dests.slice().sort((a, b) => off(a) - off(b))[0];
    S.aoa = { name: d.name, title: d.title, bands: d.bands }; if (d.az !== S.az) azSet(d.az); patControls(); renderPattern(); saveProject(); $('aoaInfo').textContent = t('aoaMany')(S.dests.length, d.code, fmt(d.az)); return; }
  const r = GEO.parsePRN(await f.text());
  if (!r) { $('aoaInfo').textContent = t('aoaBad'); return; }
  S.aoa = GEO.sanitizeAoa({ name: f.name, title: r.title, bands: r.bands }); { const D = aoaDest(); if (D && D.az != null && D.az !== S.az) { azSet(D.az); patControls(); saveProject(); return; } } patControls(); renderPattern(); saveProject();
});
$('aoaClr').addEventListener('click', () => { S.aoa = null; patControls(); renderPattern(); saveProject(); });
// a new antenna starts as a copy of the last one, 5 m higher: the usual question is "and what if it were higher?"
$('elMeth').addEventListener('change', () => { S.ant.method = $('elMeth').value; destRes = null; patControls(); computePattern(); saveProject(); renderDest(); });
$('elTw').addEventListener('change', () => { S.ant.tw = $('elTw').value; patControls(); computePattern(); saveProject(); });
$('elShow').addEventListener('change', () => { S.ant.hide = !$('elShow').checked; renderPattern(); saveProject(); });
$('elPh').addEventListener('change', () => { S.ant.ph = Math.round(Math.min(180, Math.max(0, +$('elPh').value || 0))); patControls(); computePattern(); saveProject(); });
$('setBring').addEventListener('click', setBring); $('setTake').addEventListener('click', setTake);
$('elOop').addEventListener('change', () => { S.oop = $('elOop').checked; patControls(); computePattern(); saveProject(); });
const gndChanged = () => { applyGround(); gndControls(); computePattern(); render(); saveProject(); renderDest(); };
$('elGnd').addEventListener('change', () => { const k = $('elGnd').value, g = gndNow(); S.gnd = k === 'custom' ? { k, eps: g.eps, sigma: g.sigma } : { k, eps: GNDS[k][0], sigma: GNDS[k][1] }; gndChanged(); });
for (const id of ['elEps', 'elSig']) $(id).addEventListener('change', () => { const e = +$('elEps').value, sg = +$('elSig').value / 1000; S.gnd = { k: 'custom', eps: isFinite(e) ? Math.min(100, Math.max(1, e)) : 13, sigma: isFinite(sg) && sg > 0 ? Math.min(10, Math.max(0.0001, sg)) : 0.005 }; gndChanged(); });
$('elCurv').addEventListener('change', () => { S.flat = !$('elCurv').checked; patControls(); computePattern(); render(); saveProject(); renderDest(); });
// removing the first antenna promotes the second one
$('elDel1').addEventListener('click', () => { const n = S.more.shift(); if (!n) return; S.ant = { ...S.ant, type: n.type, h: n.h, st: n.st, hide: n.hide, ph: n.ph, tw: n.tw || '' }; patControls(); computePattern(); saveProject(); renderDest(); });
$('elSt').addEventListener('change', () => { S.ant.st = $('elSt').checked; patControls(); computePattern(); saveProject(); });
$('elAdd').addEventListener('click', () => { if (S.more.length >= 5) return; const L = S.more[S.more.length - 1] || S.ant; S.more.push({ type: L.type, h: Math.min(isVE(L.type) ? VE_MAX : H_MAX, L.h + 5), st: false, hide: false, ph: 0, tw: L.tw || '' }); patControls(); computePattern(); saveProject(); });
// The warning for ground that falls steeply close to the foot (steepFoot): the profile of the site, and that of each tower with an
// antenna on it. Called from renderPattern, so it follows every new profile (site, azimuth, distance) as well as the antennas.
function renderSteep() {
  const L = antList(), f = elFreq(), hit = L.map(A => { const T = twOf(A), e = T ? towerProfile(T) : null, P = T ? e && e.data && e.data.P : profile; return !!P && steepFoot(P, elHeight(A), f); }), on = !!profile && hit.some(Boolean);
  $('patSteep').hidden = !on; $('patSteep').textContent = on ? t('steepW')(hit.every(Boolean) ? '' : t('steepAnt')(L.map((A, k) => (hit[k] ? `${k + 1} · ${antLabel(A)}` : null)).filter(Boolean).join(', '))) : '';
}
function renderPattern() {
  renderSteep();
  const svg = $('pchart'); svg.replaceChildren(); patScale = null; $('patRead').textContent = '';
  for (const id of ['vPk', 'vPkF', 'vLow', 'vVert', 'vFom']) $(id).textContent = '—'; $('vPkS').textContent = ''; $('vPkFS').textContent = ''; $('vFomS').textContent = ''; $('lgAoa').hidden = true; $('lgSpread').hidden = true;
  if (!pat) return;
  $('patStatus').textContent = '';
  { const L = antList(); pat.all.forEach((q, k) => { if (L[k]) q.ant.hide = !!L[k].hide; }); }
  const PW = Math.max(420, Math.round(svg.parentElement.clientWidth || 900)), PH = popH(svg, 300), m = { l: 62, r: 16, t: 14, b: 40 }; svg.setAttribute('viewBox', `0 0 ${PW} ${PH}`);
  // the peaks are looked for over the whole range, whatever the chart shows
  const pk = a => { let i = 0; a.forEach((v, j) => { if (v > a[i]) i = j; }); return i; }, ir = pk(pat.real90), ifl = pk(pat.flat90);
  $('vPk').textContent = fmt(pat.real90[ir], 1) + ' dBi'; $('vPkS').textContent = t('atDeg')(fmt(PANG90[ir], 1));
  $('vPkF').textContent = fmt(pat.flat90[ifl], 1) + ' dBi'; $('vPkFS').textContent = t('atDeg')(fmt(PANG90[ifl], 1));
  // the chart: up to TOP degrees. Each curve has its 140 points up to 35 degrees and its 360 up to 90; the first 140 are the same numbers.
  const TOP = viewTop(), ANG = TOP === 90 ? PANG90 : PANG, cv = (q, k = 'real') => (TOP === 90 ? q[k + '90'] : q[k]);
  { const out = PANG90[ir] > TOP, e = $('vPkS'); if (out) e.textContent += ' · ' + t('outView'); e.classList.toggle('outv', out); e.title = out ? t('outViewT') : ''; const f = $('vPkFS'), outF = PANG90[ifl] > TOP; if (outF) f.textContent += ' · ' + t('outView'); f.classList.toggle('outv', outF); f.title = outF ? t('outViewT') : ''; }
  if (!$('patTop').options.length || $('patTop').options[0].text !== t('top35')) $('patTop').replaceChildren(new Option(t('top35'), 35), new Option(t('top90'), 90)); $('patTop').value = TOP;
  // average over 2 to 12 degrees, in power, real relative to flat
  let pr = 0, pf = 0; PANG.forEach((a, i) => { if (a >= 2 && a <= 12) { pr += 10 ** (pat.real[i] / 10); pf += 10 ** (pat.flat[i] / 10); } });
  $('vLow').textContent = signed1(10 * Math.log10(pr / pf)) + ' dB'; $('vVert').textContent = pat.n == null ? '—' : fmt(pat.n);
  // statistics of the angles needed: figure of merit, and bars behind the curves
  const pct = aoaPct(), at = arr => a => arr[a * 4 - 1];
  if (pct) {
    const fr = fomFull(pat.real90, pct), ff = fomFull(pat.flat90, pct), frH = fomHfta(pat.real, pct);
    if (fr == null) $('vFomS').textContent = t('fomNo'); else { $('vFom').textContent = fmt(fr, 1) + ' dBi'; $('vFomS').textContent = t('fomFlat')(fmt(ff, 1), signed1(fr - ff)) + (fomDiff(fr, frH) ? ' · ' + t('fomHfta')(frH == null ? '—' : fmt(frH, 1) + ' dBi') : ''); }
  } else $('vFomS').textContent = t(S.aoa ? 'fomNo' : 'fomNeed');
  const multi = pat.all.length > 1, stk = pat.stack, inSt = k => !!stk && stk.idx.includes(k), top = Math.ceil((Math.max(pat.all.length < 2 ? Math.max(...cv(pat, 'flat')) : -99, stk ? Math.max(...cv(stk)) : -99, stk && stk.oop ? Math.max(...cv(stk.oop)) : -99, ...pat.all.map(q => Math.max(...cv(q)))) + 1) / 5) * 5, lo = top - 35;
  const X = a => m.l + (PW - m.l - m.r) * a / TOP, Y = v => m.t + (PH - m.t - m.b) * (top - Math.max(lo, v)) / (top - lo);
  for (let v = lo; v <= top; v += 5) { svg.append(el('line', { x1: m.l, x2: PW - m.r, y1: Y(v), y2: Y(v), stroke: v === 0 ? 'var(--line)' : 'var(--soft)' })); svg.append(el('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12 }, fmt(v))); }
  for (let a = 0; a <= TOP; a += TOP === 90 ? 10 : 5) { svg.append(el('line', { x1: X(a), x2: X(a), y1: PH - m.b, y2: PH - m.b + 5, stroke: 'var(--muted)' })); svg.append(el('text', { x: X(a), y: PH - m.b + 19, 'text-anchor': 'middle', 'font-size': 12 }, a)); }
  // where one method hands over to the other (full wave below, rays above): a faint band, explained in the line under the legend
  const anyPE = pat.all.some(q => q.pe), allPE = pat.all.every(q => q.pe);
  if (TOP === 90 && anyPE) svg.append(el('rect', { id: 'pjoin', x: X(JOIN.from), y: m.t, width: X(JOIN.to) - X(JOIN.from), height: PH - m.t - m.b, fill: 'var(--muted)', 'fill-opacity': .1 }));
  $('lgMeth').hidden = TOP !== 90; $('lgMeth').textContent = TOP === 90 ? t(allPE ? 'methPE' : anyPE ? 'methMix' : 'methRay') : '';
  if (pct) {
    const mx = Math.max(...pct.slice(1, TOP + 1)), cap = Math.max(5, Math.ceil(mx / 5) * 5), full = (PH - m.t - m.b) * 0.6, bw = X(1) - X(0);
    if (mx > 0) {
      for (let a = 1; a <= TOP; a++) if (pct[a] > 0) { const hh = full * pct[a] / cap; svg.append(el('rect', { x: X(a) - bw * 0.4, y: PH - m.b - hh, width: bw * 0.8, height: hh, fill: 'var(--accent)', 'fill-opacity': .32 })); }
      for (let v = cap; v > 0; v -= cap / 5 >= 2 ? cap / 5 : cap) svg.append(el('text', { x: PW - m.r - 4, y: PH - m.b - full * v / cap + 4, 'text-anchor': 'end', 'font-size': 11, style: 'fill:var(--accent)' }, fmt(v) + ' %'));
      $('lgAoa').hidden = false;
    }
  }
  const path = arr => arr.map((v, i) => (i ? 'L' : 'M') + X(ANG[i]).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  // the band of each curve: between the lowest and the highest of the five samples behind each point. All of them with one or two
  // antennas in view; with more, only that of the curve nearest to the pointer (drawn as the pointer moves)
  const bandOf = sp => 'M' + ANG.map((an, i) => X(an).toFixed(1) + ' ' + Y(sp.hi[i]).toFixed(1)).join('L') + 'L' + ANG.map((an, i) => X(an).toFixed(1) + ' ' + Y(sp.lo[i]).toFixed(1)).reverse().join('L') + 'Z';
  const curves = pat.all.map((q, k) => ({ q, col: ACOL[k] })).filter(c => !c.q.ant.hide).concat(stk ? [{ q: stk, col: 'var(--ink)' }] : [], stk && stk.oop ? [{ q: stk.oop, col: 'var(--ink)' }] : []).filter(c => c.q.span).map(c => ({ col: c.col, v: cv(c.q), d: bandOf(c.q.span) }));
  const few = pat.all.filter(q => !q.ant.hide).length <= 2; $('patSpread').checked = SPREAD.on; $('lgSpread').hidden = !SPREAD.on || !curves.length; $('lgSpread').textContent = SPREAD.on ? t('lgSpread') + (few ? '' : ' ' + t('lgSpreadN')) : '';
  if (SPREAD.on && few) for (const c of curves) svg.append(el('path', { class: 'pband', d: c.d, fill: c.col, 'fill-opacity': .32, stroke: 'none' }));
  if (SPREAD.on && !few) svg.append(el('path', { id: 'pbandH', class: 'pband', d: '', fill: 'none', 'fill-opacity': .36, stroke: 'none' }));
  if (pat.all.length < 2) svg.append(el('path', { d: path(cv(pat, 'flat')), fill: 'none', stroke: 'var(--muted)', 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }));
  pat.all.forEach((q, k) => q.ant.hide || svg.append(el('path', { d: path(cv(q)), fill: 'none', stroke: ACOL[k], 'stroke-width': inSt(k) ? 1.2 : 2.2, 'stroke-opacity': inSt(k) ? 0.82 : 1, 'stroke-linejoin': 'round', 'stroke-dasharray': ADASH[k] })));
  pat.all.forEach((q, k) => q.ant.hide || !q.alt || svg.append(el('path', { d: path(cv(q, 'alt')), fill: 'none', stroke: ACOL[k], 'stroke-width': 1.3, 'stroke-dasharray': '2 4', 'stroke-linejoin': 'round' })));
  $('lgAlt').hidden = !pat.all.some(q => q.alt);
  if (stk) svg.append(el('path', { d: path(cv(stk)), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 3.2, 'stroke-linejoin': 'round' }));
  if (stk && stk.oop) svg.append(el('path', { d: path(cv(stk.oop)), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2.6, 'stroke-linejoin': 'round', 'stroke-dasharray': '9 5' }));
  // several antennas: a table that compares them, and a legend with each one
  $('cmpWrap').hidden = !multi; $('patTiles').hidden = multi; $('lgAnts').hidden = !multi; $('lgOne').hidden = multi; $('lgAnts').replaceChildren(); $('cmpTable').replaceChildren();
  $$('[data-i="lgFlat"]')[0].parentElement.hidden = multi;
  if (multi) {
    const line = q => { const i = pk(q.real90); let a1 = 0, a2 = 0; PANG.forEach((a, j) => { if (a >= 2 && a <= 12) { a1 += 10 ** (q.real[j] / 10); a2 += 10 ** (q.flat[j] / 10); } });
      return { q, i, low: 10 * Math.log10(a1 / a2), fom: pct ? fomFull(q.real90, pct) : null, fomF: pct ? fomFull(q.flat90, pct) : null, fomH: pct ? fomHfta(q.real, pct) : null }; };
    const rows = pat.all.map(line), sl = stk ? stk.idx.map(i => i + 1).join(' + ') : '';
    if (stk) rows.push({ ...line(stk), stack: stk.anyPh ? t('stPh')(sl, stk.idx.map(i => (pat.all[i].ant.ph || 0) + '°').join(' / ')) : t('stName')(sl) });
    if (stk && stk.oop) rows.push({ ...line(stk.oop), stack: t('stPh')(sl, t('stIn')), dash: true });
    // share of the time (weights of the .PRN, 1 to 90 degrees) in which each option is the best one, or within 1 dB of the best
    if (pct) { let tot = 0; for (const r of rows) { r.best = 0; r.near = 0; }
      for (let a = 1; a <= FOM_TOP; a++) { const w = pct[a] || 0; if (!w) continue; tot += w; const top1 = Math.max(...rows.map(r => r.q.real90[a * 4 - 1]));
        let won = false; for (const r of rows) { const v = r.q.real90[a * 4 - 1]; if (v >= top1 - 1) r.near += w; if (!won && v >= top1 - 1e-9) { r.best += w; won = true; } } }
      for (const r of rows) { r.best = tot ? 100 * r.best / tot : null; r.near = tot ? 100 * r.near / tot : null; } }
    const haveFom = rows.some(r => r.fom != null), bestF = haveFom ? Math.max(...rows.map(r => (r.fom == null ? -99 : r.fom))) : 0, bestP = Math.max(...rows.map(r => r.q.real90[r.i]));
    const hfCol = haveFom && rows.some(r => fomDiff(r.fom, r.fomH)); $('cmpNote').hidden = !haveFom; $('cmpNote').textContent = t('cmpNote') + ' ' + t(hfCol ? 'fomTwo' : 'fomSame'); $('cmpLow').hidden = !pat.all.some(q => lowAnt(q.ant.type, S.ant.band, q.ant.h)); $('cmpLow').textContent = t('lowCmp'); $('cmpHq').hidden = $('cmpNote').hidden && $('cmpLow').hidden; $('cmpHq').classList.toggle('warn', !$('cmpLow').hidden); const anyTw = pat.all.some(q => q.ant.tw), twLab = id => { const T = towers().find(a => a.id === id); return T ? twName(T) : t('twSite'); };
    // short headers, each explained on hover; heights also in wavelengths, and for a stack the spacing to the antenna below
    const lamT = elLam(), sIdx = stk ? stk.idx.slice().sort((a, b) => elHeight(pat.all[a].ant) - elHeight(pat.all[b].ant)) : [], sepOf = i => { const k = sIdx.indexOf(i); return k > 0 ? (elHeight(pat.all[i].ant) - elHeight(pat.all[sIdx[k - 1]].ant)) / lamT : null; }, sMid = sIdx.length ? (elHeight(pat.all[sIdx[0]].ant) + elHeight(pat.all[sIdx[sIdx.length - 1]].ant)) / 2 / lamT : null;
    thead($('cmpTable'), [[t('cAnt')], ...(anyTw ? [[t('cTw')]] : []), [t('cH'), 'n hr'], [t('ctHL'), 'n', t('ttHL')], ...(stk ? [[t('ctSep'), 'n', t('ttSep')]] : []), [t('ctPk'), 'n', t('ttPk')], [t('ctLow'), 'n', t('ttLow')], ...(haveFom ? [[t('ctFom'), 'n', t('ttFom') + ' ' + t('fomTip')], ...(hfCol ? [[t('ctFomH'), 'n', t('ttFomH')]] : []), [t('ctVs'), 'n', t('ttVs')], [t('ctFomF'), 'n', t('ttFomF') + ' ' + t('fomTip')], [t('ctEff'), 'n', t('effTip')], [t('ctWin'), 'n', t('ttWin')], [t('ctNear'), 'n', t('ttNear')]] : [])]); const tb = $('cmpTable').createTBody();
    const hOf = A => (A.type === 'vg' ? '—' : fmt(isVE(A.type) ? Math.min(VE_MAX, A.h) : A.h, 1));
    rows.forEach((r, k) => { const tr = tb.insertRow(), A = r.q.ant, c0 = tdc(tr), sw = mk('i', 'sw'), col = r.stack ? 'var(--ink)' : ACOL[k], name = r.stack || (k + 1) + ' · ' + t('el_' + A.type);
      sw.style.background = col; c0.append(sw, name); if (r.stack) tr.className = 'first'; else if (A.hide) { tr.className = 'dim'; tr.title = t('stHide'); }
      if (anyTw) tdc(tr, twLab(r.stack ? pat.all[stk.idx[0]].ant.tw : A.tw));
      tdc(tr, r.stack ? stk.idx.map(i => hOf(pat.all[i].ant)).join(' / ') + ' m' : A.type === 'vg' ? '—' : hOf(A) + ' m', 'n');
      { const c = tdc(tr, r.stack ? (r.dash || sMid == null ? '—' : fmt(sMid, 2)) : fmt(elHeight(A) / lamT, 2), 'n'); if (r.stack) c.title = t('ttMid'); if (stk) { const sp = r.stack ? null : sepOf(k), c2 = tdc(tr, sp == null ? '—' : fmt(sp, 2), 'n'); if (sp != null && sp < 0.67 - 1e-9) { c2.style.color = 'var(--warn)'; c2.title = t('ttSepLow'); } } }
      { const out = PANG90[r.i] > TOP, c = tdc(tr, fmt(r.q.real90[r.i], 1) + ' dBi · ' + fmt(PANG90[r.i], 1) + '°' + (out ? ' ↗' : ''), 'n' + (!haveFom && r.q.real90[r.i] >= bestP - 1e-9 ? ' hl' : '') + (out ? ' outv' : '')); if (out) { c.title = t('outView') + '. ' + t('outViewT'); c.addEventListener('click', view90); } } tdc(tr, signed1(r.low) + ' dB', 'n');
      if (haveFom) { const best = r.fom != null && r.fom >= bestF - 1e-9; tdc(tr, r.fom == null ? '—' : fmt(r.fom, 1) + ' dBi', 'n' + (best ? ' hl' : '')); if (hfCol) tdc(tr, r.fomH == null ? '—' : fmt(r.fomH, 1) + ' dBi', 'n'); tdc(tr, r.fom == null ? '—' : best ? '—' : signed1(r.fom - bestF) + ' dB', 'n'); tdc(tr, r.fomF == null ? '—' : fmt(r.fomF, 1) + ' dBi', 'n'); tdc(tr, r.fom == null || r.fomF == null ? '—' : signed1(r.fom - r.fomF) + ' dB', 'n'); tdc(tr, r.best == null ? '—' : fmt(r.best, 0) + ' %', 'n'); tdc(tr, r.near == null ? '—' : fmt(r.near, 0) + ' %', 'n'); }
      const it = mk('span'), li = mk('i'); li.style.borderTopColor = col; if (r.stack) { li.style.borderTopWidth = '4px'; if (r.dash) li.style.borderTopStyle = 'dashed'; } else if (ADASH[k]) li.style.borderTopStyle = 'dashed'; it.append(li, r.stack ? name : (k + 1) + ' · ' + antLabel(A) + (A.tw ? ' · ' + twLab(A.tw) : '')); if (r.stack || !A.hide) $('lgAnts').append(it); });
  }
  svg.append(el('line', { x1: m.l, x2: PW - m.r, y1: PH - m.b, y2: PH - m.b, stroke: 'var(--muted)' }));
  svg.append(el('text', { x: (m.l + PW - m.r) / 2, y: PH - 6, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:var(--muted)' }, t('patX')));
  svg.append(el('text', { x: 14, y: (m.t + PH - m.b) / 2, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:var(--muted)', transform: `rotate(-90 14 ${(m.t + PH - m.b) / 2})` }, t('patY')));
  svg.append(el('line', { id: 'pcur', x1: 0, x2: 0, y1: m.t, y2: PH - m.b, stroke: 'var(--ink)', visibility: 'hidden' }));
  patScale = { X, Y, PW, PH, m, TOP, curves: SPREAD.on && !few ? curves : null };
}
const signed1 = x => (x > 0.05 ? '+' : x < -0.05 ? '−' : '') + fmt(Math.abs(x), 1);
$('pchart').addEventListener('pointermove', ev => {
  if (!patScale || !pat) return;
  const r = $('pchart').getBoundingClientRect(), x = (ev.clientX - r.left) * patScale.PW / r.width, TOP = patScale.TOP, a = Math.min(TOP, Math.max(0.25, (x - patScale.m.l) / (patScale.PW - patScale.m.l - patScale.m.r) * TOP)), i = Math.round(a / 0.25) - 1;
  const c = $('pcur'); c.setAttribute('x1', patScale.X(PANG90[i])); c.setAttribute('x2', patScale.X(PANG90[i])); c.setAttribute('visibility', 'visible');
  if (patScale.curves && patScale.curves.length) { const y = (ev.clientY - r.top) * patScale.PH / r.height, b = $('pbandH'); let near = patScale.curves[0]; for (const q of patScale.curves) if (Math.abs(patScale.Y(q.v[i]) - y) < Math.abs(patScale.Y(near.v[i]) - y)) near = q; if (b && b.getAttribute('d') !== near.d) { b.setAttribute('d', near.d); b.setAttribute('fill', near.col); } }
  const pc = aoaPct(), near = Math.round(PANG90[i]);
  $('patRead').textContent = (pat.all.length > 1 ? t('patHoverN')(fmt(PANG90[i], 2), pat.all.map((q, k) => `${k + 1}: ${fmt(q.real90[i], 1)}`).concat(pat.stack ? ['stack: ' + fmt(pat.stack.real90[i], 1)] : [], pat.stack && pat.stack.oop ? ['stack 0°: ' + fmt(pat.stack.oop.real90[i], 1)] : []).join(' · ')) : t('patHover')(fmt(PANG90[i], 2), fmt(pat.real90[i], 1), fmt(pat.flat90[i], 1))) + (pc && near >= 1 ? t('pctOf')(fmt(pc[near] || 0, 1)) : '');
});
const view90 = () => { VIEW.top = 90; VIEW.key = viewKey(); renderPattern(); };
for (const id of ['vPkS', 'vPkFS']) $(id).addEventListener('click', () => { if ($(id).classList.contains('outv')) view90(); });
$('patTop').addEventListener('change', () => { VIEW.top = +$('patTop').value; VIEW.key = viewKey(); renderPattern(); });
$('pchart').addEventListener('pointerleave', () => { const c = $('pcur'); if (c) c.setAttribute('visibility', 'hidden'); $('patRead').textContent = ''; const b = $('pbandH'); if (b) { b.setAttribute('d', ''); b.setAttribute('fill', 'none'); } });
$('patSpread').addEventListener('change', () => { SPREAD.on = $('patSpread').checked; try { localStorage.setItem('ta-spread', SPREAD.on ? '1' : '0'); } catch (e) {} renderPattern(); });
for (const [id, key, num] of [['elType', 'type'], ['elBand', 'band'], ['elH', 'h', 1], ['elTol', 'tol', 1]]) $(id).addEventListener('change', () => {
  let v = num ? +$(id).value : $(id).value; if (key === 'h') v = Math.min(isVE(S.ant.type) ? VE_MAX : H_MAX, Math.max(1, v || 15));
  if (key === 'band') { bandPick(v); return; }
  S.ant[key] = v; patControls(); computePattern(); saveProject(); renderDest();
});
if (window.ResizeObserver) { let lw = 0; new ResizeObserver(() => { const w = Math.round($('pchart').parentElement.clientWidth); if (w !== lw) { lw = w; renderPattern(); } }).observe($('pchart').parentElement); }

/* ---------- destinations tab: best height for each destination, band by band ---------- */
// where each target region of the .PRN files is, to turn "to Europe" into an azimuth (editable afterwards)
const REGION = { US: [39.8, -98.6], NA: [39.8, -98.6], EU: [50, 10], JA: [36, 138], FE: [36, 138], SA: [-15, -60], AS: [22, 78], OC: [-25, 135], AF: [0, 20] };
// the 146 destinations of the lu5dx-prn-generator files (its data/destinations.csv): reference point of each one, [lat, lon].
// Keys as in the file names: the code with an underscore where it has a dash (US_AL, LU_COR).
const DEST = { Z01: [61.2, -149.9], Z02: [53.3, -60.4], Z06: [19.4, -99.1], Z07: [12.1, -86.3], Z08: [18.5, -69.9], Z09: [10.5, -66.9], Z10: [-12, -77], Z14: [49, 5], Z15: [48.2, 16.4], Z16: [55.8, 37.6], Z17: [55, 73.4],
  Z18: [55, 82.9], Z19: [48.5, 135.1], Z20: [41, 29], Z21: [29.4, 48], Z22: [21.1, 79.1], Z23: [36.1, 103.8], Z24: [30.6, 114.3], Z25: [35.7, 139.7], Z26: [13.8, 100.5], Z27: [14.6, 121], Z28: [-6.2, 106.8],
  Z29: [-31.9, 115.9], Z30: [-33.9, 151.2], Z31: [21.3, -157.9], Z32: [-36.8, 174.8], Z33: [33.6, -7.6], Z34: [30, 31.2], Z35: [5.6, -0.2], Z36: [-8.8, 13.2], Z37: [-1.3, 36.8], Z38: [-26.2, 28], Z39: [-20.9, 55.5],
  Z40: [64.1, -21.9], US_AL: [32.8, -86.8], US_AZ: [34.2, -111.7], US_AR: [34.9, -92.4], US_CA: [37.2, -119.4], US_CO: [39, -105.5], US_CT: [41.6, -72.7], US_DE: [39, -75.5], US_FL: [28.6, -82.4],
  US_GA: [32.7, -83.4], US_ID: [44.4, -114.6], US_IL: [40, -89.2], US_IN: [39.9, -86.3], US_IA: [42.1, -93.5], US_KS: [38.5, -98.4], US_KY: [37.5, -85.3], US_LA: [31.1, -92], US_ME: [45.4, -69.2], US_MD: [39, -76.8],
  US_MA: [42.3, -71.8], US_MI: [44.3, -85.4], US_MN: [46.3, -94.3], US_MS: [32.7, -89.7], US_MO: [38.4, -92.5], US_MT: [47, -109.6], US_NE: [41.5, -99.8], US_NV: [39.3, -116.6], US_NH: [43.7, -71.6],
  US_NJ: [40.2, -74.7], US_NM: [34.4, -106.1], US_NY: [42.9, -75.5], US_NC: [35.6, -79.4], US_ND: [47.5, -100.5], US_OH: [40.3, -82.8], US_OK: [35.6, -97.5], US_OR: [43.9, -120.6], US_PA: [40.9, -77.8],
  US_RI: [41.7, -71.6], US_SC: [33.9, -80.9], US_SD: [44.4, -100.2], US_TN: [35.9, -86.4], US_TX: [31.5, -99.3], US_UT: [39.3, -111.7], US_VT: [44.1, -72.7], US_VA: [37.5, -78.9], US_WA: [47.4, -120.5],
  US_WV: [38.6, -80.6], US_WI: [44.6, -89.9], US_WY: [43, -107.5], LU_NOA: [-25.5, -65.5], LU_NEA: [-27.5, -58.8], LU_COR: [-31.4, -64.2], LU_BUE: [-34.6, -58.4], LU_SCZ: [-48.8, -70.2], LU_TDF: [-54.3, -67.7],
  LU_ANT_NORTH: [-64.2, -56.6], LU_ANT_SOUTH: [-77.9, -34.6], CX: [-33.4, -56.5], PY1: [-22.9, -43.2], PY2: [-23.5, -46.6], PY3: [-30, -51.2], PY4: [-19.9, -43.9], PY5: [-25.4, -49.3], PY7: [-8.1, -34.9],
  PY8: [-3.1, -60], PY9: [-15.6, -56.1], CE1: [-23.7, -70.4], CE2: [-33, -71.6], CE3: [-33.5, -70.7], CE4: [-35.4, -71.7], CE5: [-36.8, -73.1], CE6: [-38.7, -72.6], CE7: [-41.5, -72.9], CE8: [-53.2, -70.9],
  LU_CUY: [-32.9, -68.8], LU_PAT: [-39, -68.1], PY6: [-13, -38.5], ZP: [-25.3, -57.6], LU_Z: [-51.7, -57.9], CE0Y: [-27.1, -109.4], VE1: [44.6, -63.6], VE2: [45.5, -73.6], VE3: [43.7, -79.4], VE4: [49.9, -97.1],
  VE5: [50.4, -104.6], VE6: [51, -114.1], VE7: [49.3, -123.1], VE9: [45.9, -66.6], VO1: [47.6, -52.7], VE8: [62.5, -114.4], R1: [59.9, 30.3], R4: [53.2, 50.2], R6: [45, 39], R9U: [56.8, 60.6], R0I: [52.3, 104.3],
  R0K: [53, 158.7], BY1: [39.9, 116.4], BY2: [43.9, 125.3], BY3: [38, 114.5], BY4: [31.2, 121.5], BY5: [26.1, 119.3], BY7: [23.1, 113.3], BY8: [30.7, 104.1], BY0: [43.8, 87.6], VK3: [-37.8, 145], VK4: [-27.5, 153],
  VK5: [-34.9, 138.6], VK7: [-42.9, 147.3], VK8: [-12.5, 130.8], VU_NORTH: [28.6, 77.2], VU_SOUTH: [13, 77.6], YB_EAST: [-5.1, 119.4], FO: [-17.5, -149.6] };
// Projects saved up to v0.88 kept the code without the underscore and cut to 6 characters (US_AL -> USAL, LU_ANT_NORTH -> LUANTN).
const DEST_OLD = Object.fromEntries(Object.keys(DEST).map(c => [c.replace(/_/g, '').slice(0, 6), c]));
const destKeyOf = code => { const c = GEO.destCode(code); return DEST[c] ? c : DEST_OLD[c] && !REGION[c] ? DEST_OLD[c] : c; };
const destPoint = code => { const c = destKeyOf(code); return DEST[c] || REGION[c] || null; };
// name of a destination from the title line of those files ("GF05 to US-AL, Alabama (1 point) - ..."): "US-AL · Alabama"; null for any other file
const destLabel = d => { const m = d && /^\S+ to ([^,]+), (.*?)(?: \(\d+ points?\))? - /.exec(d.title || ''); return m ? m[1] + ' · ' + m[2] : null; };
// 80 m of those files: share of the modes that come from hours seen open on the air and not opened by the model.
// undefined: the file says nothing; null: no "Added" row (nothing was observed near the origin) or 80 m never opens
const ADDED_WARN = 0.5, addedShare = d => (!d.modes || d.modes['80'] == null ? undefined : !d.added || !(d.modes['80'] > 0) ? null : Math.min(1, (d.added['80'] || 0) / d.modes['80']));
const DCOL = ['var(--hot)', 'var(--accent)', 'var(--ok)', 'var(--warn)', 'var(--bad)', 'var(--muted)', 'var(--ink)'], DDASH = ['', '', '', '', '', '6 4', '2 3'];
let destRes = null, destRun = 0, destBusy = false, prnPool = null;
const vertT = ty => TA_ENGINE.ANTENNAS[ty].pol === 'v';
// Destinations: each band can have its own (horizontal) antenna; a band with none set uses the antenna chosen above
const HOR = ['dip', 'y2', 'y3', 'y4', 'y5', 'y6', 'y8'], typeOf = b => { const r = refOf(b); if (r) return r.type; const A = S.sweep.ants = S.sweep.ants || {}; if (!EL.includes(A[b])) { const f = invAnts().find(a => a.band === b); A[b] = f ? f.type : S.ant.type; } return A[b]; }, veBase = () => Math.min(VE_MAX, S.ant.h);
const bandOrder = () => Object.keys(BANDS).sort((a, b) => b - a);
const hasData = (d, b) => !!(d.bands[b] && d.bands[b].slice(1).some(v => v > 0));
// bands the loaded files have data for (all of 80-10 m while nothing is loaded)
const bandsInFiles = () => (S.dests.length ? bandOrder().filter(b => S.dests.some(d => hasData(d, b))) : bandOrder().filter(b => b !== '160'));
const destBands = () => { const have = bandsInFiles(), sel = S.sweep.bands.filter(b => have.includes(b)); return sel.length ? bandOrder().filter(b => sel.includes(b)) : have.includes(S.ant.band) ? [S.ant.band] : have.slice(0, 1); };
// A band of Destinations can start from an antenna of the Station (S.sweep.ref[band] = its id): its type and its place are used and the
// result is compared with it. With any other choice the band is a free exploration, as before.
const refOf = b => { const id = S.sweep.ref && S.sweep.ref[b]; return (id && invAnts().find(a => a.id === id && a.band === b && EL.includes(a.type))) || null; };
const invPlace = tw => { if (tw === 'best') return t('stAnyTw'); const T = towers().find(x => x.id === tw); return T ? twName(T) : t('twSite'); };
const invLabel = a => `${t('el_' + a.type)} · ${invPlace(a.tw)}${vertT(a.type) && !isVE(a.type) ? '' : ' · ' + (a.h == null ? t('stAnyH') : fmt(a.h, 1) + ' m')}`;
let stAsk = null;   // the "take to the Station" question that is open: { band, pick }
// where the antenna of each band stands: the site point, one tower, or every tower (to find the best one)
const twSel = b => { const v0 = S.sweep.tw && S.sweep.tw[b], f = v0 === undefined ? invAnts().find(a => a.band === b) : null, v = f ? f.tw : v0; return v === 'best' ? (towers().length ? 'best' : '') : v && towers().some(T => T.id === v) ? v : ''; };
const destKey = () => JSON.stringify([S.lat, S.lon, S.dist, S.back, curvKey(), destBands().map(typeOf), destBands().map(twSel), towers().map(T => [T.id, T.lat, T.lon]), S.ant.tol, S.ant.method === 'ray' ? 0 : 1, destBands().some(b => isVE(typeOf(b))) ? veBase() : 0, S.sweep.h0, S.sweep.h1, S.sweep.hs, destBands(), S.dests.map(d => [d.code, d.az])]);
// Ground that falls steeply close to the foot of the antenna. What it marks is where the calculation is less exact, not where the
// terrain matters: on such a slope the rays that leave the antenna steeply downwards, which the source of the full wave does not
// carry, are the ones that end between 21 and 35 degrees, and the rays above 35 are less exact too. The pattern there and the figure
// of merit can be off by several dB (up to 3 dB in the slopes of slope_cases.js, 3.4 to 6.5 dB at D4C), and the order of the heights with it. At 8 degrees the pattern is already 1.5 dB off (slope_cases.js). Measured (validation/README.md, "How far from the foot the slope has to
// start"): the ground that counts is the one within three heights of the antenna plus a wavelength, so the fall is taken over that
// distance (30 m at least: the detail of the elevation data), antenna by antenna and band by band. STEEP_DEG degrees or more, on
// average, from the foot to that point. Falling ground only. A hillside further away changes the pattern and is calculated well.
const STEEP_MIN = 30;
const steepDist = (h, fMHz) => Math.max(STEEP_MIN, 3 * Math.max(0, h || 0) + 299.792458 / fMHz);
const footFall = (P, D) => { if (!P || P.length < 2) return 0; let i = 1; while (i < P.length - 1 && P[i].d < D) i++; const a = P[i - 1], b = P[i], z = b.d <= D || b.d === a.d ? b.h : a.h + (b.h - a.h) * (D - a.d) / (b.d - a.d); return Math.atan2(P[0].h - z, Math.min(D, b.d)) * 180 / Math.PI; };
const steepFoot = (P, h, fMHz) => footFall(P, steepDist(h, fMHz)) >= STEEP_DEG;
// A horizontal antenna under half a wavelength: its gain changes with height (coupling with the ground), which the patterns leave out
const lowAnt = (type, band, h) => TA_ENGINE.ANTENNAS[type].pol === 'h' && h < 299.792458 / BANDS[band] / 2;
const lamOf = b => 299.792458 / BANDS[b], tolOf = b => (S.ant.tol > 0 ? S.ant.tol : autoTol(lamOf(b)));
// verticals are not swept: what matters for them is where they stand, not how high
const sweepHeights = () => { const a = Math.min(S.sweep.h0, S.sweep.h1), b = Math.max(S.sweep.h0, S.sweep.h1), out = []; for (let h = a; h <= b + 1e-9 && out.length < 400; h += S.sweep.hs) out.push(Math.round(h * 10) / 10); return out; };
const centreAt = (h, b, ty) => (ty === 'vg' ? 0.05 * lamOf(b) : isVE(ty) ? Math.min(VE_MAX, h) + 0.1 * lamOf(b) : h + (TA_ENGINE.ANTENNAS[ty].centre || 0) * lamOf(b));
async function fetchProfile(az, lat = S.lat, lon = S.lon) {
  const dist = S.dist * 1000, step = Math.max(30, dist / 2000), P = GEO.path(lat, lon, az, dist, step, Z), bd = backDist();
  const PB = bd > 0 ? GEO.path(lat, lon, (az + 180) % 360, bd, step, Z).slice(1) : []; for (const q of PB) q.d = -q.d;
  await elevate(P.concat(PB), Z); return { P, PB };
}
async function readPRNs(files) {
  const out = [];
  for (const f of files) {
    if (!/\.prn$/i.test(f.name)) continue;
    const r = GEO.parsePRN(await f.text()); if (!r) continue;
    const stem = f.name.replace(/\.prn$/i, ''), cut = stem.lastIndexOf('-');
    out.push({ origin: cut > 0 ? stem.slice(0, cut).toUpperCase() : '', code: GEO.destCode(cut > 0 ? stem.slice(cut + 1) : stem), name: f.name, title: r.title, bands: r.bands, modes: r.modes, added: r.added });
  }
  return out;
}
function useDests(list) {
  const was = new Map(S.dests.map(d => [d.code, d]));      // a destination that stays keeps its weight and the azimuth typed for it
  S.dests = list.slice().sort((a, b) => a.code.localeCompare(b.code)).slice(0, GEO.DEST_MAX).map(d => { const a = GEO.sanitizeAoa(d), o = was.get(d.code); return a && { code: d.code, name: a.name, title: a.title, bands: a.bands, ...(a.modes ? { modes: a.modes } : {}), ...(a.added ? { added: a.added } : {}), az: o && o.edited ? o.az : 0, edited: !!(o && o.edited), w: o && o.w != null ? o.w : 1 }; }).filter(Boolean);
  destRes = null; saveProject(); renderDest();
}
async function loadPRNs(files) {
  const all = await readPRNs([...files]); if (!all.length) { $('dFilesInfo').textContent = t('aoaBad'); return false; }
  const by = {}; for (const d of all) (by[d.origin] = by[d.origin] || new Map()).set(d.code, d);      // the same destination twice: the last file read stays
  prnPool = {}; for (const o of Object.keys(by)) prnPool[o] = [...by[o].values()].sort((a, b) => a.code.localeCompare(b.code));
  const origins = Object.keys(prnPool).sort(), keep = destOrg();
  $('dOrg').replaceChildren(...origins.map(o => new Option(`${o || '—'} (${prnPool[o].length})`, o))); $('dOrgRow').hidden = origins.length < 2;
  const pick = origins.includes(keep) ? keep : origins[0]; $('dOrg').value = pick; await offerDests(pick); return true;
}
// origin of the destinations in use, from the name of their files ("GF05-US_AL.PRN" -> GF05)
const destOrg = () => (S.dests.length ? (S.dests[0].name.replace(/\.prn$/i, '').replace(/-[^-]*$/, '') || '').toUpperCase() : '');
// the files of one origin: all of them when they fit, otherwise the user chooses which
async function offerDests(o) { const pool = prnPool && prnPool[o]; if (!pool) return; if (pool.length <= GEO.DEST_MAX) useDests(pool); else { renderDest(); await pickDests(o); } }
const pkGroup = c => (/^Z\d\d$/.test(c) ? 'pkZones' : /^US_/.test(c) ? 'pkUS' : /^V[EO]\d/.test(c) ? 'pkVE' : /^(LU_|PY\d|CE\d|CX$|ZP$)/.test(c) ? 'pkSA' : DEST[c] ? 'pkWorld' : 'pkOther');
// Dialog to choose the destinations among the files loaded for one origin. Resolves true when a choice was made, false when it was closed.
function pickDests(o) {
  return new Promise(done => {
    const pool = prnPool[o], dlg = $('dPickDlg'), max = GEO.DEST_MAX, sel = new Set(destOrg() === o ? S.dests.map(d => d.code).filter(c => pool.some(p => p.code === c)) : []);
    const list = mk('div', 'pklist'), q = mk('input'), cnt = mk('span', 'small', ''), ok = mk('button', 'btn on', t('pkUse')), no = mk('button', 'btn', t('pkCancel')), none = mk('button', 'linkbtn', t('pkNone')), boxes = [];
    q.type = 'search'; q.id = 'dPickQ'; q.placeholder = t('pkSearch'); q.setAttribute('aria-label', t('pkSearch')); ok.type = no.type = none.type = 'button'; ok.id = 'dPickOk'; no.id = 'dPickNo'; none.id = 'dPickNone'; cnt.id = 'dPickN';
    for (const g of ['pkZones', 'pkUS', 'pkVE', 'pkSA', 'pkWorld', 'pkOther']) {
      const items = pool.filter(d => pkGroup(d.code) === g); if (!items.length) continue;
      const sec = mk('section'), grid = mk('div', 'pkgrid'); sec.append(mk('h3', 'sub', t(g)), grid); list.append(sec);
      for (const d of items) { const l = mk('label'), c = mk('input'), nm = destLabel(d) || d.code; c.type = 'checkbox'; c.value = d.code; c.checked = sel.has(d.code); l.append(c, nm); l.title = d.name; grid.append(l);
        c.addEventListener('change', () => { if (c.checked) sel.add(d.code); else sel.delete(d.code); sync(); }); boxes.push({ c, l, sec, text: (d.code + ' ' + nm).toLowerCase() }); }
    }
    const sync = () => { const full = sel.size >= max, f = q.value.trim().toLowerCase();
      for (const b of boxes) { b.c.disabled = full && !b.c.checked; b.l.hidden = !!f && !b.text.includes(f) && !b.text.replace(/[_-]/g, ' ').includes(f); }
      for (const sec of list.children) sec.hidden = ![...sec.querySelectorAll('label')].some(l => !l.hidden);
      cnt.textContent = t('pkCount')(sel.size, max); ok.disabled = !sel.size; };
    q.addEventListener('input', sync); none.addEventListener('click', () => { sel.clear(); for (const b of boxes) b.c.checked = false; sync(); });
    ok.addEventListener('click', () => dlg.close('ok')); no.addEventListener('click', () => dlg.close(''));
    const head = mk('div', 'pkhead'), foot = mk('div', 'pkfoot'); head.append(mk('h2', null, t('pkTitle')(o || '—', pool.length)), mk('p', 'small muted', t('pkIntro')(max)), q); foot.append(cnt, none, no, ok);
    dlg.replaceChildren(head, list, foot); sync(); dlg.returnValue = '';
    dlg.addEventListener('close', () => { const yes = dlg.returnValue === 'ok' && sel.size > 0; dlg.replaceChildren(); if (yes) useDests(pool.filter(d => sel.has(d.code))); else renderDest(); done(yes); }, { once: true });
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  });
}
$('dPick').addEventListener('click', () => { const o = $('dOrg').value; if (prnPool && prnPool[o]) pickDests(o); });
$('dFiles').addEventListener('click', () => $('dFileIn').click()); $('dFolder').addEventListener('click', () => $('dFolderIn').click());
for (const id of ['dFileIn', 'dFolderIn']) $(id).addEventListener('change', async () => { const fl = $(id).files; if (fl && fl.length) await loadPRNs(fl); $(id).value = ''; });
$('dOrg').addEventListener('change', () => offerDests($('dOrg').value));
// full-wave runs in parallel: a pool of workers when the page is served over http(s); on the main thread otherwise
const PEW = { pool: null, tried: false };
function pePool() {
  if (PEW.tried) return PEW.pool; PEW.tried = true;
  try { if (location.protocol === 'file:' || !window.Worker) throw 0; const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)); PEW.pool = Array.from({ length: n }, () => new Worker('pe-worker.js?v=' + ENGINE_V)); } catch (e) { PEW.pool = null; }
  return PEW.pool;
}
function peBatch(jobs, type, progress, alive) {
  // one batch at a time (they share the workers), and each with its own range of ids: an answer that arrives late, from a batch that was left, is not taken for one of this batch
  const go = () => new Promise(resolve => {
    const out = new Array(jobs.length), base = PEW.seq = (PEW.seq || 0) + 1e6; let next = 0, done = 0, ended = false; const pool = pePool();
    const local = async () => {            // no workers: one by one, letting the page breathe
      for (; next < jobs.length; ) { const i = next++; if (out[i]) continue; if (!alive()) { finish(null); return; }
        const A0 = TA_ENGINE.ANTENNAS[type], r = jobs[i].ray ? TA_ENGINE.elevationPattern({ ...jobs[i], pattern: A0.high }) : TA_ENGINE.pePattern({ ...jobs[i], pattern: A0.pattern }); out[i] = { re: r.phasor.map(v => v[0]), im: r.phasor.map(v => v[1]) }; progress(++done); await new Promise(r2 => setTimeout(r2)); }
      finish(out);
    };
    const finish = v => { if (ended) return; ended = true; if (pool) for (const w of pool) w.onmessage = w.onerror = null; resolve(v); };
    if (!pool) { local(); return; }
    const feed = w => { if (ended) return; if (!alive()) { finish(null); return; } if (next >= jobs.length) { if (done >= jobs.length) finish(out); return; } const i = next++; w.job = i; w.postMessage({ id: base + i, o: jobs[i], type }); };
    const broken = () => { if (ended) return; for (const w of pool) { w.onmessage = w.onerror = null; try { w.terminate(); } catch (e) {} } PEW.pool = null; next = 0; done = out.filter(Boolean).length; local(); };
    for (const w of pool) {
      w.onmessage = e => { const m = e.data, i = m.id - base; if (m.id != null && !(i >= 0 && i < jobs.length)) return; if (m.error) { broken(); return; } out[i] = { re: m.re, im: m.im }; progress(++done); feed(w); };
      w.onerror = broken; feed(w);
    }
  });
  const run = (PEW.chain || Promise.resolve()).then(go); PEW.chain = run.catch(() => {}); return run;
}
async function runDest() {
  if (destBusy) { destRun++; destBusy = false; renderDest(); return; }
  const id = ++destRun, key = destKey(), hsAll = sweepHeights(), bl = destBands(), t0 = Date.now(), profs = [], out = [], placeProfs = new Map([['', profs]]);
  const flatG = { xs: [-50000, 0, 200000], zs: [0, 0, 0], grounds: undefined };
  destBusy = true; renderDest();
  // one terrain profile per destination, shared by every band
  for (const [k, d] of S.dests.entries()) {
    $('dStatus').textContent = t('dWorkP')(d.code, k + 1, S.dests.length);
    try { profs.push(await fetchProfile(d.az)); } catch (e) { profs.push(null); }
    if (id !== destRun) return;
  }
  for (const band of bl) {
    const f = BANDS[band], tol = tolOf(band), type = typeOf(band), a = TA_ENGINE.ANTENNAS[type], pe = usePE({ type }), fixed = vertT(type), hs = fixed ? [isVE(type) ? veBase() : 0] : hsAll;
    const fomOf = (field, pct) => { const real = avg5(field, a.gain), v = GEO.figureOfMerit(x => real[x * 4 - 1], pct); return v == null ? -99 : v; };
    const rayAt = (g, h, pct) => fomOf(TA_ENGINE.elevationPattern({ xs: g.xs, zs: g.zs, grounds: g.grounds, h: centreAt(h, band, type), fMHz: f, pol: a.pol, pattern: a.pattern, angles: PGRID }).field, pct);
    // The figure the sweep ranks by, 1 to 90 degrees. Only worked out for the destinations with some of their time above 35 degrees:
    // for the others it is the figure of 1 to 35 degrees, the same number. -99 stands for "no figure", as in fomOf.
    const rays = (g, h, an, pat) => TA_ENGINE.elevationPattern({ xs: g.xs, zs: g.zs, grounds: g.grounds, h: centreAt(h, band, type), fMHz: f, pol: a.pol, pattern: pat || a.pattern, angles: an }).field;
    const rays90 = (g, h) => { const q = rays(g, h, G90); return a.high === a.pattern ? q : join90(q, rays(g, h, G_HI, a.high)); };          // above JOIN.from, the pattern with its floor
    const full = (c90, pct) => { const v = fomFull(c90, pct); return v == null ? -99 : v; }, rayAt90 = (g, h, pct) => (above35(pct) ? full(avg90(rays90(g, h), a.gain), pct) : rayAt(g, h, pct));
    // candidate places for this band: each one has its own terrain profile towards every destination
    const sel = twSel(band), cands = sel === 'best' ? bestPlaces(type).map(T => ({ id: T.id, name: twName(T), T })) : sel ? [{ id: sel, name: twName(towers().find(T => T.id === sel)), T: towers().find(T => T.id === sel) }] : [{ id: '', name: '' }], perCand = [];
    for (const cand of cands) {
    if (cand.T && !placeProfs.has(cand.id)) { const arr = []; for (const [k, d] of S.dests.entries()) { $('dStatus').textContent = t('dWorkP')(cand.name + ' → ' + d.code, k + 1, S.dests.length); try { arr.push(await fetchProfile(d.az, cand.T.lat, cand.T.lon)); } catch (e) { arr.push(null); } if (id !== destRun) return; } placeProfs.set(cand.id, arr); }
    const profs = placeProfs.get(cand.id), rows = [], todo = [], tag = cand.name ? band + ' m · ' + cand.name : band;
    for (const [k, d] of S.dests.entries()) {
      if (!hasData(d, band)) { rows.push({ code: d.code, none: true }); continue; }
      if (!profs[k]) { rows.push({ code: d.code, err: true }); continue; }
      const row = { code: d.code, az: d.az, fom: [], fomH: [], steep: hs.some(h => steepFoot(profs[k].P, centreAt(h, band, type), f)) }; rows.push(row); todo.push({ row, d, k });
    }
    if (pe) {
      // Full wave. The far field depends on the antenna height only through sin(p h) in the source, so it is a smooth
      // (band-limited) function of the height: a few heights at Chebyshev points give every other one by interpolation
      // of the phasors, to a few thousandths of a dB. The runs are independent and go to the worker pool.
      const a0 = hs[0], a1 = hs[hs.length - 1], wL = 2 * Math.PI / lamOf(band) * Math.sin(35 * Math.PI / 180) * (a1 - a0) / 2, n = Math.ceil(wL + 2.5 * Math.cbrt(wL) + 3), interp = hs.length > n + 1;
      const nodes = interp ? Array.from({ length: n }, (_, j) => (a0 + a1) / 2 + (a1 - a0) / 2 * Math.cos((2 * j + 1) * Math.PI / (2 * n))) : hs, wts = nodes.map((_, j) => (j % 2 ? -1 : 1) * Math.sin((2 * j + 1) * Math.PI / (2 * n)));
      const jobs = []; for (const q of todo) { q.raw = peProfile(profs[q.k].P); for (const h of nodes) jobs.push({ ...q.raw, h: centreAt(h, band, type), fMHz: f, angles: G_PE, pol: a.pol }); }
      const res = await peBatch(jobs, type, done => { $('dStatus').textContent = t('dWorkN')(tag, done, jobs.length); }, () => id === destRun);
      if (id !== destRun || !res) return;
      for (const [qi, q] of todo.entries()) {
        // the points up to 35.5 degrees are the ones of before (same heights, same interpolation); the ones up to 40 come with them, and
        // above 35.5 the rays over the profile simplified to a sixteenth of a wavelength, height by height
        const ph = res.slice(qi * nodes.length, (qi + 1) * nodes.length), pct = q.d.bands[band], na = G_PE.length, field = new Array(na), high = above35(pct), ghAt = h => engineProfile(profs[q.k].P, profs[q.k].PB, { h: centreAt(h, band, type), lam: lamOf(band) });
        if (high) { $('dStatus').textContent = t('dWorkB')(tag, q.d.code); await new Promise(r => setTimeout(r)); if (id !== destRun) return; }
        for (let i = 0; i < hs.length; i++) {
          if (!interp) { for (let x = 0; x < na; x++) field[x] = Math.hypot(ph[i].re[x], ph[i].im[x]); }
          else { const c = nodes.map((hn, j) => wts[j] / (hs[i] - hn || 1e-12)); let den = 0; for (const v of c) den += v;
            for (let x = 0; x < na; x++) { let re = 0, im = 0; for (let j = 0; j < c.length; j++) { re += c[j] * ph[j].re[x]; im += c[j] * ph[j].im[x]; } field[x] = Math.hypot(re, im) / Math.abs(den); } }
          const hf = fomOf(field, pct); q.row.fomH.push(hf); q.row.fom.push(high ? full(avg90(join90(field, rays(ghAt(hs[i]), hs[i], G_HI, a.high)), a.gain), pct) : hf);
        }
      }
    } else for (const q of todo) {
      $('dStatus').textContent = t('dWorkB')(tag, q.d.code);
      const g = engineProfile(profs[q.k].P, profs[q.k].PB, tol), pct = q.d.bands[band];
      for (let i = 0; i < hs.length; i++) { q.row.fomH.push(rayAt(g, hs[i], pct)); q.row.fom.push(rayAt90(g, hs[i], pct)); if (i % 3 === 2) { await new Promise(r => setTimeout(r)); if (id !== destRun) return; } }
    }
    perCand.push({ id: cand.id, name: cand.name, rows });
    }
    // for each destination, the place whose curve reaches highest
    const rows = S.dests.map((d, k) => { let best = null; for (const c of perCand) { const r = c.rows[k]; if (r.fom && (!best || Math.max(...r.fom) > Math.max(...best.fom))) best = { ...r, tw: c.name, twId: c.id }; } return best || perCand[0].rows[k]; });
    // recommended: the top of the first hump of the curve that comes within 0.5 dB of the best one (the absolute maximum is often a far hump, a few tenths higher)
    rows.forEach((row, k) => { if (!row.fom) return; const b = GEO.bestHeight(row.fom), f = row.fom; let rec = f.findIndex(v => v >= f[b.ib] - 0.5); while (rec < f.length - 1 && f[rec + 1] > f[rec]) rec++; Object.assign(row, b, { rec, flat: rayAt90(flatG, hs[rec], S.dests[k].bands[band]) }); });
    out.push({ band, rows, type, fixed, base: hs[0], cands: perCand.length > 1 ? perCand.map(c => ({ id: c.id, name: c.name, foms: c.rows.map(r => r.fom || null) })) : null });
  }
  destRes = { key, hs: hsAll, bands: out, type: S.ant.type, nd: S.dests.length, secs: (Date.now() - t0) / 1000, profs: S.dests.map((d, k) => ({ code: d.code, P: profs[k] && profs[k].P })) }; destBusy = false; renderDest();
}
$('dRun').addEventListener('click', runDest);
for (const [id, key] of [['dH0', 'h0'], ['dH1', 'h1'], ['dHs', 'hs']]) $(id).addEventListener('change', () => { const v = +$(id).value; if (isFinite(v) && v > 0) S.sweep[key] = Math.min(key === 'hs' ? 10 : H_MAX, Math.max(key === 'hs' ? 0.5 : 1, v)); saveProject(); renderDest(); });
$('dAll').addEventListener('click', () => { S.sweep.bands = bandsInFiles(); saveProject(); renderDest(); });
$('dNoneB').addEventListener('click', () => { S.sweep.bands = [S.ant.band]; saveProject(); renderDest(); });
function renderDest(target) {
  if ($('tabDest').hidden && !destBusy && !target) return;
  const have = bandsInFiles(), sel = destBands();
  $('dBands').replaceChildren(...have.flatMap(b => { const l = mk('label'), c = mk('input'), sl = mk('select'); c.type = 'checkbox'; c.checked = sel.includes(b);
    const st = invAnts().filter(a => a.band === b && EL.includes(a.type)), ref = refOf(b);
    if (st.length) { const g1 = mk('optgroup'), g2 = mk('optgroup'); g1.label = t('dgSt'); g2.label = t('dgOther'); g1.append(...st.map(a => new Option(invLabel(a), 'inv:' + a.id))); g2.append(...EL.map(k => new Option(t('el_' + k), k))); sl.append(g1, g2); }
    else sl.append(...EL.map(k => new Option(t('el_' + k), k)));
    sl.value = ref ? 'inv:' + ref.id : typeOf(b); sl.setAttribute('aria-label', t('dgAnt') + ' ' + b + ' m');
    sl.addEventListener('change', () => { const v = sl.value, A = S.sweep.ants = S.sweep.ants || {}, Rf = S.sweep.ref = S.sweep.ref || {}, a = v.startsWith('inv:') && st.find(x => x.id === v.slice(4));
      if (a) { Rf[b] = a.id; A[b] = a.type; (S.sweep.tw = S.sweep.tw || {})[b] = a.tw; } else { delete Rf[b]; A[b] = v; }
      saveProject(); renderDest(); });
    c.addEventListener('change', () => { const cur = new Set(destBands()); if (c.checked) cur.add(b); else cur.delete(b); S.sweep.bands = cur.size ? [...cur] : [b]; saveProject(); renderDest(); });
    l.append(c, b + ' m'); if (!towers().length) return [l, sl];
    const ts = mk('select'); ts.append(new Option(t('dTwBest'), 'best'), new Option(t('twSite'), ''), ...towers().map(T => new Option(twName(T), T.id))); ts.value = twSel(b); ts.style.gridColumn = '2'; ts.setAttribute('aria-label', t('pTower') + ' ' + b + ' m');
    ts.addEventListener('change', () => { (S.sweep.tw = S.sweep.tw || {})[b] = ts.value; saveProject(); renderDest(); });
    return [l, sl, ts]; }));
  $('dNoneB').textContent = t('dOnly')(S.ant.band); $('dNoneB').hidden = !have.includes(S.ant.band);
  $('dH0').value = S.sweep.h0; $('dH1').value = S.sweep.h1; $('dHs').value = S.sweep.hs; for (const id of ['dH0', 'dH1', 'dHs']) $(id).disabled = destBands().every(b => vertT(typeOf(b)));
  // azimuths: towards the region's reference point until the user types one
  for (const d of S.dests) { const q = !d.edited && destPoint(d.code); if (q) d.az = Math.round(GEO.bearing(S.lat, S.lon, q[0], q[1])) % 360; }
  const org = S.dests.length ? S.dests[0].name.replace(/\.prn$/i, '').replace(/-[^-]*$/, '') : '';
  { const pool = prnPool && prnPool[$('dOrg').value], more = pool && destOrg() === $('dOrg').value && pool.length > S.dests.length ? pool.length : 0;
    $('dFilesInfo').textContent = S.dests.length ? t('dHave')(S.dests.length, org) + (more ? ' ' + t('dOfPool')(more) : '') : t('dNoFiles'); $('dPick').hidden = !(pool && pool.length > 1); }
  $('dCfg').textContent = t('dCfg')(fmt(S.dist, 1), S.ant.tol > 0 ? fmt(S.ant.tol, 1) : 'auto');
  $('dRun').textContent = t(destBusy ? 'dRunStop' : 'dRunGo'); $('dRun').classList.toggle('on', destBusy); $('dRun').disabled = !S.dests.length;
  const R = destRes, stale = !!R && R.key !== destKey(), out = target || $('dOut'); out.replaceChildren();
  if (!destBusy) $('dStatus').textContent = !R ? (S.dests.length ? '' : t('dEmpty')) : stale ? t('dStale') : t('dDoneB')(R.bands.length, R.nd, fmt(R.secs, 1));
  const card = title => { const c = mk('section', 'card'), h = mk('div', 'head'); h.append(mk('h2', null, title)); c.append(h); out.append(c); c.dataset.pop = title; popButton(c); if (popKey === title) c.classList.add('pop'); return c; };
  // 1. the destinations and their azimuths
  const c0 = card(t('hDests')), w0 = mk('div', 'scroll'), t0 = mk('table'); w0.append(t0); c0.append(w0);
  if (!S.dests.length) tdc(t0.insertRow(), t('dEmpty'), 'muted');
  else {
    const anyAdd = S.dests.some(d => addedShare(d) !== undefined);
    thead(t0, [[t('dcDest')], [t('dcAz')], [t('dcW')], ...(anyAdd ? [[t('dcAdded'), 'n', t('addedTip')]] : []), [t('dcFile')]]); const b0 = t0.createTBody();
    for (const d of S.dests) { const tr = b0.insertRow(); tdc(tr, destLabel(d) || d.title || d.code);
      const inp = mk('input'); inp.type = 'number'; inp.min = 0; inp.max = 359; inp.step = 1; inp.value = d.az; inp.setAttribute('aria-label', t('dcAz'));
      inp.addEventListener('change', () => { d.az = ((Math.round(+inp.value || 0) % 360) + 360) % 360; d.edited = true; saveProject(); renderDest(); }); tdc(tr).append(inp); const wi = mk('input'); wi.type = 'number'; wi.min = 0; wi.max = 10; wi.step = 1; wi.value = d.w == null ? 1 : d.w; wi.setAttribute('aria-label', t('dcW')); wi.addEventListener('change', () => { d.w = Math.round(Math.min(10, Math.max(0, +wi.value || 0))); saveProject(); renderDest(); }); tdc(tr).append(wi);
      if (anyAdd) { const a = addedShare(d), c = tdc(tr, a == null ? '—' : fmt(a * 100) + ' %', a > ADDED_WARN ? 'n addw' : 'n'); if (a > ADDED_WARN) c.title = t('addedTip'); }
      tdc(tr, d.name, 'muted'); }
    if (anyAdd) { c0.append(mk('p', 'small muted', t('addedNote'))); const hi = S.dests.filter(d => addedShare(d) > ADDED_WARN); if (hi.length) { const p = mk('p', 'note', t('addedWarn')(hi.map(d => d.code.replace(/_/g, '-')).join(', '), fmt(ADDED_WARN * 100))); p.id = 'dAddWarn'; p.style.borderColor = 'var(--warn)'; c0.append(p); } }
  }
  { const vs = destBands().map(b => vertT(typeOf(b)));
    if (vs.some(v => !v)) c0.append(mk('p', 'note', t('dNote')), mk('p', 'note', t('dNear'))); if (vs.some(v => v)) c0.append(mk('p', 'note', t('dVert'))); if (vs.some(v => !v)) c0.append(mk('p', 'note', t('dStack'))); }
  if (!R || !S.dests.length) { popSync(); return; }
  const hs = R.hs, fxText = B => (isVE(B.type) ? t('dBase')(fmt(B.base, 1)) : t('dFixed')), hNow = S.ant.h, pre = (() => { const tt = S.dests.map(d => d.title || ''); if (tt.length < 2 || tt.some(x => !x)) return 0; let n = 0; while (n < tt[0].length && tt.every(x => x[n] === tt[0][n])) n++; return tt[0].lastIndexOf(' ', n - 1) + 1; })(),
    name = code => { const d = S.dests.find(x => x.code === code), lb = destLabel(d); if (lb) return lb; const full = d ? d.title || code : code, cut = full.slice(pre).trim(); return cut ? cut[0].toUpperCase() + cut.slice(1) : full; };
  // on 80 m, a destination whose statistics come mostly from added hours carries a mark
  const destCell = (tr, code, band) => { const d = S.dests.find(x => x.code === code), a = band === '80' && d ? addedShare(d) : 0, c = tdc(tr, name(code) + (a > ADDED_WARN ? ' ⚠' : '')); if (a > ADDED_WARN) c.title = t('addedRow')(fmt(a * 100)); return c; };
  const wrap = el2 => { if (stale) el2.classList.add('stale'); return el2; };
  // a best height at either end of the range tried is only a bound: the true optimum may lie beyond
  const wOf = code => { const d = S.dests.find(x => x.code === code); return d && d.w >= 0 ? d.w : 1; }, weighted = S.dests.some(d => d.w !== 1 && d.w != null);
  for (const B of R.bands) { const good = B.rows.filter(r => r.fom), c = !B.fixed && good.length > 1 && hs.length > 1 ? GEO.compromise(good.map(r => r.fom), good.map(r => wOf(r.code))) : null; B.comp = c && { ...c, code: good[c.worstAt].code };
    if (!B.fixed && B.cands && good.length && hs.length > 1) {      // one tower for everything: for each tower, the height that loses least against each destination's best
      const idx = B.rows.map((r, k) => (r.fom ? k : -1)).filter(k => k >= 0), ref = idx.map(k => Math.max(...B.cands.map(cd => (cd.foms[k] ? Math.max(...cd.foms[k]) : -99)))), w = idx.map(k => wOf(B.rows[k].code)), any = w.some(v => v > 0), ws = (any ? w.reduce((a, b) => a + b, 0) : idx.length) || 1;
      B.rank = [];
      for (const cd of B.cands) { if (idx.some(k => !cd.foms[k])) continue; let pick = null;
        for (let i = 0; i < hs.length; i++) { const loss = idx.map((k, j) => ref[j] - cd.foms[k][i]), mean = loss.reduce((a, b, j) => a + b * (any ? w[j] : 1), 0) / ws, worst = Math.max(...loss.filter((_, j) => !any || w[j] > 0)); if (!pick || mean < pick.mean) pick = { i, mean, worst, code: B.rows[idx[loss.indexOf(worst)]].code, tw: cd.name, id: cd.id }; }
        if (pick) B.rank.push(pick); }
      B.rank.sort((x, y) => x.mean - y.mean); if (B.rank.length) B.comp = B.rank[0];
    } }
  // the humps of a curve (local maxima within 3 dB of the top, at least 0.2 dB above the dip that separates them)
  const humps = f => { const mx = Math.max(...f), out = []; let last = -1;
    for (let i = 0; i < f.length; i++) { const up = i === 0 || f[i] > f[i - 1], dn = i === f.length - 1 || f[i] >= f[i + 1]; if (!up || !dn || f[i] < mx - 3) continue;
      if (last >= 0) { const dip = Math.min(...f.slice(last, i + 1)); if (Math.min(f[last], f[i]) - dip < 0.2) { if (f[i] > f[last]) { out[out.length - 1] = i; last = i; } continue; } }
      out.push(i); last = i; }
    return out; };
  const humpText = f => { const mx = Math.max(...f), hh = humps(f); return hh.map(i => hBest(i) + (f[i] >= mx - 0.05 ? '' : ` (${signed1(f[i] - mx)})`)).join(' · '); };
  const recIdx = f => { const mx = Math.max(...f); let i = f.findIndex(v => v >= mx - 0.5); while (i < f.length - 1 && f[i + 1] > f[i]) i++; return i; };
  // each destination on each tower: value at that tower's recommended height; "same" when no tower stands out by half a dB
  const onTowers = (B, k) => { const cells = B.cands.map(cd => { const f = cd.foms[k]; if (!f) return null; const rec = recIdx(f); return { rec, v: f[rec], id: cd.id, name: cd.name }; }), ok = cells.filter(Boolean), top = Math.max(...ok.map(c => c.v)), low = Math.min(...ok.map(c => c.v)); return { cells, top, spread: top - low, best: ok.find(c => c.v === top) }; };
  const hBest = i => (hs.length > 1 && i === hs.length - 1 ? '≥ ' : hs.length > 1 && i === 0 ? '≤ ' : '') + fmt(hs[i], 1) + ' m';
  // 2. summary: one line per band
  if (R.bands.length > 1) {
    const cs = wrap(card(t('hSum'))), ws = mk('div', 'scroll'), ts = mk('table'); ws.append(ts); cs.append(ws);
    thead(ts, [[t('scBand')], [t('scAnt')], [t('scComp'), 'n'], [t('scMean'), 'n'], [t('scWorst'), 'n'], [t('scBest')]]); const bs = ts.createTBody();
    for (const B of R.bands) { const tr = bs.insertRow(), good = B.rows.filter(r => r.fom); tdc(tr, B.band + ' m'); tdc(tr, t('el_' + (B.type || R.type)));
      if (!good.length) { tdc(tr, t('dNone'), 'muted').colSpan = 4; continue; }
      if (B.fixed) { tdc(tr, fxText(B), 'n'); tdc(tr, '—', 'n'); tdc(tr, '—', 'n'); tdc(tr, good.map(r => `${r.code}${r.tw ? ' → ' + r.tw : ''} ${fmt(r.fom[0], 1)} dBi`).join(' · '), 'small'); continue; }
      tdc(tr, (B.comp && B.comp.tw ? B.comp.tw + ' · ' : !B.comp && good[0].tw ? good[0].tw + ' · ' : '') + hBest(B.comp ? B.comp.i : good[0].rec), 'n hl'); tdc(tr, B.comp ? fmt(B.comp.mean, 1) + ' dB' : '—', 'n'); tdc(tr, B.comp ? `${fmt(B.comp.worst, 1)} dB (${B.comp.code})` : '—', 'n');
      tdc(tr, B.cands ? B.rows.map((r, k) => { if (!r.fom) return null; const o = onTowers(B, k); return `${r.code} → ${o.spread < 0.5 ? t('mxAny') : o.best.name} ${hBest(o.best.rec).replace(' m', '')}`; }).filter(Boolean).join(' · ') : good.map(r => `${r.code}${r.tw ? ' → ' + r.tw : ''} ${hBest(r.rec).replace(' m', '')}`).join(' · '), 'small'); }
  }
  // The recommendation of a band against the Station, and the only way it gets there: a button that asks whether an antenna already in the
  // Station is changed (which one) or a new one is added, showing the whole change before it is applied.
  const stBlock = (cb, B) => {
    const good = B.rows.filter(r => r.fom); if (B.fixed || stale || target || !good.length || (B.cands && !(B.comp && B.comp.id != null))) return;
    const band = B.band, i = B.comp ? B.comp.i : good[0].rec, rec = { type: B.type || R.type, tw: B.cands ? B.comp.id : good[0].twId || '', h: hs[i] }, recLb = invLabel(rec);
    const ref = refOf(band), st = invAnts().filter(a => a.band === band), twOfA = a => (towers().some(T => T.id === a.tw) ? a.tw : ''), is = a => a.type === rec.type && a.tw !== 'best' && twOfA(a) === rec.tw && a.h === rec.h;
    const box = mk('div', 'stbox'); box.dataset.band = band; cb.append(box);
    if (ref) box.append(mk('p', 'small', t('stRef')(invLabel(ref))));
    let gain = null;
    if (ref && ref.h != null && ref.tw !== 'best' && ref.h >= hs[0] - 0.01 && ref.h <= hs[hs.length - 1] + 0.01) {      // what is installed against what is recommended, destination by destination
      const near = hs.reduce((q, h, j) => (Math.abs(h - ref.h) < Math.abs(hs[q] - ref.h) ? j : q), 0), of = id => (B.cands ? (B.cands.find(cd => cd.id === id) || {}).foms : (good[0].twId || '') === id ? B.rows.map(r => r.fom || null) : null), fI = of(twOfA(ref)), fR = of(rec.tw);
      if (fI && fR) { let sum = 0, ws = 0; B.rows.forEach((r, k) => { if (!fI[k] || !fR[k]) return; const w = weighted ? wOf(r.code) : 1; sum += w * (fR[k][i] - fI[k][near]); ws += w; }); if (ws > 0) gain = sum / ws; }
    }
    if (ref && is(ref)) { box.append(mk('p', null, t('stIsRec'))); return; }
    box.append(mk('p', null, t('stRec')(recLb) + (gain != null ? t('stGain')(signed1(gain)) : '') + (hs.length > 1 && (i === 0 || i === hs.length - 1) ? t('stEdge') : '')));
    const open = stAsk && stAsk.band === band, bt = mk('button', 'btn', t('stTake')); bt.type = 'button';
    if (!open) { bt.addEventListener('click', () => { stAsk = { band, pick: ref ? ref.id : null }; renderDest(); }); box.append(bt); return; }
    box.append(mk('p', 'small', t('stAsk')));
    const opts = [...st.filter(a => !is(a)).map(a => [a.id, t('stChange')(invLabel(a), recLb)]), ['new', t('stAdd')(recLb)]], ok = mk('button', 'btn', t('stApply')), no = mk('button', 'btn', t('stCancel')), row = mk('div', 'grow'); ok.type = no.type = 'button';
    if (!opts.some(([v]) => v === stAsk.pick)) stAsk.pick = null; ok.disabled = !stAsk.pick; ok.classList.toggle('on', !!stAsk.pick);   // lit only once there is something to apply
    for (const [v, text] of opts) { const l = mk('label'), x = mk('input'); x.type = 'radio'; x.name = 'stpick' + band; x.value = v; x.checked = stAsk.pick === v; x.addEventListener('change', () => { stAsk.pick = v; ok.disabled = false; ok.classList.add('on'); }); l.append(x, mk('span', null, text)); box.append(l); }
    no.addEventListener('click', () => { stAsk = null; renderDest(); });
    ok.addEventListener('click', () => { const I = inv(), pick = stAsk && stAsk.pick; if (!pick) return;
      if (pick === 'new') { if (I.ants.length >= INV_MAX) { say(t('setFull')(INV_MAX)); return; } I.ants.push({ id: 'a' + Math.random().toString(36).slice(2, 8), band, type: rec.type, tw: rec.tw, h: rec.h }); }
      else { const a = I.ants.find(x => x.id === pick); if (!a) return; a.type = rec.type; a.tw = rec.tw; a.h = rec.h; }
      if (!I.bands.includes(band)) I.bands = bandOrder().filter(q => q === band || I.bands.includes(q));
      stAsk = null; saveProject(); renderStation(); bandButtons(); renderDest(); say(t('stDone')); });
    row.append(ok, no); box.append(row);
  };
  // 3. one card per band: table and curves
  for (const B of R.bands) {
    const cb = wrap(card(t('bandHead')(B.band, fmt(BANDS[B.band], 2)) + ' · ' + t('el_' + (B.type || R.type)))), wb = mk('div', 'scroll'), tb = mk('table'); wb.append(tb); cb.append(wb);
    const fixed = !!B.fixed, ref = refOf(B.band), inst = ref && ref.h != null && !vertT(ref.type) ? ref.h : null, hNowB = inst != null ? inst : hNow; B.nowH = hNowB; B.nowLb = t(inst != null ? 'dInstBar' : 'dNowBar');
    if (B.cands && B.rank && B.rank.length && !fixed) {
      // several towers were tried: first the towers ranked as the only one for everything, then every destination on every tower
      cb.insertBefore(mk('h3', 'sub', t('rkTitle')), wb);
      thead(tb, [[t('scTw')], [t('rkH'), 'n'], [t('scMean'), 'n'], [t('scWorst'), 'n'], ['']]); const rb = tb.createTBody();
      B.rank.forEach((q, n) => { const tr = rb.insertRow(); tdc(tr, q.tw, n ? '' : 'hl'); tdc(tr, hBest(q.i), n ? 'n' : 'n hl'); tdc(tr, fmt(q.mean, 1) + ' dB', 'n'); tdc(tr, `${fmt(q.worst, 1)} dB (${q.code})`, 'n'); tdc(tr, n === 0 ? t('rkBest') : q.mean - B.rank[0].mean < 0.3 ? t('rkEq') : '', 'small'); });
      cb.append(mk('h3', 'sub', t('mxTitle'))); const w2 = mk('div', 'scroll'), mt = mk('table'); w2.append(mt); cb.append(w2);
      thead(mt, [[t('dcDest')], [t('dcAz'), 'n'], ...B.cands.map(cd => [cd.name, 'n']), [t('mxHumps')], [t('mxSpread'), 'n'], ['']]); const mb = mt.createTBody();
      B.rows.forEach((r, k) => {
        const tr = mb.insertRow(), d = S.dests.find(x => x.code === r.code); destCell(tr, r.code, B.band);
        if (!r.fom) { tdc(tr, t(r.none ? 'dNone' : 'dErr'), 'muted').colSpan = B.cands.length + 4; return; }
        const o = onTowers(B, k); tdc(tr, r.az + '°', 'n');
        o.cells.forEach((c, j) => { const td = tdc(tr, c ? `${fmt(c.v, 1)} · ${hBest(c.rec)}` : '—', 'n' + (!c ? '' : c === o.best ? ' hl' : c.v >= o.top - 0.5 ? ' eq' : ' muted')); if (c) td.title = t('dcRange') + ': ' + humpText(B.cands[j].foms[k]); });
        tdc(tr, humpText(B.cands.find(cd => cd.id === o.best.id).foms[k]), 'small');
        tdc(tr, o.spread < 0.5 ? t('mxSame') : fmt(o.spread, 1) + ' dB', 'n');
        const bt = mk('button', 'btn x', t('dcSee')); bt.type = 'button';
        bt.addEventListener('click', () => { if (!d) return; if (B.type && B.type !== S.ant.type) { Object.keys(BANDS).forEach(typeOf); S.ant.type = B.type; }
          S.az = r.az; S.ant.band = B.band; S.ant.tw = o.best.id; S.aoa = { name: d.name, title: d.title, bands: d.bands }; S.ant.h = hs[o.best.rec]; syncInputs(); patControls(); showTab('terrain'); update(true); });
        tdc(tr).append(bt);
      });
      cb.append(mk('p', 'small muted', t('mxNote')));
    } else {
    const anyTw = B.rows.some(r => r.tw), hfCol = B.rows.some(r => r.fom && r.fomH && fomDiff(r.fom[r.rec], r.fomH[r.rec]));
    thead(tb, [[t('dcDest')], ...(anyTw ? [[t('scTw')]] : []), [t('dcAz'), 'n'], [t('dcBest'), 'n'], [t('dcFom'), 'n', t('fomTip')], ...(hfCol ? [[t('ctFomH'), 'n', t('ttFomH')]] : []), [t('dcRange'), 'n'], [t(inst != null ? 'dcInst' : 'dcNow')(fmt(hNowB, 1)), 'n'], [t('dcFlat'), 'n', t('fomTip')], [t('cEff'), 'n', t('effTip')], ['']]); const body = tb.createTBody();
    for (const r of B.rows) {
      const tr = body.insertRow(), d = S.dests.find(x => x.code === r.code); destCell(tr, r.code, B.band);
      if (!r.fom) { tdc(tr, t(r.none ? 'dNone' : 'dErr'), 'muted').colSpan = (anyTw ? 9 : 8) + (hfCol ? 1 : 0); continue; }
      if (anyTw) tdc(tr, r.tw || '');
      const near = hs.reduce((q, h, i) => (Math.abs(h - hNowB) < Math.abs(hs[q] - hNowB) ? i : q), 0), inRange = hNowB >= hs[0] - 0.01 && hNowB <= hs[hs.length - 1] + 0.01;
      tdc(tr, r.az + '°', 'n'); tdc(tr, fixed ? fxText(B) : hBest(r.rec), fixed ? 'n' : 'n hl'); tdc(tr, fmt(r.fom[r.rec], 1) + ' dBi', 'n'); if (hfCol) tdc(tr, r.fomH && r.fomH[r.rec] > -99 ? fmt(r.fomH[r.rec], 1) + ' dBi' : '—', 'n');
      tdc(tr, fixed ? '—' : humpText(r.fom), 'small');
      tdc(tr, fixed || !inRange ? '—' : `${fmt(r.fom[near], 1)} dBi (${signed1(r.fom[near] - r.fom[r.rec])})`, 'n'); tdc(tr, fmt(r.flat, 1) + ' dBi', 'n'); tdc(tr, signed1(r.fom[r.rec] - r.flat) + ' dB', 'n');
      const bt = mk('button', 'btn x', t('dcSee')); bt.type = 'button';
      bt.addEventListener('click', () => { if (!d) return;
        // the Terrain tab takes the antenna of this band; the other bands keep theirs
        if (B.type && B.type !== S.ant.type) { Object.keys(BANDS).forEach(typeOf); S.ant.type = B.type; }
        S.az = r.az; S.ant.band = B.band; if (r.twId != null) S.ant.tw = r.twId; S.aoa = { name: d.name, title: d.title, bands: d.bands }; if (!fixed) S.ant.h = hs[r.rec]; syncInputs(); patControls(); showTab('terrain'); update(true); });
      tdc(tr).append(bt);
    }
    if (B.comp && !fixed) { const tr = body.insertRow(); tr.className = 'comp'; tdc(tr, t(B.comp.tw && B.cands ? 'dCompT' : 'dComp')); if (anyTw) tdc(tr, B.comp.tw || (B.rows.find(r => r.tw) || {}).tw || ''); tdc(tr, '—', 'n'); tdc(tr, hBest(B.comp.i), 'n hl'); tdc(tr, B.comp.tw && B.cands ? t('dSingleT')(B.comp.tw, fmt(B.comp.mean, 1), fmt(B.comp.worst, 1), B.comp.code) : t(weighted ? 'dCompInfoW' : 'dCompInfo')(fmt(B.comp.mean, 1), fmt(B.comp.worst, 1), B.comp.code)).colSpan = 6 + (hfCol ? 1 : 0); }
    if (B.rows.some(r => r.fom)) cb.append(mk('p', 'small muted', t(hfCol ? 'fomTwo' : 'fomSame')));
    { const st = B.rows.filter(r => r.fom && r.steep).map(r => r.code + (r.tw ? ' (' + r.tw + ')' : '')); if (st.length) cb.append(mk('p', 'steepw', t('steepW')(t('steepTo')(st.join(', '))))); }
    if (!fixed && B.rows.some(r => r.fom && lowAnt(B.type || R.type, B.band, hs[r.rec]))) cb.append(mk('p', 'small muted lowh', t('lowSweep')));
    }
    stBlock(cb, B);
    if (!fixed && hs.length > 1 && B.rows.some(r => r.fom)) {
      const sh = mk('div', 'sheet'), svg = el('svg', { viewBox: '0 0 900 260', width: '100%', role: 'img', 'aria-label': t('hSweep') }), lg = mk('div', 'legend'); sh.append(svg); cb.append(sh, lg);
      drawSweep(svg, lg, B, hs, Math.round((cb.classList.contains('pop') ? cb.clientWidth - 4 : out.clientWidth) - 40) || 900);
    }
  }
  popSync();
}
function drawSweep(svg, lg, B, hs, width) {
  const rows = B.rows.filter(r => r.fom), PW = Math.max(420, width), PH = popH(svg, 260), m = { l: 62, r: 16, t: 14, b: 40 }; svg.setAttribute('viewBox', `0 0 ${PW} ${PH}`);
  const top = Math.ceil(Math.max(...rows.map(r => r.fom[r.ib])) + 0.5), lo = top - 10, h0 = hs[0], h1 = hs[hs.length - 1];
  const X = h => m.l + (PW - m.l - m.r) * (h - h0) / (h1 - h0), Y = v => m.t + (PH - m.t - m.b) * (top - Math.max(lo, v)) / (top - lo);
  for (let v = lo; v <= top; v += 2) { svg.append(el('line', { x1: m.l, x2: PW - m.r, y1: Y(v), y2: Y(v), stroke: 'var(--soft)' })); svg.append(el('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12 }, fmt(v))); }
  const xs = niceStep(h1 - h0, 8); for (let v = Math.ceil(h0 / xs) * xs; v <= h1 + 1e-9; v += xs) { svg.append(el('line', { x1: X(v), x2: X(v), y1: PH - m.b, y2: PH - m.b + 5, stroke: 'var(--muted)' })); svg.append(el('text', { x: X(v), y: PH - m.b + 19, 'text-anchor': 'middle', 'font-size': 12 }, fmt(v))); }
  const hN = B.nowH != null ? B.nowH : S.ant.h; if (hN >= h0 && hN <= h1) { svg.append(el('line', { x1: X(hN), x2: X(hN), y1: m.t, y2: PH - m.b, stroke: 'var(--muted)', 'stroke-dasharray': '3 4' })); svg.append(el('text', { x: X(hN) + 4, y: m.t + 10, 'font-size': 11, style: 'fill:var(--muted)' }, B.nowLb || t('dNowBar'))); }
  if (B.comp) svg.append(el('line', { x1: X(hs[B.comp.i]), x2: X(hs[B.comp.i]), y1: m.t, y2: PH - m.b, stroke: 'var(--ok)', 'stroke-width': 1.5 }));
  rows.forEach((r, k) => {
    const col = DCOL[k % DCOL.length], dash = DDASH[k % DDASH.length];
    svg.append(el('path', { d: hs.map((h, i) => (i ? 'L' : 'M') + X(h).toFixed(1) + ' ' + Y(r.fom[i]).toFixed(1)).join(''), fill: 'none', stroke: col, 'stroke-width': 2, 'stroke-dasharray': dash, 'stroke-linejoin': 'round' }));
    svg.append(el('circle', { cx: X(hs[r.rec]), cy: Y(r.fom[r.rec]), r: 4, fill: col }));
    if (r.ib !== r.rec) svg.append(el('circle', { cx: X(hs[r.ib]), cy: Y(r.fom[r.ib]), r: 4, fill: 'none', stroke: col, 'stroke-width': 1.5 }));
    const it = mk('span'), sw = mk('i'); sw.style.borderTopColor = col; if (dash) sw.style.borderTopStyle = 'dashed'; it.append(sw, r.code); lg.append(it);
  });
  svg.append(el('line', { x1: m.l, x2: PW - m.r, y1: PH - m.b, y2: PH - m.b, stroke: 'var(--muted)' }));
  svg.append(el('text', { x: (m.l + PW - m.r) / 2, y: PH - 6, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:var(--muted)' }, t('pH')));
  svg.append(el('text', { x: 14, y: (m.t + PH - m.b) / 2, 'text-anchor': 'middle', 'font-size': 12, style: 'fill:var(--muted)', transform: `rotate(-90 14 ${(m.t + PH - m.b) / 2})` }, t('tFom') + ' (dBi)'));
}
if (window.ResizeObserver) { let lw = 0; new ResizeObserver(() => { const w = Math.round($('dOut').clientWidth); if (w !== lw) { lw = w; if (!$('tabDest').hidden && destRes && !destBusy) renderDest(); } }).observe($('dOut')); }

/* ---------- pop out: any card to full screen and back ---------- */
var popKey = '';
function popSync() { const on = !!document.querySelector('.card.pop'); document.body.classList.toggle('haspop', on); if (!on) popKey = '';
  $$('.outbtn').forEach(b => { b.title = t('outOpen'); b.setAttribute('aria-label', b.title); }); outTitles();
  $$('.popbtn:not(.outbtn)').forEach(b => { const o = b.closest('.card').classList.contains('pop'); b.textContent = o ? '✕' : '⤢'; b.title = t(o ? 'popIn' : 'popOut'); b.setAttribute('aria-label', b.title); }); }
function popToggle(card) {
  const on = !card.classList.contains('pop'); document.querySelectorAll('.card.pop').forEach(c => c.classList.remove('pop'));
  if (on) card.classList.add('pop'); popKey = on ? card.dataset.pop || '' : ''; popSync(); printRedraw(); if (on) card.scrollTop = 0;
}
function popButton(card) { const h = card.querySelector(':scope > .head'); if (!h || h.querySelector('.popbtn')) return; const b = mk('button', 'popbtn', '⤢'); b.type = 'button'; b.title = t('popOut'); b.setAttribute('aria-label', b.title); b.addEventListener('click', () => popToggle(card)); h.append(b); }
document.querySelectorAll('section.card').forEach(popButton);
/* ---------- a card in a window of its own (a second monitor). The card is moved, not copied: this page keeps drawing it ---------- */
const OUT_DEF = {
  pat: { title: 'hPat', w: 1000, h: 900, node: () => $('pchart').closest('section.card'), host: n => n.querySelector(':scope > .head'), redraw: () => renderPattern() },
  lobe: { title: 'v3ChT', w: 900, h: 900, node: () => $('v3Tab'), host: () => $('v3TabTop'), first: true, redraw: () => { v3Lay(); if (!$('tab3d').hidden) v3Draw(); lobeChartAll(); } }
};
function outTitles() { for (const o of Object.values(OUT)) { try { o.win.document.title = t(o.title) + ' · ' + (curProj() ? curProj().name : ''); } catch (e) {} } }
function outOpen(key) {
  const D = OUT_DEF[key]; if (OUT[key]) { try { OUT[key].win.focus(); } catch (e) {} return; }
  let g = {}; try { g = JSON.parse(localStorage.getItem('ta-out-' + key)) || {}; } catch (e) {}
  const w = window.open('', 'ta-out-' + key + '-' + Date.now(), 'popup=yes,width=' + (g.w || D.w) + ',height=' + (g.h || D.h) + (g.x != null ? ',left=' + g.x + ',top=' + g.y : ''));
  if (!w) { say(t('outBlocked')); return; }
  const d = w.document; d.open(); d.write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title></title></head><body class="outwin"></body></html>'); d.close();
  d.documentElement.lang = lang; if (document.documentElement.dataset.theme) d.documentElement.dataset.theme = document.documentElement.dataset.theme;
  for (const x of document.querySelectorAll('head style, head link[rel=stylesheet]')) d.head.append(x.cloneNode(true));
  const node = D.node(), mark = document.createComment('out ' + key), bar = mk('div', 'outbar'), back = mk('button', 'btn x', t('outBack'));
  if (node.classList.contains('pop')) popToggle(node);
  back.dataset.i = 'outBack'; back.type = 'button'; back.id = 'outBack'; back.addEventListener('click', () => outClose(key)); bar.append(back);
  node.before(mark); d.body.append(bar, node); OUT[key] = { win: w, node, mark, title: D.title };
  outTitles();
  d.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-help]'); if (!b) return; e.preventDefault(); const dlg = $('helpDlg'); d.body.append(dlg); dlg.addEventListener('close', () => document.body.append(dlg), { once: true }); helpOpen(b.dataset.help); });
  w.addEventListener('resize', () => { if (OUT[key]) D.redraw(); }); w.addEventListener('pagehide', () => outClose(key, true));
  D.redraw();
}
// back to its place in this page: asked from the window, or because the window was closed
function outClose(key, gone) {
  const o = OUT[key]; if (!o) return; delete OUT[key];
  try { const w = o.win; localStorage.setItem('ta-out-' + key, JSON.stringify({ x: w.screenX, y: w.screenY, w: w.innerWidth, h: w.innerHeight })); } catch (e) {}
  try { const dlg = o.win.document.getElementById('helpDlg'); if (dlg) { if (dlg.open) dlg.close(); document.body.append(dlg); } } catch (e) {}
  o.mark.replaceWith(o.node); if (!gone) { try { o.win.close(); } catch (e) {} }
  OUT_DEF[key].redraw();
}
for (const key of Object.keys(OUT_DEF)) { const D = OUT_DEF[key], host = D.host(D.node()), b = mk('button', 'popbtn outbtn', '⧉'); b.type = 'button'; b.dataset.out = key; b.title = t('outOpen'); b.setAttribute('aria-label', b.title); b.addEventListener('click', () => outOpen(key)); if (D.first) host.prepend(b); else host.append(b); }
setInterval(() => { for (const k of Object.keys(OUT)) if (OUT[k].win.closed) outClose(k, true); }, 800);      // a window closed without telling
window.addEventListener('pagehide', () => { for (const k of Object.keys(OUT)) outClose(k); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { const c = document.querySelector('.card.pop'); if (c) popToggle(c); } });

/* ---------- full report: recommendation, terrain towards each destination, per-band detail ---------- */
// Ground that rises behind the antenna. The full-wave method only knows the terrain in front, so a hill or a cliff at the back
// is not in the pattern: worth a warning when the antenna also radiates backwards (dipole, single vertical), and for a
// directional one (Yagi, 4 Square) only when the wall is high. Horizon seen from the antenna, looking back, within 2 km.
const BACK_LIM = ty => (/^y\d|^sq$/.test(ty) ? 15 : 5);
function backRise(P0h, PB, hc) { let ang = 0, d = 0; for (const q of PB || []) { const x = Math.abs(q.d); if (x > 2000 || x < 1) continue; const a = Math.atan2(q.h - (P0h + hc), x) * 180 / Math.PI; if (a > ang) { ang = a; d = x; } } return { ang, d }; }
function backCheck() {
  { const L = antList().map((A, i) => { if (!usePE(A) || !profile) return null; const T = twOf(A), e = T ? towerProfile(T) : null, D = T ? (e && e.data) : { P: profile, PB: profileBack }; if (!D) return null; const b = backRise(D.P[0].h, D.PB, elHeight(A)); return b.ang >= BACK_LIM(A.type) ? t('backOne')(i + 1, fmt(b.ang), fmt(Math.round(b.d / 10) * 10), !/^y\d|^sq$/.test(A.type)) : null; }).filter(Boolean);
    // a tall antenna needs a long profile (the ground that reflects towards 2 degrees is at 29 times the height) and, counted in
    // wavelengths, gives lobes finer than the 1.25 degree window of the pattern; above 6 wavelengths nothing has been validated
    const lam = 299.792458 / elFreq(), W = antList().map((A, i) => { const a = TA_ENGINE.ANTENNAS[A.type]; if (!profile || a.pol !== 'h') return null; const hc = elHeight(A), need = hc / Math.tan(2 * Math.PI / 180), o = [];
      if (need > S.dist * 1000 * 1.02) o.push(t('tallShort')(fmt(Math.min(50, Math.ceil(need / 500) / 2), 1), fmt(hc)));
      if (hc / lam > 6) o.push(t('tallFine')(fmt(hc / lam, 1), fmt(57.3 * lam / (2 * hc), 1)));
      return o.length ? t('tallAnt')(i + 1) + ' ' + o.join(' ') : null; }).filter(Boolean);
    const all = (L.length ? [t('backWarn') + ' ' + L.join(' ')] : []).concat(W);
    $('backWarn').hidden = !all.length; $('backWarn').textContent = all.join(' '); }
}
function terrainFacts(P) {
  const h0 = P[0].h, at = dist => { const q = P.find(v => v.d >= dist) || P[P.length - 1]; return Math.atan2(q.h - h0, q.d) * 180 / Math.PI; };
  let hor = -90, dh = 0; for (let i = 1; i < P.length; i++) { const a = Math.atan2(P[i].h - drop(P[i].d) - (h0 + 20), P[i].d) * 180 / Math.PI; if (a > hor) { hor = a; dh = P[i].d; } }
  const ks = GEO.firstSea(P.map(q => q.h));
  return { s500: at(500), s2k: at(2000), hor, dh, sea: ks >= 0 ? P[ks].d : null };
}
function reportProfile(P, az) {
  const W = 700, H = 130, m = { l: 46, r: 8, t: 8, b: 22 }, D = P[P.length - 1].d, lo = Math.min(...P.map(q => q.h)), hi = Math.max(...P.map(q => q.h)), span = Math.max(40, hi - lo), y0 = lo - span * 0.05, y1 = y0 + span * 1.15;
  const X = d => m.l + (W - m.l - m.r) * d / D, Y = h => m.t + (H - m.t - m.b) * (y1 - h) / (y1 - y0), svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': 'profile ' + az });
  const path = P.map((q, i) => (i ? 'L' : 'M') + X(q.d).toFixed(1) + ' ' + Y(q.h).toFixed(1)).join('');
  svg.append(el('path', { d: path + `L${X(D)} ${H - m.b}L${X(0)} ${H - m.b}Z`, fill: 'var(--accent)', 'fill-opacity': .18 }), el('path', { d: path, fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.6 }));
  svg.append(el('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: 'var(--muted)' }), el('circle', { cx: X(0), cy: Y(P[0].h), r: 3.5, fill: 'var(--hot)' }));
  const xs = niceStep(D / 1000, 7); for (let v = 0; v <= D / 1000 + 1e-9; v += xs) svg.append(el('text', { x: X(v * 1000), y: H - 6, 'text-anchor': 'middle', 'font-size': 11 }, fmt(v, xs < 1 ? 1 : 0) + ' km'));
  for (const v of [lo, hi]) svg.append(el('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 11 }, fmt(v)));
  return svg;
}
/* ---------- guided report: the station as it is (towers, antennas, heights), evaluated towards every destination ---------- */
const inv = () => { if (!S.inv || !Array.isArray(S.inv.ants)) S.inv = { bands: [], ants: [], combos: [] }; return S.inv; };
const gNum = a => inv().ants.filter(x => x.band === a.band).indexOf(a) + 1;
const gHtxt = (type, h, undec) => (type === 'vg' ? t('gGnd') : isVE(type) ? t('gBase')(fmt(Math.min(VE_MAX, h), 1)) : undec ? t('gRec')(fmt(h, 1)) : fmt(h, 1) + ' m');
// antennas that can be stacked: horizontal, fixed height, on one known place and band
const gGroups = () => { const m = new Map(); for (const a of inv().ants) { if (!inv().bands.includes(a.band) || vertT(a.type) || a.h == null || a.tw === 'best') continue; const k = (twOf(a) ? a.tw : '') + '|' + a.band; if (!m.has(k)) m.set(k, []); m.get(k).push(a); } return [...m].filter(([, L]) => L.length > 1); };
const gSubsets = L => { const out = []; for (let mask = 1; mask < (1 << L.length) - 1; mask++) { const s = L.filter((_, i) => mask >> i & 1); if (s.length > 1) out.push(s); } return out.sort((x, y) => x.length - y.length); };
let gRunId = 0, gBusy = false, gRes = null;
// The antennas of the Station: the table where each one gets its band, type, place and height. Shown in the Station tab.
function invCard(c, save) {
  const I = inv(), wrap = mk('div', 'scroll'), tb = mk('table', 'gtab'); wrap.append(tb);
  if (!I.ants.length) c.append(mk('p', 'muted', t('gNoAnts')));
  else { thead(tb, [['#'], [t('gcBand')], [t('gcAnt')], [t('gcPlace')], [t('gcH')], [t('gcUndec')], ['']]); const body = tb.createTBody();
    for (const a of I.ants) { const tr = body.insertRow(), v = vertT(a.type); if (!I.bands.includes(a.band)) tr.className = 'off';
      tdc(tr, String(gNum(a)));
      const sb = mk('select'); sb.append(...bandOrder().map(b => new Option(b + ' m', b))); sb.value = a.band; sb.addEventListener('change', () => { a.band = sb.value; if (!I.bands.includes(a.band)) I.bands = bandOrder().filter(q => q === a.band || I.bands.includes(q)); save(); }); tdc(tr).append(sb);
      const sy = mk('select'); sy.append(...EL.map(k => new Option(t('el_' + k), k))); sy.value = a.type; sy.addEventListener('change', () => { a.type = sy.value; if (vertT(a.type)) a.h = isVE(a.type) ? Math.min(VE_MAX, a.h == null ? 3 : a.h) : 0; else if (a.h === 0) a.h = 20; save(); }); tdc(tr).append(sy);
      const sp = mk('select'); sp.append(new Option(t('twSite'), ''), ...towers().map(T => new Option(twName(T), T.id)), new Option(t('gUndecP'), 'best')); sp.value = a.tw === 'best' ? 'best' : twOf(a) ? a.tw : ''; sp.addEventListener('change', () => { a.tw = sp.value; save(); }); tdc(tr).append(sp);
      const ih = mk('input'); ih.type = 'number'; ih.min = isVE(a.type) ? 0 : 1; ih.max = isVE(a.type) ? VE_MAX : H_MAX; ih.step = 0.5; ih.value = a.h == null || a.type === 'vg' ? '' : a.h; ih.disabled = a.type === 'vg' || a.h == null; ih.addEventListener('change', () => { a.h = Math.min(+ih.max, Math.max(+ih.min, +ih.value || 0)); save(); }); tdc(tr).append(ih);
      const cu = mk('input'); cu.type = 'checkbox'; cu.checked = !v && a.h == null; cu.disabled = v; cu.addEventListener('change', () => { a.h = cu.checked ? null : 20; save(); }); tdc(tr).append(cu);
      const del = mk('button', 'btn x', '×'); del.type = 'button'; del.addEventListener('click', () => { I.ants = I.ants.filter(x => x !== a); save(); }); tdc(tr).append(del); }
    c.append(wrap); }
  const row = mk('div', 'grow'), b1 = mk('button', 'btn', t('gAdd')); b1.type = 'button';
  const add = (band, type, tw, h) => { if (I.ants.length >= INV_MAX) return; I.ants.push({ id: 'a' + Math.random().toString(36).slice(2, 8), band, type, tw: tw || '', h }); if (!I.bands.includes(band)) I.bands = bandOrder().filter(q => q === band || I.bands.includes(q)); };
  b1.addEventListener('click', () => { const L = I.ants[I.ants.length - 1]; add(L ? L.band : I.bands[0] || S.ant.band, L ? L.type : 'y3', L ? L.tw : '', L ? (L.h == null ? null : vertT(L.type) ? L.h : Math.min(H_MAX, L.h + 10)) : 20); save(); });
  row.append(b1); c.append(row, mk('p', 'small muted', t('gAntsNote')));
}
function renderStation() { const h = $('stInv'); if (!h || $('tabPlan').hidden) return; h.replaceChildren(); invCard(h, () => { saveProject(); renderStation(); bandButtons(); }); }
function renderGuide() {
  const I = inv(), out = $('gOut'); out.replaceChildren();
  const save = () => { saveProject(); renderGuide(); };
  const card = (n, title) => { const c = mk('section', 'card'), h = mk('div', 'head'); h.append(mk('h2', null, (n ? n + '. ' : '') + title)); c.append(h); out.append(c); return c; };
  card(0, t('gTitle')).append(mk('p', 'note', t('gIntro')));
  // 1. bands
  { const c = card(1, t('gBands')), bx = mk('div', 'gchk');
    for (const b of bandOrder()) { const l = mk('label', 'inline'), x = mk('input'); x.type = 'checkbox'; x.checked = I.bands.includes(b); x.addEventListener('change', () => { I.bands = bandOrder().filter(q => (q === b ? x.checked : I.bands.includes(q))); save(); }); l.append(x, mk('span', null, b + ' m')); bx.append(l); }
    const lk = mk('p', 'small'), a1 = mk('a', null, t('gAll')), a2 = mk('a', null, t('gNone')); a1.href = a2.href = '#'; a1.addEventListener('click', e => { e.preventDefault(); I.bands = bandOrder(); save(); }); a2.addEventListener('click', e => { e.preventDefault(); I.bands = []; save(); }); lk.append(a1, ' · ', a2); c.append(bx, lk); }
  // 2. places
  { const c = card(2, t('gPlaces')), TL = towers(), b = mk('button', 'btn', t('gGoPlan')); b.type = 'button'; b.style.justifySelf = 'start'; b.addEventListener('click', () => showTab('plan'));
    c.append(mk('p', null, TL.length ? TL.map(twName).join(' · ') : t('gNoPlaces'))); if (TL.length) c.append(mk('p', 'small muted', t('gSiteToo'))); c.append(b); }
  // 3. antennas: entered in the Station tab; here, how many there are on each band
  { const c = card(3, t('gAnts')), b = mk('button', 'btn', t('gGoPlan')), per = bandOrder().map(q => [q, I.ants.filter(a => a.band === q).length]).filter(([, n]) => n); b.type = 'button'; b.style.justifySelf = 'start'; b.addEventListener('click', () => showTab('plan'));
    c.append(mk('p', I.ants.length ? null : 'muted', I.ants.length ? t('gInvSum')(I.ants.length, per.map(([q, n]) => `${q} m: ${n}`).join(' · ')) : t('gNoAnts')), mk('p', 'small muted', t('gInvWhere')), b); }
  // 4. stacks
  { const c = card(4, t('gStacks')), G = gGroups(); I.combos = (I.combos || []).filter(s => G.some(([, L]) => s.split('+').every(id => L.some(a => a.id === id))));
    if (!G.length) c.append(mk('p', 'muted', t('gNoStacks')));
    for (const [k, L] of G) { const [pid, band] = k.split('|'), T = towers().find(x => x.id === pid), p = mk('p');
      p.append(mk('b', null, `${T ? twName(T) : t('twSite')} · ${band} m: `), L.map(a => `${gNum(a)} (${t('el_' + a.type)}, ${fmt(a.h, 1)} m)`).join(' · ') + ' — ' + t('gStackDef')); c.append(p);
      if (L.length > 2) { const bx = mk('div', 'gchk'); bx.append(mk('span', 'small muted', t('gStackMore')));
        for (const s of gSubsets(L)) { const key = s.map(a => a.id).sort().join('+'), l = mk('label', 'inline'), x = mk('input'); x.type = 'checkbox'; x.checked = I.combos.includes(key); x.addEventListener('change', () => { I.combos = x.checked ? [...I.combos, key].slice(0, 12) : I.combos.filter(q => q !== key); save(); }); l.append(x, mk('span', null, s.map(gNum).join(' + '))); bx.append(l); }
        c.append(bx); } } }
  // 5. destinations
  { const c = card(5, t('gDests')), b = mk('button', 'btn', t('gLoad')), fi = mk('input'); b.type = 'button'; b.style.justifySelf = 'start'; fi.type = 'file'; fi.multiple = true; fi.accept = '.prn,.PRN'; fi.hidden = true;
    b.addEventListener('click', () => fi.click()); fi.addEventListener('change', async () => { await loadPRNs(fi.files); renderGuide(); });
    if (!S.dests.length) c.append(mk('p', 'muted', t('gNoDests')));
    else { const wrap = mk('div', 'scroll'), tb = mk('table', 'gtab'); wrap.append(tb); thead(tb, [[t('dcDest')], [t('dcAz')], [t('dcW')], [t('gcBand')]]); const body = tb.createTBody();
      for (const d of S.dests) { const tr = body.insertRow(); tdc(tr, destLabel(d) || d.title || d.code);
        const ia = mk('input'); ia.type = 'number'; ia.min = 0; ia.max = 359; ia.value = d.az; ia.addEventListener('change', () => { d.az = ((Math.round(+ia.value || 0) % 360) + 360) % 360; d.edited = true; save(); }); tdc(tr).append(ia);
        const iw = mk('input'); iw.type = 'number'; iw.min = 0; iw.max = 10; iw.value = d.w == null ? 1 : d.w; iw.addEventListener('change', () => { d.w = Math.round(Math.min(10, Math.max(0, +iw.value || 0))); save(); }); tdc(tr).append(iw);
        tdc(tr, bandOrder().filter(q => hasData(d, q)).map(q => q + ' m').join(' · '), 'small muted'); }
      c.append(wrap); }
    c.append(b, fi, mk('p', 'small muted', t('gDestNote'))); }
  // 6. generate
  { const c = card(6, t('gGen')), row = mk('div', 'grow'), b = mk('button', 'btn on', t(gBusy ? 'gStop' : 'gRun')), st = mk('p', 'readout'); b.type = 'button'; st.id = 'gStatus';
    b.addEventListener('click', () => { if (gBusy) { gRunId++; gBusy = false; renderGuide(); } else runGuide(); }); row.append(b);
    { const c7 = card(7, t('gSavedT')), host = mk('div'); host.id = 'gSaved'; const lb = mk('button', 'btn', t('gLoadR')), fi = mk('input'), lm = mk('span', 'small muted'); lb.type = 'button'; lb.style.justifySelf = 'start'; fi.type = 'file'; fi.multiple = true; fi.accept = '.html,.htm,text/html'; fi.hidden = true; lm.style.marginLeft = '10px'; lb.addEventListener('click', () => fi.click());
      fi.addEventListener('change', async () => { let ok = 0, bad = 0; for (const f of fi.files) { let r = false; try { r = await repImport(f); } catch (e) {} if (r) ok++; else bad++; } fi.value = ''; lm.textContent = t('gLoaded')(ok, bad); repList(); });
      const lrow = mk('div'); lrow.append(lb, fi, lm); c7.append(host, lrow, mk('p', 'small muted', t('gSavedNote') + (window.showSaveFilePicker ? '' : ' ' + t('gNoPick')))); out.insertBefore(c, c7); repList(); }
    c.append(mk('p', S.ant.method === 'ray' ? 'gwarnS' : 'small muted', t('gMeth')(t('m_' + (S.ant.method === 'ray' ? 'ray' : 'pe'))) + (S.ant.method === 'ray' ? ' ' + t('gRayWarn') : '')), row, st, mk('p', 'note', t('bigNote'))); }
}
async function runGuide() {
  const I = inv(), id = ++gRunId, ANT = TA_ENGINE.ANTENNAS, t0 = Date.now(), st = m => { const e = $('gStatus'); if (e) e.textContent = m; };
  const dests = S.dests.filter(d => (d.w == null ? 1 : d.w) > 0), bands = bandOrder().filter(b => I.bands.includes(b) && I.ants.some(a => a.band === b) && dests.some(d => hasData(d, b)));
  if (!dests.length || !bands.length) { st(t('gNeed')); return; }
  gBusy = true; renderGuide();
  const hs = sweepHeights(), profs = new Map(), placeOf = pid => (pid ? towers().find(T => T.id === pid) : null), pname = pid => (placeOf(pid) ? twName(placeOf(pid)) : t('twSite'));
  const prof = async (pid, d) => { const k = pid + '|' + d.code; if (!profs.has(k)) { const T = placeOf(pid); st(t('gProf')(pname(pid) + ' → ' + d.code, profs.size + 1)); let v = null; try { v = await (T ? fetchProfile(d.az, T.lat, T.lon) : fetchProfile(d.az)); } catch (e) {} profs.set(k, v); } return profs.get(k); };
  const runs = async (type, band, pf, heights, tag) => { const a = ANT[type];
    if (usePE({ type })) { const raw = peProfile(pf.P), jobs = heights.map(h => ({ ...raw, h: centreAt(h, band, type), fMHz: BANDS[band], angles: G_PE, pol: a.pol }));
      const res = await peBatch(jobs, type, n => st(t('gCalc')(tag, n, jobs.length)), () => id === gRunId); if (!res || id !== gRunId) return null;
      return res.map(r => { const n = r.re.length, field = new Array(n), phasor = new Array(n); for (let i = 0; i < n; i++) { field[i] = Math.hypot(r.re[i], r.im[i]); phasor[i] = [r.re[i], r.im[i]]; } return { field, phasor }; }); }
    const g = engineProfile(pf.P, pf.PB, tolOf(band)), out = [];
    for (const [i, h] of heights.entries()) { const r = TA_ENGINE.elevationPattern({ xs: g.xs, zs: g.zs, grounds: g.grounds, h: centreAt(h, band, type), fMHz: BANDS[band], pol: a.pol, pattern: a.pattern, angles: G_PE }); out.push({ field: r.field, phasor: r.phasor }); st(t('gCalc')(tag, i + 1, heights.length)); await new Promise(r2 => setTimeout(r2)); if (id !== gRunId) return null; }
    return out; };
  // The part above 35.5 degrees, for one height: rays over the profile. With the full wave, simplified to a sixteenth of a wavelength;
  // with the ray method, the rays of that method all the way. Joined to the part below by join90, as in the Terrain tab.
  const highOf = (type, band, pf) => { const a = ANT[type], pe = usePE({ type }), g0 = pe ? null : engineProfile(pf.P, pf.PB, tolOf(band));
    return h => { const g = g0 || engineProfile(pf.P, pf.PB, { h: centreAt(h, band, type), lam: lamOf(band) }); return TA_ENGINE.elevationPattern({ xs: g.xs, zs: g.zs, grounds: g.grounds, h: centreAt(h, band, type), fMHz: BANDS[band], pol: a.pol, pattern: a.high, angles: G_HI }); }; };
  // every height of the sweep from a few runs (the far field is band-limited in the antenna height: see the Destinations tab)
  const sweep = async (type, band, pf, tag) => {
    const a0 = hs[0], a1 = hs[hs.length - 1], wL = 2 * Math.PI / lamOf(band) * Math.sin(35 * Math.PI / 180) * (a1 - a0) / 2, n = Math.ceil(wL + 2.5 * Math.cbrt(wL) + 3), interp = usePE({ type }) && hs.length > n + 1;
    const nodes = interp ? Array.from({ length: n }, (_, j) => (a0 + a1) / 2 + (a1 - a0) / 2 * Math.cos((2 * j + 1) * Math.PI / (2 * n))) : hs, wts = nodes.map((_, j) => (j % 2 ? -1 : 1) * Math.sin((2 * j + 1) * Math.PI / (2 * n)));
    const R = await runs(type, band, pf, nodes, tag); if (!R) return null;
    return i => { if (!interp) return R[i]; const c = nodes.map((hn, j) => wts[j] / (hs[i] - hn || 1e-12)), na = G_PE.length, field = new Array(na), phasor = new Array(na); let den = 0; for (const v of c) den += v;
      for (let x = 0; x < na; x++) { let re = 0, im = 0; for (let j = 0; j < c.length; j++) { re += c[j] * R[j].phasor[x][0]; im += c[j] * R[j].phasor[x][1]; } phasor[x] = [re / den, im / den]; field[x] = Math.hypot(re, im) / Math.abs(den); } return { field, phasor }; };
  };
  // curves of 360 points (0.25 to 90 degrees). fomC: the figure the report ranks by (1 to 90 degrees); fomH: the one of HFTA (1 to 35)
  const fomC = (curve, pct) => { const v = fomFull(curve, pct); return v == null ? -99 : v; }, fomH = (curve, pct) => { const v = fomHfta(curve, pct); return v == null ? -99 : v; };
  const recOf = f => { const mx = Math.max(...f); let i = f.findIndex(v => v >= mx - 0.5); while (i < f.length - 1 && f[i + 1] > f[i]) i++; return i; };
  const out = { bands: [], dests, hs, profs, pname, method: S.ant.method === 'ray' ? 'ray' : 'pe' };
  for (const band of bands) {
    const B = { band, dests: [] }, ants = I.ants.filter(a => a.band === band); out.bands.push(B);
    for (const d of dests) { if (!hasData(d, band)) continue; const pct = d.bands[band], D = { d, opts: [], places: [] }; B.dests.push(D);
      for (const a of ants) { const A = ANT[a.type], v = vertT(a.type), n = gNum(a), tag = `${band} m · ${d.code} · ${n}`;
        let cands = a.tw === 'best' ? bestPlaces(a.type).map(T => T.id) : [placeOf(a.tw) ? a.tw : '']; if (!cands.length) cands = [''];
        const tried = [];
        for (const pid of cands) { const pf = await prof(pid, d); if (id !== gRunId) return; if (!pf) continue;
          let cur = null, ref = null, undec = false;
          const high = highOf(a.type, band, pf);
          if (!v) { const at = await sweep(a.type, band, pf, tag + (cands.length > 1 ? ' · ' + pname(pid) : '')); if (!at) return;
            const ach = new Array(FOM_TOP + 1).fill(-99), foms = hs.map((h, i) => { const c = avg90(join90(at(i).field, high(h).field), A.gain); for (let q = 1; q <= FOM_TOP; q++) ach[q] = Math.max(ach[q], c[q * 4 - 1]); return fomC(c, pct); }), rec = recOf(foms); ref = { h: hs[rec], fom: foms[rec], ach, foms };
            if (a.h == null) { cur = { ...at(rec), h: hs[rec] }; undec = true; } }
          if (!cur) { const h = v ? (isVE(a.type) ? Math.min(VE_MAX, a.h || 0) : 0) : a.h, R = await runs(a.type, band, pf, [h], tag); if (!R) return; cur = { ...R[0], h }; }
          const hi = high(cur.h), fl = TA_ENGINE.elevationPattern({ xs: [-50000, 0, 200000], zs: [0, 0, 0], h: centreAt(cur.h, band, a.type), fMHz: BANDS[band], pol: A.pol, pattern: A.high, angles: G90 });
          const real = avg90(join90(cur.field, hi.field), A.gain), flat = avg90(fl.field, A.gain);
          tried.push({ n, ant: a, type: a.type, h: cur.h, pid, undec, real, flat, fom: fomC(real, pct), fomH: fomH(real, pct), fomF: fomC(flat, pct), ref, ph: cur.phasor, phHi: hi.phasor, phF: fl.phasor, amp: 10 ** (A.gain / 20) }); }
        if (!tried.length) continue; tried.sort((x, y) => y.fom - x.fom); D.opts.push(tried[0]);
        if (tried.length > 1) D.places.push({ n, list: tried.map(o => ({ pid: o.pid, fom: o.fom, h: o.h })) }); }
      // stacks: phasors added with equal power in every antenna, as in the Terrain tab
      const singles = D.opts.slice(), grp = new Map(); for (const o of singles) { if (vertT(o.type) || o.undec || o.ant.tw === 'best') continue; if (!grp.has(o.pid)) grp.set(o.pid, []); grp.get(o.pid).push(o); }
      for (const L of grp.values()) { if (L.length < 2) continue; const sets = [L, ...gSubsets(L).filter(s => (I.combos || []).includes(s.map(o => o.ant.id).sort().join('+')))];
        for (const s of sets) { const tot = (key, n) => Array.from({ length: n }, (_, i) => { let re = 0, im = 0; for (const o of s) { re += o.amp * o[key][i][0]; im += o.amp * o[key][i][1]; } return Math.hypot(re, im) / Math.sqrt(s.length); });
          // within each method the phasors are added, then the two sums are joined
          const real = avg90(join90(tot('ph', s[0].ph.length), tot('phHi', G_HI.length)), 0), flat = avg90(tot('phF', G90.length), 0);
          D.opts.push({ stack: s.map(o => o.n), pid: s[0].pid, real, flat, fom: fomC(real, pct), fomH: fomH(real, pct), fomF: fomC(flat, pct) }); } }
      // shares of the time, envelope and holes
      let tot = 0; for (let a = 1; a <= FOM_TOP; a++) tot += pct[a] || 0;
      const env = []; for (let a = 1; a <= FOM_TOP; a++) env[a] = Math.max(...D.opts.map(o => o.real[a * 4 - 1]));
      for (const o of D.opts) { let win = 0, near = 0; for (let a = 1; a <= FOM_TOP; a++) { const g = o.real[a * 4 - 1]; if (g >= env[a] - 1e-9) win += pct[a] || 0; if (g >= env[a] - 1) near += pct[a] || 0; } o.win = tot ? 100 * win / tot : 0; o.near = tot ? 100 * near / tot : 0; }
      // holes: angles needed often where everything installed is well under what the best height on those towers would give at that angle
      const refs = D.opts.filter(o => o.ref && o.ref.ach), ach = refs.length ? env.map((_, a) => Math.max(...refs.map(o => o.ref.ach[a]))) : null; D.holes = []; D.hasAch = !!ach;
      if (ach) for (let a = 1; a <= FOM_TOP; a++) { const sh = tot ? 100 * (pct[a] || 0) / tot : 0, gap = ach[a] - env[a]; if (sh < 5 || gap <= 3) continue; const L = D.holes[D.holes.length - 1]; if (L && L.b === a - 1) { L.b = a; L.share += sh; L.below = Math.max(L.below, gap); } else D.holes.push({ a, b: a, share: sh, below: gap }); }
      D.best = D.opts.slice().sort((x, y) => y.fom - x.fom)[0]; D.env = env;
    }
  }
  // one height for every destination: for each antenna on a known place, the height that loses least against each destination's own best
  for (const B of out.bands) { B.single = [];
    for (const a of I.ants.filter(x => x.band === B.band && !vertT(x.type) && x.tw !== 'best')) { const L = B.dests.map(D => ({ D, o: D.opts.find(o => o.ant === a) })).filter(x => x.o && x.o.ref); if (L.length < 2) continue;
      const w = L.map(x => (x.D.d.w == null ? 1 : x.D.d.w)), c = GEO.compromise(L.map(x => x.o.ref.foms), w); if (!c) continue;
      const one = { n: gNum(a), h: hs[c.i], mean: c.mean, worst: c.worst, worstCode: L[c.worstAt].D.d, per: L.map(x => ({ d: x.D.d, at: x.o.ref.foms[c.i], best: Math.max(...x.o.ref.foms), now: x.o.undec ? null : x.o.fom })) };
      if (a.h != null) { const loss = one.per.map(q => q.best - q.now), ws = w.reduce((x, y) => x + y, 0) || 1; one.nowH = a.h; one.nowMean = loss.reduce((x, y, k) => x + y * w[k], 0) / ws; one.nowWorst = Math.max(...loss); }
      B.single.push(one); } }
  if (id !== gRunId) return;
  out.secs = (Date.now() - t0) / 1000; gRes = out; gBusy = false; renderGuide(); st(t('gDone')(fmt(out.secs, 1))); showGuide(out);
}
const gLabel = (o, R) => (o.stack ? t('gStack')(o.stack.join(' + ')) : `${o.n} · ${t('el_' + o.type)} · ${gHtxt(o.type, o.h, o.undec)}`);
const gShort = d => { const lb = destLabel(d); if (lb) return lb; const tt = S.dests.map(x => x.title || ''); let n = 0; if (tt.length > 1 && tt.every(Boolean)) { while (n < tt[0].length && tt.every(x => x[n] === tt[0][n])) n++; n = tt[0].lastIndexOf(' ', n - 1) + 1; } const s = (d.title || d.code).slice(n).trim(); return s ? s[0].toUpperCase() + s.slice(1) : d.code; };
function gChart(D, pct, R) {
  // up to 35 degrees, or up to 90 when that destination has some of its time above 35 (autoTop)
  const TOP = autoTop(pct), N = TOP * 4, W = 700, H = 230, m = { l: 40, r: 40, t: 8, b: 26 }, top = Math.ceil((Math.max(...D.opts.map(o => Math.max(...o.real.slice(0, N)))) + 1) / 5) * 5, bot = top - 30, svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img' });
  const X = a => m.l + (W - m.l - m.r) * a / TOP, Y = g => m.t + (H - m.t - m.b) * (top - Math.max(bot, g)) / (top - bot), bw = (X(1) - X(0)) * 0.68; let tot = 0, mx = 0; for (let a = 1; a <= TOP; a++) { tot += pct[a] || 0; mx = Math.max(mx, pct[a] || 0); }
  for (let g = bot; g <= top; g += 5) svg.append(el('line', { x1: m.l, x2: W - m.r, y1: Y(g), y2: Y(g), stroke: 'var(--soft)' }), el('text', { x: m.l - 6, y: Y(g) + 4, 'text-anchor': 'end', 'font-size': 11 }, String(g)));
  for (let a = 0; a <= TOP; a += TOP === 90 ? 10 : 5) svg.append(el('text', { x: X(a), y: H - 8, 'text-anchor': 'middle', 'font-size': 11 }, a + '°'));
  if (TOP === 90 && D.opts.some(o => o.type && usePE({ type: o.type }))) svg.append(el('rect', { class: 'gjoin', x: X(JOIN.from), y: m.t, width: X(JOIN.to) - X(JOIN.from), height: H - m.t - m.b, fill: 'var(--muted)', 'fill-opacity': .1 }));
  for (let a = 1; a <= TOP; a++) if (pct[a] > 0) { const h = (H - m.t - m.b) * 0.6 * pct[a] / mx; svg.append(el('rect', { x: X(a) - bw / 2, y: H - m.b - h, width: bw, height: h, fill: 'var(--accent)', 'fill-opacity': .28 })); }
  svg.append(el('text', { x: W - m.r + 4, y: H - m.b - (H - m.t - m.b) * 0.6 + 4, 'font-size': 10, style: 'fill:var(--accent)' }, fmt(100 * mx / (tot || 1), 0) + ' %'));
  for (const h of D.holes) if (h.a <= TOP) svg.append(el('rect', { x: X(h.a) - bw * 0.67, y: m.t, width: X(Math.min(TOP, h.b)) - X(h.a) + bw * 1.34, height: H - m.t - m.b, fill: 'var(--hot)', 'fill-opacity': .09 }));
  D.opts.forEach((o, i) => { let p = ''; for (let j = 0; j < N; j++) p += (j ? 'L' : 'M') + X(PANG90[j]).toFixed(1) + ' ' + Y(o.real[j]).toFixed(1); svg.append(el('path', { d: p, fill: 'none', stroke: ACOL[i % ACOL.length], 'stroke-width': o.stack ? 2.4 : 1.6, 'stroke-dasharray': o.stack ? '7 3' : i >= ACOL.length ? '2 3' : '', 'stroke-linejoin': 'round' })); });
  svg.append(el('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: 'var(--muted)' }));
  return svg;
}
function gProfiles(list) {
  const W = 700, H = 150, m = { l: 46, r: 8, t: 8, b: 22 }, D = Math.max(...list.map(x => x.P[x.P.length - 1].d)); let lo = Infinity, hi = -Infinity; for (const x of list) for (const q of x.P) { lo = Math.min(lo, q.h); hi = Math.max(hi, q.h); }
  const span = Math.max(40, hi - lo), y0 = lo - span * 0.05, y1 = y0 + span * 1.15, X = d => m.l + (W - m.l - m.r) * d / D, Y = h => m.t + (H - m.t - m.b) * (y1 - h) / (y1 - y0), svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img' });
  list.forEach((x, i) => { const p = x.P.map((q, j) => (j ? 'L' : 'M') + X(q.d).toFixed(1) + ' ' + Y(q.h).toFixed(1)).join(''); if (!i) svg.append(el('path', { d: p + `L${X(x.P[x.P.length - 1].d)} ${H - m.b}L${X(0)} ${H - m.b}Z`, fill: x.col, 'fill-opacity': .12 })); svg.append(el('path', { d: p, fill: 'none', stroke: x.col, 'stroke-width': 1.6 }), el('circle', { cx: X(0), cy: Y(x.P[0].h), r: 3.2, fill: x.col })); });
  svg.append(el('line', { x1: m.l, x2: W - m.r, y1: H - m.b, y2: H - m.b, stroke: 'var(--muted)' }));
  const xs = niceStep(D / 1000, 7); for (let v = 0; v <= D / 1000 + 1e-9; v += xs) svg.append(el('text', { x: X(v * 1000), y: H - 6, 'text-anchor': 'middle', 'font-size': 11 }, fmt(v, xs < 1 ? 1 : 0) + ' km'));
  for (const v of [lo, hi]) svg.append(el('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 11 }, fmt(v)));
  return svg;
}
const gLimits = () => [t('rLimP'), t('dStack'), t('patNotePE')];
function guideData(R) {
  const r1 = v => Math.round(v * 10) / 10, pr = curProj(), curve = c => { const o = []; for (let a = 1; a <= FOM_TOP; a++) o.push(r1(c[a * 4 - 1])); return o; };
  const thin = P => { const n = Math.max(1, Math.ceil(P.length / 60)); return P.filter((_, i) => i % n === 0 || i === P.length - 1).map(q => [Math.round(q.d), Math.round(q.h)]); };
  const terrain = []; for (const [k, pf] of R.profs) { if (!pf) continue; const [pid, code] = k.split('|'), F = terrainFacts(pf.P); terrain.push({ destination: code, place: R.pname(pid), groundM: Math.round(pf.P[0].h), slopeFirst500mDeg: r1(F.s500), slopeFirst2kmDeg: r1(F.s2k), horizonDeg: r1(F.hor), horizonKm: r1(F.dh / 1000), seaKm: F.sea == null ? null : r1(F.sea / 1000), profile_distanceM_heightM: thin(pf.P) }); }
  return { tool: 'LU5DX Terrain Analyzer', version: t('foot').match(/v[\d.]+/)[0], generated: new Date().toISOString(), project: pr ? pr.name : '', method: R.method === 'ray' ? 'rays (geometrical optics + UTD)' : 'full wave (parabolic equation)',
    notes: { gains: 'dBi, elevation 1 to 90 degrees in 1 degree steps. With the full wave: full wave up to 35.5 degrees, rays from 40 degrees, a gradual passage between the two', fom: 'figure of merit: gain weighted in power by the share of the time each angle is needed, 1 to 90 degrees', terrainEffect: 'fom over the real terrain minus fom over flat ground, dB', holes: 'angles needed more than 5 % of the time where the best installed option is more than 3 dB under what the best single height on the same tower would give at that angle (horizontal antennas only)', stacks: 'in phase, equal power, no mutual coupling', fomAtEachHeightTried: 'for a single horizontal antenna on that place: its fom towards that destination at each height of heightsTriedListM; use it to check what a change of height does to every destination before recommending it', names: 'place names are the user\'s own and may look like a band or a height (a tower called "20 m"); heights are always given as heightM' },
    limits: gLimits(), heightsTriedListM: R.hs,
    singleHeightForAllDestinations: R.bands.flatMap(B => (B.single || []).map(q => ({ band: B.band + ' m', antenna: q.n, heightM: q.h, meanLossDb: r1(q.mean), worstLossDb: r1(q.worst), worstDestination: q.worstCode.code, installedHeightM: q.nowH == null ? null : q.nowH, installedMeanLossDb: q.nowH == null ? null : r1(q.nowMean), installedWorstLossDb: q.nowH == null ? null : r1(q.nowWorst), perDestination: q.per.map(x => ({ destination: x.d.code, fomAtThatHeight: r1(x.at), fomAtItsOwnBestHeight: r1(x.best), fomInstalled: x.now == null ? null : r1(x.now) })) }))), site: { lat: S.lat, lon: S.lon, locator: GEO.toLocator(S.lat, S.lon, 8), earthCurvature: !S.flat }, heightsTriedM: [R.hs[0], R.hs[R.hs.length - 1]],
    places: towers().map(T => ({ name: twName(T), lat: T.lat, lon: T.lon })),
    inventory: inv().ants.filter(a => inv().bands.includes(a.band)).map(a => ({ band: a.band + ' m', number: gNum(a), antenna: T.en['el_' + a.type], place: a.tw === 'best' ? 'undecided' : R.pname(twOf(a) ? a.tw : ''), heightM: vertT(a.type) ? null : a.h, baseHeightM: isVE(a.type) ? a.h : null, heightUndecided: !vertT(a.type) && a.h == null })),
    destinations: R.dests.map(d => ({ code: d.code, title: d.title || d.code, azimuthDeg: d.az, weight: d.w == null ? 1 : d.w, percentOfTimeByAngle1to90: Object.fromEntries(R.bands.filter(B => hasData(d, B.band)).map(B => [B.band + ' m', Array.from({ length: FOM_TOP }, (_, a) => r1(d.bands[B.band][a + 1] || 0))])) })),
    terrain,
    results: R.bands.flatMap(B => B.dests.map(D => ({ band: B.band + ' m', destination: D.d.code, bestOption: gLabel(D.best, R), holes: D.holes.map(h => ({ fromDeg: h.a, toDeg: h.b, percentOfTime: r1(h.share), dBunderBestSingleHeightAtThatAngle: r1(h.below) })),
      placesCompared: D.places.map(p => ({ antenna: p.n, places: p.list.map(x => ({ place: R.pname(x.pid), fom: r1(x.fom), heightM: x.h })) })),
      options: D.opts.map(o => ({ label: gLabel(o, R), antennas: o.stack || [o.n], place: R.pname(o.pid), heightM: o.stack ? null : o.h, fom: r1(o.fom), fomFlatGround: r1(o.fomF), terrainEffect: r1(o.fom - o.fomF), isTheBestPercentOfTime: Math.round(o.win), within1dBPercentOfTime: Math.round(o.near), recommendedHeightAtThatPlace: o.ref && !o.undec ? { heightM: o.ref.h, fom: r1(o.ref.fom), gainOverInstalled: r1(o.ref.fom - o.fom) } : null, fomAtEachHeightTried: o.ref ? o.ref.foms.map(r1) : null, gainDbi: curve(o.real), gainFlatGroundDbi: curve(o.flat) })) }))) };
}
function guideText(R) {
  const r1 = v => (Math.round(v * 10) / 10).toFixed(1), ri = v => String(Math.round(v)), pr = curProj(), L = [], add = (...x) => L.push(...x), E = T.en;
  const lab = o => (o.stack ? 'stack ' + o.stack.join('+') : `#${o.n} ${E['el_' + o.type].replace(/ \(.*/, '')} ${o.type === 'vg' ? 'on the ground' : isVE(o.type) ? 'base ' + r1(o.h) + ' m' : r1(o.h) + ' m' + (o.undec ? ' (height chosen by the tool)' : '')}`);
  const step = Math.max(1, Math.ceil(R.hs.length / 20)), hsS = R.hs.filter((_, i) => i % step === 0), curve = (c, top) => { const o = []; for (let a = 1; a <= top; a++) o.push(ri(c[a * 4 - 1])); return o.join(' '); }, topOf = B => (B.dests.some(D => above35(D.d.bands[B.band])) ? FOM_TOP : 35);
  add(`# LU5DX Terrain Analyzer ${t('foot').match(/v[\d.]+/)[0]} - station report data`, `project: ${pr ? pr.name : ''} | generated: ${new Date().toISOString().slice(0, 10)} | site: ${S.lat.toFixed(5)}, ${S.lon.toFixed(5)} (${GEO.toLocator(S.lat, S.lon, 6)}) | method: ${R.method === 'ray' ? 'rays (geometrical optics + UTD)' : 'full wave (parabolic equation)'} | ground of the land: eps ${gndNow().eps}, sigma ${gndNow().sigma * 1000} mS/m (${gndNow().k}); sea found from the profile`,
    'This file ends with the line "END OF DATA". If you cannot see that line, the file reached you cut: say so before anything else.', '',
    '## How to read it', '- fom: figure of merit, dBi = gain weighted in power by the share of the time each elevation angle is needed (statistics of the .PRN files, 1 to 90 degrees).', '- Lists by angle start at 1 degree and go up to 35 degrees, or up to 90 on the bands where some destination needs angles above 35 (count the numbers). With the full wave the gains are full wave up to 35.5 degrees and rays from 40 degrees, with a gradual passage between.', '- flat: the same fom over flat ground. terrain = fom - flat, dB.', '- best%: share of the time that option has the most gain of all those installed on that band. near%: share of the time it is the best or within 1 dB.',
    '- rec: for a single horizontal antenna, the recommended height on the same place and what it would gain over the installed height.', '- hole: angles needed more than 5 % of the time where everything installed is more than 3 dB under what the best single height on those towers would give at that angle (horizontal antennas only). It is NOT measured against the maximum of the pattern.',
    '- stacks: in phase, equal power, no mutual coupling. Antenna numbers (#) restart on each band.', '- Place names were chosen by the user and may look like a band or a height (a tower called "20 m"). Heights always carry "m" after a number with one decimal.', '',
    '## Limits of the calculation', ...gLimitsEn().map(x => '- ' + x), '',
    '## Station', 'band | # | antenna | place | height', ...inv().ants.filter(a => R.bands.some(B => B.band === a.band)).map(a => `${a.band} m | ${gNum(a)} | ${E['el_' + a.type]} | ${a.tw === 'best' ? 'undecided' : R.pname(twOf(a) ? a.tw : '')} | ${a.type === 'vg' ? 'on the ground' : a.h == null ? 'undecided' : (isVE(a.type) ? 'base ' : '') + r1(a.h) + ' m'}`), '',
    '## Destinations', 'code | destination | azimuth | weight', ...R.dests.map(d => `${d.code} | ${d.title || d.code} | ${d.az} deg | ${d.w == null ? 1 : d.w}`), '',
    '## Results, one block per band and destination', 'option | place | fom | flat | terrain | best% | near% | rec');
  for (const B of R.bands) for (const D of B.dests) { add(`### ${B.band} m -> ${D.d.code} (azimuth ${D.d.az} deg). Best: ${lab(D.best)}`);
    for (const o of D.opts) add(`${lab(o)} | ${R.pname(o.pid)} | ${r1(o.fom)} | ${r1(o.fomF)} | ${signed1(o.fom - o.fomF).replace('−', '-').replace(',', '.')} | ${ri(o.win)} | ${ri(o.near)} | ${o.ref && !o.undec ? r1(o.ref.h) + ' m (' + signed1(o.ref.fom - o.fom).replace('−', '-').replace(',', '.') + ' dB)' : '-'}`);
    add(D.hasAch ? 'holes: ' + (D.holes.length ? D.holes.map(h => `${h.a === h.b ? h.a : h.a + '-' + h.b} deg (${r1(h.share)} % of the time, up to ${r1(h.below)} dB under the best height)`).join('; ') : 'none') : 'holes: not calculated (vertical antennas)');
    for (const pl of D.places) add(`places compared for #${pl.n}: ` + pl.list.map(x => `${R.pname(x.pid)} ${r1(x.fom)}`).join(', ')); }
  add('', '## One height for every destination (single horizontal antenna on its place, weights applied)', 'band | # | compromise height | mean loss | worst loss (towards) | installed height: mean loss / worst loss | fom at the compromise height per destination');
  for (const B of R.bands) { const seen = new Set(); for (const q of B.single || []) { const k = q.h + '|' + q.mean.toFixed(3) + '|' + q.nowH; if (seen.has(k)) continue; seen.add(k);
    add(`${B.band} m | ${q.n} | ${r1(q.h)} m | ${r1(q.mean)} dB | ${r1(q.worst)} dB (${q.worstCode.code}) | ${q.nowH == null ? '-' : r1(q.nowH) + ' m: ' + r1(q.nowMean) + ' / ' + r1(q.nowWorst) + ' dB'} | ${q.per.map(x => `${x.d.code} ${r1(x.at)} (own best ${r1(x.best)}${x.now == null ? '' : ', installed ' + r1(x.now)})`).join('; ')}`); } }
  add('', '## Terrain from each place towards each destination', 'destination | place | ground | slope first 500 m | slope first 2 km | horizon (distance) | sea');
  for (const [k, pf] of R.profs) { if (!pf) continue; const [pid, c] = k.split('|'), F = terrainFacts(pf.P); add(`${c} | ${R.pname(pid)} | ${Math.round(pf.P[0].h)} m | ${r1(F.s500)} deg | ${r1(F.s2k)} deg | ${r1(F.hor)} deg (${r1(F.dh / 1000)} km) | ${F.sea == null ? 'none' : r1(F.sea / 1000) + ' km'}`); }
  add('', '## Share of the time each angle is needed, %, from 1 degree up');
  for (const B of R.bands) for (const D of B.dests) add(`${B.band} m ${D.d.code}: ` + Array.from({ length: topOf(B) }, (_, a) => ri(D.d.bands[B.band][a + 1] || 0)).join(' '));
  add('', `## fom of a single antenna against its height, at ${hsS.join(' ')} m`, '(use it to check what another height does towards every destination before recommending it)');
  for (const B of R.bands) for (const D of B.dests) { const seen = new Set(); for (const o of D.opts) { if (!o.ref || !o.ref.foms) continue; const k = o.pid + '|' + o.type; if (seen.has(k)) continue; seen.add(k); add(`${B.band} m ${D.d.code}, ${E['el_' + o.type]} on ${R.pname(o.pid)}: ` + o.ref.foms.filter((_, i) => i % step === 0).map(r1).join(' ')); } }
  add('', '## Gain against elevation angle over the real terrain, dBi, from 1 degree up');
  for (const B of R.bands) for (const D of B.dests) for (const o of D.opts) add(`${B.band} m ${D.d.code}, ${lab(o)}: ` + curve(o.real, topOf(B)));
  add('', '## The same over flat ground (it does not depend on the destination)');
  for (const B of R.bands) { const seen = new Set(); for (const D of B.dests) for (const o of D.opts) { const k = lab(o); if (seen.has(k)) continue; seen.add(k); add(`${B.band} m, ${k}: ` + curve(o.flat, topOf(B))); } }
  add('', 'END OF DATA'); return L.join('\n');
}
const gLimitsEn = () => [T.en.rLimP, T.en.dStack, T.en.patNotePE];
function showGuide(R) {
  const box = mk('div'), pr = curProj(), views = [];
  box.append(mk('h1', null, (pr && pr.name ? pr.name + ' · ' : '') + t('gTitle')));
  box.append(mk('div', 'rmeta', t('rMeta')(place(S.lat, S.lon), new Date().toLocaleDateString(lang === 'es' ? 'es-AR' : 'en-GB'), t('m_' + R.method)) + ' · ' + t('pGnd') + ' ' + gndText() + ' · ' + t('foot')));
  if (R.method === 'ray') box.append(mk('p', 'gwarn', t('gRayWarn')));
  else { const seen = new Map(); for (const B of R.bands) for (const D of B.dests) for (const o of D.opts) { if (o.stack || !o.type) continue; const pf = R.profs.get(o.pid + '|' + D.d.code); if (!pf || !pf.PB || !pf.PB.length) continue; const b = backRise(pf.P[0].h, pf.PB, centreAt(o.h, B.band, o.type)); if (b.ang < BACK_LIM(o.type)) continue; const k = B.band + '|' + o.n + '|' + o.pid, v = seen.get(k); if (!v || b.ang > v.ang) seen.set(k, { ang: b.ang, d: b.d, txt: `${B.band} m · ${o.n} · ${t('el_' + o.type)} · ${R.pname(o.pid)} → ${gShort(D.d)}` }); }
    if (seen.size) { const L = [...seen.values()].sort((a, b) => b.ang - a.ang); box.append(mk('p', 'gwarn', t('backWarn') + ' ' + L.slice(0, 8).map(v => `${v.txt}: ${fmt(v.ang)}° (${fmt(Math.round(v.d / 10) * 10)} m)`).join('; ') + (L.length > 8 ? ` (+${L.length - 8})` : '') + '. ' + t('backRep'))); } }
  const sec = title => { const d = mk('div', 'rsec'); d.style.breakInside = 'auto'; d.append(mk('h2', null, title)); box.append(d); return d; };
  const all = R.bands.flatMap(B => B.dests.map(D => ({ B, D })));
  // 1. summary: band x destination, and a few conclusions
  { const s = sec(t('g1')), wrap = mk('div', 'scroll'), tb = mk('table'); wrap.append(tb); thead(tb, [[t('gcBand')], ...R.dests.map(d => [gShort(d)])]); const body = tb.createTBody();
    for (const B of R.bands) { const tr = body.insertRow(); tdc(tr, B.band + ' m', 'hl');
      for (const d of R.dests) { const D = B.dests.find(x => x.d === d); if (!D) { tdc(tr, t('gNoData'), 'muted small'); continue; }
        const refs = D.opts.filter(o => o.ref).map(o => o.ref.fom), loss = refs.length ? Math.max(...refs) - D.best.fom : null, td = tdc(tr, '', 'small gcell' + (loss == null ? '' : loss < 1 ? ' g0' : loss < 3 ? ' g1' : ' g2'));
        td.append(mk('b', null, fmt(D.best.fom, 1) + ' dBi'), mk('br'), D.best.stack ? t('gStack')(D.best.stack.join('+')) : `${D.best.n} · ${gHtxt(D.best.type, D.best.h, D.best.undec)}`, mk('br'), t('gcEff') + ' ' + signed1(D.best.fom - D.best.fomF) + ' dB' + (D.holes.length ? ' · ' + t('gHoles').toLowerCase() : '')); } }
    s.append(wrap, mk('p', 'rmeta', t('gMx')));
    const ul = mk('ul', 'gcon'), li = x => ul.append(mk('li', null, x));
    if (all.length > 1) { const e = all.map(x => ({ ...x, v: x.D.best.fom - x.D.best.fomF })).sort((x, y) => y.v - x.v), a = e[0], z = e[e.length - 1]; li(t('gConTer')(a.B.band, gShort(a.D.d), signed1(a.v), z.B.band, gShort(z.D.d), signed1(z.v))); }
    all.map(x => { const s1 = Math.max(...x.D.opts.filter(o => !o.stack).map(o => o.fom)); return { ...x, v: x.D.best.stack ? x.D.best.fom - s1 : 0 }; }).filter(x => x.v >= 0.5).sort((x, y) => y.v - x.v).slice(0, 4).forEach(x => li(t('gConSt')(x.B.band, gShort(x.D.d), x.D.best.stack.join(' + '), fmt(x.v, 1))));
    all.flatMap(x => x.D.opts.filter(o => o.ref && !o.undec && o.ref.fom - o.fom >= 1).map(o => ({ ...x, o, v: o.ref.fom - o.fom }))).sort((x, y) => y.v - x.v).slice(0, 4).forEach(x => li(t('gConH')(x.B.band, gShort(x.D.d), x.o.n, fmt(x.o.ref.h, 1), fmt(x.v, 1))));
    const nh = all.filter(x => x.D.holes.length).length; li(nh ? t('gConHoles')(nh, all.length) : t('gConNoHoles'));
    s.append(mk('h3', null, t('gCon')), ul); }
  // 2. the station
  { const s = sec(t('g2')), wrap = mk('div', 'scroll'), tb = mk('table'); wrap.append(tb); thead(tb, [[t('gcBand')], ['#'], [t('gcAnt')], [t('gcPlace')], [t('gcH')]]); const body = tb.createTBody();
    for (const B of R.bands) for (const a of inv().ants.filter(x => x.band === B.band)) { const tr = body.insertRow(); tdc(tr, B.band + ' m'); tdc(tr, String(gNum(a))); tdc(tr, t('el_' + a.type)); tdc(tr, a.tw === 'best' ? t('gUndecP') : R.pname(twOf(a) ? a.tw : '')); tdc(tr, a.type === 'vg' ? t('gGnd') : a.h == null ? t('gcUndec') : isVE(a.type) ? t('gBase')(fmt(a.h, 1)) : fmt(a.h, 1) + ' m'); }
    s.append(wrap); }
  // 3. terrain towards each destination, from every place in use
  { const s = sec(t('g3')), deg = a => (Math.abs(a) < 0.5 ? t('rFlatish') : a < 0 ? t('rDown')(fmt(-a, 1)) : t('rUp')(fmt(a, 1)));
    for (const d of R.dests) { const pids = [...new Set(all.filter(x => x.D.d === d).flatMap(x => x.D.opts.map(o => o.pid)))].filter(p => R.profs.get(p + '|' + d.code)); if (!pids.length) continue;
      const blk = mk('div', 'rdest'), cols = mk('div', 'gcols narrow'), list = pids.map(p => ({ P: R.profs.get(p + '|' + d.code).P, col: 'var(--accent)', name: R.pname(p) }));
      blk.append(mk('h3', null, `${d.title || d.code} · ${d.az}° · ${t('gW')(d.w == null ? 1 : d.w)}`), cols);
      for (const x of list) { const F = terrainFacts(x.P), fig = mk('div', 'gfig'), p = mk('p'); p.append(`${t('gcGround')} ${fmt(x.P[0].h)} m; ` + t('gTer')(deg(F.s500), deg(F.s2k)) + (F.hor > 0.5 ? t('gTerHor')(fmt(F.hor, 1), fmt(F.dh / 1000, 1)) : '') + (F.sea != null ? t('gTerSea')(fmt(F.sea / 1000, 1)) : '') + '.'); fig.append(mk('b', null, x.name), gProfiles([x]), p); cols.append(fig); }
      s.append(blk); } }
  // 4. band by band
  { const s = sec(t('g4'));
    for (const B of R.bands) { const gc = mk('div', 'gcols'); s.append(mk('h3', 'gband', `${B.band} m · ${fmt(BANDS[B.band], 2)} MHz`), gc);
      for (const D of B.dests) { const blk = mk('div', 'rdest'), pct = D.d.bands[B.band], lg = mk('div', 'legend'), wrap = mk('div', 'scroll'), tb = mk('table'); wrap.append(tb);
        const hd = mk('h3', null, `${B.band} m → ${D.d.title || D.d.code} · ${D.d.az}°`), vb = mk('button', 'btn x', t('gView')); vb.type = 'button'; vb.style.marginLeft = '12px';
        { const L = D.opts.filter(o => !o.stack).slice(0, 6); if (L.length) vb.dataset.v = views.push({ band: B.band, az: D.d.az, code: D.d.code, name: D.d.name, title: D.d.title, pct: D.d.bands[B.band], ants: L.map(o => ({ type: o.type, h: o.type === 'vg' ? null : o.h, tw: o.pid })) }) - 1; else vb.hidden = true; }
        hd.append(vb); blk.append(hd, gChart(D, pct, R));
        D.opts.forEach((o, i) => { const sp = mk('span'), sw = mk('i'); sw.style.borderTopColor = ACOL[i % ACOL.length]; if (o.stack) sw.style.borderTopStyle = 'dashed'; else if (i >= ACOL.length) sw.style.borderTopStyle = 'dotted'; sp.append(sw, gLabel(o, R) + (o.stack ? '' : ' · ' + R.pname(o.pid))); lg.append(sp); }); blk.append(lg);
        if (autoTop(pct) === 90) { const pe = D.opts.filter(o => !o.stack).map(o => usePE({ type: o.type })); blk.append(mk('p', 'small muted gmeth', t(pe.every(Boolean) ? 'methPE' : pe.some(Boolean) ? 'methMix' : 'methRay'))); }
        const hfCol = D.opts.some(o => o.fomH != null && fomDiff(o.fom, o.fomH));
        thead(tb, [[t('gcOpt')], [t('gcFom'), 'n'], ...(hfCol ? [[t('ctFomH'), 'n']] : []), [t('gcFlat'), 'n'], [t('gcEff'), 'n'], [t('gcWin'), 'n'], [t('gcNear'), 'n'], [t('gcRef'), 'n']]); const body = tb.createTBody();
        for (const o of D.opts) { const tr = body.insertRow(), best = o === D.best; tdc(tr, gLabel(o, R), best ? 'hl' : ''); tdc(tr, fmt(o.fom, 1) + ' dBi', 'n' + (best ? ' hl' : '')); if (hfCol) tdc(tr, o.fomH > -99 ? fmt(o.fomH, 1) + ' dBi' : '—', 'n'); tdc(tr, fmt(o.fomF, 1) + ' dBi', 'n'); tdc(tr, signed1(o.fom - o.fomF) + ' dB', 'n'); tdc(tr, fmt(o.win, 0) + ' %', 'n'); tdc(tr, fmt(o.near, 0) + ' %', 'n');
          tdc(tr, o.ref && !o.undec ? `${fmt(o.ref.h, 1)} m (${signed1(o.ref.fom - o.fom)} dB)` : '—', 'n'); }
        blk.append(wrap, mk('p', 'small muted', t(hfCol ? 'fomTwo' : 'fomSame')));
        { const pids = [...new Set(D.opts.filter(o => !o.stack).map(o => o.pid || ''))].filter(pid => { const pf = R.profs.get(pid + '|' + D.d.code); return pf && D.opts.some(o => !o.stack && (o.pid || '') === pid && steepFoot(pf.P, o.h, BANDS[B.band])); }); if (pids.length) blk.append(mk('p', 'steepw', t('steepW')(t('steepFrom')(pids.map(R.pname).join(', '))))); }
        if (D.opts.some(o => !o.stack && o.h != null && lowAnt(o.type, B.band, o.h))) blk.append(mk('p', 'small muted lowh', t('lowRep')));
        if (D.hasAch) blk.append(mk('p', null, D.holes.length ? t('gHoles') + ': ' + D.holes.map(h => t('gHole')(h.a, h.b, fmt(h.share, 0), fmt(h.below, 1))).join('; ') + '.' : t('gNoHoles')));
        const up = D.opts.filter(o => o.ref && !o.undec && o.ref.fom - o.fom >= 0.5); if (D.opts.some(o => o.ref && !o.undec)) blk.append(mk('p', null, up.length ? t('gRefT') + up.map(o => t('gRefP')(o.n, fmt(o.ref.h, 1), fmt(o.ref.fom - o.fom, 1))).join('; ') + '.' : t('gRefOk')));
        for (const pl of D.places) blk.append(mk('p', null, t('gPlacesR') + `${pl.n}: ` + pl.list.map(x => `${R.pname(x.pid)} ${fmt(x.fom, 1)} dBi`).join(' · ') + '.'));
        gc.append(blk); }
      { const G = new Map(); for (const q of B.single || []) { const k = q.h + '|' + q.mean.toFixed(3) + '|' + q.worst.toFixed(3); if (!G.has(k)) G.set(k, []); G.get(k).push(q); }     // the same antenna type on the same tower: one line
        for (const L of G.values()) s.append(mk('p', 'gone', t('gOne')(L.map(q => q.n).join(', '), fmt(L[0].h, 1), fmt(L[0].mean, 1), fmt(L[0].worst, 1), gShort(L[0].worstCode)) + L.filter(q => q.nowH != null).map(q => ' ' + t('gOneNow')(fmt(q.nowH, 1), fmt(q.nowMean, 1), fmt(q.nowWorst, 1))).join(''))); } } }
  { const s = sec(t('g5')); for (const x of gLimits()) s.append(mk('p', null, x)); }
  const sub = B => { const used = new Set(B.flatMap(x => x.dests.flatMap(D => [...D.opts.map(o => o.pid + '|' + D.d.code), ...D.places.flatMap(pl => pl.list.map(q => q.pid + '|' + D.d.code))]))); return guideText({ ...R, bands: B, dests: R.dests.filter(d => B.some(x => x.dests.some(D => D.d === d))), profs: new Map([...R.profs].filter(([k]) => used.has(k))) }); };
  const rec = { id: 'r' + Date.now().toString(36), projectId: pr ? pr.id : '', project: pr ? pr.name : '', slug: fileSlug().replace(/-az\d+$/, ''), date: Date.now(), version: t('foot').match(/v[\d.]+/)[0], lang, method: R.method, bands: R.bands.map(B => B.band), nd: R.dests.length,
    html: box.innerHTML, views, text: guideText(R), texts: Object.fromEntries(R.bands.map(B => [B.band, sub([B])])), json: JSON.stringify(guideData(R)) };
  repSave(rec); openReport(rec);
}
/* a report as it is kept: the page itself (html), what each "View in Terrain" opens, and the data files */
const repDay = ms => { const d = new Date(ms), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
function repDB() { return new Promise((ok, no) => { let q; try { q = indexedDB.open('ta-reports', 1); } catch (e) { no(e); return; } q.onupgradeneeded = () => q.result.createObjectStore('reports', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
const repTx = (mode, fn) => repDB().then(db => new Promise((ok, no) => { const tx = db.transaction('reports', mode), r = fn(tx.objectStore('reports')); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); }));
const repAll = () => repTx('readonly', st => st.getAll()).then(L => (L || []).sort((a, b) => b.date - a.date)).catch(() => []);
async function repSave(rec) { try { await repTx('readwrite', st => st.put(rec)); const L = await repAll(); for (const old of L.slice(20)) await repTx('readwrite', st => st.delete(old.id)); } catch (e) { console.warn('ta-reports: save failed', e); } if (!$('tabGuide').hidden) repList(); }
function repView(rec, v) {
  if (rec.projectId && DB.current !== rec.projectId) { if (DB.projects.some(p => p.id === rec.projectId)) { saveProject(); openProject(rec.projectId); } else { const sp = rec.pack ? GEO.unpackProject(rec.pack, TYPES, BANDS) : null; if (!sp) return false; if (!sp.name) sp.name = rec.project || t('defName')(DB.projects.length + 1); saveProject(); const np = addProject(sp, true); rec.projectId = np.id; repTx('readwrite', st => st.put(rec)).catch(() => {}); openProject(np.id); } }
  const d = S.dests.find(x => x.code === v.code), mkA = a => ({ type: a.type, h: a.h == null ? S.ant.h : a.h, st: false, hide: false, ph: 0, tw: towers().some(T => T.id === a.tw) ? a.tw : '' });
  S.az = v.az; S.aoa = d ? { name: d.name, title: d.title, bands: d.bands } : { name: v.name || v.code, title: v.title || v.code, bands: { [v.band]: v.pct } }; S.ant = { ...S.ant, ...mkA(v.ants[0]), band: v.band }; S.more = v.ants.slice(1).map(mkA);
  syncInputs(); patControls(); showTab('terrain'); update(true); saveProject(); return true;
}
// the same report as a page that stands on its own, to keep with the calculation: "View in Terrain" becomes a link to the tool
// "Save as" where the browser has it (Chrome, Edge): the user picks the folder; elsewhere a plain download
async function repExport(rec) {
  const name = rec.slug + '-report-' + repDay(rec.date) + '.html', txt = repPage(rec);
  if (window.showSaveFilePicker) { try { const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'HTML', accept: { 'text/html': ['.html'] } }] }), w = await h.createWritable(); await w.write(txt); await w.close(); return true; } catch (e) { if (e && e.name === 'AbortError') return false; } }
  download(name, txt, 'text/html'); return true;
}
// a report read back from an exported page: nothing in it may run (no scripts, no handlers, no foreign links)
function repClean(html) {
  const doc = new DOMParser().parseFromString('<div id="x">' + html + '</div>', 'text/html'), root = doc.getElementById('x'); if (!root) return '';
  // nothing that loads or runs may enter the page: these tags go, with their content. MathML goes
  // too: it is the namespace-confusion vector behind mutation-XSS, and no report ever needs it.
  // SVG stays (the pattern chart is real SVG) but its active members are listed below and removed.
  for (const el of root.querySelectorAll('script,iframe,object,embed,link,style,meta,base,form,input,textarea,select,a,img,image,use,foreignObject,animate,animateMotion,animateTransform,set,video,audio,source,track,noscript,template,math,mtext,mglyph,annotation-xml')) el.remove();
  // attributes are allowed by whitelist, not blocked by blacklist: an event handler or a URL
  // that someone forgot to list cannot slip through. The report's own state travels in data-*.
  const SAFE = new Set(['class','id','title','type','value','checked','disabled','hidden','role','aria-label','aria-hidden','aria-pressed',
    'viewbox','x','y','x1','x2','y1','y2','cx','cy','r','d','points','fill','stroke','stroke-width','stroke-dasharray','stroke-linejoin','stroke-linecap','stroke-opacity','fill-opacity','fill-rule','clip-rule','clip-path','transform','text-anchor','font-size','font-family','font-weight','width','height','rx','ry','opacity','visibility','preserveaspectratio','xmlns','version']);
  for (const el of root.querySelectorAll('*')) for (const at of [...el.attributes]) {
    const n = at.name.toLowerCase();
    if (n === 'style') { if (/url\s*\(|expression|@import|behavior/i.test(at.value)) el.removeAttribute('style'); }
    else if (!SAFE.has(n) && !n.startsWith('data-')) el.removeAttribute(at.name);
  }
  return root.innerHTML;
}
async function repImport(file) {
  // The exported page is data, not code: read its text and pull the JSON out of the
  // <script id="ta-report"> block without ever parsing the file as HTML. The payload is
  // written with "<" escaped to "\u003c", so no literal "</script>" can appear inside it.
  let rec = null; try { const txt = await file.text(); const m = /<script[^>]*\bid=["']ta-report["'][^>]*>([\s\S]*?)<\/script>/i.exec(txt); rec = m ? JSON.parse(m[1]) : null; } catch (e) {}
  const str = x => typeof x === 'string';
  if (!rec || !str(rec.html) || !Array.isArray(rec.views) || !Array.isArray(rec.bands) || !str(rec.text) || !str(rec.json)) return false;
  const num = (x, d) => Number.isFinite(+x) ? +x : d, tx = (x, n) => String(x == null ? '' : x).slice(0, n || 200);
  const out = { id: /^r[a-z0-9]{1,20}$/.test(rec.id) ? rec.id : 'r' + Date.now().toString(36), projectId: tx(rec.projectId, 60), project: tx(rec.project), slug: tx(rec.slug, 120).replace(/[^\w.-]+/g, '-') || 'report', date: num(rec.date, Date.now()), version: tx(rec.version, 20), lang: rec.lang === 'en' ? 'en' : 'es', method: tx(rec.method, 40),
    bands: rec.bands.map(b => num(b, 0)).filter(b => BANDS[b]), nd: num(rec.nd, 0), html: repClean(rec.html), text: rec.text, json: rec.json, texts: {}, pack: str(rec.pack) ? rec.pack : '',
    views: rec.views.map(v => v && Array.isArray(v.ants) && v.ants.length ? { band: num(v.band, 0), az: num(v.az, 0), code: tx(v.code, 40), name: tx(v.name), title: tx(v.title), pct: Array.isArray(v.pct) ? v.pct.map(x => num(x, 0)) : null, ants: v.ants.slice(0, 6).map(a => ({ type: TA_ENGINE.ANTENNAS[a.type] ? a.type : 'y3', h: a.h == null ? null : num(a.h, 10), tw: tx(a.tw, 60) })) } : null) };
  for (const b of out.bands) if (rec.texts && str(rec.texts[b])) out.texts[b] = rec.texts[b]; else out.texts[b] = out.text;
  if (!out.html) return false;
  await repTx('readwrite', st => st.put(out)); return true;
}
// Reports made before v0.90 hold figures of merit, shares of the time and holes counted from 1 to 35 degrees only.
const repOld = rec => !(parseFloat(String(rec.version || '').replace(/^v/i, '')) >= 0.9), repOldNote = rec => { const p = mk('p', 'note repold', T[rec.lang === 'en' ? 'en' : 'es'].gOldFom(rec.version || '?')); p.style.borderColor = 'var(--warn)'; return p; };
function repPage(rec) {
  const tmp = mk('div'), base = location.protocol === 'file:' ? 'https://lu5dx.github.io/lu5dx-terrain-analyzer/' : location.href.split('#')[0], pr = DB.projects.find(p => p.id === rec.projectId); tmp.innerHTML = rec.html; if (repOld(rec) && !tmp.querySelector('.repold')) tmp.prepend(repOldNote(rec));
  for (const b of tmp.querySelectorAll('button[data-v]')) { const v = rec.views[+b.dataset.v], a = mk('a', 'btn x', b.textContent); a.style.marginLeft = '12px'; a.target = '_blank'; a.rel = 'noopener';
    const src = pr || (rec.pack ? GEO.unpackProject(rec.pack, TYPES, BANDS) : null);
    if (src && v) { const q = clone(src), mkA = x => ({ type: x.type, h: x.h == null ? q.site.ant.h : x.h, st: false, hide: false, ph: 0, tw: x.tw }); q.site.az = v.az; q.site.ant = { ...q.site.ant, ...mkA(v.ants[0]), band: v.band }; q.site.more = v.ants.slice(1).map(mkA); a.href = base + '#p=' + GEO.packProject(q) + '&v=' + encodeURIComponent(v.code); b.replaceWith(a); } else b.remove(); }
  const pk = pr ? GEO.packProject(pr) : rec.pack || '', data = JSON.stringify({ ...rec, pack: pk }).replace(/</g, '\\u003c');
  const css = [...document.querySelectorAll('style')].map(x => x.textContent).join('\n'), esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!doctype html>\n<html lang="${rec.lang || 'es'}" data-theme="light" class="reporting">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(rec.project)} · ${esc(T[rec.lang || lang].gTitle)} · ${repDay(rec.date)}</title>\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap">\n<style>\n${css}\nbody { background: var(--bg); } a.btn { text-decoration: none; display: inline-block; font: 500 12px/1 'IBM Plex Sans', sans-serif; color: var(--accent); border: 1px solid var(--line, #c5d0d8); border-radius: 6px; padding: 5px 9px; vertical-align: middle; } @media print { a.btn { display: none; } }\n</style>\n</head>\n<body>\n<div id="report">\n${tmp.innerHTML}\n</div>\n<script type="application/json" id="ta-report">${data}</scr` + `ipt>\n</body>\n</html>\n`;
}
function openReport(rec) {
  const box = $('report'), root = document.documentElement, prev = root.dataset.theme;
  const close = () => { root.classList.remove('reporting'); box.hidden = true; box.replaceChildren(); if (prev) root.dataset.theme = prev; else delete root.dataset.theme; printRedraw(); };
  root.dataset.theme = 'light'; root.classList.add('reporting'); box.hidden = false; box.replaceChildren(); window.scrollTo(0, 0);
  const bar = mk('div', 'rbar'), msg = mk('span', 'small muted'), btn = (txt, fn, on) => { const b = mk('button', 'btn' + (on ? ' on' : ''), txt); b.type = 'button'; b.addEventListener('click', fn); bar.append(b); };
  btn(t('rPrint'), () => window.print(), true); btn(t('gPage'), async () => { if (await repExport(rec)) msg.textContent = t('gPageMsg') + (window.showSaveFilePicker ? '' : ' ' + t('gNoPick')); });
  // the file for an AI: everything in one, one file per band, or a single band (a long file can reach an AI cut)
  const pick = mk('select'); pick.append(new Option(t('gAllBands'), ''), new Option(t('gEachBand'), 'each'), ...rec.bands.map(b => new Option(t('gOnlyBand')(b), b))); pick.setAttribute('aria-label', t('gBands')); if (rec.bands.length > 1) bar.append(pick);
  btn(t('gDataAI'), async () => { const v = rec.bands.length > 1 ? pick.value : '', sets = v === 'each' ? rec.bands.map(b => [b, rec.texts[b]]) : v ? [[v, rec.texts[v]]] : [['', rec.text]], sizes = [];
    for (const [b, txt] of sets) { download(rec.slug + '-report-ai' + (b ? '-' + b + 'm' : '') + '.txt', txt, 'text/plain'); sizes.push(txt.length / 1000); if (sets.length > 1) await new Promise(r => setTimeout(r, 350)); }
    msg.textContent = sets.length > 1 ? t('gDataSizes')(sets.length, fmt(Math.max(...sizes), 0)) : t('gDataSize')(fmt(sizes[0], 0)); });
  btn(t('gData'), () => download(rec.slug + '-report.json', rec.json, 'application/json'));
  btn(t('gPrompt'), async () => { const txt = t('gPromptText'); try { await navigator.clipboard.writeText(txt); } catch (e) { const ta = mk('textarea'); ta.value = txt; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) {} ta.remove(); } msg.textContent = t('gCopied'); });
  btn(t('rClose'), close); bar.append(msg); box.append(bar);
  const tmp = mk('div'); tmp.innerHTML = rec.html; if (repOld(rec) && !tmp.querySelector('.repold')) tmp.prepend(repOldNote(rec)); box.append(...tmp.childNodes);
  for (const b of box.querySelectorAll('button[data-v]')) b.addEventListener('click', () => { const v = rec.views[+b.dataset.v]; if (!v) return; close(); if (!repView(rec, v)) say(t('gNoProj')); });
}
function repList() {
  const host = $('gSaved'); if (!host) return;
  repAll().then(L => { host.replaceChildren(); if (!L.length) { host.append(mk('p', 'muted', t('gNoSaved'))); return; }
    const wrap = mk('div', 'scroll'), tb = mk('table', 'gtab'); wrap.append(tb); thead(tb, [[t('gcDate')], [t('pProject')], [t('gcBand')], [t('dcDest'), 'n'], ['']]); const body = tb.createTBody();
    for (const r of L) { const tr = body.insertRow(), td = () => tdc(tr), b = (txt, fn) => { const x = mk('button', 'btn x', txt); x.type = 'button'; x.style.marginRight = '6px'; x.addEventListener('click', fn); return x; };
      tdc(tr, new Date(r.date).toLocaleString(lang === 'es' ? 'es-AR' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })); tdc(tr, r.project + (DB.projects.some(p => p.id === r.projectId) ? '' : ' ' + t('gGone'))); tdc(tr, r.bands.map(x => x + ' m').join(' · ') + ' · ' + r.version, 'small muted'); tdc(tr, String(r.nd), 'n');
      td().append(b(t('gOpenR'), () => openReport(r)), b(t('gPage'), () => repExport(r)), b(t('pDel'), async () => { try { await repTx('readwrite', st => st.delete(r.id)); } catch (e) { console.warn('ta-reports: delete failed', e); } repList(); })); }
    host.append(wrap); });
}
const twColG = k => ['var(--ok)', 'var(--warn)', '#a274e0', 'var(--hot)', 'var(--ink)', '#e06aa8', '#7d8a96'][k % 7];


/* ---------- print / PDF: light colours, one column, nothing cut ---------- */
let printing = null;
function printPrep() {
  if (printing || document.documentElement.classList.contains('reporting')) return;
  for (const k of Object.keys(OUT)) outClose(k);      // the printed page has every card: the ones in a window of their own come back first
  const pr = curProj(), root = document.documentElement;
  printing = { had: root.dataset.theme };
  $('printHead').textContent = t('prHead')(pr ? pr.name : '', place(S.lat, S.lon).replace(/(\w{6})\w{2}$/, '$1'), new Date().toLocaleDateString(lang === 'es' ? 'es-AR' : 'en-GB')) + ' · ' + t('foot');
  // lay the page out as it will print (one column, 700 px wide, light colours) and redraw every chart at that width
  root.dataset.theme = 'light'; root.classList.add('printing'); printRedraw();
}
function printRedraw() { roseImg = null; drawRose(); render(); renderPattern(); renderDest(); if (map) map.invalidateSize(); if (pmap) pmap.invalidateSize(); }
function printDone() {
  if (!printing) return;
  const root = document.documentElement; root.classList.remove('printing');
  if (printing.had) root.dataset.theme = printing.had; else delete root.dataset.theme;
  printing = null; printRedraw();
}
// Ctrl+P goes through the same preparation as the button
window.addEventListener('beforeprint', printPrep); window.addEventListener('afterprint', printDone);
function printPage() { printPrep(); setTimeout(() => { printRedraw(); window.print(); }, 350); }
$('btnPdf').addEventListener('click', printPage);

/* ---------- 360 degree view ---------- */
const ROSE = { rays: 180, rings: 100 };
let rose = null, roseId = 0, roseKey = '', roseImg = null;
// radius of the 360 degree view: the path distance, or a fixed one (kept in this browser), sampled again at that scale
const RADII = [0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 30, 50];
const roseKm = () => RS.rad || S.dist;
// coarser tiles for long ranges, so the whole disc never needs more than about 6 x 6 tiles
function roseZoom(dist, lat) { let z = Z; while (z > 8 && 2 * dist / (GEO.pixelSize(lat, z) * GEO.TS) > 6) z--; return z; }
async function computeRose() {
  const id = ++roseId, dist = roseKm() * 1000, z = roseZoom(dist, S.lat), pts = [];
  $('roseStatus').textContent = t('loading');
  for (let i = 0; i < ROSE.rays; i++) for (let j = 1; j <= ROSE.rings; j++) {
    const [la, lo] = GEO.dest(S.lat, S.lon, i * 360 / ROSE.rays, dist * j / ROSE.rings), [px, py] = GEO.pixel(la, lo, z);
    pts.push({ px, py });
  }
  const [cx, cy] = GEO.pixel(S.lat, S.lon, z), centre = { px: cx, py: cy }; pts.push(centre);
  try {
    await elevate(pts, z);
    if (id !== roseId) return;
    const h = new Float32Array(ROSE.rays * ROSE.rings); for (let k = 0; k < h.length; k++) h[k] = pts[k].h;
    let m = 10; for (const v of h) m = Math.max(m, Math.abs(v - centre.h));
    rose = { h, h0: centre.h, dist, max: m }; $('roseStatus').textContent = '';
  } catch (e) {
    if (id !== roseId) return;
    rose = null; $('roseStatus').textContent = t('err') + e.message;
  }
  roseImg = null; drawRose();
}
// coast scan: first sea-level point on each ray, out to SEA.range, at full resolution
const SEA = { rays: 180, n: 200, range: 5000, near: 2000 };
let sea = null, seaId = 0, seaKey = '';
async function computeSea() {
  const id = ++seaId, pts = [];
  for (let i = 0; i < SEA.rays; i++) for (let j = 0; j <= SEA.n; j++) {
    const [la, lo] = GEO.dest(S.lat, S.lon, i * 360 / SEA.rays, SEA.range * j / SEA.n), [px, py] = GEO.pixel(la, lo, Z);
    pts.push({ px, py });
  }
  try {
    await elevate(pts, Z);
    if (id !== seaId) return;
    const d = new Float32Array(SEA.rays), w = SEA.n + 1;
    for (let i = 0; i < SEA.rays; i++) { const k = GEO.firstSea(pts.slice(i * w, (i + 1) * w).map(p => p.h)); d[i] = k < 0 ? Infinity : SEA.range * k / SEA.n; }
    sea = { d };
  } catch (e) { if (id !== seaId) return; sea = null; }
  drawRose(); render();
}
function seaSummary() {
  const el = $('seaSum'); el.hidden = !sea; if (!sea) return;
  let best = 0; sea.d.forEach((v, i) => { if (v < sea.d[best]) best = i; });
  if (!isFinite(sea.d[best])) { el.textContent = t('seaNone')(fmt(SEA.range / 1000)); return; }
  const step = 360 / SEA.rays, a = GEO.arcs(Array.from(sea.d, v => v <= SEA.near));
  let txt = t('seaNear')(fmt(Math.round(sea.d[best] / 10) * 10), Math.round(best * step));
  if (a.length) txt += t('seaArcs')(fmt(SEA.near / 1000)) + (a.length === 1 && a[0][0] === 0 && a[0][1] === SEA.rays - 1 ? t('seaAll') : t('seaBetween') + a.map(([x, y]) => `${x * step}°–${y * step}°`).join(t('seaAnd'))) + '.';
  el.textContent = txt;
}
function cssRGB(name) {
  const n = parseInt(getComputedStyle(document.documentElement).getPropertyValue(name).trim().slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const roseGeom = size => ({ c: size / 2, R: size / 2 - 20 });
// how the 360 degree view is coloured: a preference of this browser, the same for every project, so that two sites can be compared
const RS = { range: 0, pal: 'div', rad: 0 }, RS_RANGES = [0, 25, 50, 100, 200, 500, 1000, 2000];
try { const j = JSON.parse(localStorage.getItem('ta-rose')); if (j && RS_RANGES.includes(j.range)) RS.range = j.range; if (j && (j.pal === 'div' || j.pal === 'spec')) RS.pal = j.pal; if (j && j.rad > 0 && j.rad <= 50) RS.rad = +j.rad; } catch (e) {}
const roseMax = () => RS.range || (rose ? rose.max : 100);
// stepped spectrum, from far below the site to far above it; the two middle steps (greens) straddle the height of the site
const SPEC = [[84, 39, 143], [59, 76, 192], [33, 113, 181], [44, 162, 203], [65, 182, 160], [102, 189, 99], [166, 217, 106], [237, 222, 80], [253, 174, 67], [244, 109, 50], [215, 48, 39], [174, 1, 126]];
function roseColour(rel, base, cold, warm) {
  const k = Math.max(-1, Math.min(1, rel));
  if (RS.pal === 'spec') return SPEC[Math.min(SPEC.length - 1, Math.floor((k + 1) / 2 * SPEC.length))];
  const to = k < 0 ? cold : warm, m = Math.abs(k); return base.map((v, q) => Math.round(v + (to[q] - v) * m));
}
function buildRoseImg(px) {
  const cv = document.createElement('canvas'); cv.width = cv.height = px;
  const g = cv.getContext('2d'), { c, R } = roseGeom(px), dA = Math.PI / ROSE.rays, dr = R / ROSE.rings;
  const base = cssRGB('--panel'), cold = cssRGB('--accent'), warm = cssRGB('--hot'), max = roseMax();
  for (let i = 0; i < ROSE.rays; i++) {
    const th = i * 2 * dA - Math.PI / 2;
    for (let j = 0; j < ROSE.rings; j++) {
      g.fillStyle = `rgb(${roseColour((rose.h[i * ROSE.rings + j] - rose.h0) / max, base, cold, warm).join(',')})`;
      g.beginPath(); g.arc(c, c, (j + 1) * dr + 0.6, th - dA - 0.004, th + dA + 0.004); g.arc(c, c, j * dr, th + dA + 0.004, th - dA - 0.004, true); g.closePath(); g.fill();
    }
  }
  return cv;
}
function drawScale() {
  const cv = $('rsBar'), g = cv.getContext('2d'), base = cssRGB('--panel'), cold = cssRGB('--accent'), warm = cssRGB('--hot');
  for (let x = 0; x < cv.width; x++) { g.fillStyle = `rgb(${roseColour((x + 0.5) / cv.width * 2 - 1, base, cold, warm).join(',')})`; g.fillRect(x, 0, 1, cv.height); }
  // with a fixed scale, terrain beyond it takes the end colour
  const m = roseMax(), over = RS.range && rose && rose.max > RS.range;
  $('rsLo').textContent = rose || RS.range ? (over ? '≤ −' : '−') + fmt(m) + ' m' : '—'; $('rsHi').textContent = rose || RS.range ? (over ? '≥ +' : '+') + fmt(m) + ' m' : '—';
}
function roseZoomInfo() { const r = roseKm(); $('rzInfo').textContent = t('rzInfo')(fmt(r, r < 10 ? 2 : 0), !RS.rad); $('rzOut').disabled = r >= RADII[RADII.length - 1]; $('rzIn').disabled = r <= RADII[0]; $('rzPath').hidden = !RS.rad; }
const roseRad = v => { RS.rad = v; try { localStorage.setItem('ta-rose', JSON.stringify(RS)); } catch (e) {} roseZoomInfo(); update(false); };
$('rzIn').addEventListener('click', () => { const r = roseKm(), c = RADII.filter(v => v < r - 1e-9); if (c.length) roseRad(c[c.length - 1]); });
$('rzOut').addEventListener('click', () => { const r = roseKm(), v = RADII.find(x => x > r + 1e-9); if (v) roseRad(v); });
$('rzPath').addEventListener('click', () => roseRad(0));
function roseControls() {
  roseZoomInfo();
  $('rsRange').replaceChildren(...RS_RANGES.map(v => new Option(v ? '±' + fmt(v) + ' m' : t('rsAuto'), v))); $('rsRange').value = RS.range;
  $('rsPal').replaceChildren(new Option(t('pal_div'), 'div'), new Option(t('pal_spec'), 'spec')); $('rsPal').value = RS.pal;
}
for (const id of ['rsRange', 'rsPal']) $(id).addEventListener('change', () => { RS.range = +$('rsRange').value; RS.pal = $('rsPal').value; try { localStorage.setItem('ta-rose', JSON.stringify(RS)); } catch (e) {} roseImg = null; drawRose(); });
function drawRose() {
  const cv = $('rose'), size = cv.clientWidth || 420, dpr = window.devicePixelRatio || 1, px = Math.round(size * dpr);
  if (cv.width !== px) { cv.width = cv.height = px; roseImg = null; }
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
  if (rose) { if (!roseImg) roseImg = buildRoseImg(px); g.drawImage(roseImg, 0, 0); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { c, R } = roseGeom(size), ink = cssRGB('--ink').join(','), dist = roseKm();
  g.font = '11px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  // range rings
  const rs = niceStep(dist, 4);
  for (let v = rs; v <= dist + 1e-9; v += rs) {
    g.strokeStyle = `rgba(${ink},.28)`; g.lineWidth = 1; g.beginPath(); g.arc(c, c, R * v / dist, 0, 2 * Math.PI); g.stroke();
    g.fillStyle = `rgba(${ink},.75)`; g.fillText(fmt(v, rs < 1 ? 1 : 0) + ' km', c + R * v / dist * Math.SQRT1_2, c + R * v / dist * Math.SQRT1_2 + 9);
  }
  g.strokeStyle = `rgba(${ink},.5)`; g.beginPath(); g.arc(c, c, R, 0, 2 * Math.PI); g.stroke();
  g.fillStyle = `rgb(${ink})`; g.font = '600 13px "Barlow Condensed", sans-serif';
  [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], [t('west'), -1, 0]].forEach(([s, x, y]) => g.fillText(s, c + x * (R + 11), c + y * (R + 11)));
  // coast line
  if (sea) {
    g.strokeStyle = `rgb(${ink})`; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath();
    for (let i = 0, pen = false; i <= SEA.rays; i++) {
      const v = sea.d[i % SEA.rays] / 1000;
      if (v > dist) { pen = false; continue; }
      const an = i * 2 * Math.PI / SEA.rays, x = c + R * v / dist * Math.sin(an), y = c - R * v / dist * Math.cos(an);
      if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true;
    }
    g.stroke(); g.setLineDash([]);
  }
  seaSummary();
  // selected azimuth
  const a = S.az * Math.PI / 180, pl = R * Math.min(1, S.dist / dist), ex = c + pl * Math.sin(a), ey = c - pl * Math.cos(a), hot = cssRGB('--hot').join(',');
  g.strokeStyle = `rgb(${ink})`; g.lineWidth = 2; g.beginPath(); g.moveTo(c, c); g.lineTo(ex, ey); g.stroke();
  g.fillStyle = `rgb(${hot})`; g.strokeStyle = `rgb(${ink})`; g.lineWidth = 1.5;
  g.beginPath(); g.arc(c, c, 4.5, 0, 2 * Math.PI); g.fill(); g.stroke();
  drawScale(); roseZoomInfo(); drawMini();
}
// small copy of the 360 degree view beside the elevation pattern, to turn the antenna without scrolling up
function drawMini() { drawMiniOn('mini', 'miniAz', 112); if (!$('tab3d').hidden) drawMiniOn('mini3', 'miniAz3', 120); }
function drawMiniOn(cvId, lblId, size) {
  const cv = $(cvId); if (!cv) return; const dpr = window.devicePixelRatio || 1, px = Math.round(size * dpr); if (cv.width !== px) cv.width = cv.height = px;
  const g = cv.getContext('2d'), c = size / 2, R = c - 13, ink = cssRGB('--ink').join(','); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (rose && roseImg) { const rg = roseGeom(roseImg.width); g.save(); g.beginPath(); g.arc(c, c, R, 0, 2 * Math.PI); g.clip(); g.drawImage(roseImg, rg.c - rg.R, rg.c - rg.R, 2 * rg.R, 2 * rg.R, c - R, c - R, 2 * R, 2 * R); g.restore(); }
  g.strokeStyle = `rgba(${ink},.5)`; g.lineWidth = 1; g.beginPath(); g.arc(c, c, R, 0, 2 * Math.PI); g.stroke();
  for (let d = 0; d < 360; d += 30) { const a = d * Math.PI / 180, r0 = d % 90 ? R - 4 : R - 7; g.beginPath(); g.moveTo(c + r0 * Math.sin(a), c - r0 * Math.cos(a)); g.lineTo(c + R * Math.sin(a), c - R * Math.cos(a)); g.stroke(); }
  g.fillStyle = `rgb(${ink})`; g.font = '600 11px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], [t('west'), -1, 0]].forEach(([s2, x, y]) => g.fillText(s2, c + x * (R + 8), c + y * (R + 8)));
  const a = S.az * Math.PI / 180; g.strokeStyle = `rgb(${ink})`; g.lineWidth = 2; g.beginPath(); g.moveTo(c, c); g.lineTo(c + R * Math.sin(a), c - R * Math.cos(a)); g.stroke();
  g.fillStyle = `rgb(${cssRGB('--hot').join(',')})`; g.beginPath(); g.arc(c, c, 3.5, 0, 2 * Math.PI); g.fill();
  $(lblId).textContent = S.az + '°';
}
// the small azimuth wheel: under the elevation pattern and in a corner of the 3D view. Drag on it or use - and +.
const azSet = v => { S.az = ((Math.round(v) % 360) + 360) % 360; syncInputs(); update(false); };
for (const [cvId, dn, up] of [['mini', 'azDn', 'azUp'], ['mini3', 'azDn3', 'azUp3']]) { let drag = false; const cv = $(cvId), aim = ev => { const r = cv.getBoundingClientRect(), x = ev.clientX - r.left - r.width / 2, y = ev.clientY - r.top - r.height / 2; if (Math.hypot(x, y) < 4) return; azSet(Math.atan2(x, -y) * 180 / Math.PI); };
  cv.addEventListener('pointerdown', ev => { drag = true; cv.setPointerCapture(ev.pointerId); aim(ev); }); cv.addEventListener('pointermove', ev => { if (drag) aim(ev); });
  for (const e of ['pointerup', 'pointercancel']) cv.addEventListener(e, () => { drag = false; });
  for (const [id, d] of [[dn, -1], [up, 1]]) $(id).addEventListener('click', () => azSet(S.az + d)); }
function rosePoint(ev) {
  const cv = $('rose'), r = cv.getBoundingClientRect(), { c, R } = roseGeom(r.width), x = ev.clientX - r.left - c, y = ev.clientY - r.top - c;
  return { az: (Math.atan2(x, -y) * 180 / Math.PI + 360) % 360, f: Math.hypot(x, y) / R };
}
$('rose').addEventListener('pointermove', ev => {
  const p = rosePoint(ev);
  if (!rose || p.f > 1) { $('roseRead').textContent = ''; return; }
  const i = Math.round(p.az / 360 * ROSE.rays) % ROSE.rays, j = Math.min(ROSE.rings - 1, Math.max(0, Math.round(p.f * ROSE.rings) - 1));
  const h = rose.h[i * ROSE.rings + j];
  $('roseRead').textContent = t('roseHover')(Math.round(p.az) % 360, fmt(p.f * roseKm(), 2), fmt(h), signed(Math.round(h - rose.h0)));
});
$('rose').addEventListener('pointerleave', () => { $('roseRead').textContent = ''; });
$('rose').addEventListener('click', ev => { const p = rosePoint(ev); if (p.f > 1.1) return; S.az = Math.round(p.az) % 360; syncInputs(); update(false); });
if (window.ResizeObserver) new ResizeObserver(() => drawRose()).observe($('rose'));
if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { roseImg = null; drawRose(); });

/* ---------- map ---------- */
let map = null, marker = null, ray = null, rayBack = null, probe = null;
if (window.L) {
  map = L.map('map').setView([S.lat, S.lon], 12);
  baseLayers(map, false);
  L.control.scale({ imperial: false }).addTo(map);
  ray = L.polyline([], { color: '#cf4a12', weight: 3 }).addTo(map);
  rayBack = L.polyline([], { color: '#cf4a12', weight: 2, dashArray: '5 6' }).addTo(map);
  marker = L.circleMarker([S.lat, S.lon], { radius: 7, color: '#cf4a12', fillColor: '#cf4a12', fillOpacity: 1 }).addTo(map);
  probe = L.circleMarker([S.lat, S.lon], { radius: 5, color: '#0a6a94', fillColor: '#fff', opacity: 0, fillOpacity: 0, interactive: false }).addTo(map);
  if (window.ResizeObserver) new ResizeObserver(() => map.invalidateSize()).observe($('map'));
  map.on('click', e => { if (S.lock) { say(t('siteLocked')); return; } S.lat = e.latlng.lat; S.lon = ((e.latlng.lng + 540) % 360) - 180; syncInputs(); update(); });
}
function drawMap(recentre) {
  if (!map) return;
  const pts = []; for (let i = 0; i <= 32; i++) pts.push(GEO.dest(S.lat, S.lon, S.az, S.dist * 1000 * i / 32));
  marker.setLatLng([S.lat, S.lon]); ray.setLatLngs(pts);
  const bd = backDist(); rayBack.setLatLngs(bd > 0 ? [[S.lat, S.lon], GEO.dest(S.lat, S.lon, (S.az + 180) % 360, bd)] : []);
  if (recentre) { if ($('tabTerrain').hidden) mapLate = true; else map.fitBounds(ray.getBounds().pad(0.25)); }   // a hidden map has no size: Leaflet would fit the whole world
}
let mapLate = false, pmapLate = false;
function planFit() { if (!pmap) return; if (planView) pmap.setView(planView.c, planView.z); else if (plan.lot.length > 2) pmap.fitBounds(L.polygon(plan.lot).getBounds().pad(0.6)); else pmap.setView([S.lat, S.lon], 17); }

/* ---------- base maps ---------- */
function baseLayers(m, satellite) {
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' });
  const img = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 18, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' });
  (satellite ? img : osm).addTo(m);
  L.control.layers({ 'Mapa · Map': osm, 'Satélite · Satellite': img }, null, { position: 'topright' }).addTo(m);
}

/* ---------- planning tab ---------- */
const BANDS = { 160: 1.83, 80: 3.65, 40: 7.1, 30: 10.12, 20: 14.15, 17: 18.1, 15: 21.2, 12: 24.94, 10: 28.4 };
const TYPES = ['vg', 've', 'sq', 'vda', 'tw'], TAG = { vg: 'V', ve: 'VE', sq: '4SQ', vda: 'VDA', tw: 'T' };
const lambda = b => 299.792458 / BANDS[b];
let plan = { lot: [], cliff: [], ants: [] }, pmap = null, pmode = null, PL = null, planView = null;
try {
  const j = JSON.parse(localStorage.getItem('ta-plan'));
  if (j && Array.isArray(j.lot)) plan = { lot: j.lot, cliff: Array.isArray(j.cliff) ? j.cliff : [], ants: Array.isArray(j.ants) ? j.ants.filter(a => TYPES.includes(a.type) && BANDS[a.band]) : [] };
} catch (e) {}
const savePlan = () => saveProject();
const lotXY = (lat0, lon0) => plan.lot.map(([la, lo]) => GEO.toXY(la, lo, lat0, lon0));
function antInfo(a) {
  const fp = a.type === 'tw' ? { els: [[0, 0]], circles: [{ x: 0, y: 0, r: 1.5 }] } : GEO.footprint(a.type, lambda(a.band), a.rot), fit = GEO.fits(fp, lotXY(a.lat, a.lon));
  const cliff = plan.cliff.length > 1 ? GEO.distToPath([0, 0], plan.cliff.map(([la, lo]) => GEO.toXY(la, lo, a.lat, a.lon))) : null;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const c of fp.circles) { x0 = Math.min(x0, c.x - c.r); x1 = Math.max(x1, c.x + c.r); y0 = Math.min(y0, c.y - c.r); y1 = Math.max(y1, c.y + c.r); }
  return { fp, fit, cliff, w: x1 - x0, h: y1 - y0 };
}
function drawShapes() {
  if (!pmap) return;
  PL.lot.setLatLngs(plan.lot); PL.cliff.setLatLngs(plan.cliff); PL.shapes.clearLayers();
  for (const a of plan.ants) {
    const { fp, fit } = antInfo(a), col = fit === false ? '#b3261e' : fit ? '#2c7a4b' : '#0a6a94', ll = ([x, y]) => GEO.fromXY(x, y, a.lat, a.lon);
    for (const c of fp.circles) L.circle(ll([c.x, c.y]), { radius: c.r, color: col, weight: 1.5, fillOpacity: .12, interactive: false }).addTo(PL.shapes);
    if (fp.els.length > 2) L.polygon(fp.els.map(ll), { color: col, weight: 2, fill: false, interactive: false }).addTo(PL.shapes);
    if (fp.aim) L.polyline([ll([0, 0]), ll(fp.aim)], { color: col, weight: 3, interactive: false }).addTo(PL.shapes);
    for (const e of fp.els) L.circleMarker(ll(e), { radius: 3, color: '#fff', weight: 1, fillColor: col, fillOpacity: 1, interactive: false }).addTo(PL.shapes);
  }
}
function drawMarkers() {
  if (!pmap) return;
  PL.marks.clearLayers();
  const vertex = (arr, i, cls) => {
    const m = L.marker(arr[i], { draggable: true, icon: L.divIcon({ className: cls, iconSize: [12, 12] }) }).addTo(PL.marks);
    m.on('drag', e => { const p = e.target.getLatLng(); arr[i] = [p.lat, p.lng]; drawShapes(); });
    m.on('dragend', () => { savePlan(); renderPlan(); });
  };
  plan.lot.forEach((_, i) => vertex(plan.lot, i, 'vx'));
  plan.cliff.forEach((_, i) => vertex(plan.cliff, i, 'vx cl'));
  for (const a of plan.ants) {
    const m = L.marker([a.lat, a.lon], { draggable: true, icon: L.divIcon({ className: 'antm', iconSize: [0, 0], html: '<span></span>' }) }).addTo(PL.marks);
    { const sp = m.getElement() && m.getElement().querySelector('span'); if (sp) sp.textContent = a.type === 'tw' ? twName(a) : TAG[a.type] + ' ' + a.band; }
    m.on('drag', e => { const p = e.target.getLatLng(); a.lat = p.lat; a.lon = p.lng; drawShapes(); });
    m.on('dragend', () => { savePlan(); renderPlan(); });
  }
}
function initPlanMap() {
  if (pmap || !window.L) return;
  pmap = L.map('pmap', { doubleClickZoom: false }).setView(planView ? planView.c : plan.lot.length ? plan.lot[0] : [S.lat, S.lon], planView ? planView.z : 17);
  baseLayers(pmap, true); L.control.scale({ imperial: false }).addTo(pmap);
  PL = { lot: L.polygon([], { color: '#cf4a12', weight: 2.5, fillOpacity: .06, interactive: false }).addTo(pmap), cliff: L.polyline([], { color: '#13212c', weight: 3, dashArray: '6 5', interactive: false }).addTo(pmap), shapes: L.layerGroup().addTo(pmap), marks: L.layerGroup().addTo(pmap) };
  PL.site = L.marker([S.lat, S.lon], { draggable: true, zIndexOffset: -200, icon: L.divIcon({ className: 'sitem', iconSize: [0, 0], html: '<span></span>' }) }).addTo(pmap).bindTooltip(t('siteTip'));
  if (S.lock) PL.site.dragging.disable();
  PL.site.on('dragend', e => { const q = e.target.getLatLng(); S.lat = q.lat; S.lon = ((q.lng + 540) % 360) - 180; syncInputs(); update(false); });
  pmap.on('click', e => {
    if (!pmode) return;
    const pt = [e.latlng.lat, e.latlng.lng], L0 = plan[pmode];
    // lot with three or more corners: the new corner goes into the side nearest to the click (the closing side wins ties,
    // so walking round the perimeter still appends); the cliff line always grows at its end
    if (pmode === 'lot' && L0.length >= 3) {
      const xy = L0.map(([la, lo]) => GEO.toXY(la, lo, pt[0], pt[1])), n = xy.length, seg = i => { const a = xy[i], b = xy[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + u * dx, a[1] + u * dy); };
      let best = n - 1, bd = seg(n - 1); for (let i = 0; i < n - 1; i++) { const d = seg(i); if (d < bd * 0.98 - 0.01) { bd = d; best = i; } }
      L0.splice(best + 1, 0, pt);
    } else L0.push(pt);
    savePlan(); drawShapes(); drawMarkers(); renderPlan();
  });
  if (window.ResizeObserver) new ResizeObserver(() => pmap.invalidateSize()).observe($('pmap'));
  if (!planView && plan.lot.length > 2) pmap.fitBounds(PL.lot.setLatLngs(plan.lot).getBounds().pad(0.6));
  pmap.on('mousemove', e => planCursor(e.latlng)); pmap.on('mouseout', () => planCursor()); pmap.on('moveend', () => planCursor()); planCursor();
  drawShapes(); drawMarkers();
}
const place = (lat, lon) => `${lat.toFixed(5)}, ${lon.toFixed(5)} · ${GEO.toLocator(lat, lon, 8)}`;
function planCursor(ll) {
  if (!pmap) return;
  const c = ll || pmap.getCenter();
  $('pCursor').textContent = `${t(ll ? 'pCur' : 'pCentre')}: ${place(c.lat, ((c.lng + 540) % 360) - 180)}`;
}
function setMode(m) { pmode = pmode === m ? null : m; $('pmap').classList.toggle('drawing', !!pmode); renderPlan(); }
// the table of the map, the antennas of the Station under it, and the marks of the band buttons (a place renamed or taken away changes them)
function renderPlan() { renderPlanTable(); renderStation(); bandButtons(); }
function renderPlanTable() {
  if (PL) PL.site.setTooltipContent(t('siteTip'));
  $('bLot').textContent = t(pmode === 'lot' ? 'finish' : 'drawLot'); $('bLot').classList.toggle('on', pmode === 'lot');
  $('bCliff').textContent = t(pmode === 'cliff' ? 'finish' : 'drawCliff'); $('bCliff').classList.toggle('on', pmode === 'cliff');
  $('planTip').textContent = t(pmode === 'lot' ? 'tipLot' : pmode === 'cliff' ? 'tipCliff' : 'tipIdle');
  if (plan.lot.length > 2) { const xy = lotXY(plan.lot[0][0], plan.lot[0][1]); $('lotInfo').textContent = t('lotInfo')(fmt(GEO.polyArea(xy)), fmt(GEO.pathLength(xy, true))); }
  else $('lotInfo').textContent = t('lotNone');
  const keepT = $('antType').value, keepB = $('antBand').value;
  $('antType').replaceChildren(...['tw', ...TYPES.filter(k => k !== 'tw')].map(k => new Option(t('ty_' + k), k)));   // the tower first: it is the usual thing to place
  $('antBand').replaceChildren(...Object.keys(BANDS).sort((a, b) => b - a).map(b => new Option(b + ' m', b)));
  if (keepT) $('antType').value = keepT; if (keepB) $('antBand').value = keepB;
  const tb = $('antTable'); tb.replaceChildren();
  const cell = (tr, text, cls) => { const td = document.createElement('td'); if (cls) td.className = cls; if (text != null) td.textContent = text; tr.append(td); return td; };
  if (!plan.ants.length) { cell(tb.insertRow(), t('noAnts'), 'muted'); return; }
  const hr = tb.createTHead().insertRow();
  [['cAnt'], ['cBand', 'n'], ['cRot'], ['cSize', 'n'], ['cFit'], ['cCliff', 'n'], ['cPos', 'n'], [null]].forEach(([k, c]) => { const th = document.createElement('th'); if (c) th.className = c; th.textContent = k ? t(k) : ''; hr.append(th); });
  const body = tb.createTBody();
  plan.ants.forEach((a, i) => {
    const tr = body.insertRow(), info = antInfo(a);
    if (a.type === 'tw') { const c = cell(tr), inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 24; inp.value = a.name || ''; inp.placeholder = twName(a); inp.setAttribute('aria-label', t('cName')); inp.style.width = '150px';
      inp.addEventListener('change', () => { a.name = inp.value.trim().slice(0, 24); savePlan(); drawMarkers(); renderPlan(); }); c.append(t('ty_tw') + ' ', inp); cell(tr, '—', 'n'); }
    else { cell(tr, t('ty_' + a.type)); cell(tr, a.band + ' m', 'n'); }
    const rc = cell(tr);
    if (a.type === 'sq' || a.type === 'vda') {
      const inp = document.createElement('input'); inp.type = 'number'; inp.min = 0; inp.max = 359; inp.step = 5; inp.value = a.rot || 0; inp.setAttribute('aria-label', t('cRot'));
      inp.addEventListener('change', () => { a.rot = ((Math.round(+inp.value || 0) % 360) + 360) % 360; savePlan(); drawShapes(); renderPlan(); });
      rc.append(inp);
    } else rc.textContent = '—';
    cell(tr, a.type === 'tw' ? '—' : `${fmt(info.w)} × ${fmt(info.h)} m`, 'n');
    const pill = document.createElement('span'); pill.className = 'pill ' + (info.fit === null ? 'na' : info.fit ? 'ok' : 'bad'); pill.textContent = t(info.fit === null ? 'fitNa' : info.fit ? 'fitYes' : 'fitNo'); cell(tr).append(pill);
    cell(tr, info.cliff == null ? '—' : fmt(info.cliff) + ' m', 'n');
    cell(tr, `${a.lat.toFixed(5)}, ${a.lon.toFixed(5)}`, 'n');
    const x = document.createElement('button'); x.type = 'button'; x.className = 'btn x'; x.textContent = '×'; x.setAttribute('aria-label', t('clear'));
    x.title = t('remove'); x.setAttribute('aria-label', t('remove'));
    x.addEventListener('click', () => { plan.ants.splice(i, 1); savePlan(); drawShapes(); drawMarkers(); renderPlan(); });
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn x'; b.textContent = '⌖'; b.title = t('bring'); b.setAttribute('aria-label', t('bring'));
    b.addEventListener('click', () => { if (!pmap) return; const c = pmap.getCenter(); a.lat = c.lat; a.lon = c.lng; savePlan(); drawShapes(); drawMarkers(); renderPlan(); });
    const last = cell(tr); last.append(b, ' ', x);
  });
}
$('bLot').addEventListener('click', () => setMode('lot'));
$('bCliff').addEventListener('click', () => setMode('cliff'));
$('bLotClr').addEventListener('click', () => { plan.lot = []; if (pmode === 'lot') pmode = null; savePlan(); drawShapes(); drawMarkers(); renderPlan(); });
$('bCliffClr').addEventListener('click', () => { plan.cliff = []; if (pmode === 'cliff') pmode = null; savePlan(); drawShapes(); drawMarkers(); renderPlan(); });
$('bAdd').addEventListener('click', () => {
  let at = pmap ? pmap.getCenter() : { lat: S.lat, lng: S.lon };
  if (plan.lot.length > 2) { const n = plan.lot.length; at = { lat: plan.lot.reduce((q, v) => q + v[0], 0) / n, lng: plan.lot.reduce((q, v) => q + v[1], 0) / n }; }
  const [la, lo] = GEO.fromXY(6 * (plan.ants.length % 5), -6 * (plan.ants.length % 5), at.lat, at.lng);
  const ty = $('antType').value;
  plan.ants.push({ type: ty, band: $('antBand').value, lat: la, lon: lo, rot: 0, ...(ty === 'tw' ? { id: 't' + Math.random().toString(36).slice(2, 8), name: '' } : { id: 'p' + Math.random().toString(36).slice(2, 8) }) });
  if (['vg', 've', 'sq'].includes(ty)) { const I = inv(), A = plan.ants[plan.ants.length - 1]; if (I.ants.length < INV_MAX) { I.ants.push({ id: 'a' + Math.random().toString(36).slice(2, 8), band: A.band, type: ty, tw: A.id, h: isVE(ty) ? 3 : 0 }); if (!I.bands.includes(A.band)) I.bands = bandOrder().filter(q => q === A.band || I.bands.includes(q)); } }
  savePlan(); drawShapes(); drawMarkers(); renderPlan();
});
function showTab(v) {
  document.querySelectorAll('input[name=tab]').forEach(r => { r.checked = r.value === v; });
  $('tabTerrain').hidden = v !== 'terrain'; $('tabDest').hidden = v !== 'dest'; $('tabPlan').hidden = v !== 'plan'; $('tabGuide').hidden = v !== 'guide'; $('tab3d').hidden = v !== 'v3';
  if (v === 'plan') { initPlanMap(); if (pmap) { pmap.invalidateSize(); if (pmapLate) { pmapLate = false; planFit(); } } renderStation(); } else if (v === 'terrain') { if (map) { map.invalidateSize(); if (mapLate) { mapLate = false; map.fitBounds(ray.getBounds().pad(0.25)); } } patControls(); computePattern(); render(); } else if (v === 'guide') renderGuide(); else if (v === 'v3') v3Show(); else renderDest();
}
document.querySelectorAll('input[name=tab]').forEach(r => r.addEventListener('change', () => { if (r.checked) showTab(r.value); }));

/* ---------- 3D view: the terrain around the site as a surface that can be turned (plain WebGL, no library) ---------- */
const V3 = { R: 5000, ex: 2, th: -0.7, ph: 0.55, dist: 0, tx: 0, tz: 0, key: '', grid: null, gl: null, prog: null, bufs: null, labels: [], busy: 0, N: 181 };
const v3Hex = name => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888'; const m = c.fillStyle.match(/^#(..)(..)(..)$/); return m ? m.slice(1).map(x => parseInt(x, 16) / 255) : [0.5, 0.5, 0.5]; };
function v3Controls() {
  const r = $('v3Rsel'), e = $('v3Exsel'); if (r.dataset.l !== lang) { r.dataset.l = lang; r.replaceChildren(...[1000, 2000, 5000, 10000, 20000].map(v => new Option(fmt(v / 1000) + ' km', v))); e.replaceChildren(...[1, 1.5, 2, 3, 5].map(v => new Option('×' + fmt(v, v % 1 ? 1 : 0), v))); }
  r.value = V3.R; e.value = V3.ex;
}
// heights on a square grid centred on the site: east to the right, north up, N x N points
async function v3Load() {
  const key = [S.lat, S.lon, V3.R].join(); if (V3.key === key && V3.grid) return true;
  const id = ++V3.busy, N = V3.N, R = V3.R, st = 2 * R / (N - 1), pts = [];
  $('v3Status').textContent = t('loading');
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [la, lo] = GEO.fromXY(-R + i * st, R - j * st, S.lat, S.lon), [px, py] = GEO.pixel(la, lo, Z); pts.push({ px, py }); }
  try { await elevate(pts, Z); } catch (err) { if (id === V3.busy) $('v3Status').textContent = t('err') + err.message; return false; }
  if (id !== V3.busy) return false;
  const h = new Float32Array(N * N); let lo = Infinity, hi = -Infinity; for (let k = 0; k < h.length; k++) { h[k] = pts[k].h; if (h[k] > 0.5) lo = Math.min(lo, h[k]); hi = Math.max(hi, h[k]); } if (!isFinite(lo)) lo = 0;
  V3.grid = { h, N, R, st, lo, hi, h0: h[((N - 1) / 2) * N + (N - 1) / 2] }; V3.key = key; V3.bufs = null;
  $('v3Status').textContent = t('v3Stat')(N, fmt(lo), fmt(hi)); return true;
}
// height at an east/north offset from the site (bilinear); null outside the grid
function v3H(e, n) { const g = V3.grid, x = (e + g.R) / g.st, y = (g.R - n) / g.st; if (x < 0 || y < 0 || x > g.N - 1 || y > g.N - 1) return null; const i = Math.min(g.N - 2, Math.floor(x)), j = Math.min(g.N - 2, Math.floor(y)), fx = x - i, fy = y - j, k = j * g.N + i; return g.h[k] * (1 - fx) * (1 - fy) + g.h[k + 1] * fx * (1 - fy) + g.h[k + g.N] * (1 - fx) * fy + g.h[k + g.N + 1] * fx * fy; }
const v3Y = h => (h - V3.grid.h0) * V3.ex;                                   // world: x east, y up (exaggerated), z south, origin on the ground at the site
const V3RAMP = [[0, [0.31, 0.50, 0.35]], [0.3, [0.56, 0.66, 0.40]], [0.55, [0.82, 0.64, 0.43]], [0.8, [0.60, 0.48, 0.38]], [1, [0.82, 0.82, 0.66]]];
function v3Build() {
  const g = V3.grid, N = g.N, pos = [], col = [], nrm = [], idx = [], sea = [0.20, 0.40, 0.58];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = g.h[j * N + i]; pos.push(-g.R + i * g.st, v3Y(Math.max(h, 0)), -g.R + j * g.st);
    if (h <= 0.5) col.push(...sea); else { const u = g.hi > g.lo ? (h - g.lo) / (g.hi - g.lo) : 0; let k = 0; while (k < V3RAMP.length - 2 && u > V3RAMP[k + 1][0]) k++; const a = V3RAMP[k], b = V3RAMP[k + 1], f = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0]))); col.push(a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f, a[1][2] + (b[1][2] - a[1][2]) * f); } }
  const Y = (i, j) => pos[3 * (Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))) + 1];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const dx = (Y(i + 1, j) - Y(i - 1, j)) / (2 * g.st), dz = (Y(i, j + 1) - Y(i, j - 1)) / (2 * g.st), l = Math.hypot(dx, 1, dz); nrm.push(-dx / l, 1 / l, -dz / l); }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const gl = V3.gl, mk2 = (data, type, Arr) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, new Arr(data), gl.STATIC_DRAW); return b; };
  if (V3.bufs) for (const b of [V3.bufs.pos, V3.bufs.col, V3.bufs.nrm, V3.bufs.idx]) gl.deleteBuffer(b);
  V3.bufs = { pos: mk2(pos, gl.ARRAY_BUFFER, Float32Array), col: mk2(col, gl.ARRAY_BUFFER, Float32Array), nrm: mk2(nrm, gl.ARRAY_BUFFER, Float32Array), idx: mk2(idx, gl.ELEMENT_ARRAY_BUFFER, Uint32Array), n: idx.length }; V3.ovDist = 0;
}
// everything drawn over the terrain: unlit strips (normal 0). Widths follow the distance of the camera, so that lines and masts
// keep about the same size on the screen at any zoom; rebuilt when the zoom has changed by a tenth.
const V3_LABELS = 8;
function v3Over() {
  const g = V3.grid, pos = [], col = [], nrm = [], idx = [], sc = V3.dist;
  const lift = Math.max(1.5 * V3.ex, sc * 0.0015), quad = (a, b, c, d, cl) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { col.push(...cl); nrm.push(0, 0, 0); } idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); };
  const ribbon = (az, len, w, cl) => { const sa = Math.sin(az * Math.PI / 180), ca = Math.cos(az * Math.PI / 180), n = Math.max(2, Math.round(len / g.st * 1.5)); let prev = null, end = null;
    for (let k = 0; k <= n; k++) { const d = len * k / n, e = sa * d, nn = ca * d, h = v3H(e, nn); if (h == null) break; const y = v3Y(Math.max(h, 0)) + lift, L = [e - ca * w, y, -nn - sa * w], Rr = [e + ca * w, y, -nn + sa * w]; if (prev) quad(prev[0], prev[1], L, Rr, cl); prev = [L, Rr]; end = [e, y, -nn]; } return end; };
  const mast = (e, n, hgt, w, cl) => { const h = v3H(e, n); if (h == null) return null; const y0 = v3Y(Math.max(h, 0)), y1 = y0 + Math.max(hgt * V3.ex, sc * 0.02), z = -n;   /* its real height, exaggerated like the terrain; from far away, tall enough to be seen */ quad([e - w, y0, z], [e + w, y0, z], [e - w, y1, z], [e + w, y1, z], cl); quad([e, y0, z - w], [e, y0, z + w], [e, y1, z - w], [e, y1, z + w], cl); return [e, y1, z]; };
  const labels = [], W = sc * 0.0026, hot = v3Hex('--hot'), acc = v3Hex('--accent'), ink = v3Hex('--ink'), far = g.R * 0.985;
  { const p = ribbon(0, far, W * 0.6, ink); if (p) labels.push({ p, txt: 'N' }); }
  // destinations: with more than V3_LABELS of them only the one nearest to the azimuth chosen keeps its label; the others show it,
  // and their line stands out, while the pointer is on the line (v3Hover)
  const onAz = S.dests.find(x => Math.abs(x.az - S.az) < 0.5), offAz = d => Math.abs(((d.az - S.az + 540) % 360) - 180), nearD = onAz ? null : S.dests.reduce((a, b) => (!a || offAz(b) < offAz(a) ? b : a), null);
  if ($('v3Dests').checked) for (const d of S.dests) { if (Math.abs(d.az - S.az) < 0.5) continue; const hov = V3.hov === 'd:' + d.code, p = ribbon(d.az, far, W * (hov ? 1.5 : 0.8), hov ? ink : acc); if (p) labels.push({ p, txt: d.code + ' ' + fmt(d.az) + '°', key: 'd:' + d.code, line: true, quiet: S.dests.length > V3_LABELS && d !== nearD }); }
  { const p = ribbon(S.az, far, W * 1.3, hot); if (p) labels.push({ p, txt: (onAz ? onAz.code + ' ' : '') + fmt(S.az) + '°' }); }
  // the site point and the places of the Planning tab, each with a mast as tall as the highest antenna of the Terrain tab that stands there (20 m if none)
  const hOf = id => { const L = antList().filter(A => twId(A) === id).map(A => elHeight(A)); return L.length ? Math.max(3, ...L) : null; }, mw = sc * 0.0022;
  { const p = mast(0, 0, hOf('') || 10, mw, hot); if (p) labels.push({ p, txt: t('twSite'), key: 'm:', mast: true }); }
  towers().forEach((T, k) => { const [e, n] = GEO.toXY(T.lat, T.lon, S.lat, S.lon), p = mast(e, n, hOf(T.id) || 20, mw, v3Hex('--ok')); if (p) labels.push({ p, txt: twName(T), key: 'm:' + T.id, mast: true }); });
  const gl = V3.gl, mk2 = (data, type, Arr) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, new Arr(data), gl.DYNAMIC_DRAW); return b; };
  if (V3.ov) for (const b of [V3.ov.pos, V3.ov.col, V3.ov.nrm, V3.ov.idx]) gl.deleteBuffer(b);
  V3.ov = { pos: mk2(pos, gl.ARRAY_BUFFER, Float32Array), col: mk2(col, gl.ARRAY_BUFFER, Float32Array), nrm: mk2(nrm, gl.ARRAY_BUFFER, Float32Array), idx: mk2(idx, gl.ELEMENT_ARRAY_BUFFER, Uint32Array), n: idx.length }; V3.labels = labels; V3.ovDist = sc;
}
function v3Init() {
  if (V3.gl) return true; const cv = $('v3C'), gl = cv.getContext('webgl2', { antialias: true }) || cv.getContext('webgl', { antialias: true });
  if (!gl || (!(typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) && !gl.getExtension('OES_element_index_uint'))) { $('v3Status').textContent = t('v3No'); return false; }
  const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec3 p,c,n;uniform mat4 m;varying vec3 vc,vn;void main(){vc=c;vn=n;gl_Position=m*vec4(p,1.0);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec3 vc,vn;uniform vec3 L;uniform float al;uniform vec4 ov;void main(){float d=dot(vn,vn)<0.25?1.0:0.42+0.58*max(dot(normalize(vn),L),0.0);gl_FragColor=ov.a>0.0?ov:vec4(vc*d,al);}'));
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { $('v3Status').textContent = t('v3No'); return false; }
  V3.gl = gl; V3.prog = pr; V3.loc = { p: gl.getAttribLocation(pr, 'p'), c: gl.getAttribLocation(pr, 'c'), n: gl.getAttribLocation(pr, 'n'), m: gl.getUniformLocation(pr, 'm'), L: gl.getUniformLocation(pr, 'L'), al: gl.getUniformLocation(pr, 'al'), ov: gl.getUniformLocation(pr, 'ov') };
  // drag turns, wheel zooms, shift or right drag moves the centre, ctrl + drag or ctrl + wheel lifts the view; double click goes back to the start
  let drag = null; const pinch = new Map();
  cv.addEventListener('pointerdown', ev => { cv.setPointerCapture(ev.pointerId); pinch.set(ev.pointerId, [ev.clientX, ev.clientY]); drag = { x: ev.clientX, y: ev.clientY, pan: ev.shiftKey || ev.button === 2, lift: ev.ctrlKey && !ev.shiftKey && ev.button !== 2, d0: pinch.size === 2 ? Math.hypot(...[...pinch.values()].reduce((a, b) => [a[0] - b[0], a[1] - b[1]])) : 0, dist: V3.dist }; });
  cv.addEventListener('pointermove', ev => { if (!drag || !pinch.has(ev.pointerId)) return; pinch.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (pinch.size === 2 && drag.d0) { const d = Math.hypot(...[...pinch.values()].reduce((a, b) => [a[0] - b[0], a[1] - b[1]])); V3.dist = Math.min(V3.R * 8, Math.max(V3.R * 0.05, drag.dist * drag.d0 / Math.max(1, d))); v3Draw(); return; }
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; drag.x = ev.clientX; drag.y = ev.clientY;
    if (drag.lift) v3Lift(dy * V3.dist / cv.clientHeight * 1.2);   /* Ctrl + drag: up and down, same angle */
    else if (drag.pan) { const k = V3.dist / cv.clientHeight * 1.2, c = Math.cos(V3.th), sn = Math.sin(V3.th); V3.tx = Math.min(V3.R, Math.max(-V3.R, V3.tx - (dx * c + dy * sn) * k)); V3.tz = Math.min(V3.R, Math.max(-V3.R, V3.tz - (-dx * sn + dy * c) * k)); }
    else { V3.th -= dx * 0.006; V3.ph = Math.min(1.5, Math.max(0.03, V3.ph + dy * 0.005)); }
    v3Draw(); });
  const up = ev => { pinch.delete(ev.pointerId); if (!pinch.size) drag = null; else if (drag) drag.d0 = 0; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', ev => ev.preventDefault());
  cv.addEventListener('wheel', ev => { ev.preventDefault(); if (ev.ctrlKey) { v3Lift((ev.deltaY < 0 ? 1 : -1) * V3.dist * 0.05); v3Draw(); return; } V3.dist = Math.min(V3.R * 8, Math.max(V3.R * 0.05, V3.dist * (ev.deltaY < 0 ? 0.87 : 1.15))); v3Draw(); }, { passive: false });
  cv.addEventListener('dblclick', () => { v3Home(); v3Draw(); });
  if (window.ResizeObserver) new ResizeObserver(() => { if (!$('tab3d').hidden) v3Draw(); }).observe($('v3Host'));
  return true;
}
// the point looked at goes up and down with the camera: the view from higher, at the same angle
function v3Lift(d) { V3.ty = Math.min(V3.R, Math.max(0, (V3.ty || 0) + d)); }
function v3Home() { V3.ty = 0; V3.th = (S.az + 180 + 35) * Math.PI / 180; V3.ph = 0.5; V3.dist = V3.R * 2.6; V3.tx = 0; V3.tz = 0; }   // from behind the site, a little to one side, looking along the azimuth
const v3Mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
function v3Draw() {
  const gl = V3.gl; if (!gl || !V3.grid) return; if (!V3.bufs) v3Build();
  if (!V3.ovDist || Math.abs(Math.log(V3.dist / V3.ovDist)) > 0.1) v3Over();
  const cv = $('v3C'), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(2, Math.round(cv.clientWidth * dpr)), h = Math.max(2, Math.round(cv.clientHeight * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const T = [V3.tx, v3Y(Math.max(0, v3H(V3.tx, -V3.tz) == null ? V3.grid.h0 : v3H(V3.tx, -V3.tz))) + (V3.ty || 0), V3.tz], cp = Math.cos(V3.ph), eye = [T[0] + V3.dist * cp * Math.sin(V3.th), T[1] + V3.dist * Math.sin(V3.ph), T[2] + V3.dist * cp * Math.cos(V3.th)];
  const f = [T[0] - eye[0], T[1] - eye[1], T[2] - eye[2]], fl = Math.hypot(...f); f[0] /= fl; f[1] /= fl; f[2] /= fl;
  const sx = [-f[2], 0, f[0]], sl = Math.hypot(sx[0], sx[2]) || 1; sx[0] /= sl; sx[2] /= sl; const u = [sx[1] * f[2] - sx[2] * f[1], sx[2] * f[0] - sx[0] * f[2], sx[0] * f[1] - sx[1] * f[0]];
  const view = new Float32Array([sx[0], u[0], -f[0], 0, sx[1], u[1], -f[1], 0, sx[2], u[2], -f[2], 0, -(sx[0] * eye[0] + sx[1] * eye[1] + sx[2] * eye[2]), -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]), f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2], 1]);
  const near = Math.max(1, V3.dist * 0.02), farP = V3.dist + V3.R * 6, fo = 1 / Math.tan(0.38), proj = new Float32Array([fo / (w / h), 0, 0, 0, 0, fo, 0, 0, 0, 0, (farP + near) / (near - farP), -1, 0, 0, 2 * farP * near / (near - farP), 0]), M = v3Mul(proj, view);
  const bg = v3Hex('--panel'); gl.viewport(0, 0, w, h); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
  gl.useProgram(V3.prog); gl.uniformMatrix4fv(V3.loc.m, false, M); gl.uniform3f(V3.loc.L, -0.45, 0.82, -0.43); gl.uniform1f(V3.loc.al, 1); gl.uniform4f(V3.loc.ov, 0, 0, 0, 0); gl.disable(gl.BLEND); gl.depthMask(true);
  for (const B of [V3.bufs, V3.ov]) { if (!B || !B.n) continue;
    for (const [k, b] of [['p', B.pos], ['c', B.col], ['n', B.nrm]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(V3.loc[k]); gl.vertexAttribPointer(V3.loc[k], 3, gl.FLOAT, false, 0, 0); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.idx); gl.drawElements(gl.TRIANGLES, B.n, gl.UNSIGNED_INT, 0); }
  // the lobe: see-through, drawn after everything solid, so the ground in front hides it and the ground behind shows through
  const LB = LOBE.on && LOBE.bufs; if (LB && LB.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const [k, b] of [['p', LB.pos], ['c', LB.col], ['n', LB.nrm]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(V3.loc[k]); gl.vertexAttribPointer(V3.loc[k], 3, gl.FLOAT, false, 0, 0); }
    // far side first (its triangles face the centre, so from outside they are the ones seen from within), then the near side
    gl.uniform1f(V3.loc.al, 0.6); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, LB.idx); gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK); gl.drawElements(gl.TRIANGLES, LB.n, gl.UNSIGNED_INT, 0); gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, LB.n, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE);
    gl.uniform4f(V3.loc.ov, 1, 1, 1, 0.32); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, LB.lidx); gl.drawElements(gl.LINES, LB.ln, gl.UNSIGNED_INT, 0);
    gl.uniform4f(V3.loc.ov, 0, 0, 0, 0); gl.depthMask(true); gl.disable(gl.BLEND); }
  const host = $('v3Labels'), cw = cv.clientWidth, chh = cv.clientHeight; host.replaceChildren();
  const scr = p => { const X = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], Y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], Wc = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return Wc <= 0 ? null : [(X / Wc * 0.5 + 0.5) * cw, (0.5 - Y / Wc * 0.5) * chh]; };
  // labels: those of the masts give way to one another when they would overlap (the one under the pointer always shows), and the
  // quiet ones (destinations, when there are many) show only under the pointer. V3.scr keeps where things are, for v3Hover.
  const O = scr([0, v3Y(Math.max(0, v3H(0, 0) == null ? V3.grid.h0 : v3H(0, 0))), 0]), boxes = [], hit = []; V3.scr = hit;
  const all = V3.labels.concat(LB && LOBE.label ? [LOBE.label] : []).map(L => ({ L, q: scr(L.p) })).filter(o => o.q);
  for (const o of all.sort((a, b) => (b.L.key === V3.hov) - (a.L.key === V3.hov))) { const L = o.L, [x, y] = o.q, hov = L.key && L.key === V3.hov;
    if (L.key) hit.push({ key: L.key, x, y, o: L.line ? O : null });
    if (x < 0 || y < 0 || x > cw || y > chh) continue; if (L.quiet && !hov) continue;
    const w = L.txt.length * 7.6 + 6, box = [x - w / 2, y - 20, x + w / 2, y - 2];
    if (L.mast && !hov && boxes.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue; if (L.mast) boxes.push(box);
    const e = mk('span', hov ? 'hov' : null, L.txt); e.style.left = x + 'px'; e.style.top = (y - 4) + 'px'; host.append(e); }
}
// the pointer over the 3D view, no button down: the mast or the line of a destination under it shows its label
function v3Hover(ev) {
  if (!V3.scr || ev.buttons) return; const b = $('v3C').getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top; let best = null, bd = 1e9;
  for (const h of V3.scr) { let d;
    if (h.o) { const [x0, y0] = h.o, dx = h.x - x0, dy = h.y - y0, u = Math.min(1, Math.max(0.04, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1))); d = Math.hypot(x - x0 - u * dx, y - y0 - u * dy) / 7; }
    else d = Math.hypot(x - h.x, y - h.y) / 14;
    if (d <= 1 && d < bd) { bd = d; best = h.key; } }
  if (best !== V3.hov) { V3.hov = best; if (!best || best[0] === 'd' || V3.hovLine) V3.ovDist = 0; V3.hovLine = !!best && best[0] === 'd'; v3Draw(); }
}
$('v3C').addEventListener('pointermove', v3Hover); $('v3C').addEventListener('pointerleave', () => { if (V3.hov) { V3.hov = null; V3.hovLine = false; V3.ovDist = 0; v3Draw(); } });
/* ---------- 3D lobe: the pattern of one antenna (or the stack) over the real terrain of every bearing ---------- */
// Each bearing is one full-wave run over its own profile (every 10 degrees first, then every 5). In azimuth the antenna has a
// typical shape (beamwidth and front-to-back of that kind of antenna, not a NEC model). Up to 90 degrees of elevation: full wave
// up to JOIN.from and rays from JOIN.to, joined as in the Terrain tab. Size in dB: 30 dB from the maximum to the centre.
const LOBE = { on: false, i: 0, mode: 'aim', size: 1, key: '', run: 0, data: null, bufs: null, label: null, mem: new Map() };
// Finished lobes are kept in the browser (IndexedDB 'ta-lobes', the last 40), keyed by everything the result depends on: place,
// antennas, heights, band, profile length (forward and behind), curvature and ground. LOBE_REV goes up when the calculation itself changes.
const LOBE_REV = 7;   // v0.90: every bearing up to 90 degrees over its own terrain (before: full wave to 35 and flat ground above), and the bearings with a steep foot
const lobeTx = (mode, fn) => new Promise((ok, no) => { let q; try { q = indexedDB.open('ta-lobes', 1); } catch (e) { no(e); return; } q.onupgradeneeded = () => q.result.createObjectStore('lobes', { keyPath: 'k' }); q.onerror = () => no(q.error);
  q.onblocked = () => no(new Error('blocked'));
  // whatever goes wrong ends the promise: a request that throws, a transaction that fails or is aborted (no room left, for one)
  q.onsuccess = () => { try { const tx = q.result.transaction('lobes', mode), r = fn(tx.objectStore('lobes')); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); tx.onabort = () => no(tx.error || new Error('aborted')); } catch (e) { no(e); } }; });
const lobeGet = key => lobeTx('readonly', st => st.get(key)).then(v => (v && v.d && Array.isArray(v.d.az) && Array.isArray(v.d.G) && (v.d.az.length === 72 || v.d.az.length === 36) && v.d.G.length === v.d.az.length && v.d.G[0].length === LOBE_N ? { ...v.d, done: v.d.az.length === 72 } : null)).then(v => { lobeStoreSay('v3ReadErr', null); return v; }, e => { lobeStoreSay('v3ReadErr', e); return null; });
// a failure to keep or to read a lobe is said under the 3D view (and in the console), and the line goes with the next one that works
function lobeStoreSay(key, e) { const el = $('v3Store'); if (!e) { if (el.dataset.k === key) { el.hidden = true; el.textContent = ''; el.dataset.k = ''; } return; } el.dataset.k = key; el.textContent = t(key)(String((e && (e.name || e.message)) || e)); el.hidden = false; console.warn('ta-lobes:', e); }
async function lobePut(key, D) { try { await lobeTx('readwrite', st => st.put({ k: key, t: Date.now(), d: { az: D.az.slice(), G: D.G.slice(), type: D.type, lat: D.lat, lon: D.lon, top: D.top, steep: (D.steep || []).slice(), done: D.az.length === 72 } })); const all = await lobeTx('readonly', st => st.getAll()); for (const old of (all || []).sort((a, b) => b.t - a.t).slice(40)) await lobeTx('readwrite', st => st.delete(old.k)); lobeStoreSay('v3SaveErr', null); return true; } catch (e) { lobeStoreSay('v3SaveErr', e); return false; } }
// Elevations of the lobe: whole degrees from 1 to 90. Each bearing is worked out exactly as a curve of the Terrain tab: the full wave
// over G_PE up to JOIN.to, rays over G_HI from JOIN.from (the ground of highKeep), joined in between and averaged over 1.25
// degrees (five points a quarter of a degree apart); the lobe keeps the value at every whole degree. So on the bearing the antenna
// points at, the lobe and the Terrain curve are the same numbers. (Up to v0.90c the lobe took one sample per degree, and with the
// antenna several wavelengths up a sample fell on a crest or on a null from one bearing to the next.)
const LOBE_N = 90, LOBE_ALL = Array.from({ length: LOBE_N }, (_, i) => i + 1);
const lobeRow = (lo, hi) => { const c = avg90(join90(lo, hi), 0); return LOBE_ALL.map(a => c[a * 4 - 1]); };   // lo, hi: field over G_PE and over G_HI
// how far up the unrolled lobe goes: 35 degrees, or 90 when a destination loaded (or the statistics of the Terrain tab) has time above 35
// on this band; a choice by hand lasts until the band or the destinations change
const LOBE_VIEW = { top: 0, key: '' }, lobeViewKey = () => S.ant.band + '|' + S.dests.map(d => d.code).join() + '|' + (S.aoa ? S.aoa.name || '' : ''), lobeTop = () => (LOBE_VIEW.top && LOBE_VIEW.key === lobeViewKey() ? LOBE_VIEW.top : [aoaPct(), ...S.dests.map(d => d.bands && d.bands[S.ant.band])].some(above35) ? 90 : 35);
const AZP = { sq: [100, 22.8] };   // half-power beamwidth (degrees), front-to-back (dB) of the 4 Square, from the Designer
function azGain(type, d) { const c = Math.cos(d * Math.PI / 180); if (type === 'dl') return 10 * Math.log10(Math.max(c * c, 0.0166));   /* the loop: -17.8 dB in its own plane (NEC) */ const p = AZP[type]; if (!p) return 0; const m = Math.log(0.5) / Math.log((1 + Math.cos(p[0] / 2 * Math.PI / 180)) / 2), fb = 10 ** (-p[1] / 10); return 10 * Math.log10(fb + (1 - fb) * ((1 + c) / 2) ** m); }
const lobeAnts = () => { const L = antList(); if (LOBE.i === 'st') { const ix = stackIdx(); if (ix.length > 1) return ix.map(q => L[q]); LOBE.i = 0; } return [L[Math.min(+LOBE.i || 0, L.length - 1)]]; };
function lobeControls() {
  const L = antList(), st = stackIdx().length > 1, sel = $('v3LobeAnt'); sel.replaceChildren(...L.map((a, i) => { const tw = twOf(a); return new Option(`${i + 1} · ${antLabel(a)} · ${tw ? twName(tw) : t('twSite')}`, i); }), ...(st ? [new Option('Stack', 'st')] : [])); if (LOBE.i === 'st' && !st) LOBE.i = 0; if (LOBE.i !== 'st') LOBE.i = Math.min(+LOBE.i || 0, L.length - 1); sel.value = LOBE.i;
  $('v3LobeMode').replaceChildren(new Option(t('v3Aim')(fmt(S.az)), 'aim'), new Option(t('v3Turn'), 'turn')); $('v3LobeMode').value = LOBE.mode;
  $('v3LobeSz').replaceChildren(...[0.5, 0.82, 1, 1.5, 2, 3].map(v => new Option('×' + fmt(v, v % 1 ? 2 : 0), v))); $('v3LobeSz').value = LOBE.size;
  $('v3LobeBtn').setAttribute('aria-pressed', LOBE.on); $('v3LobeCtl').hidden = !LOBE.on; $('v3LobeNote').hidden = !LOBE.on; if (!LOBE.on) { $('v3Tab').hidden = true; v3Lay(); }
}
// the lobe of any antenna of the list, or of the stack ('st'): which antennas, where they stand, the key of the store, and the calculation itself
const lobeSet = id => { const L = antList(); if (id === 'st') { const ix = stackIdx(); return ix.length > 1 ? ix.map(q => L[q]) : null; } return L[+id] ? [L[+id]] : null; };
const lobeIds = () => [...antList().map((_, i) => String(i)), ...(stackIdx().length > 1 ? ['st'] : [])];
const lobePlace = ants => { const T = twOf(ants[0]); return T ? [T.lat, T.lon] : [S.lat, S.lon]; };
const lobeKeyOf = ants => { const [lat, lon] = lobePlace(ants); return JSON.stringify([LOBE_REV, lat, lon, ants.map(A => [A.type, elHeight(A), A.ph || 0]), S.ant.band, S.dist, S.back, curvKey()]); };
function lobeMix(ants) { const n = ants.length, rot = ants.map(A => { const a = n > 1 ? -(A.ph || 0) * Math.PI / 180 : 0; return [Math.cos(a), Math.sin(a)]; }), amp = ants.map(A => 10 ** (TA_ENGINE.ANTENNAS[A.type].gain / 20));
  return list => list[0].re.map((_, i) => { let re = 0, im = 0; list.forEach((v, q) => { re += amp[q] * (v.re[i] * rot[q][0] - v.im[i] * rot[q][1]); im += amp[q] * (v.re[i] * rot[q][1] + v.im[i] * rot[q][0]); }); return Math.hypot(re, im) / Math.sqrt(n); }); }   // field, not dB
function lobeNew(ants) { const [lat, lon] = lobePlace(ants); return { az: [], G: [], steep: [], type: ants[0].type, lat, lon, top: Math.max(...ants.map(A => elHeight(A))), done: false }; }
// fills D: every 10 degrees first, then every 5; kept in the store after each pass. True when whole, false when left half way; a profile that cannot be fetched throws.
async function lobeFill(D, key, ants, prog, alive, step) {
  // Each pass is one batch for the workers: for every antenna and bearing the full wave (G_PE) and the rays above JOIN.from (G_HI,
  // with the pattern that has its floor towards the zenith), so nothing heavy runs in the page. prog(percent of the pass, 'first' | 'refine').
  const f = elFreq(), n = ants.length, mix = lobeMix(ants), lamHi = 299.792458 / f, pause = () => new Promise(r2 => setTimeout(r2));   // the page breathes between the steps of a pass
  for (const first of [0, 5]) {
    if (D.az.includes(first)) continue;
    const stage = first ? 'refine' : 'first', azs = [], raws = [], pfs = []; for (let a = first; a < 360; a += 10) azs.push(a);
    prog(0, stage);
    for (const az of azs) { if (!alive()) return false; const pf = await fetchProfile(az, D.lat, D.lon); raws.push(peProfile(pf.P)); pfs.push(pf); if (ants.some(A => steepFoot(pf.P, elHeight(A), f)) && !D.steep.includes(az)) D.steep.push(az); }
    await pause(); if (!alive()) return false;
    const per = [], perHi = [], m = azs.length, total = 2 * m * n; let made = 0;
    for (const A of ants) { const base = made, a = TA_ENGINE.ANTENNAS[A.type], h = elHeight(A), jobs = raws.map(r => ({ ...r, h, fMHz: f, angles: G_PE, pol: a.pol }));
      for (const [k, pf] of pfs.entries()) { const g = engineProfile(pf.P, pf.PB, { h, lam: lamHi }); jobs.push({ ray: true, xs: g.xs, zs: g.zs, grounds: g.grounds, h, fMHz: f, pol: a.pol, angles: G_HI }); if (k % 4 === 3) { await pause(); if (!alive()) return false; } }
      const res = await peBatch(jobs, A.type, d => prog(Math.round(100 * (base + d) / total), stage), alive); if (!res || !alive()) return false;
      per.push(res.slice(0, m)); perHi.push(res.slice(m)); made += 2 * m; }
    if (D.az.includes(first)) continue;   /* someone else filled this pass meanwhile */
    await pause();
    azs.forEach((az, k) => { D.az.push(az); D.G.push(lobeRow(mix(per.map(r => r[k])), mix(perHi.map(r => r[k])))); });
    const ord = D.az.map((_, i) => i).sort((a, b) => D.az[a] - D.az[b]); D.az = ord.map(i => D.az[i]); D.G = ord.map(i => D.G[i]);
    D.done = D.az.length === 72; LOBE.mem.set(key, D); await lobePut(key, D);   // kept after each pass, so a run left after the first one is not lost
    step(); await pause();
  }
  D.done = true; return true;
}
async function lobeRun() {
  const ants = lobeAnts(), key = lobeKeyOf(ants);
  // same antenna and terrain: nothing to compute again (a change of azimuth only turns the lobe), and a run under way goes on
  if (LOBE.key === key && LOBE.data && (LOBE.data.done || LOBE.live)) { lobeBuild(); v3Draw(); return; }
  // computed before, in this session or in an earlier one: taken from the store (memory first, then the browser's database)
  if (!LOBE.mem.has(key)) { const want = ++LOBE.run; LOBE.live = false; const hit = await lobeGet(key); if (want !== LOBE.run) return; if (hit && !LOBE.mem.has(key)) LOBE.mem.set(key, hit); }
  const kept = LOBE.mem.get(key) || null;   // whole, or only the first pass (every 10 degrees) when the run was left half way: then it goes on from there
  if (kept && kept.done) { LOBE.run++; LOBE.live = false; LOBE.key = key; LOBE.data = kept; LOBE.bufs = null; lobeBuild(); v3Draw(); return; }
  const id = ++LOBE.run, alive = () => { const ok = id === LOBE.run && LOBE.on && !$('tab3d').hidden; if (!ok && id === LOBE.run) LOBE.live = false; return ok; }; LOBE.live = true;
  LOBE.key = key; LOBE.bufs = null; $('v3LobeInfo').textContent = t('v3Calc')(0, kept ? 'refine' : 'first');
  const D = LOBE.data = kept || lobeNew(ants);
  // nothing of this antenna yet: the lobe that was on screen (another antenna or height) is taken away, not left as if it were this one
  if (D.az.length) lobeBuild(); else { LOBE.mesh = null; LOBE.label = null; } v3Draw();
  lobeTable();
  let ok = false; try { ok = await lobeFill(D, key, ants, (p, st) => { if (id === LOBE.run) $('v3LobeInfo').textContent = t('v3Calc')(p, st); }, alive, () => { if (id === LOBE.run) { lobeBuild(); v3Draw(); } }); } catch (e) { if (id === LOBE.run) { LOBE.live = false; $('v3LobeInfo').textContent = t('err') + e.message; } return; }
  if (!ok || id !== LOBE.run) return; LOBE.live = false; lobeBuild(); v3Draw();
}
// how the 3D view, the chart and the table share the card: stacked, side by side, only one or the other. Kept in the browser.
const V3LAY = { key: 'ta-v3lay', pick: null, w: null };
try { const v = localStorage.getItem(V3LAY.key); if (['stack', 'side', 'only3', 'data'].includes(v)) V3LAY.pick = v; const w = +localStorage.getItem(V3LAY.key + '-w'); if (w >= 30 && w <= 75) V3LAY.w = w; } catch (e) {}
function v3Lay() {
  const has = !$('v3Tab').hidden && !OUT.lobe, wide = window.innerWidth >= 1000, pick = V3LAY.pick || (window.innerWidth >= 1300 ? 'side' : 'stack'), eff = !has ? 'stack' : pick === 'side' && CMP.all ? 'data' : pick === 'side' && !wide ? 'stack' : pick, sp = $('v3Split'), seg = $('v3Lay');
  seg.hidden = !has; for (const r of seg.querySelectorAll('input')) { r.checked = r.value === pick; r.parentNode.title = t('v3LayT')[r.value]; r.setAttribute('aria-label', t('v3LayT')[r.value]); r.parentNode.hidden = r.value === 'side' && !wide; }
  if (V3LAY.w) sp.style.setProperty('--v3w', V3LAY.w + '%');
  if (sp.dataset.lay !== eff) { sp.dataset.lay = eff; if (!$('tab3d').hidden) { v3Draw(); lobeChartAll(); } }
  return eff;
}
$('v3Lay').addEventListener('change', ev => { V3LAY.pick = ev.target.value; try { localStorage.setItem(V3LAY.key, V3LAY.pick); } catch (e) {} v3Lay(); });
window.addEventListener('resize', () => { if (!$('tab3d').hidden) v3Lay(); });
(() => { const d = $('v3Div'); let on = false; d.addEventListener('pointerdown', ev => { on = true; d.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  d.addEventListener('pointermove', ev => { if (!on) return; const b = $('v3Split').getBoundingClientRect(); V3LAY.w = Math.min(75, Math.max(30, Math.round(1000 * (ev.clientX - b.left) / b.width) / 10)); $('v3Split').style.setProperty('--v3w', V3LAY.w + '%'); v3Draw(); });
  const up = () => { if (!on) return; on = false; try { localStorage.setItem(V3LAY.key + '-w', V3LAY.w); } catch (e) {} }; d.addEventListener('pointerup', up); d.addEventListener('pointercancel', up); })();
// between the 3D view and the table: peak gain by bearing, and the lobe unrolled (bearing across, elevation up, colour = gain).
// Other antennas of the list can be laid over the first chart, and every unrolled lobe shown at once, two to a row.
const lobeHue = u => { const h = (1 - u) * 4, i = Math.min(3, Math.floor(h)), f2 = h - i; return i === 0 ? [1, f2, 0] : i === 1 ? [1 - f2, 1, 0] : i === 2 ? [0, 1, f2] : [0, 1 - f2, 1]; }, LOBE_SPAN = 20;
const CMP = { sel: new Set(), all: false, busy: false, sig: '' }, CMP_COL = ['#e2ab4a', '#62c48a', '#c792ea', '#f2776f', '#58bfe6', '#ff8b4d', '#9aa7b0'];
const lobeMainId = () => String(LOBE.i), cmpWanted = () => lobeIds().filter(id => id !== lobeMainId() && (CMP.all || CMP.sel.has(id))), cmpData = id => { const a = lobeSet(id); return a ? LOBE.mem.get(lobeKeyOf(a)) || null : null; };
const lobeName = id => (id === 'st' ? 'Stack' : `${+id + 1} · ${antLabel(antList()[+id])}`), lobeAng = r => fmt(r.a, r.a % 1 ? 1 : 0) + '°';
function lobeRows(D) { const nL = LOBE_N, rows = D.az.map((az, k) => { let j = 0; for (let q = 1; q < nL; q++) if (D.G[k][q] > D.G[k][j]) j = q; return { az, g: D.G[k][j], a: LOBE_ALL[j] }; }); return { rows, best: rows.reduce((a, b) => (b.g > a.g ? b : a)), worst: rows.reduce((a, b) => (b.g < a.g ? b : a)) }; }
const lobeCss = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function lobeCanvas(cv) { const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return null; const dpr = Math.min(2, window.devicePixelRatio || 1); if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); c.font = '11px ' + (lobeCss('--mono') || 'monospace'); c.textBaseline = 'middle'; c.lineWidth = 1; return { c, W, H }; }
// one unrolled lobe, between h0 and h1 of a canvas; gref is the gain painted red
function lobeHeatPanel(c, it, x0, x1, h0, h1, H, gref) {
  const D = it.D, rows = it.rows, nA = rows.length, nL = lobeTop(), aLo = 1, aHi = nL, X = az => x0 + (x1 - x0) * az / 360, Y = a => h1 - (h1 - h0) * (a - aLo) / (aHi - aLo), muted = lobeCss('--muted'), line = lobeCss('--line');
  // one pixel per bearing and angle, stretched smooth (the first bearing repeated at the end, to close the turn)
  const im = document.createElement('canvas'); im.width = nA + 1; im.height = nL; const ic = im.getContext('2d'), px = ic.createImageData(nA + 1, nL);
  for (let k = 0; k <= nA; k++) for (let j = 0; j < nL; j++) { const col = lobeHue(Math.min(1, Math.max(0, (D.G[k % nA][j] - gref + LOBE_SPAN) / LOBE_SPAN))), q = 4 * ((nL - 1 - j) * (nA + 1) + k); px.data[q] = 255 * col[0]; px.data[q + 1] = 255 * col[1]; px.data[q + 2] = 255 * col[2]; px.data[q + 3] = 255; }
  ic.putImageData(px, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(im, 0.5, 0.5, nA, nL - 1, x0, h0, x1 - x0, h1 - h0);
  c.fillStyle = muted; c.textAlign = 'right'; c.lineWidth = 1;
  for (const a of (aHi === 90 ? [aLo, 10, 20, 30, 40, 50, 60, 70, 80, aHi] : [aLo, 5, 10, 15, 20, 25, 30, aHi])) { c.fillText(fmt(a) + '°', x0 - 6, Y(a)); if (a > aLo && a < aHi) { c.globalAlpha = 0.25; c.strokeStyle = '#000'; c.beginPath(); c.moveTo(x0, Y(a) + 0.5); c.lineTo(x1, Y(a) + 0.5); c.stroke(); c.globalAlpha = 1; } }
  c.textAlign = 'center'; for (let az = 0; az <= 360; az += 30) { c.globalAlpha = 0.25; c.strokeStyle = '#000'; c.beginPath(); c.moveTo(X(az) + 0.5, h0); c.lineTo(X(az) + 0.5, h1); c.stroke(); c.globalAlpha = 1; c.fillText(fmt(az) + '°', X(az), h1 + 12); }
  c.strokeStyle = line; c.strokeRect(x0 + 0.5, h0 + 0.5, x1 - x0, h1 - h0); c.fillText(t('v3ChAz'), (x0 + x1) / 2, H - 6);
  c.save(); c.translate(11, (h0 + h1) / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText(t('v3ChEl'), 0, 0); c.restore();
  const sx = x1 + 14; for (let y = h0; y < h1; y++) { const col = lobeHue(1 - (y - h0) / (h1 - h0)); c.fillStyle = `rgb(${255 * col[0] | 0},${255 * col[1] | 0},${255 * col[2] | 0})`; c.fillRect(sx, y, 10, 1.5); }
  c.fillStyle = muted; c.textAlign = 'left'; for (let d = 0; d <= LOBE_SPAN; d += 5) c.fillText(fmt(gref - d, 0), sx + 14, h0 + (h1 - h0) * d / LOBE_SPAN); c.fillText('dBi', sx + 14, h1 + 12);
  // where the peak falls
  // (a peak above the view: a small arrow at the top edge)
  for (const r of [...rows, { ...rows[0], az: 360 }]) { const x = X(r.az); if (r.a > aHi) { for (const [col, d] of [['rgba(0,0,0,.55)', 1.2], ['#fff', 0]]) { c.fillStyle = col; c.beginPath(); c.moveTo(x, h0 + 1 - d); c.lineTo(x - 3.2 - d, h0 + 7 + d); c.lineTo(x + 3.2 + d, h0 + 7 + d); c.closePath(); c.fill(); } continue; }
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(x, Y(r.a), 2.8, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, Y(r.a), 1.7, 0, 7); c.fill(); }
  // destinations and the azimuth chosen
  c.textAlign = 'center'; c.fillStyle = muted; c.strokeStyle = muted; let last = -99; for (const d of [...S.dests].sort((a, b) => a.az - b.az)) { const x = X(((d.az % 360) + 360) % 360); c.beginPath(); c.moveTo(x + 0.5, h1 + 19); c.lineTo(x + 0.5, h1 + 24); c.stroke(); if (x - last > 26) { c.fillText(d.code, x, h1 + 30); last = x; } }
  c.strokeStyle = lobeCss('--hot'); c.lineWidth = 1.6; c.beginPath(); c.moveTo(X(S.az), h0); c.lineTo(X(S.az), h1); c.stroke(); c.lineWidth = 1;
}
// the main chart: peak gain by bearing of the antenna of the lobe (and of the others ticked), and under it its unrolled lobe (unless all of them are shown below)
function lobeChart(main, others) {
  const cv = $('v3Chart'); cv.classList.toggle('onlytop', CMP.all); $('v3TopRow').classList.toggle('below', CMP.all);   /* the selector sits on the unrolled lobe: over it, or over the grid of them */ const K = lobeCanvas(cv); if (!K) return; const { c, W, H } = K;
  const ink = lobeCss('--ink'), muted = lobeCss('--muted'), line = lobeCss('--line'), x0 = 50, x1 = W - 66, t0 = 24, t1 = 110, h0 = 154, h1 = H - 44, X = az => x0 + (x1 - x0) * az / 360, every = [main, ...others];
  const top = Math.max(...every.map(o => o.best.g)), bot = Math.min(...every.map(o => o.worst.g)), lo = Math.floor(Math.min(bot, top - 2) - 0.3), hi = Math.ceil(top + 0.2), YG = g => t1 - (t1 - t0) * (g - lo) / (hi - lo);
  c.strokeStyle = line; c.fillStyle = muted; c.textAlign = 'right';
  for (let g = lo; g <= hi; g += (hi - lo > 8 ? 2 : 1)) { c.globalAlpha = 0.6; c.beginPath(); c.moveTo(x0, YG(g) + 0.5); c.lineTo(x1, YG(g) + 0.5); c.stroke(); c.globalAlpha = 1; c.fillText(fmt(g), x0 - 6, YG(g)); }
  c.textAlign = 'center'; for (let az = 0; az <= 360; az += 30) { c.globalAlpha = 0.6; c.beginPath(); c.moveTo(X(az) + 0.5, t0); c.lineTo(X(az) + 0.5, t1); c.stroke(); c.globalAlpha = 1; if (CMP.all) c.fillText(fmt(az) + '°', X(az), t1 + 10); }
  c.strokeRect(x0 + 0.5, t0 + 0.5, x1 - x0, t1 - t0); c.textAlign = 'left'; c.fillText(t('v3ChPk'), x0, t0 - 11);
  const ids = lobeIds(); for (const o of [...others, main]) { c.strokeStyle = o === main ? ink : CMP_COL[ids.indexOf(o.id) % CMP_COL.length]; c.lineWidth = o === main ? 1.9 : 1.5; c.beginPath(); [...o.rows, { ...o.rows[0], az: 360 }].forEach((r, i) => (i ? c.lineTo(X(r.az), YG(r.g)) : c.moveTo(X(r.az), YG(r.g)))); c.stroke(); }
  for (const [r, col] of [[main.best, lobeCss('--ok')], [main.worst, lobeCss('--bad')]]) { c.fillStyle = col; c.beginPath(); c.arc(X(r.az), YG(r.g), 4, 0, 7); c.fill(); }
  c.strokeStyle = lobeCss('--hot'); c.lineWidth = 1.6; c.beginPath(); c.moveTo(X(S.az), t0); c.lineTo(X(S.az), t1); c.stroke(); c.lineWidth = 1;
  if (!CMP.all) lobeHeatPanel(c, main, x0, x1, h0, h1, H, main.best.g);
  cv._g = { x0, x1, t0, t1, h0: CMP.all ? null : h0, h1: CMP.all ? null : h1, it: main, others };
}
function lobeChartAll() {
  if ($('v3Tab').hidden || !LOBE.data || !LOBE.data.az.length) return;
  { const e = $('v3Top'); if (!e.options.length || e.options[0].text !== t('top35')) e.replaceChildren(new Option(t('top35'), 35), new Option(t('top90'), 90)); e.value = lobeTop(); }
  const main = { id: lobeMainId(), D: LOBE.data, ...lobeRows(LOBE.data) }, others = cmpWanted().map(id => { const D = cmpData(id); return D && D.az.length ? { id, D, ...lobeRows(D) } : null; }).filter(Boolean);
  lobeChart(main, others); const grid = $('v3Grid'); grid.hidden = !CMP.all; if (!CMP.all) { grid.replaceChildren(); return; }
  const every = [main, ...others].sort((a, b) => lobeIds().indexOf(a.id) - lobeIds().indexOf(b.id)), gref = Math.max(...every.map(o => o.best.g)), figs = every.map(o => { const f = document.createElement('figure'), cap = document.createElement('figcaption'), cv = document.createElement('canvas'), wr = document.createElement('div'), rd = document.createElement('p'); wr.className = 'chw'; wr.append(cv); rd.className = 'small read'; rd.textContent = '\u00a0'; cv._read = rd; cap.textContent = lobeName(o.id) + ' — ' + t('v3CmpPk')(fmt(o.best.g, 1), lobeAng(o.best), fmt(o.best.az)); cap.className = 'small'; f.append(cap, wr, rd); lobeChartEvents(cv); return [f, cv, o]; });
  grid.replaceChildren(...figs.map(x => x[0]));
  for (const [, cv, o] of figs) { const K = lobeCanvas(cv); if (!K) continue; const x0 = 50, x1 = K.W - 66, h0 = 8, h1 = K.H - 44; lobeHeatPanel(K.c, o, x0, x1, h0, h1, K.H, gref); cv._g = { x0, x1, t0: null, t1: null, h0, h1, it: o, others: [], name: lobeName(o.id) }; }
}
// the cross hair and the reading under each chart: the same bearing (and elevation) on all of them at once
const lobeCanvases = () => [$('v3Chart'), ...$('v3Grid').querySelectorAll('canvas')].filter(cv => cv._g && cv.clientWidth);
function lobeLines(cv) { if (!cv._x) { const mk = cls => { const d = document.createElement('div'); d.className = cls; d.hidden = true; cv.parentNode.append(d); return d; }; cv._x = mk('chx'); cv._y = mk('chy'); } return cv; }
function lobeCross(az, a) {
  for (const cv of lobeCanvases()) { const G = lobeLines(cv)._g, x = G.x0 + (G.x1 - G.x0) * az / 360, top = G.t0 != null ? G.t0 : G.h0, bot = G.h1 != null ? G.h1 : G.t1, aLo = 1, aHi = lobeTop();
    cv._x.hidden = false; cv._x.style.left = x + 'px'; cv._x.style.top = top + 'px'; cv._x.style.height = (bot - top) + 'px';
    cv._y.hidden = a == null || G.h0 == null; if (!cv._y.hidden) { cv._y.style.left = G.x0 + 'px'; cv._y.style.width = (G.x1 - G.x0) + 'px'; cv._y.style.top = (G.h1 - (G.h1 - G.h0) * (a - aLo) / (aHi - aLo)) + 'px'; }
    const off = r => Math.abs(((r.az - az + 540) % 360) - 180), near = rows => rows.reduce((p2, q) => (off(q) < off(p2) ? q : p2)), r = near(G.it.rows), ai = a == null || G.h0 == null ? -1 : LOBE_ALL.indexOf(Math.round(a));
    if (cv._read) cv._read.textContent = (ai < 0 ? t('v3ChRead1')(fmt(r.az), fmt(r.g, 1), lobeAng(r)) : t('v3ChRead')(fmt(r.az), fmt(LOBE_ALL[ai]), fmt(G.it.D.G[G.it.D.az.indexOf(r.az)][ai], 1), fmt(r.g, 1), lobeAng(r))) + G.others.map(o => ` · ${o.id === 'st' ? 'Stack' : +o.id + 1}: ${fmt(near(o.rows).g, 1)} dBi`).join(''); }
}
function lobeCrossOff() { for (const cv of lobeCanvases()) { if (cv._x) { cv._x.hidden = true; cv._y.hidden = true; } if (cv._read) cv._read.textContent = ' '; } }
function lobeChartAt(ev) { const cv = ev.currentTarget, G = cv._g; if (!G) return null; const b = cv.getBoundingClientRect(), x = ev.clientX - b.left, y = ev.clientY - b.top, inTop = G.t0 != null && y >= G.t0 && y <= G.t1, inHeat = G.h0 != null && y >= G.h0 && y <= G.h1; if (x < G.x0 || x > G.x1 || !(inTop || inHeat)) return null;
  return { az: Math.min(359.99, 360 * (x - G.x0) / (G.x1 - G.x0)), a: inHeat ? 1 + (lobeTop() - 1) * (G.h1 - y) / (G.h1 - G.h0) : null }; }
function lobeChartEvents(cv) {
  cv.addEventListener('pointermove', ev => { const p = lobeChartAt(ev); if (p) lobeCross(p.az, p.a); else lobeCrossOff(); });
  cv.addEventListener('pointerleave', lobeCrossOff);
  cv.addEventListener('click', ev => { const p = lobeChartAt(ev); if (p) azSet(Math.round(p.az) % 360); });
}
$('v3Chart')._read = $('v3ChartRead'); lobeChartEvents($('v3Chart'));
if (window.ResizeObserver) new ResizeObserver(() => lobeChartAll()).observe($('v3ChartBox'));
// the ticks of the antennas to compare, and the button that shows every unrolled lobe
function cmpControls() {
  const ids = lobeIds(), box = $('v3Cmp'), main = lobeMainId(); for (const id of [...CMP.sel]) if (!ids.includes(id)) CMP.sel.delete(id);
  box.hidden = ids.length < 2; if (box.hidden) { CMP.all = false; return; }
  const sig = [lang, main, CMP.all, [...CMP.sel].join(), ids.map(lobeName).join('|'), document.documentElement.dataset.theme || ''].join('~'); if (sig === CMP.sig) return; CMP.sig = sig;
  const list = $('v3CmpList'); list.replaceChildren(...ids.map((id, k) => { const lb = document.createElement('label'), cb = document.createElement('input'), sw = document.createElement('i'), tx = document.createElement('span'); lb.className = 'inline'; cb.type = 'checkbox'; cb.value = id; cb.checked = id === main || CMP.all || CMP.sel.has(id); cb.disabled = id === main || CMP.all; sw.style.background = id === main ? lobeCss('--ink') : CMP_COL[k % CMP_COL.length]; tx.textContent = lobeName(id); lb.append(cb, ' ', sw, ' ', tx); return lb; }));
  $('v3CmpAll').setAttribute('aria-pressed', CMP.all);
}
$('v3CmpList').addEventListener('change', ev => { const cb = ev.target; if (cb.checked) CMP.sel.add(cb.value); else CMP.sel.delete(cb.value); cmpControls(); lobeChartAll(); cmpRun(); });
$('v3CmpAll').addEventListener('click', () => { CMP.all = !CMP.all; cmpControls(); v3Lay(); lobeChartAll(); cmpRun(); });
// the lobes of the antennas to compare: from the store, or computed one at a time once the lobe on screen is whole
async function cmpRun() {
  if (CMP.busy) return; CMP.busy = true; let said = false; const idle = () => !LOBE.on || $('tab3d').hidden || LOBE.live || !LOBE.data || !LOBE.data.done;
  try { for (;;) {
    if (idle()) break;
    let id = null, key = '', ants = null; for (const q of cmpWanted()) { const a = lobeSet(q), k = lobeKeyOf(a); if (!LOBE.mem.has(k)) { const hit = await lobeGet(k); if (hit && !LOBE.mem.has(k)) { LOBE.mem.set(k, hit); lobeChartAll(); } } const d = LOBE.mem.get(k); if (!d || !d.done) { id = q; key = k; ants = a; break; } }
    if (id == null || idle()) break;
    const same = () => { const a = lobeSet(id); return !!a && lobeKeyOf(a) === key && cmpWanted().includes(id); }; if (!same()) continue;
    const D = LOBE.mem.get(key) || lobeNew(ants), name = lobeName(id), alive = () => !idle() && same(); let ok = false;
    try { ok = await lobeFill(D, key, ants, (p, st) => { $('v3CmpInfo').textContent = t('v3CmpCalc')(name, Math.round(st === 'refine' ? 50 + p / 2 : p / 2)); }, alive, lobeChartAll); } catch (e) { $('v3CmpInfo').textContent = t('err') + e.message; said = true; break; }
    if (ok) lobeChartAll();
  } } finally { CMP.busy = false; if (!said) $('v3CmpInfo').textContent = ''; }
}
// under the 3D view: the antenna turned to every bearing, its peak gain over the real terrain and the angle where it happens
function lobeTable() {
  const D = LOBE.data, box = $('v3Tab'); if (!LOBE.on || !D || !D.az.length) { box.hidden = true; v3Lay(); return; }
  const { rows, best, worst } = lobeRows(D), span = Math.max(3, best.g - worst.g), off = r => Math.abs(((r.az - S.az + 540) % 360) - 180), now = rows.reduce((a, b) => (off(b) < off(a) ? b : a));
  const ang = lobeAng, C = t('v3TabC'), el = (tag, txt, cls) => { const e = document.createElement(tag); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
  { // bearings where the ground falls steeply from the foot, as ranges; and the line about antennas more than a wavelength up
    const st = (D.steep || []).slice().sort((a, b) => a - b), step = D.az.length > 36 ? 5 : 10, runs = []; for (const a of st) { const r = runs[runs.length - 1]; if (r && a - r[1] <= step) r[1] = a; else runs.push([a, a]); }
    if (runs.length > 1 && runs[0][0] === 0 && runs[runs.length - 1][1] + step >= 360) { runs[0][0] = runs.pop()[0]; }
    $('v3Steep').hidden = !runs.length; $('v3Steep').textContent = runs.length ? t('steepW')(st.length === D.az.length ? '' : t('steepAz')(runs.map(r => (r[0] === r[1] ? fmt(r[0]) + '°' : fmt(r[0]) + '° ' + t('toWord') + ' ' + fmt(r[1]) + '°')).join(', '))) : '';
    const high = D.top > 299.792458 / elFreq(); $('v3Lobes').hidden = !high; $('v3Lobes').textContent = high ? t('v3Lobes') : ''; }
  $('v3TabSum').textContent = t('v3TabSum')(fmt(best.g, 1), ang(best), fmt(best.az), fmt(worst.g, 1), ang(worst), fmt(worst.az), fmt(best.g - worst.g, 1), rows.length);
  const per = Math.ceil(rows.length / 4), tabs = [];
  for (let q = 0; q < rows.length; q += per) { const tb = el('table'), hd = el('thead'), hr = el('tr'), bd = el('tbody'); C.forEach(c => hr.append(el('th', c))); hr.append(el('th')); hd.append(hr);
    for (const r of rows.slice(q, q + per)) { const tr = el('tr', null, [r === best ? 'best' : r === worst ? 'worst' : '', r === now ? 'now' : ''].join(' ').trim()), bar = el('td', null, 'bar'), i = el('i'); i.style.width = Math.round(100 - 92 * (best.g - r.g) / span) + '%'; bar.append(i);
      tr.append(el('td', fmt(r.az) + '°'), el('td', fmt(r.g, 1) + ' dBi'), el('td', ang(r)), bar); tr.addEventListener('click', () => azSet(r.az)); bd.append(tr); }
    tb.append(hd, bd); tabs.push(tb); }
  $('v3TabBody').replaceChildren(...tabs); box.hidden = false; cmpControls(); const lay = v3Lay(); lobeChartAll(); cmpRun();
  if (lay === 'side') { const L = $('v3TabList'), r = L.querySelector('tr.now'); if (r) { const a = r.getBoundingClientRect(), b = L.getBoundingClientRect(); if (a.top < b.top + 30 || a.bottom > b.bottom) L.scrollTop += a.top - b.top - b.height / 2; } }
}
// The shape in azimuth at an elevation, for the antennas that are not a dipole or a Yagi (those have lobeOff below). azGain is
// the cut at the horizon; higher up it has to fade, and at the zenith it is nothing. The delta loop, by direction: how far the
// direction leans towards the plane of the loop. Verticals and the 4 Square: the cut at the horizon times the cosine of the elevation.
const LOBE_ZEN = 60;
function lobeAz(type, off, el) { const e = el * Math.PI / 180, p = off * Math.PI / 180, ce = Math.cos(e);
  if (TA_ENGINE.ANTENNAS[type].pol !== 'h') return azGain(type, off) * ce;
  return azGain(type, Math.asin(Math.min(1, ce * Math.abs(Math.sin(p)))) * 180 / Math.PI); }
// Dipoles and Yagis off the bearing they point at. The elements are horizontal half-wave dipoles, so towards azimuth p (from the
// boom) and elevation e the antenna sends a horizontally polarised part, as cos p, and a vertically polarised one, as
// sin p sin e, each with its own reflection in the ground; the boom adds the pattern of the array, which depends on the angle
// to the boom only (u = cos e cos p):
//     G = A(u) E(c) [ cos2 p  H(e) + sin2 p sin2 e  V(e) ],     c = cos e sin p,   E = (cos(pi c / 2) / (1 - c2))2
// H is what each bearing already has (the terrain, with the pattern of the front inside: it is divided out). V is taken over
// flat ground at the site. A(u): ahead of the side (u >= 0) the pattern the engine works with (ANTENNAS.high), so the front is
// what the Terrain tab shows; behind, a NEC-2 model of each Yagi in free space with the front-to-back of this list at 180
// degrees (LOBE_BACK: dB under the front every 5 degrees from 90 to 180 off the boom), joined to the front over LOBE_JOIN
// degrees. Against whole antennas in NEC-2 over flat ground: validation/nec/az_cuts.py.
const LOBE_BACK = { dip: null,
  y2: [-5.6, -6.4, -7.2, -8.0, -8.9, -9.7, -10.5, -11.1, -11.6, -11.9, -12.0, -11.9, -11.7, -11.4, -11.2, -11.0, -10.8, -10.7, -10.7],
  y3: [-8.6, -9.9, -11.2, -12.7, -14.2, -15.6, -17.0, -18.2, -19.2, -20.0, -20.4, -20.6, -20.7, -20.6, -20.4, -20.3, -20.1, -20.0, -20.0],
  y4: [-13.6, -15.6, -17.8, -20.3, -23.1, -26.3, -30.3, -35.8, -41.3, -36.2, -31.6, -28.6, -26.5, -25.0, -23.8, -23.0, -22.4, -22.1, -22.0],
  y5: [-13.3, -14.7, -16.4, -18.2, -20.1, -21.3, -21.6, -21.2, -20.6, -20.2, -20.1, -20.2, -20.7, -21.3, -22.0, -22.8, -23.4, -23.9, -24.0],
  y6: [-16.2, -18.2, -19.8, -20.6, -21.0, -21.3, -21.5, -21.6, -21.4, -21.2, -21.1, -21.1, -21.4, -22.0, -22.7, -23.5, -24.2, -24.8, -24.9],
  y8: [-15.4, -16.2, -17.8, -19.5, -21.0, -22.3, -23.6, -23.9, -22.8, -21.5, -21.0, -21.6, -23.6, -27.5, -36.3, -36.1, -28.7, -25.8, -25.0] }, LOBE_JOIN = 20;
// A(u) in power: the angle to the boom in degrees
function lobeBoom(type, a) { const hi = TA_ENGINE.ANTENNAS[type].high; if (a <= 90) return hi(a * Math.PI / 180) ** 2; const B = LOBE_BACK[type]; if (!B) return hi((180 - a) * Math.PI / 180) ** 2;
  const q = Math.min(18 - 1e-9, (a - 90) / 5), i = Math.floor(q), s = Math.min(1, (a - 90) / LOBE_JOIN), z = 20 * Math.log10(hi(Math.PI / 2));
  return 10 ** ((B[i] + (B[i + 1] - B[i]) * (q - i) + (z - B[0]) * (1 - s * s * (3 - 2 * s))) / 10); }
// V(e) over flat ground, in the units of the lobe (power, gain inside) without the pattern: the antennas of the lobe at their heights and phases
function lobeVert(ants, TH) { const f = elFreq(), g = TA_ENGINE.GROUND.land, n = ants.length, k = 2 * Math.PI * f / 299.792458;
  return TH.map(el => { const e = el * Math.PI / 180, R = TA_ENGINE.fresnel('v', e, g.eps, g.sigma, f); let re = 0, im = 0;
    for (const A of ants) { const d = k * elHeight(A) * Math.sin(e), r = n > 1 ? -(A.ph || 0) * Math.PI / 180 : 0, amp = 10 ** (TA_ENGINE.ANTENNAS[A.type].gain / 20), x = Math.cos(d) - (R[0] * Math.cos(d) + R[1] * Math.sin(d)), y = Math.sin(d) - (R[1] * Math.cos(d) - R[0] * Math.sin(d));
      re += amp * (x * Math.cos(r) - y * Math.sin(r)); im += amp * (x * Math.sin(r) + y * Math.cos(r)); }
    return (re * re + im * im) / n; }); }
// the lobe at one direction, in power. base: what the bearing has (H, pattern of the front inside); vert: V; both already brought together towards the zenith
function lobeOff(type, off, el, base, vert) { const e = el * Math.PI / 180, p = off * Math.PI / 180, ce = Math.cos(e), se = Math.sin(e), cp = Math.cos(p), sp = Math.sin(p), c = Math.min(0.999999, Math.abs(ce * sp)), E = (Math.cos(Math.PI / 2 * c) / (1 - c * c)) ** 2;
  const Af = lobeBoom(type, el), Au = lobeBoom(type, Math.acos(Math.max(-1, Math.min(1, ce * cp))) * 180 / Math.PI);
  return Au * E * (cp * cp * base / Af + sp * sp * se * se * vert); }
function lobeBuild() {
  const D = LOBE.data, gl = V3.gl; if (!D || !D.az.length || !gl || !V3.grid) return;
  const nA = D.az.length, TH = LOBE_ALL, nT = TH.length, dir = LOBE.mode === 'aim', Gs = [];
  let gmax = -Infinity, kmax = 0, jmax = 0;
  // What is drawn is not quite what the table and the unrolled lobe hold (D.G, left as it is):
  //  - above JOIN.from each bearing is averaged with its two neighbours (1-2-1, in power): the teeth there are the rays following
  //    ripples of the elevation data, bearing by bearing;
  //  - from LOBE_ZEN degrees up the bearings are drawn together towards their mean, to one value at the zenith: straight up is one
  //    direction, and the ground under the antenna is the same for every bearing;
  //  - off the bearing of the antenna the shape in azimuth is put on: lobeOff for dipoles and Yagis (its vertically polarised part,
  //    over flat ground, goes to the same value at the zenith as the rest), lobeAz for the others.
  const P = D.G.map(g => g.map(v => 10 ** (v / 10))), mean = TH.map((_, j) => P.reduce((a, g) => a + g[j], 0) / nA);
  const form = dir && D.type in LOBE_BACK, vert = form ? lobeVert(lobeAnts(), TH) : null;
  for (let k = 0; k < nA; k++) { const g = new Float32Array(nT), a = P[(k + nA - 1) % nA], b = P[k], c = P[(k + 1) % nA], off = D.az[k] - S.az;
    for (let j = 0; j < nT; j++) { const el = TH[j], sm = el > JOIN.from ? (a[j] + 2 * b[j] + c[j]) / 4 : b[j], w = el <= LOBE_ZEN ? 0 : 0.5 - 0.5 * Math.cos(Math.PI * (el - LOBE_ZEN) / (90 - LOBE_ZEN));
      const base = (1 - w) * sm + w * mean[j];
      g[j] = form ? 10 * Math.log10(Math.max(lobeOff(D.type, off, el, base, (1 - w) * vert[j] + w * mean[j] / lobeBoom(D.type, el)), 1e-9)) : 10 * Math.log10(Math.max(base, 1e-9)) + (dir ? lobeAz(D.type, off, el) : 0); if (g[j] > gmax) { gmax = g[j]; kmax = k; jmax = j; } } Gs.push(g); }
  LOBE.mesh = Gs;
  const [e0, n0] = GEO.toXY(D.lat, D.lon, S.lat, S.lon), hg = v3H(e0, n0), O = [e0, v3Y(Math.max(hg == null ? V3.grid.h0 : hg, 0)) + D.top * V3.ex, -n0], Rl = V3.R * 0.45 * LOBE.size;
  const pos = [...O], col = [0, 0, 1], nrm = [0, 0, 0], idx = [], lidx = [], hue = u => { const h = (1 - u) * 4, i = Math.min(3, Math.floor(h)), f2 = h - i; return i === 0 ? [1, f2, 0] : i === 1 ? [1 - f2, 1, 0] : i === 2 ? [0, 1, f2] : [0, 1 - f2, 1]; };
  const V = (k, j) => 1 + (k % nA) * nT + j;
  for (let k = 0; k < nA; k++) { const ph = D.az[k] * Math.PI / 180, sp = Math.sin(ph), cp = Math.cos(ph);
    for (let j = 0; j < nT; j++) { const u = Math.min(1, Math.max(0, (Gs[k][j] - gmax + 30) / 30)), r = Rl * u, th = TH[j] * Math.PI / 180, c = hue(u), pale = 0;
      pos.push(O[0] + r * Math.cos(th) * sp, O[1] + r * Math.sin(th), O[2] - r * Math.cos(th) * cp); col.push(c[0] + (0.82 - c[0]) * pale, c[1] + (0.82 - c[1]) * pale, c[2] + (0.82 - c[2]) * pale); nrm.push(0, 0, 0); } }
  for (let k = 0; k < nA; k++) { idx.push(0, V(k, 0), V(k + 1, 0)); for (let j = 0; j < nT - 1; j++) { idx.push(V(k, j), V(k + 1, j), V(k, j + 1), V(k, j + 1), V(k + 1, j), V(k + 1, j + 1)); if (D.az[k] % 10 === 0) lidx.push(V(k, j), V(k, j + 1)); if (TH[j] % 5 === 0) lidx.push(V(k, j), V(k + 1, j)); } }
  const mk2 = (data, type, Arr) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, new Arr(data), gl.DYNAMIC_DRAW); return b; };
  if (LOBE.bufs) for (const b of [LOBE.bufs.pos, LOBE.bufs.col, LOBE.bufs.nrm, LOBE.bufs.idx, LOBE.bufs.lidx]) gl.deleteBuffer(b);
  LOBE.bufs = { pos: mk2(pos, gl.ARRAY_BUFFER, Float32Array), col: mk2(col, gl.ARRAY_BUFFER, Float32Array), nrm: mk2(nrm, gl.ARRAY_BUFFER, Float32Array), idx: mk2(idx, gl.ELEMENT_ARRAY_BUFFER, Uint32Array), lidx: mk2(lidx, gl.ELEMENT_ARRAY_BUFFER, Uint32Array), n: idx.length, ln: lidx.length };
  const q = 3 * V(kmax, jmax); LOBE.label = { p: [pos[q], pos[q + 1], pos[q + 2]], txt: `${fmt(gmax, 1)} dBi · ${fmt(TH[jmax], TH[jmax] % 1 ? 1 : 0)}° · az ${fmt(D.az[kmax])}°` };
  if (D.done) $('v3LobeInfo').textContent = t('v3Leg')(fmt(gmax, 1), nA);
  lobeTable();
}
$('v3Top').addEventListener('change', () => { LOBE_VIEW.top = +$('v3Top').value; LOBE_VIEW.key = lobeViewKey(); lobeChartAll(); });
$('v3LobeBtn').addEventListener('click', () => { LOBE.on = !LOBE.on; v3Show(); });
$('v3LobeAnt').addEventListener('change', () => { const v = $('v3LobeAnt').value; LOBE.i = v === 'st' ? 'st' : +v; v3Show(); });
$('v3LobeMode').addEventListener('change', () => { LOBE.mode = $('v3LobeMode').value; lobeBuild(); v3Draw(); });
$('v3LobeSz').addEventListener('change', () => { LOBE.size = +$('v3LobeSz').value; lobeBuild(); v3Draw(); });
let v3Sig = '';
async function v3Show() {
  v3Controls(); if (!v3Init()) return; const fresh = V3.key !== [S.lat, S.lon, V3.R].join();
  if (!(await v3Load())) return; if ($('tab3d').hidden) return;
  if (fresh || !V3.dist) v3Home();
  const sig = [lang, S.az, V3.ex, $('v3Dests').checked, S.dests.map(d => d.code + d.az).join(), towers().map(T => T.id + T.lat + T.lon + twName(T)).join(), antList().map(A => A.type + A.h + twId(A)).join(), document.documentElement.dataset.theme || ''].join('|'); if (sig !== v3Sig) { v3Sig = sig; V3.bufs = null; LOBE.bufs = null; }
  lobeControls(); v3Draw(); drawMiniOn('mini3', 'miniAz3', 120);
  if (LOBE.on) lobeRun(); else { LOBE.run++; LOBE.live = false; }
}
$('v3Rsel').addEventListener('change', () => { V3.R = +$('v3Rsel').value; V3.dist = 0; v3Show(); });
$('v3Exsel').addEventListener('change', () => { V3.ex = +$('v3Exsel').value; v3Show(); });
$('v3Dests').addEventListener('change', () => v3Show());
$('v3Reset').addEventListener('click', () => { v3Home(); v3Draw(); });

/* ---------- side panel: folds down to a strip with its button ---------- */
{ const KEY = 'ta-side', root = document.documentElement, btns = [], set = off => { root.classList.toggle('side-off', off); for (const b of btns) { b.setAttribute('aria-expanded', !off); b.title = t(off ? 'sideShow' : 'sideHide'); b.setAttribute('aria-label', b.title); } try { localStorage.setItem(KEY, off ? '1' : ''); } catch (e) {} };
  for (const a of document.querySelectorAll('aside.params')) { const b = mk('button', 'sidebtn'); b.type = 'button'; b.innerHTML = '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M2 4.5h14M2 9h14M2 13.5h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>'; a.prepend(b); btns.push(b);
    b.addEventListener('click', () => { set(!root.classList.contains('side-off')); if (map) map.invalidateSize(); if (pmap) pmap.invalidateSize(); if (!$('tab3d').hidden) v3Draw(); }); }
  let off = false; try { off = localStorage.getItem(KEY) === '1'; } catch (e) {} set(off); window.sideLabels = () => set(root.classList.contains('side-off')); }

/* ---------- projects ---------- */
const DB = { current: '', projects: [] };
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const curProj = () => DB.projects.find(p => p.id === DB.current);
const content = p => JSON.stringify([p.name, p.site, p.lot, p.cliff, p.ants]);
const same = (a, b) => { const n = p => { const q = GEO.sanitizeProject(clone(p), TYPES, BANDS); return q ? content(q) : ''; }; return n(a) === n(b); };      // two copies of a project hold the same, however each was written
let msgTimer = 0;
function say(text) { $('pMsg').textContent = text; clearTimeout(msgTimer); msgTimer = setTimeout(() => { $('pMsg').textContent = t('mAuto'); }, 5000); }
function storeDB() { try { localStorage.setItem('ta-projects', JSON.stringify({ v: 1, current: DB.current, projects: DB.projects })); } catch (e) {} }
function saveProject() {
  const p = curProj(); if (!p) return;
  const next = { site: siteNow(), lot: clone(plan.lot), cliff: clone(plan.cliff), ants: clone(plan.ants) };
  if (JSON.stringify([p.site, p.lot, p.cliff, p.ants]) !== JSON.stringify([next.site, next.lot, next.cliff, next.ants])) { Object.assign(p, next); p.updated = Date.now(); fileSoon(p.id); }
  storeDB(); fileShow();
}
// a project with nothing in it: only the place on the map and the calculation method in use are kept from what is open
const blankProject = (lat, lon) => { const p = GEO.sanitizeProject({ name: '', site: { lat: lat == null ? S.lat : lat, lon: lon == null ? S.lon : lon, ant: { method: S.ant.method } } }, TYPES, BANDS); p.updated = Date.now(); return p; };
function addProject(p, makeCurrent, keepId) {
  p.id = keepId && p.id && !DB.projects.some(x => x.id === p.id) ? p.id : newId(); if (!p.name) p.name = t('defName')(DB.projects.length + 1);
  const names = new Set(DB.projects.map(x => x.name)); if (names.has(p.name)) { let k = 2; while (names.has(`${p.name} (${k})`)) k++; p.name = `${p.name} (${k})`; }
  DB.projects.push(p); if (makeCurrent) DB.current = p.id;
  return p;
}
// load a project into the working state and redraw everything
function openProject(id, initial) {
  const p = DB.projects.find(x => x.id === id) || DB.projects[0];
  DB.current = p.id; Object.assign(S, p.site); S.ant = { ...S.ant, ...(p.site.ant || {}) }; S.more = (p.site.more || []).map(a => ({ ...a })); S.oop = !!p.site.oop; S.sets = clone(p.site.sets || {}); S.flat = !!p.site.flat; S.gnd = p.site.gnd ? { ...p.site.gnd } : null; applyGround(); S.rays = (p.site.rays || []).map(r => ({ ...r })); S.inv = clone(p.site.inv || { bands: [], ants: [], combos: [] }); S.aoa = p.site.aoa || null; S.dests = clone(p.site.dests || []); S.sweep = { h0: 3, h1: 40, hs: 1, bands: [], ants: {}, ...(p.site.sweep || {}) }; S.sweep.ants = { ...(S.sweep.ants || {}) }; S.sweep.tw = { ...(S.sweep.tw || {}) }; destRes = null; plan = { lot: clone(p.lot), cliff: clone(p.cliff), ants: clone(p.ants) };
  pmode = null; planView = null; storeDB();
  if (initial) return;
  $('pmap').classList.remove('drawing');
  if (pmap) { if ($('tabPlan').hidden) pmapLate = true; else planFit(); }
  syncInputs(); update(true); drawShapes(); drawMarkers(); renderPlan(); renderProj();
}
function renderProj() {
  $('proj').replaceChildren(...DB.projects.map(p => new Option(p.name, p.id))); $('proj').value = DB.current; patControls();
  const p = curProj(); if (document.activeElement !== $('projName')) $('projName').value = p ? p.name : '';
  $('projName').setAttribute('aria-label', t('pName')); $('pDel').textContent = t('pDel'); $('pDel').classList.remove('on');
  if (!$('pMsg').textContent) $('pMsg').textContent = t('mAuto');
  fileShow(); outTitles();
}
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/* ---------- a project and its file ----------
   The identity of a project (its id) and the time of its last change travel in the file, so opening a file again never makes a second
   copy by itself. Where the browser can write to a file of the disk (Chrome, Edge: File System Access API), "Save as" and "Open file"
   tie the project to that file and every change is written to it; the tie (the handle) is kept in this browser, not in the file.
   Elsewhere the project lives in the browser and is exported by hand; the line of the project bar says where things stand. */
const FS_OK = typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';
const FILES = { h: {}, st: {}, tm: {} };       // by project id: the handle of its file, its state ('ok', 'ask', 'err') and the timer of the next write
let FAT = {}; try { FAT = JSON.parse(localStorage.getItem('ta-file-times')) || {}; } catch (e) {}      // by project id: { file, exp } = the "updated" last written to its file, and the time of the last export by hand
const fatSet = (id, k, v) => { (FAT[id] = FAT[id] || {})[k] = v; try { localStorage.setItem('ta-file-times', JSON.stringify(FAT)); } catch (e) {} };
const projOut = p => ({ id: p.id, name: p.name, site: p.site, lot: p.lot, cliff: p.cliff, ants: p.ants, updated: p.updated });
const fileBody = list => JSON.stringify({ app: 'lu5dx-terrain-analyzer', format: 1, exported: new Date().toISOString(), projects: list.map(projOut) }, null, 1);
const fileName = p => `${p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'proyecto'}-${GEO.toLocator(p.site.lat, p.site.lon, 6)}.json`;
const JSON_TYPES = [{ description: 'JSON', accept: { 'application/json': ['.json'] } }];
const stamp = ms => new Date(ms || 0).toLocaleString([], { dateStyle: 'short', timeStyle: 'medium' }), clock = ms => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fileStore = (mode, fn) => new Promise(ok => { let q; try { q = indexedDB.open('ta-files', 1); } catch (e) { ok(null); return; } q.onupgradeneeded = () => q.result.createObjectStore('h');
  q.onerror = () => ok(null); q.onsuccess = () => { const db = q.result; try { const tx = db.transaction('h', mode), r = fn(tx.objectStore('h')); tx.oncomplete = () => { db.close(); ok(r); }; tx.onerror = tx.onabort = () => { db.close(); ok(null); }; } catch (e) { db.close(); ok(null); } }; });
async function fileLink(id, h) { FILES.h[id] = h; FILES.st[id] = 'ok'; await fileStore('readwrite', st => st.put(h, id)); }
function fileUnlink(id) { delete FILES.h[id]; delete FILES.st[id]; clearTimeout(FILES.tm[id]); fileStore('readwrite', st => st.delete(id)); }
async function fileWrite(id) {
  const p = DB.projects.find(x => x.id === id), h = FILES.h[id]; if (!p || !h) return;
  try {
    if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') { FILES.st[id] = 'ask'; fileShow(); return; }
    const at = p.updated, w = await h.createWritable(); await w.write(fileBody([p])); await w.close(); FILES.st[id] = 'ok'; fatSet(id, 'file', at);
  } catch (e) { FILES.st[id] = 'err'; }
  fileShow();
}
function fileSoon(id) { if (!FILES.h[id]) return; clearTimeout(FILES.tm[id]); FILES.tm[id] = setTimeout(() => fileWrite(id), 400); }
// the line of the project bar: where the project in view is kept, and whether its file has the last change
function fileShow() {
  const el = $('pFileState'), p = curProj(); if (!el || !p) return;
  $('pExp').textContent = t(FS_OK ? 'pSaveAs' : 'pExp'); $('pImp').textContent = t(FS_OK ? 'pOpen' : 'pImp');
  const h = FILES.h[p.id], st = FILES.st[p.id], at = FAT[p.id] || {}; let cls = '', text, again = false;
  if (h) { if (st === 'ask' || st === 'err') { cls = 'warn'; text = t(st === 'ask' ? 'fsAsk' : 'fsErr')(h.name); again = true; } else if (at.file >= p.updated) { cls = 'ok'; text = t('fsOk')(h.name); } else text = t('fsBusy')(h.name); }
  else if (FS_OK) text = t('fsNone');
  else if (!at.exp) text = t('fsNever');
  else if (at.exp >= p.updated) { cls = 'ok'; text = t('fsExp')(clock(at.exp)); }
  else { cls = 'warn'; text = t('fsChanged')(clock(at.exp)); }
  el.className = 'small fstate' + (cls ? ' ' + cls : ''); el.dataset.state = h ? (st === 'ask' || st === 'err' ? st : at.file >= p.updated ? 'ok' : 'busy') : FS_OK ? 'none' : !at.exp ? 'never' : at.exp >= p.updated ? 'exported' : 'changed';
  const key = p.id + '|' + text + '|' + again + '|' + lang; if (el.dataset.key === key) return; el.dataset.key = key;      // not rebuilt when nothing changed: a click on "Reconnect" would be lost if the button were replaced under the pointer
  el.replaceChildren(mk('span', null, text)); if (again) { const b = mk('button', 'btn x', t('fsRe')); b.type = 'button'; b.id = 'pFileRe'; b.addEventListener('click', () => fileReconnect(p.id)); el.append(b); }
}
// a question with a few answers, in a box; the last answer is the one Escape gives
function ask(title, lines, opts) {
  return new Promise(ok => { const d = $('askDlg'), done = v => { if (d.open) d.close(); ok(v); }; $('askT').textContent = title; $('askB').replaceChildren(...lines.filter(Boolean).map(x => mk('p', null, x)));
    $('askF').replaceChildren(...opts.map(([k, text, main]) => { const b = mk('button', 'btn' + (main ? ' on' : ''), text); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', () => done(k)); return b; }));
    d.oncancel = e => { e.preventDefault(); done(opts[opts.length - 1][0]); }; d.showModal(); });
}
const takeFrom = (p, f) => { Object.assign(p, { name: f.name || p.name, site: f.site, lot: f.lot, cliff: f.cliff, ants: f.ants, updated: f.updated || Date.now() }); };
const parseProjects = text => { try { const j = JSON.parse(text); return (Array.isArray(j) ? j : j && Array.isArray(j.projects) ? j.projects : []).map(q => GEO.sanitizeProject(q, TYPES, BANDS)).filter(Boolean); } catch (e) { return []; } };
// The file and the browser put in step when the file is reached again (a new visit, "Reconnect"): if the file is newer and different, it was
// changed from somewhere else and the user says which one stays; otherwise the file takes what the browser has.
async function fileSync(id) {
  const p = DB.projects.find(x => x.id === id), h = FILES.h[id]; if (!p || !h) return;
  let f = null; try { const L = parseProjects(await (await h.getFile()).text()); f = L.find(x => x.id === id) || (L.length === 1 ? L[0] : null); } catch (e) {}
  if (f && same(f, p)) { fatSet(id, 'file', p.updated); FILES.st[id] = 'ok'; fileShow(); return; }
  if (f && (f.updated || 0) > (p.updated || 0)) {
    const a = await ask(t('syT'), [t('imFileNew')(stamp(f.updated), stamp(p.updated)), t('syKeepNote')], [['file', t('imUseFile'), true], ['here', t('imKeepHere')]]);
    if (a === 'file') { takeFrom(p, f); storeDB(); fatSet(id, 'file', p.updated); FILES.st[id] = 'ok'; if (DB.current === id) openProject(id); else renderProj(); return; }
  }
  await fileWrite(id);
}
async function fileReconnect(id) {
  const h = FILES.h[id]; if (!h) return;
  try { if ((await h.requestPermission({ mode: 'readwrite' })) === 'granted') { FILES.st[id] = 'ok'; await fileSync(id); } } catch (e) { FILES.st[id] = 'err'; }
  fileShow();
}
// at the start: the ties kept in this browser; a file that can be reached without asking is put in step at once
async function fileInit() {
  fileShow(); if (!FS_OK) return;
  const got = await new Promise(ok => { let q; try { q = indexedDB.open('ta-files', 1); } catch (e) { ok([]); return; } q.onupgradeneeded = () => q.result.createObjectStore('h'); q.onerror = () => ok([]);
    q.onsuccess = () => { const db = q.result, out = []; try { const c = db.transaction('h').objectStore('h').openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } else { db.close(); ok(out); } }; c.onerror = () => { db.close(); ok(out); }; } catch (e) { db.close(); ok(out); } }; });
  for (const [id, h] of got) { if (!DB.projects.some(p => p.id === id) || !h || typeof h.queryPermission !== 'function') continue; FILES.h[id] = h;
    try { FILES.st[id] = (await h.queryPermission({ mode: 'readwrite' })) === 'granted' ? 'ok' : 'ask'; } catch (e) { FILES.st[id] = 'ask'; } }
  fileShow(); if (FILES.st[DB.current] === 'ok') await fileSync(DB.current);
}
// "Save as" (or "Export" where the browser cannot write to a file): the project in view
async function fileSaveAs() {
  saveProject(); const p = curProj(); if (!p) return;
  if (!FS_OK) { download(fileName(p), fileBody([p])); fatSet(p.id, 'exp', Math.max(Date.now(), p.updated || 0)); fileShow(); say(t('mExp')(1)); return; }
  let h; try { h = await window.showSaveFilePicker({ suggestedName: fileName(p), types: JSON_TYPES }); } catch (e) { return; }
  await fileLink(p.id, h); await fileWrite(p.id); if (FILES.st[p.id] === 'ok') say(t('fsLinked')(h.name));
}
function exportAll() { saveProject(); download('terrain-analyzer-proyectos.json', fileBody(DB.projects)); say(t('mExp')(DB.projects.length)); }
// Projects read from a file. One that is already here (same id) with other content is never doubled or replaced without asking.
async function importText(text, h) {
  const list = parseProjects(text); if (!list.length) { say(t('mImpBad')); return; }
  saveProject(); const got = [];
  for (const f of list) {
    const mine = f.id && DB.projects.find(x => x.id === f.id);
    if (mine && same(mine, f)) { got.push(mine); continue; }
    if (mine) { const newer = (f.updated || 0) > (mine.updated || 0), a = await ask(t('imT'), [t('imSame')(mine.name), t(newer ? 'imFileNew' : 'imHereNew')(stamp(f.updated), stamp(mine.updated))], [['file', t('imUseFile'), newer], ['both', t('imBoth')], ['no', t('stCancel')]]);
      if (a === 'file') { takeFrom(mine, f); got.push(mine); } else if (a === 'both') got.push(addProject(f, false)); continue; }
    got.push(DB.projects.find(x => same(x, f)) || addProject(f, false, true));      // a project identical to one already here is not added twice
  }
  if (!got.length) return; storeDB();
  if (h && list.length === 1) { await fileLink(got[0].id, h); fatSet(got[0].id, 'file', got[0].updated); }
  openProject(got[0].id); say(t('mImp')(got.length));
}
async function fileOpen() {
  if (!FS_OK) { $('pFile').click(); return; }
  let h; try { [h] = await window.showOpenFilePicker({ types: JSON_TYPES, multiple: false }); } catch (e) { return; }
  let text = ''; try { text = await (await h.getFile()).text(); } catch (e) {}
  await importText(text, h);
}
/* ---------- a new project: its name and its place, and where it is kept ---------- */
const newPlace = () => GEO.parsePlace($('nwPlace').value);
function newCheck() { const q = newPlace(), ok = !!q && !!$('nwName').value.trim(), typed = $('nwPlace').value.trim(); $('nwHere').textContent = q ? place(q.lat, q.lon) : typed ? t('qBad') : t('nwPlaceHint'); $('nwPlace').classList.toggle('bad', !!typed && !q);
  $('nwSave').disabled = $('nwSkip').disabled = !ok; $('nwSave').classList.toggle('on', ok); }
function newOpen() { saveProject(); $('nwName').value = ''; $('nwPlace').value = ''; $('nwSave').textContent = t(FS_OK ? 'nwSaveBtn' : 'nwMake'); $('nwSkip').textContent = t('nwSkip'); $('nwSkip').hidden = !FS_OK; $('nwNote').textContent = t(FS_OK ? 'nwNoteFs' : 'nwNoteNo'); newCheck(); $('newDlg').showModal(); $('nwName').focus(); }
async function newMake(withFile) {
  const q = newPlace(), name = $('nwName').value.trim().slice(0, 80); if (!q || !name) return;
  const p = blankProject(q.lat, q.lon); p.name = name; let h = null;
  if (withFile && FS_OK) { try { h = await window.showSaveFilePicker({ suggestedName: fileName(p), types: JSON_TYPES }); } catch (e) { return; } }      // the system dialog cancelled: nothing is created, the box stays
  addProject(p, true); if (h) await fileLink(p.id, h); $('newDlg').close();
  openProject(p.id); showTab('terrain');
  if (h) { await fileWrite(p.id); if (FILES.st[p.id] === 'ok') say(t('fsLinked')(h.name)); }
}
$('nwName').addEventListener('input', newCheck); $('nwPlace').addEventListener('input', newCheck);
$('nwSave').addEventListener('click', () => newMake(true)); $('nwSkip').addEventListener('click', () => newMake(false)); $('nwCancel').addEventListener('click', () => $('newDlg').close());
$('newDlg').addEventListener('keydown', e => { if (e.key === 'Enter' && !$('nwSave').disabled) { e.preventDefault(); newMake(true); } });
$('proj').addEventListener('change', () => { saveProject(); openProject($('proj').value); });
$('projName').addEventListener('input', () => { const p = curProj(), v = $('projName').value.trim().slice(0, 80); if (p && v) { p.name = v; p.updated = Date.now(); storeDB(); fileSoon(p.id); fileShow(); const o = $('proj').selectedOptions[0]; if (o) o.textContent = v; } });
$('projName').addEventListener('blur', renderProj);
$('pNew').addEventListener('click', newOpen);
$('pDup').addEventListener('click', () => { saveProject(); const c = clone(curProj()); c.name = t('copyOf')(c.name); c.updated = Date.now(); openProject(addProject(c, true).id); });
$('pDel').addEventListener('click', () => {
  const b = $('pDel');
  if (!b.classList.contains('on')) { b.classList.add('on'); b.textContent = t('pDelSure'); setTimeout(() => { b.classList.remove('on'); b.textContent = t('pDel'); }, 4000); return; }
  fileUnlink(DB.current); DB.projects = DB.projects.filter(p => p.id !== DB.current);      // the file itself stays on the disk
  if (!DB.projects.length) addProject(blankProject(), true);
  openProject(DB.projects[0].id);
});
$('pExp').addEventListener('click', fileSaveAs);
$('pExpAll').addEventListener('click', exportAll);
$('pImp').addEventListener('click', fileOpen);
$('pFile').addEventListener('change', async () => { const f = $('pFile').files[0]; if (f) importText(await f.text()); $('pFile').value = ''; });
$('pLink').addEventListener('click', async () => {
  saveProject();
  const url = location.href.split('#')[0] + '#p=' + GEO.packProject(curProj());
  try { await navigator.clipboard.writeText(url); say(t('mLink')); } catch (e) { location.hash = url.split('#')[1]; say(t('mLinkManual')); }
});
// start-up: stored projects, then the one-project store of v0.4/v0.5, then a project carried by the link
try {
  const j = JSON.parse(localStorage.getItem('ta-projects'));
  if (j && Array.isArray(j.projects)) { DB.projects = j.projects.map(p => GEO.sanitizeProject(p, TYPES, BANDS)).filter(p => p && p.id && p.name); DB.current = j.current; }
} catch (e) {}
if (!DB.projects.length) addProject({ name: '', site: siteNow(), lot: plan.lot, cliff: plan.cliff, ants: plan.ants, updated: Date.now() }, true);
let sharedIn = false;
if (location.hash.startsWith('#p=')) {
  const [packed, vq] = location.hash.slice(3).split('&v='), sp = GEO.unpackProject(packed, TYPES, BANDS);
  if (sp) {
    if (!sp.name) sp.name = t('defName')(DB.projects.length + 1);
    const same = DB.projects.find(p => content(p) === content(sp)), twin = vq != null && !same ? DB.projects.find(p => p.name === sp.name && Math.abs(p.site.lat - sp.site.lat) < 2e-6 && Math.abs(p.site.lon - sp.site.lon) < 2e-6 && p.ants.length === sp.ants.length) : null;
    if (twin) { const code = decodeURIComponent(vq), d = (twin.site.dests || []).find(x => x.code === code); twin.site.az = sp.site.az; twin.site.ant = { ...twin.site.ant, ...sp.site.ant }; twin.site.more = sp.site.more; if (d) twin.site.aoa = { name: d.name, title: d.title, bands: d.bands }; DB.current = twin.id; }
    else { DB.current = same ? same.id : addProject(sp, true).id; sharedIn = !same; }
  }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
}
openProject(DB.current, true);

/* ---------- search: locator or coordinates ---------- */
function showHere() { $('here').textContent = place(S.lat, S.lon).replace(/(\w{6})\w{2}$/, '$1'); }
$('search').addEventListener('submit', ev => {
  ev.preventDefault();
  const p = GEO.parsePlace($('q').value);
  if (!p) { $('q').classList.add('bad'); $('q').title = t('qBad'); $('here').textContent = t('qBad'); return; }
  if (S.lock) { say(t('siteLocked')); return; }
  S.lat = p.lat; S.lon = p.lon; syncInputs(); update(true); $('q').value = '';
  planView = { c: [p.lat, p.lon], z: { 2: 5, 4: 9, 6: 13, 8: 16 }[p.len] || 17 };
  if (pmap) { if ($('tabPlan').hidden) pmapLate = true; else planFit(); }
});
$('q').addEventListener('input', () => { $('q').classList.remove('bad'); $('q').title = ''; showHere(); });

/* ---------- inputs ---------- */
function syncInputs() {
  $('siteLock').checked = !!S.lock; $('lat').disabled = $('lon').disabled = !!S.lock; if (PL && PL.site.dragging) PL.site.dragging[S.lock ? 'disable' : 'enable']();
  $('lat').value = S.lat.toFixed(5); $('lon').value = S.lon.toFixed(5);
  $('az').value = S.az; $('azR').value = S.az; $('dist').value = S.dist; $('back').value = S.back;
}
$('btnReset').addEventListener('click', () => {
  S.az = 0; S.dist = 5; S.back = 250; S.ant = { type: 'dip', band: '20', h: 15, tol: 0, st: false, hide: false, ph: 0, tw: '', method: S.ant.method || 'pe' }; S.oop = false; S.flat = false; S.gnd = null; applyGround(); S.rays = []; S.more = []; S.sets = {}; S.sweep = { h0: 3, h1: 40, hs: 1, bands: [], ants: {}, tw: {} }; destRes = null;
  syncInputs(); patControls(); update(false); renderDest(); saveProject();
});
let timer = 0;
function update(recentre) {
  drawMap(recentre); drawRose(); showHere(); if (PL) PL.site.setLatLng([S.lat, S.lon]); clearTimeout(timer);
  if (!$('tab3d').hidden) v3Show();   // the 3D view follows the site, the azimuth and the project while it is the tab in view
  aoaBar();                            // and the line of the destination says whether the path still points at it
  timer = setTimeout(() => {
    compute();
    const key = [S.lat, S.lon, roseKm()].join(); if (key !== roseKey) { roseKey = key; computeRose(); }
    const sk = [S.lat, S.lon].join(); if (sk !== seaKey) { seaKey = sk; sea = null; computeSea(); }
    saveProject(); renderDest();
  }, 150);
}
function readInputs(recentre) {
  const lat = parseFloat($('lat').value), lon = parseFloat($('lon').value), az = parseFloat($('az').value), dist = parseFloat($('dist').value);
  if (isFinite(lat) && Math.abs(lat) <= 85) S.lat = lat;
  if (isFinite(lon) && Math.abs(lon) <= 180) S.lon = lon;
  if (isFinite(az)) S.az = ((Math.round(az) % 360) + 360) % 360;
  if (isFinite(dist)) S.dist = Math.min(50, Math.max(0.5, dist));
  $('azR').value = S.az; update(recentre);
}
$('siteLock').addEventListener('change', () => { S.lock = $('siteLock').checked; syncInputs(); saveProject(); });
for (const id of ['lat', 'lon', 'dist']) $(id).addEventListener('change', () => { readInputs(true); syncInputs(); });
$('back').addEventListener('change', () => { S.back = +$('back').value; update(false); });
$('az').addEventListener('input', () => readInputs(false));
$('az').addEventListener('change', syncInputs);
$('azR').addEventListener('input', () => { S.az = +$('azR').value; $('az').value = S.az; update(false); });

window.addEventListener('error', ev => { const el = $('errNote'), m = ev && ev.message; if (el && m) { el.textContent = t('errUncaught') + m; el.hidden = false; } });
window.addEventListener('unhandledrejection', ev => { const el = $('errNote'), r = ev && ev.reason; if (el && r) { el.textContent = t('errUncaught') + (r.message || String(r)); el.hidden = false; } });
syncInputs(); applyLang(); update(true);
if (sharedIn) say(t('mShared'));
fileInit();
