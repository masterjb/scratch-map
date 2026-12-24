// The collapsed navbar menu (views/includes/navbar.pug, public/js/nav-menu.js). Below the collapse
// breakpoint the menu button is the only way to the links, so it needs an accessible name and must
// report whether the menu is open, and it must come before the list in the DOM so Tab goes from the
// button into the open menu. The script runs here in a small fake browser, like test/theme.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { startApp } from './helpers.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = readFileSync(path.join(root, 'public/js/nav-menu.js'), 'utf8');

function fakeElement(attributes = {}) {
  const attrs = new Map(Object.entries(attributes));
  const classes = new Set();
  const listeners = {};
  return {
    classList: {
      toggle: (name) => (classes.has(name) ? classes.delete(name) : classes.add(name)),
      contains: (name) => classes.has(name)
    },
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    setAttribute: (name, value) => attrs.set(name, String(value)),
    addEventListener: (type, fn) => (listeners[type] = fn),
    click() {
      listeners.click?.();
    }
  };
}

function fakePage() {
  const toggle = fakeElement({ 'aria-expanded': 'false' });
  const menu = fakeElement();
  const links = [fakeElement(), fakeElement()];
  const document = {
    querySelector: (selector) => ({ '.nav-toggle': toggle, '.navbar ul': menu })[selector] || null,
    querySelectorAll: (selector) => (selector === '.navbar a' ? links : [])
  };
  vm.runInContext(SCRIPT, vm.createContext({ document }));
  return { toggle, menu, links };
}

const state = ({ toggle, menu }) => ({
  expanded: toggle.getAttribute('aria-expanded'),
  open: menu.classList.contains('open'),
  toggleOpen: toggle.classList.contains('toggle-open')
});

let app;
let html;
before(async () => {
  app = await startApp({ db: { version: '1.2', scratched: {} } });
  html = await (await fetch(`${app.base}/`)).text();
});
after(async () => {
  await app?.cleanup();
});

test('menu button is named and starts collapsed', () => {
  const button = html.match(/<button class="nav-toggle"[^>]*>/);
  assert.ok(button, 'menu button not found');
  assert.match(button[0], /type="button"/);
  assert.match(button[0], /aria-label="Menu"/);
  assert.match(button[0], /aria-controls="nav-menu"/);
  assert.match(button[0], /aria-expanded="false"/);
  const list = html.indexOf('<ul id="nav-menu"');
  assert.ok(list > -1, 'menu list with id nav-menu not found');
  assert.ok(button.index < list, 'the button must come before the list, so Tab enters the open menu');
  assert.match(html, /<script src="\/js\/nav-menu\.js"><\/script>/);
});

test('toggle sets aria-expanded', () => {
  const page = fakePage();
  page.toggle.click();
  assert.deepEqual(state(page), { expanded: 'true', open: true, toggleOpen: true });
  page.toggle.click();
  assert.deepEqual(state(page), { expanded: 'false', open: false, toggleOpen: false });
});

test('link click closes the open menu', () => {
  const page = fakePage();
  page.links[0].click();
  assert.deepEqual(state(page), { expanded: 'false', open: false, toggleOpen: false }, 'closed menu stays closed');
  page.toggle.click();
  page.links[1].click();
  assert.deepEqual(state(page), { expanded: 'false', open: false, toggleOpen: false });
});
