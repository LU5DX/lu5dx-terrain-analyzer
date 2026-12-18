// Flat ESLint config for the Terrain Analyzer. Kept to high-signal rules only:
// catch typos and real bugs (undefined names, duplicate keys, unreachable code,
// accidental reassignment) without a wall of style opinions. Run: npm run lint.
import globals from 'globals';

const common = {
  rules: {
    'no-undef': 'error',
    'no-dupe-keys': 'error',
    'no-unreachable': 'error',
    'no-constant-condition': 'error',
    'no-const-assign': 'error',
    'no-func-assign': 'error',
    'no-redeclare': 'error',
    'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }],
  },
};

export default [
  {
    // the ES modules that make up the app (loaded by <script type="module">)
    files: ['app.js', 'geo.js', 'i18n.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        TA_ENGINE: 'readonly', // engine.js, a classic script loaded before the module
        L: 'readonly',          // Leaflet, a classic script loaded before the module
        DOMPurify: 'readonly',  // DOMPurify, a classic script loaded before the module
      },
    },
    ...common,
  },
  {
    // engine.js: a classic UMD script (browser global + CommonJS export)
    files: ['engine.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, module: 'readonly' },
    },
    ...common,
  },
  {
    // pe-worker.js: a web worker (imports engine.js via importScripts)
    files: ['pe-worker.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.worker, TA_ENGINE: 'readonly' },
    },
    ...common,
  },
];
