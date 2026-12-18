// Globals provided by classic scripts loaded before the ES module.
// They keep `tsc` and the editor's @ts-check quiet about names the app
// genuinely relies on at runtime (engine.js and vendor/leaflet).
declare const TA_ENGINE: any;  // engine.js, the terrain/physics engine
declare const L: any;          // vendor/leaflet/leaflet.js
declare const DOMPurify: any;  // vendor/purify/purify.min.js, the report sanitizer
