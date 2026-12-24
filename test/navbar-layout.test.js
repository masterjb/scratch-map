// Guards for the navbar row (views/includes/navbar.pug, public/css/style.css). The row of logo,
// links and theme switch does not wrap, so it must fit the viewport above the collapse breakpoint;
// below it the menu button takes over. The numbers come from a measurement, not from CSS rules,
// so these tests pin the measured rule and fail when the inputs of that measurement change.
//
// Measured 2026-12-23 in headless Chrome (Linux font fallback of "Lucida Grande", Helvetica, Arial):
// with 20px side padding the nine links plus the switch were 1037 px wide, the logo 254 px, the
// container padding 30 px, so the page overflowed below about 1336 px. With 12px side padding the
// row is about 893 px and the page needs about 1192 px; at 1280 px about 70 px are left.
//
// Re-measured 2026-12-23 (plan 05-01) with the face Chrome actually drew (CSS.getPlatformFontsForNode):
// default stack rendered as Liberation Sans Bold, row 893 px, page needs 1177 px; navbar forced to
// DejaVu Sans Bold, row 951 px, page needs 1235 px, no overflow at 1280 px. DejaVu Sans is the upper
// bound because it is wider than Lucida Grande (macOS) and Helvetica or Arial (Windows); the body font
// size is fixed at 14px, so a larger browser default size does not widen the row. Rule: breakpoint =
// max(1280, next multiple of 16 above the wide-font width plus 16) = max(1280, 1264) = 1280.
// A new link, a longer label or a wider switch: re-measure both fonts and move the breakpoint.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const css = read('public/css/style.css').replace(/\/\*[\s\S]*?\*\//g, '');

// Top-level rules and @media blocks of a stylesheet without nested at-rules (style.css has none
// besides @media). Returns { media, selector, body } per rule; media is null outside @media.
function rules(source) {
  const found = [];
  const walk = (text, media) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      if (open === -1) break;
      const head = text.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < text.length && depth > 0) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}') depth--;
        j++;
      }
      const body = text.slice(open + 1, j - 1);
      if (head.startsWith('@media')) walk(body, head);
      else found.push({ media, selector: head.replace(/\s+/g, ' '), body });
      i = j;
    }
  };
  walk(source, null);
  return found;
}

const all = rules(css);

function only(list, what) {
  assert.equal(list.length, 1, `expected exactly one ${what}, found ${list.length}`);
  return list[0];
}

const declaration = (rule, property) => {
  const match = rule.body.match(new RegExp(`(?:^|;|\\s)${property}\\s*:\\s*([^;]+)`));
  return match ? match[1].trim() : undefined;
};

const navbarMedia = () => [...new Set(all.filter((r) => r.media && r.selector === '.nav-toggle').map((r) => r.media))];

test('desktop links use 20px 12px padding', () => {
  const rule = only(
    all.filter((r) => r.media === null && r.selector === '.navbar ul li a'),
    'top-level `.navbar ul li a` rule'
  );
  assert.equal(declaration(rule, 'padding'), '20px 12px');
});

test('navbar collapses below 1280px', () => {
  const media = only(navbarMedia(), '@media block that styles `.nav-toggle`');
  assert.equal(media, '@media screen and (max-width: 1279px)');
  const toggle = only(
    all.filter((r) => r.media === media && r.selector === '.nav-toggle'),
    '`.nav-toggle` rule in the collapse block'
  );
  assert.equal(declaration(toggle, 'display'), 'block');
  const menu = only(
    all.filter((r) => r.media === media && r.selector === '.navbar ul'),
    '`.navbar ul` rule in the collapse block'
  );
  assert.equal(declaration(menu, 'position'), 'absolute');
  const navbarAt767 = all.filter((r) => r.media?.includes('max-width: 767px') && r.selector.includes('nav'));
  assert.deepEqual(navbarAt767, [], 'no navbar rule may stay in a 767px block');
});

// A transition list as Map(property -> duration in ms). Accepts ".3s", "0.3s" and "300ms"; easing
// and delay after the duration are ignored, so equivalent CSS does not fail the tests.
function transitions(value) {
  const found = new Map();
  for (const part of (value || '').split(',')) {
    const [property, duration] = part.trim().split(/\s+/);
    const match = /^(\d*\.?\d+)(ms|s)$/.exec(duration || '');
    if (property && match) found.set(property, Number(match[1]) * (match[2] === 's' ? 1000 : 1));
  }
  return found;
}

test('transition durations parse in ms whatever the spelling', () => {
  for (const spelling of ['.3s', '0.3s', '300ms', '.3s ease-in']) {
    assert.equal(transitions(`max-height ${spelling}`).get('max-height'), 300, spelling);
  }
  assert.deepEqual(
    [...transitions('max-height .3s, visibility 1s').entries()],
    [
      ['max-height', 300],
      ['visibility', 1000]
    ]
  );
});

const collapseRule = (selector) => {
  const media = only(navbarMedia(), '@media block that styles `.nav-toggle`');
  return only(
    all.filter((r) => r.media === media && r.selector === selector),
    `\`${selector}\` rule in the collapse block`
  );
};

// The closed menu is only clipped (max-height 0), so without visibility hidden its links and the
// theme switch stay in the tab order below the breakpoint. visibility transitions discretely: when
// it lasts at least as long as max-height it turns visible at once on open and hidden only after the
// close slide. Background and border fade with the theme switch like the rest of the page.
test('closed collapsed menu is hidden from focus', () => {
  const closed = collapseRule('.navbar ul');
  assert.equal(declaration(closed, 'visibility'), 'hidden');
  const transition = transitions(declaration(closed, 'transition'));
  for (const property of ['max-height', 'visibility', 'background-color', 'border-color']) {
    assert.ok(transition.has(property), `transition must name ${property}: ${declaration(closed, 'transition')}`);
  }
  assert.ok(
    transition.get('visibility') >= transition.get('max-height'),
    'visibility must not end before the close slide, or hidden links stay focusable while it runs'
  );
  assert.equal(declaration(collapseRule('.navbar ul.open'), 'visibility'), 'visible');
  const desktop = all.filter(
    (r) => r.media === null && r.selector === '.navbar ul' && declaration(r, 'visibility') !== undefined
  );
  assert.deepEqual(desktop, [], 'the desktop row must not set visibility');
});

test('only the open menu draws its top border', () => {
  const closed = collapseRule('.navbar ul');
  for (const property of [
    'border-top',
    'border-top-width',
    'border-top-style',
    'border',
    'border-width',
    'border-style'
  ]) {
    assert.equal(declaration(closed, property), undefined, `closed menu: no line under the navbar (${property})`);
  }
  assert.equal(declaration(collapseRule('.navbar ul.open'), 'border-top'), '1px solid var(--color-navbar-menu)');
});

// The transition fades border-color. Without a colour on the closed menu its border-top-color is
// currentColor (the text colour), so every open faded a dark line into the menu colour for 0.3 s.
test('closed menu keeps the menu colour on its top border, so opening does not flash', () => {
  const closedColor = declaration(collapseRule('.navbar ul'), 'border-top-color');
  assert.equal(closedColor, 'var(--color-navbar-menu)');
  const openColor = declaration(collapseRule('.navbar ul.open'), 'border-top').split(/\s+/).pop();
  assert.equal(openColor, closedColor, 'open and closed border colours must match, or the fade shows');
});

// Under reduced motion the slide stops: max-height and visibility switch together, so no hidden
// link stays focusable during a slide. No max-width in that block, so a moved breakpoint cannot leave
// a band that still slides; the desktop row has no transition, so the rule changes nothing there.
// Both selectors are `.navbar ul`, so the block must come after the collapse block to win.
test('menu slide stops under reduced motion', () => {
  const reduced = only(
    all.filter((r) => r.media?.includes('prefers-reduced-motion: reduce') && r.selector === '.navbar ul'),
    '`.navbar ul` rule under prefers-reduced-motion'
  );
  assert.equal(declaration(reduced, 'transition'), 'none');
  assert.doesNotMatch(reduced.media, /max-width/);
  assert.ok(all.indexOf(reduced) > all.indexOf(collapseRule('.navbar ul')), 'must come after the collapse block');
});

test('collapsed wrapper is not narrowed', () => {
  const narrowed = all.filter(
    (r) => r.media && r.selector === '.navbar-wrapper' && declaration(r, 'max-width') !== undefined
  );
  assert.deepEqual(narrowed, []);
});

test('home heading still shrinks only below 768px', () => {
  const rule = only(
    all.filter((r) => r.media && r.selector === '.intro-area h2'),
    '`.intro-area h2` rule inside @media'
  );
  assert.equal(rule.media, '@media screen and (max-width: 767px)');
  assert.equal(declaration(rule, 'font-size'), '36px');
});

test('navbar holds nine links measured for the 1280px row', () => {
  const pug = read('views/includes/navbar.pug');
  const start = pug.indexOf('      ul#nav-menu\n');
  assert.ok(start > -1, 'navbar list not found');
  const list = pug.slice(start, pug.indexOf('  script(', start));
  assert.ok(list.length > 0, 'navbar list not found');
  assert.equal((list.match(/a\(href=/g) || []).length, 9, 'new link: re-measure the row (see the header)');
  assert.equal((list.match(/li\.theme-switch/g) || []).length, 1);
});
