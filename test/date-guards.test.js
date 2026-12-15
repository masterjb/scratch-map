import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { visitDateError } from '../utils/visit-dates.js';

const now = new Date('2026-06-01T00:00:00Z');

test('a normal range is accepted and a huge or reversed range is rejected', () => {
  assert.equal(visitDateError('06-01-2019 - 06-21-2019', now, 'UTC'), '');
  assert.match(visitDateError('01-01-0100 - 12-31-9999', now, 'UTC'), /1900/);
  assert.match(visitDateError('06-10-2019 - 06-01-2019', now, 'UTC'), /on or after/);
  assert.match(visitDateError('01-01-2018 - 06-01-2022', now, 'UTC'), /1098/);
});

test('the popup names how many visits will be removed', () => {
  const source = readFileSync(new URL('../public/js/scratch.js', import.meta.url), 'utf8');
  assert.match(source, /Remove this country and its \$\{label\}\? This cannot be undone\./);
});
