import assert from 'node:assert/strict';
import { test } from 'node:test';

import { backupNames, readDb, startApp } from './helpers.js';

async function postVisit(base, type, code, body) {
  const response = await fetch(`${base}/api/visits/${type}/${code}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

test('adds, lists, edits, and deletes several visits in one year', async () => {
  const app = await startApp();
  try {
    const first = await postVisit(app.base, 'world', 'fr', {
      year: '2019',
      start: '2019-06-01',
      end: '2019-06-21',
      url: 'https://photos.example/june'
    });
    assert.equal(first.status, 200);
    assert.equal(first.body.entry.year, '2019');
    assert.match(first.body.entry.url, /photos\.example/);
    assert.equal(first.body.entry.visits[0].start, '2019-06-01');
    assert.equal(first.body.entry.visits[0].end, '2019-06-21');

    const second = await postVisit(app.base, 'world', 'FR', {
      year: '',
      start: '2019-01-05',
      end: '2019-01-08',
      url: 'https://photos.example/jan'
    });
    assert.equal(second.status, 200);
    assert.equal(second.body.entry.visits.length, 2);
    assert.equal(second.body.entry.year, '2019');
    assert.match(second.body.entry.url, /jan/);

    const third = await postVisit(app.base, 'world', 'FR', {
      year: '2019',
      start: '',
      end: '',
      url: ''
    });
    assert.equal(third.status, 200);
    assert.equal(third.body.entry.visits.length, 3);
    const undated = third.body.entry.visits.find((visit) => !visit.start);
    assert.equal(undated.year, '2019');

    const crossYear = await postVisit(app.base, 'world', 'DE', {
      start: '2019-12-20',
      end: '2020-01-09',
      url: ''
    });
    assert.equal(crossYear.body.entry.visits[0].year, '2019');

    const state = await postVisit(app.base, 'united-states-of-america', 'CA', {
      year: '2022',
      url: ''
    });
    assert.equal(state.status, 200);
    assert.equal(state.body.entry.code, 'CA');

    const listed = await fetch(`${app.base}/api/visits/world/FR`);
    const listedBody = await listed.json();
    assert.equal(listed.status, 200);
    assert.equal(listedBody.visits.length, 3);
    assert.deepEqual(
      listedBody.visits.map((visit) => visit.start),
      ['2019-01-05', '2019-06-01', '']
    );

    const june = listedBody.visits.find((visit) => visit.start === '2019-06-01');
    const edited = await fetch(`${app.base}/api/visits/world/FR/${june.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        start: '2019-07-01',
        end: '2019-07-04',
        url: 'https://photos.example/july'
      })
    });
    const editedBody = await edited.json();
    assert.equal(edited.status, 200);
    const july = editedBody.entry.visits.find((visit) => visit.id === june.id);
    assert.equal(july.start, '2019-07-01');
    assert.equal(july.year, '2019');
    assert.match(july.url, /july/);

    const removed = await fetch(`${app.base}/api/visits/world/FR/${undated.id}`, { method: 'DELETE' });
    const removedBody = await removed.json();
    assert.equal(removed.status, 200);
    assert.equal(removedBody.removed, false);
    assert.equal(removedBody.entry.visits.length, 2);

    const map = await fetch(`${app.base}/map/world`);
    const html = await map.text();
    assert.match(html, /"code":"FR"/);
    assert.match(html, /"code":"DE"/);

    const stored = await readDb(app.dir);
    assert.equal(stored.version, '1.2');
    assert.equal(stored.visitsSchema, 2);
    assert.equal(stored.scratched.world.length, 2);
    assert.equal(stored.scratched['united-states-of-america'][0].code, 'CA');
  } finally {
    await app.cleanup();
  }
});

test('rejects invalid visit input and unknown ids without writing them', async () => {
  const app = await startApp();
  try {
    const seeded = await postVisit(app.base, 'world', 'FR', {
      start: '2019-06-01',
      end: '2019-06-03',
      url: 'https://photos.example/ok'
    });
    const id = seeded.body.entry.visits[0].id;

    const cases = [
      [{ start: '2019-06-10', end: '2019-06-01' }, 'End date must be on or after the start date'],
      [{ end: '2019-06-02' }, 'End date requires a start date'],
      [{ start: '2019-02-31' }, 'Invalid start date'],
      [{ year: '2018', start: '2019-06-01' }, 'Year must match the start date'],
      [{ year: '2019', url: 'not a url' }, 'Invalid url'],
      [{ year: 2019 }, 'Invalid data type'],
      [{ year: '123456' }, 'Invalid year length']
    ];

    for (const [body, message] of cases) {
      const response = await postVisit(app.base, 'world', 'DE', body);
      assert.equal(response.status, 422, message);
      assert.equal(response.body.message, message);
    }

    const badType = await postVisit(app.base, 'nope', 'FR', { year: '2019' });
    assert.equal(badType.status, 422);
    assert.equal(badType.body.message, 'Invalid object type');

    const badCode = await postVisit(app.base, 'world', 'ZZ', { year: '2019' });
    assert.equal(badCode.status, 422);
    assert.equal(badCode.body.message, 'Invalid object code');

    const missing = await fetch(`${app.base}/api/visits/world/FR/missing-id`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year: '2020' })
    });
    assert.equal(missing.status, 422);
    assert.equal((await missing.json()).message, 'Visit not found');

    const badId = await fetch(`${app.base}/api/visits/world/FR/!!!`, { method: 'DELETE' });
    assert.equal(badId.status, 422);

    const unchanged = await fetch(`${app.base}/api/visits/world/FR`);
    const still = await unchanged.json();
    assert.equal(still.visits.length, 1);
    assert.equal(still.visits[0].id, id);
    assert.equal(still.visits[0].start, '2019-06-01');

    const empty = await fetch(`${app.base}/api/visits/world/JP`);
    assert.equal(empty.status, 200);
    assert.equal((await empty.json()).entry, null);
  } finally {
    await app.cleanup();
  }
});

test('deleting the last visit unscratches the country', async () => {
  const app = await startApp();
  try {
    const created = await postVisit(app.base, 'world', 'FR', { year: '2019', url: '' });
    const id = created.body.entry.visits[0].id;
    const removed = await fetch(`${app.base}/api/visits/world/FR/${id}`, { method: 'DELETE' });
    const body = await removed.json();
    assert.equal(body.removed, true);
    assert.equal(body.entry, null);
    assert.equal(
      body.scratched.find((entry) => entry.code === 'FR'),
      undefined
    );

    const map = await fetch(`${app.base}/map/world`);
    const html = await map.text();
    assert.doesNotMatch(html, /"code":"FR"/);
  } finally {
    await app.cleanup();
  }
});

test('home and share list every visit, not only the earliest', async () => {
  const app = await startApp();
  try {
    await postVisit(app.base, 'world', 'FR', { start: '2019-06-01', end: '2019-06-10', url: 'https://example.com/a' });
    await postVisit(app.base, 'world', 'FR', { year: '2020', url: '' });

    const home = await (await fetch(`${app.base}/`)).text();
    assert.match(home, /Visited \(2\)/);
    assert.match(home, /2019-06-01/);
    assert.match(home, /2020 \(no exact dates\)/);
    assert.match(home, /example\.com/);

    const share = await (await fetch(`${app.base}/view/world`)).text();
    assert.match(share, /Visits \(2\)/);
    assert.match(share, /2019-06-01/);
    assert.match(share, /2020 \(no exact dates\)/);
  } finally {
    await app.cleanup();
  }
});

test('accepts stay and transit comments and rejects the rest', async () => {
  const app = await startApp();
  try {
    const created = await postVisit(app.base, 'world', 'LU', {
      start: '2019-07-01',
      end: '2019-07-01',
      type: 'transit',
      comment: '  Drove through  '
    });
    assert.equal(created.status, 200);
    assert.equal(created.body.entry.visits[0].type, 'transit');
    assert.equal(created.body.entry.visits[0].comment, 'Drove through');

    const listed = await (await fetch(`${app.base}/api/visits/world/LU`)).json();
    assert.equal(listed.visits[0].type, 'transit');
    assert.equal(listed.visits[0].comment, 'Drove through');

    const id = listed.visits[0].id;
    const edited = await fetch(`${app.base}/api/visits/world/LU/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2019-07-02', type: 'stay', comment: 'Stopped after all' })
    });
    const editedBody = await edited.json();
    assert.equal(edited.status, 200);
    assert.equal(editedBody.entry.visits[0].type, 'stay');
    assert.equal(editedBody.entry.visits[0].comment, 'Stopped after all');
    assert.equal(editedBody.entry.visits[0].start, '2019-07-02');

    const unknown = await postVisit(app.base, 'world', 'FR', { year: '2019', type: 'holiday' });
    assert.equal(unknown.status, 422);
    assert.equal(unknown.body.message, 'Invalid visit type');

    const tooLong = await postVisit(app.base, 'world', 'FR', { year: '2019', comment: 'x'.repeat(201) });
    assert.equal(tooLong.status, 422);
    assert.equal(tooLong.body.message, 'Comment is too long');

    const stored = await readDb(app.dir);
    assert.equal(stored.scratched.world.length, 1);
    assert.equal(stored.scratched.world[0].code, 'LU');
  } finally {
    await app.cleanup();
  }
});

test('comments are stored as text and escaped on every page', async () => {
  const app = await startApp();
  try {
    const comment = '</script><img src=x onerror=alert(1)>';
    const created = await postVisit(app.base, 'world', 'FR', {
      start: '2019-06-01',
      end: '2019-06-02',
      type: 'stay',
      comment
    });
    assert.equal(created.status, 200);
    assert.equal(created.body.entry.visits[0].comment, comment);

    const home = await (await fetch(`${app.base}/`)).text();
    assert.match(home, /&lt;\/script&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(home, /<img src=x onerror/);

    const share = await (await fetch(`${app.base}/view/world`)).text();
    assert.match(share, /&lt;\/script&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.match(share, /\\u003c\/script\\u003e\\u003cimg/);
    assert.doesNotMatch(share, /<img src=x onerror/);

    const map = await (await fetch(`${app.base}/map/world`)).text();
    assert.match(map, /\\u003c\/script\\u003e\\u003cimg/);
    assert.doesNotMatch(map, /<img src=x onerror/);

    const timeline = await (await fetch(`${app.base}/timeline`)).text();
    assert.match(timeline, /&lt;\/script&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(timeline, /<img src=x onerror/);

    const history = await (await fetch(`${app.base}/history?from=2019-01-01&to=2019-12-31`)).text();
    assert.match(history, /&lt;\/script&gt;&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(history, /<img src=x onerror/);
  } finally {
    await app.cleanup();
  }
});

test('a visit stored under a padded code can be added, edited and deleted', async () => {
  // Older or hand-edited data may store ` fr `; the API looks entries up through normalizeCode
  // and never rewrites the stored code.
  const db = {
    version: '1.2',
    visitsSchema: 2,
    scratched: {
      world: [
        {
          code: ' fr ',
          year: '2019',
          url: '',
          visits: [
            { id: 'fr-one', year: '2019', start: '2019-06-01', end: '2019-06-05', url: '' },
            { id: 'fr-two', year: '2020', start: '2020-06-01', end: '2020-06-05', url: '' }
          ]
        }
      ]
    }
  };
  const app = await startApp({ db });
  try {
    const listed = await fetch(`${app.base}/api/visits/world/FR`);
    assert.equal((await listed.json()).visits.length, 2);

    const added = await postVisit(app.base, 'world', 'FR', { year: '2021', url: '' });
    assert.equal(added.status, 200);
    assert.equal(added.body.entry.code, ' fr ');
    assert.equal(added.body.entry.visits.length, 3);
    let stored = await readDb(app.dir);
    assert.equal(stored.scratched.world.length, 1, 'adding must not create a second entry for France');
    assert.equal(stored.scratched.world[0].code, ' fr ');

    const edited = await fetch(`${app.base}/api/visits/world/FR/fr-one`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2019-07-01', end: '2019-07-04', url: '' })
    });
    assert.equal(edited.status, 200);
    stored = await readDb(app.dir);
    assert.equal(stored.scratched.world[0].code, ' fr ');
    assert.equal(stored.scratched.world[0].visits.find((visit) => visit.id === 'fr-one').start, '2019-07-01');

    const addedId = added.body.entry.visits.find((visit) => visit.year === '2021').id;
    for (const id of ['fr-two', addedId]) {
      const removed = await fetch(`${app.base}/api/visits/world/FR/${id}`, { method: 'DELETE' });
      assert.equal(removed.status, 200, id);
      assert.equal((await removed.json()).removed, false);
    }
    stored = await readDb(app.dir);
    assert.equal(stored.scratched.world[0].code, ' fr ');

    const last = await fetch(`${app.base}/api/visits/world/FR/fr-one`, { method: 'DELETE' });
    assert.equal(last.status, 200);
    assert.equal((await last.json()).removed, true);
    stored = await readDb(app.dir);
    assert.equal(stored.scratched.world.length, 0);
  } finally {
    await app.cleanup();
  }
});

// A database may hold one country twice, for example ` fr ` from hand-edited data and the `FR` entry
// that adding a visit created before entries were looked up through normalizeCode. The visits API
// lists, edits and deletes the visits of both entries and never merges or rewrites them.
function twoEntryDb() {
  return {
    version: '1.2',
    visitsSchema: 2,
    scratched: {
      world: [
        {
          code: ' fr ',
          year: '2019',
          url: '',
          visits: [{ id: 'fr-a', year: '2019', start: '2019-06-01', end: '2019-06-05', url: '' }]
        },
        {
          code: 'FR',
          year: '2020',
          url: '',
          visits: [{ id: 'fr-b', year: '2020', start: '2020-06-01', end: '2020-06-05', url: '' }]
        }
      ]
    }
  };
}

const visitIds = (entry) => entry.visits.map((visit) => visit.id);

test('visits stored in two entries for one country are all listed, edited and deleted', async () => {
  const app = await startApp({ db: twoEntryDb() });
  try {
    const before = await readDb(app.dir);
    const listed = await (await fetch(`${app.base}/api/visits/world/FR`)).json();
    assert.deepEqual(
      listed.visits.map((visit) => visit.id),
      ['fr-a', 'fr-b']
    );
    assert.deepEqual(await readDb(app.dir), before, 'listing must not change db.json');

    const edited = await fetch(`${app.base}/api/visits/world/FR/fr-b`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2021-03-01', end: '2021-03-04', url: 'https://example.com/b' })
    });
    assert.equal(edited.status, 200);
    assert.deepEqual(visitIds((await edited.json()).entry), ['fr-a', 'fr-b']);
    let stored = await readDb(app.dir);
    assert.deepEqual(
      stored.scratched.world.map((entry) => entry.code),
      [' fr ', 'FR']
    );
    assert.deepEqual(visitIds(stored.scratched.world[0]), ['fr-a'], 'the merged view is never written back');
    assert.deepEqual(visitIds(stored.scratched.world[1]), ['fr-b']);
    assert.equal(stored.scratched.world[1].visits[0].start, '2021-03-01');
    assert.equal(stored.scratched.world[1].year, '2021', 'the stored mirror year follows the edit');
    // URLs are stored escaped (sanitizeInput), so compare the mirror with the stored visit.
    assert.notEqual(stored.scratched.world[1].url, '');
    assert.equal(stored.scratched.world[1].url, stored.scratched.world[1].visits[0].url);
    assert.equal(stored.scratched.world[0].visits[0].start, '2019-06-01');

    const backups = (await backupNames(app.dir)).length;
    const removedB = await fetch(`${app.base}/api/visits/world/FR/fr-b`, { method: 'DELETE' });
    assert.equal(removedB.status, 200);
    const removedBody = await removedB.json();
    assert.equal(removedBody.removed, false);
    assert.deepEqual(visitIds(removedBody.entry), ['fr-a']);
    assert.equal((await backupNames(app.dir)).length, backups + 1, 'a delete writes a backup first');
    stored = await readDb(app.dir);
    assert.deepEqual(
      stored.scratched.world.map((entry) => entry.code),
      [' fr ']
    );
    assert.deepEqual(visitIds(stored.scratched.world[0]), ['fr-a']);

    const removedA = await fetch(`${app.base}/api/visits/world/FR/fr-a`, { method: 'DELETE' });
    assert.equal(removedA.status, 200);
    assert.equal((await removedA.json()).removed, true);
    stored = await readDb(app.dir);
    assert.equal(stored.scratched.world.length, 0);
  } finally {
    await app.cleanup();
  }
});

test('deleting the last visit removes empty entries of the same country', async () => {
  const app = await startApp({
    db: {
      version: '1.2',
      visitsSchema: 2,
      scratched: {
        world: [
          {
            code: 'FR',
            year: '2020',
            url: '',
            visits: [
              { id: 'fr-a', year: '2019', start: '2019-06-01', end: '2019-06-05', url: '' },
              { id: 'fr-b', year: '2020', start: '2020-06-01', end: '2020-06-05', url: '' }
            ]
          },
          { code: ' fr ', year: '', url: '', visits: [] },
          {
            code: 'DE',
            year: '2018',
            url: '',
            visits: [{ id: 'de-d', year: '2018', start: '2018-05-01', end: '2018-05-03', url: '' }]
          }
        ]
      }
    }
  });
  try {
    const germany = (await readDb(app.dir)).scratched.world[2];
    const codes = (db) => db.scratched.world.map((entry) => entry.code);

    // While France still has a visit, the empty sibling entry stays untouched.
    let backups = (await backupNames(app.dir)).length;
    const first = await fetch(`${app.base}/api/visits/world/FR/fr-a`, { method: 'DELETE' });
    assert.equal(first.status, 200);
    const firstBody = await first.json();
    assert.equal(firstBody.removed, false);
    assert.deepEqual(visitIds(firstBody.entry), ['fr-b']);
    assert.equal((await backupNames(app.dir)).length, backups + 1, 'a delete writes a backup first');
    assert.deepEqual(codes(await readDb(app.dir)), ['FR', ' fr ', 'DE']);

    // The last visit unscratches France: no entry of it may stay behind.
    backups = (await backupNames(app.dir)).length;
    const last = await fetch(`${app.base}/api/visits/world/FR/fr-b`, { method: 'DELETE' });
    assert.equal(last.status, 200);
    const lastBody = await last.json();
    assert.equal(lastBody.removed, true);
    assert.equal(lastBody.message, 'FR unscratched');
    assert.equal((await backupNames(app.dir)).length, backups + 1, 'a delete writes a backup first');
    const stored = await readDb(app.dir);
    assert.deepEqual(codes(stored), ['DE']);
    assert.deepEqual(stored.scratched.world[0], germany, 'other countries stay unchanged');

    const page = await (await fetch(`${app.base}/countries?show=visited`)).text();
    assert.match(page, /Germany/);
    assert.doesNotMatch(page, /France/);
  } finally {
    await app.cleanup();
  }
});

test('a hand-edited entry with its own year becomes a visit the popup can manage', async () => {
  const app = await startApp({
    db: {
      version: '1.2',
      visitsSchema: 2,
      scratched: {
        world: [
          {
            // year is the mirror of fr-b.
            code: 'FR',
            year: '2020',
            url: '',
            visits: [{ id: 'fr-b', year: '2020', start: '2020-06-01', end: '2020-06-05', url: '' }]
          },
          // Hand-edited: its own year, but no visit the API could list or delete.
          { code: ' fr ', year: '2015', url: '', visits: [] },
          { code: ' it ', year: '', url: 'https://example.com/it', visits: [] },
          {
            code: 'DE',
            year: '2018',
            url: '',
            visits: [{ id: 'de-d', year: '2018', start: '2018-05-01', end: '2018-05-03', url: '' }]
          }
        ]
      }
    }
  });
  try {
    const codes = (db) => db.scratched.world.map((entry) => entry.code);
    const listFrance = async () => (await (await fetch(`${app.base}/api/visits/world/FR`)).json()).visits;
    const deleteFrance = async (id) => {
      const before = (await backupNames(app.dir)).length;
      const response = await fetch(`${app.base}/api/visits/world/FR/${id}`, { method: 'DELETE' });
      assert.equal(response.status, 200);
      assert.equal((await backupNames(app.dir)).length, before + 1, 'a delete writes a backup first');
      return response.json();
    };

    // The dated visit goes; the 2015 visit is still there and has an id the popup can use.
    const first = await deleteFrance('fr-b');
    assert.equal(first.removed, false);
    assert.equal(first.message, 'FR visit deleted');
    assert.deepEqual(
      first.entry.visits.map((visit) => visit.year),
      ['2015']
    );
    let visits = await listFrance();
    assert.equal(visits.length, 1);
    assert.equal(visits[0].year, '2015');
    assert.equal(typeof visits[0].id, 'string');
    assert.ok(visits[0].id.length > 0);

    // A new visit keeps the 2015 one.
    const added = await postVisit(app.base, 'world', 'FR', { year: '2023', url: '' });
    assert.equal(added.status, 200);
    visits = await listFrance();
    assert.deepEqual(visits.map((visit) => visit.year).sort(), ['2015', '2023']);
    const home = await (await fetch(`${app.base}/`)).text();
    assert.match(home, /<td>France<\/td><td>2015<\/td>/);
    assert.match(home, /<td>France<\/td><td>2023<\/td>/);

    // Deleting both through the popup unscratches France.
    const [one, two] = visits;
    assert.equal((await deleteFrance(one.id)).removed, false);
    const last = await deleteFrance(two.id);
    assert.equal(last.removed, true);
    assert.equal(last.message, 'FR unscratched');
    assert.deepEqual(codes(await readDb(app.dir)), [' it ', 'DE']);
    const page = await (await fetch(`${app.base}/countries?show=visited`)).text();
    assert.match(page, /Germany/);
    assert.doesNotMatch(page, /France/);

    // A hand-edited entry with only a photo link is listed with that link.
    const italy = (await (await fetch(`${app.base}/api/visits/world/IT`)).json()).visits;
    assert.equal(italy.length, 1);
    assert.equal(italy[0].url, 'https://example.com/it');
  } finally {
    await app.cleanup();
  }
});

test('adding a visit to a country stored twice uses the first entry', async () => {
  const app = await startApp({ db: twoEntryDb() });
  try {
    const added = await postVisit(app.base, 'world', 'FR', { year: '2022', url: '' });
    assert.equal(added.status, 200);
    assert.equal(added.body.entry.visits.length, 3);
    assert.deepEqual(visitIds(added.body.entry).slice(0, 2), ['fr-a', 'fr-b']);
    const stored = await readDb(app.dir);
    assert.deepEqual(
      stored.scratched.world.map((entry) => entry.code),
      [' fr ', 'FR'],
      'adding must not create a third entry'
    );
    assert.equal(stored.scratched.world[0].visits.length, 2);
    assert.deepEqual(visitIds(stored.scratched.world[1]), ['fr-b']);
  } finally {
    await app.cleanup();
  }
});
