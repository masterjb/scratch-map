// Guards for the colour theme (docs/decisions/0001-dark-mode-theming.md). Every colour lives once
// in public/css/theme.css as a `light-dark(<light>, <dark>)` token. These tests keep it that way
// for years: a literal colour elsewhere would stay light in dark mode (or the reverse), a mistyped
// token renders no colour at all, and a token change that hurts readability must not pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const THEME_FILE = 'public/css/theme.css';

// Files already converted to tokens. The theme work converts the remaining stylesheets and views
// one by one; each converted file is added here so it cannot slide back.
const GUARDED_FILES = [
  'public/css/style.css',
  'views/layout.pug',
  'views/includes/navbar.pug',
  'public/js/theme-init.js',
  'public/js/theme-switch.js'
];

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
  const withoutVars = value.replace(/var\([^)]*\)/g, '');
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
export function literalColors(text) {
  const hits = [];
  text.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\*.*?\*\//g, '');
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
// Not listed: --color-overlay-hover (translucent white over the navbar, measured through the
// navbar text pair it sits under) and the table borders and stripes, which only separate rows
// that are readable without them.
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
  ['--color-transit-border', '--color-surface-alt', 3]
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

test('theme.css follows the system theme and pins a chosen one', () => {
  const css = read(THEME_FILE);
  assert.match(css, /:root\s*{[^}]*color-scheme:\s*light dark/);
  assert.match(css, /html\[data-theme='light'\]\s*{[^}]*color-scheme:\s*light;/);
  assert.match(css, /html\[data-theme='dark'\]\s*{[^}]*color-scheme:\s*dark;/);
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
});

test('no guarded file holds a literal colour', () => {
  const hits = GUARDED_FILES.flatMap((file) => literalColors(read(file)).map((hit) => `${file}:${hit}`));
  assert.deepEqual(hits, []);
});

test('every colour token a guarded file uses is defined in theme.css', () => {
  const defined = definedTokens(read(THEME_FILE));
  assert.deepEqual(undefinedTokens('a { color: var(--color-txt); }', defined), ['--color-txt']);
  const missing = GUARDED_FILES.flatMap((file) =>
    undefinedTokens(read(file), defined).map((name) => `${file}: ${name}`)
  );
  assert.deepEqual(missing, []);
});
