// Guards for the navbar row (views/includes/navbar.pug, public/css/style.css). The row of logo,
// links and theme switch does not wrap, so it must fit the viewport above the collapse breakpoint;
// below it the menu button takes over. The numbers come from a measurement, not from CSS rules,
// so these tests pin the measured rule and fail when the inputs of that measurement change.
//
// Measured 2026-12-23 in headless Chrome (Linux font fallback of "Lucida Grande", Helvetica, Arial):
// with 20px side padding the nine links plus the switch were 1037 px wide, the logo 254 px, the
// container padding 30 px, so the page overflowed below about 1336 px. With 12px side padding the
// row is about 893 px and the page needs about 1192 px; at 1280 px about 70 px are left.
// A new link, a longer label or a wider switch: re-measure and move the breakpoint.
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

// The closed menu is only clipped (max-height 0), so without visibility hidden its links and the
// theme switch stay in the tab order below 1280px. visibility transitions discretely: with the same
// duration as max-height it turns visible at once on open and hidden only after the close slide.
test('closed collapsed menu is hidden from focus', () => {
  const media = only(navbarMedia(), '@media block that styles `.nav-toggle`');
  const closed = only(
    all.filter((r) => r.media === media && r.selector === '.navbar ul'),
    '`.navbar ul` rule in the collapse block'
  );
  assert.equal(declaration(closed, 'visibility'), 'hidden');
  const transition = (declaration(closed, 'transition') || '').split(',').map((part) => part.trim());
  assert.ok(transition.includes('max-height .3s'), `transition must animate max-height: ${transition}`);
  assert.ok(transition.includes('visibility .3s'), `transition must delay visibility: ${transition}`);
  const open = only(
    all.filter((r) => r.media === media && r.selector === '.navbar ul.open'),
    '`.navbar ul.open` rule in the collapse block'
  );
  assert.equal(declaration(open, 'visibility'), 'visible');
  const desktop = all.filter(
    (r) => r.media === null && r.selector === '.navbar ul' && declaration(r, 'visibility') !== undefined
  );
  assert.deepEqual(desktop, [], 'the desktop row must not set visibility');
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
