// Lint setup for the whole repository. It catches real mistakes (undefined names, unused code,
// unreachable code) without restyling anything: formatting is Prettier's job and covers only
// the fork's own files (see .prettierignore and docs/FORK.md).
import js from '@eslint/js';
import globals from 'globals';

// Files that come from upstream (ad3m3r5/scratch-map). They are linted for errors only; the
// clean-up rules below are off there, because rewriting upstream code only adds merge conflicts
// on the next upstream merge. Keep this list in step with .prettierignore.
const UPSTREAM_FILES = [
  'server.js',
  'routes/index.js',
  'controllers/index.js',
  'utils/database.js',
  'utils/globals.js',
  'public/js/scratch.js',
  'public/js/svg_controls.js',
  'public/js/view.js'
];

// The browser scripts are plain <script> tags on one page, so they share top-level names: the
// view sets the page data, the vendored libraries add their globals, and each script calls
// functions another script defines.
const PAGE_GLOBALS = {
  // set by the Pug views before the scripts load
  mapType: 'readonly',
  validTypes: 'readonly',
  scratchedObjects: 'writable',
  objectList: 'writable',
  objectClass: 'writable',
  objectGroups: 'writable',
  // vendored libraries in public/js/*.min.js
  Swal: 'readonly',
  validator: 'readonly',
  svgPanZoomContainer: 'readonly',
  // defined in one script, used by another
  Toast: 'readonly',
  getPopupTarget: 'readonly',
  commentCountLabel: 'readonly',
  renderScratched: 'readonly',
  openVisitsPopup: 'readonly',
  initialScratchPlan: 'readonly',
  removalWarning: 'readonly',
  visitFormFieldsHtml: 'readonly',
  renderVisitRows: 'readonly'
};

export default [
  {
    // Vendored, minified third-party bundles are not ours to lint. Hidden top-level folders hold
    // local tooling, never application code.
    ignores: ['node_modules/', 'data/', 'public/js/*.min.js', '.*/']
  },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      // utils/globals.js sets global.__rootDir and reads it back as a bare name.
      globals: { ...globals.node, __rootDir: 'readonly' }
    },
    rules: {
      // Express tells error handlers apart by their four parameters, so `next` must stay even
      // when unused. A caught error is often deliberately ignored after a fallback.
      'no-unused-vars': ['error', { argsIgnorePattern: '^next$', caughtErrors: 'none' }]
    }
  },
  {
    files: ['public/js/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { ...globals.browser, ...PAGE_GLOBALS }
    },
    rules: {
      // Top-level functions are called from other scripts and from onclick attributes in the
      // views, so only local variables are checked for use.
      'no-unused-vars': ['error', { vars: 'local', argsIgnorePattern: '^next$', caughtErrors: 'none' }],
      // The script that defines a shared name sees it in PAGE_GLOBALS too; that is not a
      // second declaration. Two real declarations in one file are still reported.
      'no-redeclare': ['error', { builtinGlobals: false }]
    }
  },
  {
    files: UPSTREAM_FILES,
    rules: {
      'no-empty': 'off',
      'no-prototype-builtins': 'off',
      'no-useless-assignment': 'off'
    }
  }
];
