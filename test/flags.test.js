import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { flagSrc } from '../utils/flags.js';

const world = JSON.parse(readFileSync(new URL('../utils/codes/world.json', import.meta.url), 'utf8'));

test('every world-map country resolves to a flag or the code badge', () => {
  const missing = [];
  for (const code of Object.keys(world)) {
    const src = flagSrc(code);
    if (src === '') {
      missing.push(code);
      continue;
    }
    assert.equal(src, `/images/flags/${code.toLowerCase()}.svg`);
  }
  assert.deepEqual(missing, []);
});

test('Sri Lanka, Colombia, Thailand, and Egypt have flags', () => {
  assert.equal(flagSrc('LK'), '/images/flags/lk.svg');
  assert.equal(flagSrc('CO'), '/images/flags/co.svg');
  assert.equal(flagSrc('TH'), '/images/flags/th.svg');
  assert.equal(flagSrc('EG'), '/images/flags/eg.svg');
});

test('an unknown code falls back to the badge', () => {
  assert.equal(flagSrc(''), '');
  assert.equal(flagSrc('ZZ'), '');
  assert.equal(flagSrc('../lk'), '');
  assert.equal(flagSrc('lk.svg'), '');
});
