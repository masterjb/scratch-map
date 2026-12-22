import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

import { backupIfStale, listBackups, writeBackup } from '../utils/backup.js';

test('backups rotate down to the configured keep count', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'scratch-bak-'));
  const dbFile = path.join(dir, 'db.json');
  await writeFile(dbFile, '{"version":"1.2"}\n');

  for (let i = 0; i < 5; i += 1) {
    await writeFile(dbFile, `{"n":${i}}\n`);
    writeBackup(dbFile, { keep: 3 });
    await new Promise((resolve) => setTimeout(resolve, 5));
  }

  const kept = listBackups(dbFile);
  assert.equal(kept.length, 3);
  const newest = await readFile(kept[0], 'utf8');
  assert.match(newest, /"n":4/);
});

test('a fresh backup suppresses another one for a day', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'scratch-bak-'));
  const dbFile = path.join(dir, 'db.json');
  await writeFile(dbFile, '{"ok":true}\n');
  const first = backupIfStale(dbFile, { keep: 5 });
  assert.ok(first);
  assert.equal(backupIfStale(dbFile, { keep: 5 }), null);

  const old = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  await utimes(first, old, old);
  const second = backupIfStale(dbFile, { keep: 5 });
  assert.ok(second);
  assert.notEqual(second, first);
});

test('the popup confirms removal and does not save a scratch twice', () => {
  const source = readFileSync(new URL('../public/js/visits-popup.js', import.meta.url), 'utf8');
  assert.match(source, /removalWarning\(count\)/);
  assert.match(source, /initialScratchPlan\(saResponse.value\)/);
  assert.doesNotMatch(source, /Scratched, but the date could not be saved/);
  assert.doesNotMatch(source, /function sortVisits/);
  assert.doesNotMatch(source, /function validateVisitFields/);
});

test('removal warning names how many visits will be deleted', () => {
  const code = readFileSync(new URL('../public/js/visit-actions.js', import.meta.url), 'utf8');
  const context = { globalThis: {} };
  context.globalThis = context;
  vm.runInNewContext(
    `${code}\nglobalThis.removalWarning = removalWarning;\nglobalThis.initialScratchPlan = initialScratchPlan;`,
    context
  );
  assert.equal(context.removalWarning(1), 'Remove this country and its 1 visit? This cannot be undone.');
  assert.equal(context.removalWarning(3), 'Remove this country and its 3 visits? This cannot be undone.');
  const plan = context.initialScratchPlan({ year: '2019', start: '2019-06-01', end: '2019-06-10', url: '' });
  assert.equal(plan.requests, 1);
  assert.equal(plan.method, 'POST');
  assert.equal(plan.body.start, '2019-06-01');
  assert.equal(plan.body.end, '2019-06-10');
  assert.equal(plan.body.type, 'stay');
  assert.equal(plan.body.comment, '');
});
