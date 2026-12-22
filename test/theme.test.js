// The theme choice (docs/decisions/0001-dark-mode-theming.md): public/js/theme-init.js runs inline
// in <head> before the first paint and applies a stored 'light' or 'dark'; public/js/theme-switch.js
// wires the Auto / Light / Dark buttons in the navbar. Both run here in a small fake browser, so
// the tests need no DOM library.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { startApp } from './helpers.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const INIT = readFileSync(path.join(root, 'public/js/theme-init.js'), 'utf8');
const SWITCH = readFileSync(path.join(root, 'public/js/theme-switch.js'), 'utf8');

function fakeStorage(initial, { failRead = false, failWrite = false } = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem(key) {
      if (failRead) throw new Error('storage blocked');
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      if (failWrite) throw new Error('storage blocked');
      data.set(key, String(value));
    }
  };
}

function fakeElement(attributes = {}) {
  const attrs = new Map(Object.entries(attributes));
  const listeners = {};
  return {
    dataset: {},
    hidden: attrs.has('hidden'),
    getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
    setAttribute: (name, value) => attrs.set(name, String(value)),
    addEventListener: (type, fn) => (listeners[type] = fn),
    click() {
      listeners.click();
    }
  };
}

function fakePage(storage) {
  const html = fakeElement();
  const buttons = ['auto', 'light', 'dark'].map((choice) => {
    const button = fakeElement();
    button.dataset.themeChoice = choice;
    return button;
  });
  const group = fakeElement({ hidden: '' });
  const document = {
    documentElement: html,
    querySelector: (selector) => (selector === '.theme-switch' ? group : null),
    querySelectorAll: (selector) => (selector === '[data-theme-choice]' ? buttons : [])
  };
  const context = vm.createContext({ document, localStorage: storage });
  return { html, buttons, group, context };
}

const STORE_KEY = 'scratch-map-theme';
const pressed = (buttons) =>
  buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.themeChoice);

test('a stored light or dark choice is applied before the first paint', () => {
  for (const choice of ['light', 'dark']) {
    const page = fakePage(fakeStorage({ [STORE_KEY]: choice }));
    vm.runInContext(INIT, page.context);
    assert.equal(page.html.dataset.theme, choice);
  }
});

test('auto, a missing, an unknown or an unreadable choice leaves the system theme', () => {
  const cases = [
    fakeStorage({ [STORE_KEY]: 'auto' }),
    fakeStorage({}),
    fakeStorage({ [STORE_KEY]: 'purple' }),
    fakeStorage({ [STORE_KEY]: 'dark' }, { failRead: true })
  ];
  for (const storage of cases) {
    const page = fakePage(storage);
    assert.doesNotThrow(() => vm.runInContext(INIT, page.context));
    assert.equal(page.html.dataset.theme, undefined);
  }
});

test('the switch shows the stored choice and becomes visible', () => {
  const page = fakePage(fakeStorage({ [STORE_KEY]: 'dark' }));
  vm.runInContext(SWITCH, page.context);
  assert.deepEqual(pressed(page.buttons), ['dark']);
  assert.equal(page.group.hidden, false);

  const unknown = fakePage(fakeStorage({ [STORE_KEY]: 'purple' }));
  vm.runInContext(SWITCH, unknown.context);
  assert.deepEqual(pressed(unknown.buttons), ['auto']);
});

test('choosing a theme stores it, sets data-theme and presses only that button', () => {
  const storage = fakeStorage({});
  const page = fakePage(storage);
  vm.runInContext(SWITCH, page.context);

  page.buttons[2].click();
  assert.equal(storage.data.get(STORE_KEY), 'dark');
  assert.equal(page.html.dataset.theme, 'dark');
  assert.deepEqual(pressed(page.buttons), ['dark']);

  page.buttons[1].click();
  assert.equal(storage.data.get(STORE_KEY), 'light');
  assert.equal(page.html.dataset.theme, 'light');
  assert.deepEqual(pressed(page.buttons), ['light']);

  page.buttons[0].click();
  assert.equal(storage.data.get(STORE_KEY), 'auto');
  assert.equal(page.html.dataset.theme, undefined);
  assert.deepEqual(pressed(page.buttons), ['auto']);
});

test('the next page load applies what the switch stored', () => {
  const storage = fakeStorage({});
  const first = fakePage(storage);
  vm.runInContext(SWITCH, first.context);
  first.buttons[2].click();

  const next = fakePage(storage);
  vm.runInContext(INIT, next.context);
  assert.equal(next.html.dataset.theme, 'dark');
});

test('a blocked storage keeps the choice for the open page', () => {
  const page = fakePage(fakeStorage({}, { failRead: true, failWrite: true }));
  assert.doesNotThrow(() => vm.runInContext(SWITCH, page.context));
  assert.deepEqual(pressed(page.buttons), ['auto']);
  assert.doesNotThrow(() => page.buttons[2].click());
  assert.equal(page.html.dataset.theme, 'dark');
  assert.deepEqual(pressed(page.buttons), ['dark']);
});

// One server for the render checks; it starts in well under a second locally (helpers.js waits
// up to 15 s), far below the default test timeout.
let app;
before(async () => {
  app = await startApp();
});
after(async () => {
  await app?.cleanup();
});

test('every page inlines the init script before the styles and offers the switch', async () => {
  for (const url of ['/', '/timeline']) {
    const html = await (await fetch(`${app.base}${url}`)).text();
    const script = html.indexOf(STORE_KEY);
    const style = html.indexOf('<style>');
    assert.ok(script > -1 && style > -1 && script < style, `${url}: init script must come before the styles`);
    assert.match(html, /--color-page: light-dark\(/);
    assert.match(html, /<li class="theme-switch" hidden/);
    assert.match(html, /role="group" aria-label="Color scheme"/);
    for (const choice of ['auto', 'light', 'dark']) {
      assert.match(html, new RegExp(`<button[^>]*data-theme-choice="${choice}"`));
    }
    assert.match(html, /<script src="\/js\/theme-switch\.js"><\/script>/);
  }
});
