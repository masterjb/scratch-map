// Guards for the colour theme (docs/decisions/0001-dark-mode-theming.md). Every colour lives once
// in public/css/theme.css as a `light-dark(<light>, <dark>)` token. These tests keep it that way
// for years: a literal colour elsewhere would stay light in dark mode (or the reverse), a mistyped
// token renders no colour at all, and a token change that hurts readability must not pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const THEME_FILE = 'public/css/theme.css';

// Every project file that can hold a colour: .css, .js and .pug under public/ and views/, found by
// walking the folders, so a new file is guarded without anyone remembering to list it. Excluded:
// theme.css (the one place colours live) and vendored builds (`*.min.*`: SweetAlert2,
// svg-pan-zoom-container, validator), which are not ours and are updated by replacing them.
export function projectFiles() {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(css|js|pug)$/.test(entry.name) && !entry.name.includes('.min.') && file !== THEME_FILE)
        files.push(file);
    }
  };
  walk('public');
  walk('views');
  return files.sort();
}

const GUARDED_FILES = projectFiles();

// Properties whose value is a colour. Named colours are only looked for here, so words such as
// `white-space` or `inherit` elsewhere are not mistaken for colours.
const COLOR_PROPERTY =
  /^(color|background(-color)?|border(-[a-z]+)*|outline(-color)?|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration(-color)?|stop-color|column-rule(-color)?)$/;

// CSS named colours (CSS Color 4). Keywords that are not a fixed colour (transparent, currentColor,
// inherit, initial, unset, none) are allowed and therefore not listed.
const NAMED_COLORS = new Set(
  (
    'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue ' +
    'blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk ' +
    'crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki ' +
    'darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen ' +
    'darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue ' +
    'dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite ' +
    'gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
    'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan ' +
    'lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen ' +
    'lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen ' +
    'magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen ' +
    'mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream ' +
    'mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid ' +
    'palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum ' +
    'powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown ' +
    'seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen ' +
    'steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
  ).split(' ')
);

const HEX = /#[0-9a-f]{3,8}\b/i;
const FUNCTION_COLOR = /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i;

function valueColors(value) {
  const found = [];
  // Drop only the token name: a literal fallback such as var(--x, #fff) still counts.
  const withoutVars = value.replace(/var\(\s*--[a-z0-9-]+\s*,?/gi, '');
  const hex = withoutVars.match(HEX);
  if (hex) found.push(hex[0]);
  const fn = withoutVars.match(FUNCTION_COLOR);
  if (fn) found.push(`${fn[1]}()`);
  for (const word of withoutVars.toLowerCase().split(/[^a-z-]+/)) {
    if (NAMED_COLORS.has(word)) found.push(word);
  }
  return found;
}

// Returns one "line: text" entry per literal colour in the text: CSS declarations (also inside
// Pug style blocks), colour attributes in markup, and colour strings in scripts.
export function literalColors(text, file = 'x.css') {
  const hits = [];
  // CSS comments may span lines (map.css keeps upstream's commented examples); blank them out but
  // keep the line breaks, so reported line numbers stay right. Only in .css: in a script or Pug
  // file a '/*' can sit inside a string, and stripping would hide every colour up to the next '*/'.
  const uncommented = file.endsWith('.css')
    ? text.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
    : text;
  const lines = text.split('\n');
  uncommented.split('\n').forEach((code, i) => {
    const line = lines[i];
    // One entry per colour and line, even when several rules below see the same value.
    const seen = new Set();
    const report = (what) => {
      if (seen.has(what.toLowerCase())) return;
      seen.add(what.toLowerCase());
      hits.push(`${i + 1}: ${what} in "${line.trim().slice(0, 80)}"`);
    };
    for (const [, prop, value] of code.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)/gi)) {
      if (COLOR_PROPERTY.test(prop.toLowerCase())) valueColors(value).forEach(report);
    }
    for (const [, , value] of code.matchAll(/\b(fill|stroke|color|stop-color)\s*=\s*['"]([^'"]*)['"]/gi)) {
      valueColors(value).forEach(report);
    }
    for (const [, value] of code.matchAll(/['"](#[0-9a-f]{3,8}|(?:rgba?|hsla?)\([^'"]*\))['"]/gi)) {
      report(value);
    }
    // A colour inside a data URI is URL-encoded (`%23` is `#`) and fixed in both themes.
    for (const [value] of code.matchAll(/%23[0-9a-f]{3,8}\b/gi)) {
      report(value);
    }
  });
  return hits;
}

function definedTokens(css) {
  return new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));
}

// Colour tokens used in the text that theme.css does not define.
export function undefinedTokens(text, defined) {
  return [...text.matchAll(/var\(\s*(--(?:color|map)-[a-z0-9-]+)/gi)]
    .map((m) => m[1])
    .filter((name) => !defined.has(name));
}

// WCAG 2 relative luminance and contrast ratio (https://www.w3.org/TR/WCAG21/#dfn-contrast-ratio).
function luminance(hex) {
  const value = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = parseInt(value.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// Reads `--name: light-dark(#light, #dark)`; any other form makes the pair test fail.
function themeVariants(css, name) {
  const escaped = name.replace(/-/g, '\\-');
  const match = css.match(
    new RegExp(
      `${escaped}\\s*:\\s*light-dark\\(\\s*(#[0-9a-f]{3}|#[0-9a-f]{6})\\s*,\\s*(#[0-9a-f]{3}|#[0-9a-f]{6})\\s*\\)`,
      'i'
    )
  );
  assert.ok(match, `${name} must be defined in ${THEME_FILE} as light-dark(#hex, #hex)`);
  return { light: match[1], dark: match[2] };
}

// Foreground and background tokens that meet on screen. Text needs 4.5:1, focus rings and the
// pressed state of a control need 3:1 against the surface they sit on (WCAG 1.4.3 and 1.4.11).
// Not listed: the table borders and stripes, which only separate rows that are readable without
// them. --color-overlay-hover is translucent and has its own blended test below. Map: scratched against land stays below 3:1 by design (the
// upstream look, gold against grey); each state is measured against the frame and its label text,
// and the area borders separate neighbours. --map-border and --map-label-connector are lines that
// separate, not marks to read.
const PAIRS = [
  ['--color-text', '--color-page', 4.5],
  ['--color-text', '--color-surface', 4.5],
  ['--color-text', '--color-surface-alt', 4.5],
  ['--color-on-strong', '--color-strong', 4.5],
  ['--color-on-strong', '--color-strong-hover', 4.5],
  ['--color-on-tile', '--color-tile', 4.5],
  ['--color-on-navbar', '--color-navbar', 4.5],
  ['--color-on-navbar', '--color-navbar-menu', 4.5],
  ['--color-on-accent', '--color-accent', 4.5],
  ['--color-accent', '--color-navbar', 3],
  ['--color-accent', '--color-navbar-menu', 3],
  ['--color-navbar-focus', '--color-navbar', 3],
  ['--color-navbar-focus', '--color-navbar-menu', 3],
  ['--color-transit-border', '--color-surface', 3],
  ['--color-transit-border', '--color-surface-alt', 3],
  ['--color-transit-border', '--color-card', 3],
  // Visits popup and other cards
  ['--color-text', '--color-card', 4.5],
  ['--color-text-muted', '--color-card', 4.5],
  ['--color-danger', '--color-card', 4.5],
  ['--color-on-primary', '--color-primary', 4.5],
  ['--color-primary', '--color-card', 3],
  ['--color-control-border', '--color-card', 3],
  // SweetAlert2 dialogs: filled destructive button, validation message
  ['--color-on-danger-strong', '--color-danger-strong', 4.5],
  ['--color-danger-strong', '--color-card', 3],
  // Timeline and history: cards, notices, emphasis blocks, rank bars, date fields
  ['--color-text-muted', '--color-page', 4.5],
  ['--color-text', '--color-card-transit', 4.5],
  ['--color-text-muted', '--color-card-transit', 4.5],
  ['--color-transit-border', '--color-card-transit', 3],
  ['--color-text', '--color-highlight', 4.5],
  ['--color-on-emphasis', '--color-emphasis', 4.5],
  ['--color-emphasis', '--color-card', 3],
  ['--color-bar', '--color-track', 3],
  ['--color-on-field', '--color-field', 4.5],
  // Map
  ['--map-land', '--map-frame', 3],
  ['--map-scratched', '--map-frame', 3],
  ['--map-hover', '--map-frame', 3],
  ['--map-label-text', '--map-land', 4.5],
  ['--map-label-text', '--map-scratched', 4.5],
  ['--map-label-text', '--map-hover', 4.5]
];

test('the contrast ratio follows WCAG 2', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#ffffff', '#000000'), 21);
  assert.equal(contrast('#777777', '#777777'), 1);
  assert.equal(contrast('#fff', '#ffffff'), 1);
});

test('every token pair meets WCAG AA in the light and the dark theme', () => {
  const css = read(THEME_FILE);
  const failures = [];
  for (const [fg, bg, min] of PAIRS) {
    const a = themeVariants(css, fg);
    const b = themeVariants(css, bg);
    for (const theme of ['light', 'dark']) {
      const ratio = contrast(a[theme], b[theme]);
      if (ratio < min) failures.push(`${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('a pair with a missing or non light-dark token fails instead of being skipped', () => {
  assert.throws(() => themeVariants(':root { --color-a: #fff; }', '--color-a'), /light-dark/);
  assert.throws(() => themeVariants(':root { }', '--color-missing'), /light-dark/);
  assert.deepEqual(themeVariants(':root { --color-a: light-dark(#fff, #000); }', '--color-a'), {
    light: '#fff',
    dark: '#000'
  });
});

// Alpha compositing of an rgba() colour over an opaque hex colour, per channel, rounded to hex.
export function blend(rgba, hex) {
  const match = rgba.match(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/);
  assert.ok(match, `${rgba} must be rgba(r, g, b, a)`);
  const alpha = Number(match[4]);
  const value = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  return (
    '#' +
    [1, 2, 3]
      .map((i, n) => {
        const under = parseInt(value.slice(n * 2, n * 2 + 2), 16);
        return Math.round(Number(match[i]) * alpha + under * (1 - alpha))
          .toString(16)
          .padStart(2, '0');
      })
      .join('')
  );
}

// The hover overlay is the same translucent white in both themes; links must stay readable on it
// over the navbar and over the open menu.
test('navbar link text stays readable on the hover overlay', () => {
  assert.equal(blend('rgba(255, 255, 255, 0.5)', '#000000'), '#808080');
  assert.equal(blend('rgba(0, 0, 0, 0)', '#123456'), '#123456');
  const css = read(THEME_FILE);
  const overlay = css.match(/--color-overlay-hover:\s*(rgba\([^)]*\))/);
  assert.ok(overlay, '--color-overlay-hover must be an rgba() colour');
  const text = themeVariants(css, '--color-on-navbar');
  const failures = [];
  for (const bg of ['--color-navbar', '--color-navbar-menu']) {
    const under = themeVariants(css, bg);
    for (const theme of ['light', 'dark']) {
      const ratio = contrast(text[theme], blend(overlay[1], under[theme]));
      if (ratio < 4.5) failures.push(`${theme}: --color-on-navbar on hovered ${bg} is ${ratio.toFixed(2)}`);
    }
  }
  assert.deepEqual(failures, []);
});

test('theme.css follows the system theme and pins a chosen one', () => {
  const css = read(THEME_FILE);
  assert.match(css, /:root\s*{[^}]*color-scheme:\s*light dark/);
  assert.match(css, /html\[data-theme='light'\]\s*{[^}]*color-scheme:\s*light;/);
  assert.match(css, /html\[data-theme='dark'\]\s*{[^}]*color-scheme:\s*dark;/);
});

// Browsers without light-dark() (before Safari 17.5, Chrome 123, Firefox 120) drop every
// declaration that uses it. theme.css therefore declares each token twice: a plain light value in
// :root, and the light-dark() pair inside `@supports (color: light-dark(#000, #fff))`. Such a
// browser shows the light theme; color-scheme lives inside the block too, so it does not draw
// dark form controls on light colours. Returns the CSS inside that block and the CSS around it.
const SUPPORTS = '@supports (color: light-dark(#000, #fff))';

export function splitSupports(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const start = text.indexOf(SUPPORTS);
  if (start === -1) return { inside: '', outside: text };
  const open = text.indexOf('{', start);
  let depth = 0;
  let end = open;
  for (; end < text.length; end++) {
    if (text[end] === '{') depth++;
    if (text[end] === '}' && --depth === 0) break;
  }
  return { inside: text.slice(open + 1, end), outside: text.slice(0, start) + text.slice(end + 1) };
}

// One entry per light-dark() token whose plain light fallback outside @supports is missing or
// differs from its light variant.
export function fallbackProblems(css) {
  const { inside, outside } = splitSupports(css);
  const problems = [];
  for (const [, name, light] of inside.matchAll(/(--[a-z0-9-]+)\s*:\s*light-dark\(\s*([^,\s]+)\s*,/gi)) {
    // Anchored at a declaration start, so --x-color-a is not taken for --color-a; every
    // declaration outside the block is checked, not only the first.
    const pattern = new RegExp(`(?:^|[\\s;{])${name.replace(/-/g, '\\-')}\\s*:\\s*([^;]+);`, 'gi');
    const fallbacks = [...outside.matchAll(pattern)].map((m) => m[1].trim());
    if (fallbacks.length === 0) problems.push(`${name}: no light fallback`);
    for (const fallback of fallbacks) {
      if (fallback.toLowerCase() !== light.toLowerCase())
        problems.push(`${name}: fallback ${fallback} differs from light ${light}`);
    }
  }
  if (/light-dark\(/i.test(outside)) problems.push('light-dark() used outside the @supports block');
  return problems;
}

test('every light-dark token has an equal light fallback outside @supports', () => {
  const css = read(THEME_FILE);
  assert.match(css, /@supports \(color: light-dark\(#000, #fff\)\)/);
  assert.deepEqual(fallbackProblems(css), []);
  const ok = `:root { --color-a: #fff; } ${SUPPORTS} { :root { --color-a: light-dark(#fff, #000); } }`;
  assert.deepEqual(fallbackProblems(ok), []);
  const missing = `:root { } ${SUPPORTS} { :root { --color-a: light-dark(#fff, #000); } }`;
  assert.deepEqual(fallbackProblems(missing), ['--color-a: no light fallback']);
  const differs = `:root { --color-a: #eee; } ${SUPPORTS} { :root { --color-a: light-dark(#fff, #000); } }`;
  assert.deepEqual(fallbackProblems(differs), ['--color-a: fallback #eee differs from light #fff']);
  // Every declaration outside @supports counts, not only the first one.
  const second = `:root { --color-a: #fff; } .x { --color-a: #eee; } ${SUPPORTS} { :root { --color-a: light-dark(#fff, #000); } }`;
  assert.deepEqual(fallbackProblems(second), ['--color-a: fallback #eee differs from light #fff']);
  // A longer name that ends with the token is another token.
  const longer = `:root { --x-color-a: #eee; --color-a: #fff; } ${SUPPORTS} { :root { --color-a: light-dark(#fff, #000); } }`;
  assert.deepEqual(fallbackProblems(longer), []);
});

test('color-scheme is declared only inside the light-dark @supports block', () => {
  const { inside, outside } = splitSupports(read(THEME_FILE));
  assert.doesNotMatch(outside, /color-scheme/);
  assert.match(inside, /color-scheme:\s*light dark/);
});

// Print output must stay readable on paper. Inside the block, the print rule has the same
// specificity as the html[data-theme] pins, so it must come after them or a pinned dark theme
// would print dark.
test('print forces the light theme', () => {
  const { inside } = splitSupports(read(THEME_FILE));
  const print = inside.search(/@media print\s*{\s*:root,\s*html\[data-theme\]\s*{\s*color-scheme:\s*light;/);
  assert.ok(print !== -1, 'theme.css needs @media print { :root, html[data-theme] { color-scheme: light; } }');
  assert.ok(print > inside.indexOf("html[data-theme='dark']"), 'the print rule must follow the theme pins');
});

test('the scanner finds literal colours and ignores look-alikes', () => {
  assert.equal(literalColors('a { color: #fff; }').length, 1);
  assert.equal(literalColors('a { background: rgba(255,255,255,.1); }').length, 1);
  assert.equal(literalColors('a { background: grey; }').length, 1);
  assert.equal(literalColors('a { border: 3px solid white; }').length, 1);
  assert.equal(literalColors("path(fill='#1F1E1E')").length, 1);
  assert.equal(literalColors("confirmButtonColor: '#4d9e1b',").length, 1);
  assert.deepEqual(literalColors('a { white-space: nowrap; color: var(--color-text); }'), []);
  assert.deepEqual(literalColors('a { background-color: transparent; color: inherit; }'), []);
  assert.deepEqual(literalColors('div#title.red-box'), []);
  assert.deepEqual(literalColors('a {\n  /*fill: #c0c0c0;\n  stroke: #000000;*/\n}'), []);
  assert.equal(literalColors('/* a */\na { color: #fff; }')[0].split(':')[0], '2');
  // Block comments are CSS only: in a script a '/*' inside a string must not hide what follows.
  const script = "const open = '/*';\nconst c = '#ffffff';\nconst close = '*/';";
  assert.equal(literalColors(script, 'public/js/a.js').length, 1);
  assert.equal(literalColors(script, 'views/a.pug').length, 1);
  assert.deepEqual(literalColors(script, 'public/css/a.css'), []);
  assert.equal(literalColors('a { color: var(--visit-text, #1f1e1b); }').length, 1);
  assert.deepEqual(literalColors('a { color: var(--color-text); }'), []);
  assert.equal(
    literalColors(`a { background-image: url("data:image/svg+xml,%3Cpath stroke='%231f1e1b'/%3E"); }`).length,
    1
  );
});

// SweetAlert2 declares its colour variables on :root. Setting them on .swal2-popup (every dialog
// and toast) overrides them by inheritance, whatever the load order. Every variable listed here
// must come from a theme token; what keeps SweetAlert2 values on purpose is named in visits.css.
const SWAL2_TOKENS = [
  '--swal2-background',
  '--swal2-color',
  '--swal2-input-background',
  '--swal2-input-border',
  '--swal2-input-focus-border',
  '--swal2-input-focus-box-shadow',
  '--swal2-outline',
  '--swal2-action-button-focus-box-shadow',
  '--swal2-close-button-color',
  '--swal2-close-button-focus-box-shadow',
  '--swal2-footer-border-color',
  '--swal2-validation-message-background',
  '--swal2-validation-message-color',
  '--swal2-confirm-button-background-color',
  '--swal2-confirm-button-color',
  '--swal2-deny-button-background-color',
  '--swal2-deny-button-color',
  '--swal2-cancel-button-background-color',
  '--swal2-cancel-button-color',
  '--swal2-cancel-button-box-shadow',
  '--swal2-timer-progress-bar-background'
];

// Allowed value per kind of variable: a border is `1px solid <token>`, a shadow is a list of
// `[inset] 0 0 0 <n>px <token>` rings or the shared --swal2-outline, any other variable is a token.
const TOKEN_VALUE = 'var\\(--color-[a-z-]+\\)';
const RING = `(?:inset )?0 0 0 \\d+px ${TOKEN_VALUE}`;
const SWAL2_BORDERS = new Set(['--swal2-input-border', '--swal2-input-focus-border']);

function swal2ValueOk(name, value) {
  if (SWAL2_BORDERS.has(name)) return new RegExp(`^1px solid ${TOKEN_VALUE}$`).test(value);
  if (name === '--swal2-outline' || name.endsWith('-shadow'))
    return value === 'var(--swal2-outline)' || new RegExp(`^${RING}(?:, ${RING})*$`).test(value);
  return new RegExp(`^${TOKEN_VALUE}$`).test(value);
}

function cssRule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`(?:^|[\\s}])${escaped}\\s*{([^}]*)}`));
  return match ? match[1] : null;
}

// Reads every rule whose selector is exactly .swal2-popup: each listed variable must be set in one
// of them, and no --swal2-* variable in any of them may hold anything but its allowed form.
export function swal2Problems(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...text.matchAll(/(?:^|[\s}])\.swal2-popup\s*{([^}]*)}/g)].map((m) => m[1]);
  if (rules.length === 0) return ['no .swal2-popup rule'];
  const problems = [];
  const set = new Set();
  for (const rule of rules) {
    for (const [, name, raw] of rule.matchAll(/(--swal2-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
      const value = raw.trim().replace(/\s+/g, ' ');
      set.add(name);
      if (!swal2ValueOk(name, value)) problems.push(`${name}: ${value}`);
    }
  }
  for (const name of SWAL2_TOKENS) if (!set.has(name)) problems.push(name);
  return problems;
}

test('every SweetAlert2 popup takes its colours from tokens', () => {
  assert.deepEqual(swal2Problems(read('public/css/visits.css')), []);
  const value = (name) =>
    SWAL2_BORDERS.has(name)
      ? '1px solid var(--color-a)'
      : name.endsWith('-shadow') || name === '--swal2-outline'
        ? 'inset 0 0 0 1px var(--color-a)'
        : 'var(--color-a)';
  const ok = `.swal2-popup { ${SWAL2_TOKENS.map((n) => `${n}: ${value(n)};`).join(' ')} }`;
  assert.deepEqual(swal2Problems(ok), []);
  assert.deepEqual(swal2Problems(ok.replace('--swal2-deny-button-color: var(--color-a);', '')), [
    '--swal2-deny-button-color'
  ]);
  assert.deepEqual(swal2Problems(ok.replace('--swal2-timer-progress-bar-background: var(--color-a);', '')), [
    '--swal2-timer-progress-bar-background'
  ]);
  assert.deepEqual(swal2Problems('.visits-popup { }'), ['no .swal2-popup rule']);
  // A border prefix on a colour variable is wrong: the variable would render no colour.
  assert.deepEqual(
    swal2Problems(ok.replace('--swal2-color: var(--color-a);', '--swal2-color: 1px solid var(--color-a);')),
    ['--swal2-color: 1px solid var(--color-a)']
  );
  // A shadow ring must take a token, not a literal.
  assert.deepEqual(
    swal2Problems(
      ok.replace('--swal2-outline: inset 0 0 0 1px var(--color-a);', '--swal2-outline: 0 0 0 3px #7066e0;')
    ),
    ['--swal2-outline: 0 0 0 3px #7066e0']
  );
  // A second .swal2-popup rule is read too.
  assert.deepEqual(swal2Problems(`${ok}\n.swal2-popup { --swal2-color: #545454; }`), ['--swal2-color: #545454']);
  assert.deepEqual(swal2Problems(`${ok}\n.swal2-popup.dialog-destructive { --swal2-color: var(--color-a); }`), []);
});

// The cancel button fill (--color-strong) is barely visible on the dark card, so the button gets
// an outline in the control border colour, which PAIRS checks at 3:1 against the card.
test('the cancel button outline meets 3:1 against the card', () => {
  const rule = cssRule(read('public/css/visits.css'), '.swal2-popup');
  assert.match(rule, /--swal2-cancel-button-box-shadow:\s*inset 0 0 0 1px var\(--color-control-border\);/);
  assert.ok(PAIRS.some(([fg, bg, min]) => fg === '--color-control-border' && bg === '--color-card' && min >= 3));
});

// The remove dialog confirms a destructive action, so its confirm button is red. The rule uses two
// classes: a single .dialog-destructive would tie with .swal2-popup on the same element, and a
// later reorder of visits.css would turn the button green without any test noticing.
test('the remove dialog uses the destructive confirm button', () => {
  const js = read('public/js/visits-popup.js');
  const start = js.indexOf("title: 'Remove country?'");
  assert.ok(start !== -1, 'visits-popup.js has the remove dialog');
  const block = js.slice(start, js.indexOf('});', start));
  assert.match(block, /customClass:\s*{\s*popup:\s*'dialog-destructive'\s*}/);
  const rule = cssRule(read('public/css/visits.css'), '.swal2-popup.dialog-destructive');
  assert.ok(rule !== null, 'visits.css needs a .swal2-popup.dialog-destructive rule');
  assert.match(rule, /--swal2-confirm-button-background-color:\s*var\(--color-danger-strong\);/);
  assert.match(rule, /--swal2-confirm-button-color:\s*var\(--color-on-danger-strong\);/);
});

// Files among the given ones that set confirmButtonColor, denyButtonColor or cancelButtonColor.
export function inlineButtonColorFiles(files, readFile) {
  return files.filter(
    (file) => /\.(js|pug)$/.test(file) && /\b(confirm|deny|cancel)ButtonColor\b/.test(readFile(file))
  );
}

// confirmButtonColor and its siblings become inline styles that beat every variable. Checked over
// every project file (.js and .pug, subfolders included), not only the top of public/js.
test('no dialog sets an inline button colour', () => {
  const fixture = {
    'public/js/sub/a.js': "Swal.fire({ confirmButtonColor: 'x' });",
    'views/b.pug': 'script.\n  Swal.fire({ cancelButtonColor: x })',
    'public/css/c.css': '/* confirmButtonColor */',
    'public/js/d.js': 'Swal.fire({});'
  };
  assert.deepEqual(
    inlineButtonColorFiles(Object.keys(fixture), (file) => fixture[file]),
    ['public/js/sub/a.js', 'views/b.pug']
  );
  assert.deepEqual(inlineButtonColorFiles(GUARDED_FILES, read), []);
});

test('the guard finds every project file', () => {
  for (const file of [
    'public/css/style.css',
    'public/css/visits.css',
    'public/js/scratch.js',
    'public/js/visits-popup.js',
    'public/js/svg_controls.js',
    'views/view.pug',
    'views/includes/navbar.pug'
  ]) {
    assert.ok(GUARDED_FILES.includes(file), file);
  }
  assert.deepEqual(
    GUARDED_FILES.filter((file) => file.includes('.min.') || file === THEME_FILE),
    []
  );
});

test('no project file holds a literal colour', () => {
  const hits = GUARDED_FILES.flatMap((file) => literalColors(read(file), file).map((hit) => `${file}:${hit}`));
  assert.deepEqual(hits, []);
});

test('every colour token a project file uses is defined in theme.css', () => {
  const defined = definedTokens(read(THEME_FILE));
  assert.deepEqual(undefinedTokens('a { color: var(--color-txt); }', defined), ['--color-txt']);
  const missing = GUARDED_FILES.flatMap((file) =>
    undefinedTokens(read(file), defined).map((name) => `${file}: ${name}`)
  );
  assert.deepEqual(missing, []);
});
