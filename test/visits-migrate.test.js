import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { listBackups, writeBackup } from '../utils/backup.js';
import { migrateVisitsIfNeeded } from '../utils/visits-migrate.js';
import { backupNames, readDb, startApp } from './helpers.js';

test('old entries gain one visit, including a blank year, and the file is backed up', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'scratch-map-mig-'));
  const dbFile = path.join(dir, 'db.json');
  const original = JSON.stringify({
    version: '1.2',
    scratched: {
      world: [
        { code: 'FR', year: '2019', url: 'https://example.com/fr' },
        { code: 'DE', year: '', url: '' }
      ]
    }
  });
  await writeFile(dbFile, original);

  const db = { data: JSON.parse(original) };
  const first = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(first.added, 2);
  assert.ok(first.backup);
  assert.equal(await readFile(first.backup, 'utf8'), original);
  assert.equal(db.data.version, '1.2');
  assert.equal(db.data.visitsSchema, 2);
  assert.equal(db.data.scratched.world[0].year, '2019');
  assert.equal(db.data.scratched.world[0].url, 'https://example.com/fr');
  assert.equal(db.data.scratched.world[0].visits.length, 1);
  assert.equal(db.data.scratched.world[0].visits[0].year, '2019');
  assert.equal(db.data.scratched.world[0].visits[0].start, '');
  assert.equal(db.data.scratched.world[0].visits[0].type, 'stay');
  assert.equal(db.data.scratched.world[0].visits[0].comment, '');
  assert.equal(db.data.scratched.world[1].visits[0].year, '');
  assert.equal(db.data.scratched.world[1].visits[0].url, '');
  assert.equal(db.data.scratched.world[1].visits[0].type, 'stay');

  const id = db.data.scratched.world[0].visits[0].id;
  const second = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(second.migrated, false);
  assert.equal(second.backup, null);
  assert.equal(db.data.scratched.world[0].visits.length, 1);
  assert.equal(db.data.scratched.world[0].visits[0].id, id);
  assert.equal((await backupNames(dir)).length, 1);
});

test('an entry with an empty visits list but its own year or url gains one visit', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'scratch-map-mig-'));
  const dbFile = path.join(dir, 'db.json');
  const germany = {
    code: 'DE',
    year: '2018',
    url: '',
    visits: [{ id: 'de-d', year: '2018', start: '', end: '', url: '', type: 'stay', comment: '' }]
  };
  const original = JSON.stringify({
    version: '1.2',
    visitsSchema: 2,
    scratched: {
      world: [
        { code: ' fr ', year: '2015', url: '', visits: [] },
        { code: ' it ', year: '', url: 'https://example.com/it', visits: [] },
        { code: ' es ', year: '', url: '', visits: [] },
        germany
      ]
    }
  });
  await writeFile(dbFile, original);

  const db = { data: JSON.parse(original) };
  const first = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(first.migrated, true);
  assert.equal(first.added, 2);
  assert.ok(first.backup);
  assert.equal(await readFile(first.backup, 'utf8'), original);

  const [france, italy, spain, stored] = db.data.scratched.world;
  for (const [entry, year, url] of [
    [france, '2015', ''],
    [italy, '', 'https://example.com/it']
  ]) {
    assert.equal(entry.visits.length, 1);
    const [visit] = entry.visits;
    assert.equal(visit.year, year);
    assert.equal(visit.url, url);
    assert.equal(visit.start, '');
    assert.equal(visit.end, '');
    assert.equal(visit.type, 'stay');
    assert.equal(visit.comment, '');
    assert.match(visit.id, /^[A-Za-z0-9-]{1,80}$/);
    assert.equal(entry.year, year, 'the entry-level year is not rewritten');
    assert.equal(entry.url, url, 'the entry-level url is not rewritten');
  }
  assert.deepEqual(spain.visits, [], 'an empty entry without year or url stays as it is');
  assert.deepEqual(stored, germany);

  const second = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(second.migrated, false);
  assert.equal(second.backup, null);
  assert.equal((await backupNames(dir)).length, 1);
});

test('an entry that already has visits is not wrapped again', () => {
  const db = {
    data: {
      version: '1.2',
      scratched: {
        world: [
          {
            code: 'FR',
            year: '2019',
            url: '',
            visits: [{ id: 'keep-me', year: '2019', start: '2019-06-01', end: '', url: '' }]
          },
          { code: 'DE', year: '2018', url: '' }
        ]
      }
    }
  };

  const result = migrateVisitsIfNeeded(db, null);
  assert.equal(result.added, 1);
  assert.equal(result.backup, null);
  assert.equal(db.data.scratched.world[0].visits.length, 1);
  assert.equal(db.data.scratched.world[0].visits[0].id, 'keep-me');
  assert.equal(db.data.scratched.world[1].visits[0].year, '2018');
});

test('upstream 1.3 visits convert to dated visits and version returns to 1.2', () => {
  const db = {
    data: {
      version: '1.3',
      scratched: {
        world: [
          {
            code: 'FR',
            visits: [
              { date: '06-01-2019 - 06-21-2019', url: 'https://example.com/a' },
              { date: 'not-a-date', url: '' }
            ]
          }
        ]
      }
    }
  };
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const result = migrateVisitsIfNeeded(db, null);
    assert.equal(result.converted, 1);
    assert.equal(db.data.version, '1.2');
    assert.equal(db.data.visitsSchema, 2);
    const visit = db.data.scratched.world[0].visits[0];
    assert.equal(visit.start, '2019-06-01');
    assert.equal(visit.end, '2019-06-21');
    assert.equal(visit.type, 'stay');
    assert.equal(visit.comment, '');
    assert.equal(visit.date, undefined);
    assert.equal(db.data.scratched.world[0].visits[1].type, undefined);
    assert.equal(db.data.scratched.world[0].year, '2019');
    assert.equal(db.data.scratched.world[0].visits[1].date, 'not-a-date');
    assert.match(warnings[0], /could not be converted/);
    const again = migrateVisitsIfNeeded(db, null);
    assert.equal(again.migrated, false);
  } finally {
    console.warn = originalWarn;
  }
});

test('startup migrates a 1.2 file once and a 1.0 countries list', async () => {
  const original = {
    version: '1.2',
    scratched: {
      world: [{ code: 'FR', year: '2019', url: '' }]
    }
  };
  const app = await startApp({ db: original });
  try {
    const migrated = await readDb(app.dir);
    const france = migrated.scratched.world.find((entry) => entry.code === 'FR');
    assert.equal(migrated.version, '1.2');
    assert.equal(migrated.visitsSchema, 2);
    assert.equal(france.year, '2019');
    assert.equal(france.visits.length, 1);
    assert.equal(france.visits[0].year, '2019');
    const backups = await backupNames(app.dir);
    assert.equal(backups.length, 1);
    const backupRaw = await readFile(path.join(app.dir, backups[0]), 'utf8');
    assert.deepEqual(JSON.parse(backupRaw), original);
    assert.match(app.log(), /backed up/);

    const visitId = france.visits[0].id;
    await app.stopProcess();

    const again = await startApp({ dir: app.dir });
    try {
      const second = await readDb(again.dir);
      const againFrance = second.scratched.world.find((entry) => entry.code === 'FR');
      assert.equal(againFrance.visits.length, 1);
      assert.equal(againFrance.visits[0].id, visitId);
      assert.equal((await backupNames(again.dir)).length, 1);
    } finally {
      await again.cleanup();
    }
  } finally {
    await app.cleanup();
  }
});

test('startup renames 1.0 countries and then adds visits', async () => {
  const app = await startApp({
    db: {
      scratched: {
        countries: [{ code: 'IT', year: '2008', url: '' }]
      }
    }
  });
  try {
    const migrated = await readDb(app.dir);
    assert.equal(migrated.version, '1.2');
    assert.equal(migrated.scratched.countries, undefined);
    const italy = migrated.scratched.world.find((entry) => entry.code === 'IT');
    assert.ok(italy);
    assert.equal(italy.visits[0].year, '2008');
    assert.equal(italy.visits[0].start, '');
  } finally {
    await app.cleanup();
  }
});

test('schema 1 visits gain stay and an empty comment once, and the file is backed up', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'scratch-map-mig-'));
  const dbFile = path.join(dir, 'db.json');
  const original = {
    version: '1.2',
    visitsSchema: 1,
    scratched: {
      world: [
        {
          code: 'FR',
          year: '2019',
          url: '',
          visits: [
            { id: 'dated', year: '2019', start: '2019-06-01', end: '2019-06-03', url: '' },
            { id: 'noted', year: '2019', start: '', end: '', url: '', type: 'transit', comment: '  night\ntrain  ' },
            { id: 'long', year: '2019', start: '', end: '', url: '', comment: 'x'.repeat(205) },
            { id: 'odd', year: '2019', start: '', end: '', url: '', type: 'holiday' }
          ]
        }
      ]
    }
  };
  await writeFile(dbFile, JSON.stringify(original));
  const db = { data: JSON.parse(JSON.stringify(original)) };

  const first = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(first.migrated, true);
  assert.equal(first.typed, 4);
  assert.ok(first.backup);
  assert.equal(await readFile(first.backup, 'utf8'), JSON.stringify(original));
  assert.equal(db.data.version, '1.2');
  assert.equal(db.data.visitsSchema, 2);

  const visits = db.data.scratched.world[0].visits;
  assert.equal(visits[0].id, 'dated');
  assert.equal(visits[0].type, 'stay');
  assert.equal(visits[0].comment, '');
  assert.equal(visits[0].start, '2019-06-01');
  assert.equal(visits[1].type, 'transit');
  assert.equal(visits[1].comment, 'night train');
  assert.equal(visits[2].comment, 'x'.repeat(200));
  assert.equal(visits[3].type, 'stay');

  const second = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(second.migrated, false);
  assert.equal(second.backup, null);
  assert.equal(visits[1].comment, 'night train');
  assert.equal((await backupNames(dir)).length, 1);

  visits.push({ id: 'fresh', year: '2020', start: '', end: '', url: '' });
  const third = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(third.migrated, true);
  assert.equal(third.typed, 1);
  assert.equal(visits[4].type, 'stay');
  assert.equal(visits[4].comment, '');
  const fourth = migrateVisitsIfNeeded(db, dbFile);
  assert.equal(fourth.migrated, false);
});

test('migration backups rotate with BACKUP_KEEP like other backups', async () => {
  const previous = process.env.BACKUP_KEEP;
  process.env.BACKUP_KEEP = '2';
  const dir = await mkdtemp(path.join(tmpdir(), 'scratch-map-mig-'));
  const dbFile = path.join(dir, 'db.json');
  await writeFile(
    dbFile,
    JSON.stringify({
      version: '1.2',
      scratched: { world: [{ code: 'FR', year: '2019', url: '' }] }
    })
  );
  try {
    const db = { data: JSON.parse(await readFile(dbFile, 'utf8')) };
    migrateVisitsIfNeeded(db, dbFile);
    writeBackup(dbFile);
    await new Promise((resolve) => setTimeout(resolve, 5));
    writeBackup(dbFile);
    assert.equal(listBackups(dbFile).length, 2);
  } finally {
    if (previous == null) delete process.env.BACKUP_KEEP;
    else process.env.BACKUP_KEEP = previous;
  }
});
