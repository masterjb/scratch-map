import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

function loadCopy() {
  const code = readFileSync(new URL('../public/js/history-copy.js', import.meta.url), 'utf8');
  const context = {
    setTimeout,
    navigator: {},
    window: {}
  };
  context.globalThis = context;
  vm.runInNewContext(
    `${code}\nglobalThis.copyMethod = copyMethod;\nglobalThis.installHistoryCopy = installHistoryCopy;`,
    context
  );
  return context;
}

function fakeDocument(execCommand) {
  const nodes = [];
  const button = {
    textContent: 'Copy',
    hidden: false,
    disabled: false,
    listeners: {},
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    }
  };
  const source = { textContent: 'United Arab Emirates  2019-01-01' };
  return {
    button,
    body: {
      appendChild(node) {
        nodes.push(node);
      },
      removeChild(node) {
        nodes.splice(nodes.indexOf(node), 1);
      }
    },
    createElement() {
      return {
        value: '',
        style: {},
        setAttribute() {},
        focus() {},
        select() {
          this.selected = true;
        }
      };
    },
    execCommand,
    getElementById(id) {
      if (id === 'history-copy') return button;
      if (id === 'history-plain') return source;
      return null;
    },
    copied: () => nodes
  };
}

test('copy prefers the clipboard only in a secure context', () => {
  const { copyMethod } = loadCopy();
  assert.equal(copyMethod({ clipboard: true, secure: true, execCommand: true }), 'clipboard');
  assert.equal(copyMethod({ clipboard: true, secure: false, execCommand: true }), 'textarea');
  assert.equal(copyMethod({ clipboard: false, secure: false, execCommand: false }), 'none');
});

test('an insecure page copies through a hidden textarea', async () => {
  const { installHistoryCopy } = loadCopy();
  let copied = '';
  const doc = fakeDocument(() => {
    copied = 'ran';
    return true;
  });
  installHistoryCopy(doc, { clipboard: true, secure: false, execCommand: true });
  await doc.button.listeners.click();
  assert.equal(copied, 'ran');
  assert.equal(doc.button.textContent, 'Copied');
  assert.equal(doc.copied().length, 0);
});

test('the copy button is disabled when neither method exists', () => {
  const { installHistoryCopy } = loadCopy();
  const doc = fakeDocument(() => false);
  installHistoryCopy(doc, { clipboard: false, secure: false, execCommand: false });
  assert.equal(doc.button.hidden, true);
  assert.equal(doc.button.disabled, true);
  assert.equal(doc.button.listeners.click, undefined);
});
