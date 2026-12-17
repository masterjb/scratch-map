import assert from 'node:assert/strict';
import { test } from 'node:test';

import { yearRangeMessage } from '../utils/days.js';
import { readDb, startApp } from './helpers.js';

async function scratch(base, body) {
  const response = await fetch(`${base}/scratch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body)
  });
  const json = await response.json();
  return { status: response.status, body: json };
}

const france = {
  type: 'world',
  code: 'fr',
  scratch: true,
  year: '2019',
  url: 'https://example.com/album'
};

test('POST /scratch still validates and stores a single year and url', async () => {
  const app = await startApp();
  try {
    const created = await scratch(app.base, france);
    assert.equal(created.status, 200);
    assert.equal(created.body.status, 200);
    assert.equal(created.body.message, 'FR successfully scratched!');
    assert.equal(created.body.scratched.length, 1);
    assert.equal(created.body.scratched[0].code, 'FR');
    assert.equal(created.body.scratched[0].year, '2019');
    assert.equal(created.body.scratched[0].url, 'https:&#x2F;&#x2F;example.com&#x2F;album');
    assert.equal(created.body.scratched[0].visits.length, 1);
    assert.equal(created.body.scratched[0].visits[0].year, '2019');
    assert.equal(created.body.scratched[0].visits[0].start, '');
    assert.equal(created.body.scratched[0].visits[0].type, 'stay');
    assert.equal(created.body.scratched[0].visits[0].comment, '');
    const visitId = created.body.scratched[0].visits[0].id;

    const trimmed = await scratch(app.base, { ...france, year: '  2020 ', url: '  https://example.com/b  ' });
    assert.equal(trimmed.status, 200);
    assert.equal(trimmed.body.scratched[0].year, '2020');
    assert.equal(trimmed.body.scratched[0].url, 'https:&#x2F;&#x2F;example.com&#x2F;b');
    assert.equal(trimmed.body.scratched[0].visits.length, 1);
    assert.equal(trimmed.body.scratched[0].visits[0].id, visitId);
    assert.equal(trimmed.body.scratched[0].visits[0].year, '2020');

    const home = await fetch(`${app.base}/`);
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.match(homeHtml, /France/);
    assert.match(homeHtml, />2020</);

    const map = await fetch(`${app.base}/map/world`);
    assert.equal(map.status, 200);
    const mapHtml = await map.text();
    assert.match(mapHtml, /"code":"FR"/);
    assert.match(mapHtml, /visits-popup\.js/);

    const view = await fetch(`${app.base}/view/world`);
    assert.equal(view.status, 200);
    assert.match(await view.text(), /"code":"FR"/);

    const missing = await fetch(`${app.base}/map/not-a-map`);
    assert.equal(missing.status, 404);

    const removed = await scratch(app.base, { ...france, scratch: false, year: '', url: '' });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.message, 'FR successfully unscratched!');
    assert.equal(
      removed.body.scratched.find((entry) => entry.code === 'FR'),
      undefined
    );

    const stored = await readDb(app.dir);
    assert.equal(stored.version, '1.2');
    assert.equal(
      stored.scratched.world.find((entry) => entry.code === 'FR'),
      undefined
    );
  } finally {
    await app.cleanup();
  }
});

test('POST /scratch keeps the 1.2 validation errors', async () => {
  const app = await startApp();
  try {
    const cases = [
      [{ type: 'world', code: 'FR', scratch: true, year: '2019' }, 'Invalid attir length'],
      [{ ...france, extra: true }, 'Invalid attir length'],
      [{ ...france, year: 2019 }, 'Invalid data type'],
      [{ ...france, scratch: 'yes' }, 'Invalid data type'],
      [{ ...france, type: 'nope' }, 'Invalid object type'],
      [{ ...france, code: 'FRANCE' }, 'Invalid code length'],
      [{ ...france, year: '123456' }, 'Invalid year length'],
      [{ ...france, year: '12345' }, 'Invalid year length'],
      [{ ...france, year: '99' }, yearRangeMessage()],
      [{ ...france, year: '20a' }, 'Invalid year'],
      [{ ...france, url: `https://example.com/${'a'.repeat(1100)}` }, 'Invalid url length'],
      [{ ...france, url: 'example.com/album' }, 'Invalid url'],
      [{ ...france, code: 'ZZ' }, 'Invalid object code']
    ];

    for (const [body, message] of cases) {
      const response = await scratch(app.base, body);
      assert.equal(response.status, 422, message);
      assert.equal(response.body.status, 422);
      assert.equal(response.body.message, message);
    }

    const unscratched = await scratch(app.base, { ...france, scratch: false });
    assert.equal(unscratched.status, 422);
    assert.match(unscratched.body.message, /Unable to unscratch FR/);
  } finally {
    await app.cleanup();
  }
});

test('POST /scratch does not delete extra visits', async () => {
  const app = await startApp();
  try {
    await fetch(`${app.base}/api/visits/world/FR`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2019-01-02', end: '2019-01-04', url: 'https://example.com/one' })
    });
    await fetch(`${app.base}/api/visits/world/FR`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2019-08-01', end: '2019-08-05', url: '' })
    });

    const updated = await scratch(app.base, { ...france, year: '2024', url: '' });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.scratched[0].year, '2019');
    assert.match(updated.body.scratched[0].url, /example\.com/);
    assert.equal(updated.body.scratched[0].visits.length, 2);
    assert.equal(updated.body.scratched[0].visits[0].start, '2019-01-02');
    assert.equal(updated.body.scratched[0].visits[1].start, '2019-08-01');
  } finally {
    await app.cleanup();
  }
});
