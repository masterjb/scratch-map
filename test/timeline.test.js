import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildTimeline, formatDuration, visitDurationDays } from '../utils/timeline.js';
import { startApp } from './helpers.js';

describe('duration', () => {
  test('counts inclusive days and formats weeks', () => {
    assert.equal(visitDurationDays({ start: '2019-06-01', end: '2019-06-21' }), 21);
    assert.equal(formatDuration(21), '21 days / 3 weeks');
    assert.equal(visitDurationDays({ start: '2019-06-01', end: '' }), 1);
    assert.equal(formatDuration(1), '1 day');
    assert.equal(formatDuration(2), '2 days');
    assert.equal(formatDuration(7), '7 days / 1 week');
    assert.equal(formatDuration(8), '8 days / 1 week 1 day');
    assert.equal(formatDuration(10), '10 days / 1 week 3 days');
    assert.equal(formatDuration(14), '14 days / 2 weeks');
    assert.equal(visitDurationDays({ start: '2019-12-20', end: '2020-01-09' }), 21);
    assert.equal(visitDurationDays({ year: '2019', start: '', end: '' }), null);
    assert.equal(formatDuration(null), '');
  });
});

describe('grouping', () => {
  const entries = [
    {
      code: 'FR',
      visits: [
        { id: 'june', year: '2019', start: '2019-06-01', end: '2019-06-21', url: 'https://example.com/june' },
        { id: 'jan', year: '2019', start: '2019-01-05', end: '2019-01-08', url: '' },
        { id: 'plain', year: '2019', start: '', end: '', url: '' }
      ]
    },
    {
      code: 'IT',
      visits: [
        { id: 'ny', year: '2019', start: '2019-12-20', end: '2020-01-09', url: '' }
      ]
    },
    {
      code: 'DE',
      year: '2018',
      url: ''
    },
    {
      code: 'ES',
      visits: [
        { id: 'blank', year: '', start: '', end: '', url: '' }
      ]
    }
  ];
  const names = { FR: 'France', IT: 'Italy', DE: 'Germany', ES: 'Spain' };

  test('groups by start year, oldest first, with undated visits last in the year', () => {
    const groups = buildTimeline(entries, names, 'oldest');
    assert.deepEqual(groups.map((group) => group.label), ['2018', '2019', 'Undated']);
    assert.equal(groups[0].visits[0].name, 'Germany');
    assert.equal(groups[0].visits[0].rangeLabel, 'undated');
    assert.deepEqual(groups[1].visits.map((visit) => visit.id), ['jan', 'june', 'ny', 'plain']);
    assert.equal(groups[1].visits[1].durationLabel, '21 days / 3 weeks');
    assert.equal(groups[1].visits[2].year, '2019');
    assert.equal(groups[1].visits[2].rangeLabel, '2019-12-20 – 2020-01-09');
    assert.equal(groups[1].visits[3].rangeLabel, 'undated');
    assert.equal(groups[1].visits[3].durationLabel, '');
    assert.equal(groups[2].label, 'Undated');
    assert.equal(groups[2].visits[0].name, 'Spain');
  });

  test('newest first reverses years and dated visits but keeps undated visits at the bottom', () => {
    const groups = buildTimeline(entries, names, 'newest');
    assert.deepEqual(groups.map((group) => group.year), ['2019', '2018', '']);
    assert.deepEqual(groups[0].visits.map((visit) => visit.id), ['ny', 'june', 'jan', 'plain']);
    assert.equal(groups[1].visits[0].name, 'Germany');
  });

  test('builds a few hundred visits quickly', () => {
    const many = [];
    for (let i = 0; i < 300; i++) {
      const year = 2000 + (i % 20);
      many.push({
        code: 'FR',
        visits: [{
          id: String(i),
          year: String(year),
          start: `${year}-03-01`,
          end: `${year}-03-10`,
          url: ''
        }]
      });
    }
    const started = Date.now();
    const groups = buildTimeline(many, { FR: 'France' }, 'newest');
    assert.ok(Date.now() - started < 250);
    assert.equal(groups.length, 20);
    assert.equal(groups[0].year, '2019');
    assert.equal(groups[0].visits.length, 15);
  });
});

test('timeline page lists world visits and skips other maps', async () => {
  const app = await startApp();
  try {
    const empty = await fetch(`${app.base}/timeline`);
    assert.equal(empty.status, 200);
    const emptyHtml = await empty.text();
    assert.match(emptyHtml, /No visits yet/);
    assert.match(emptyHtml, /data-order="newest"/);

    const posts = [
      ['world', 'FR', { start: '2019-06-01', end: '2019-06-21', url: 'https://example.com/june' }],
      ['world', 'FR', { start: '2019-01-05', end: '2019-01-08', url: '' }],
      ['world', 'FR', { year: '2019', url: '' }],
      ['world', 'IT', { start: '2019-12-20', end: '2020-01-09', url: '' }],
      ['world', 'DE', { year: '2018', url: '' }],
      ['united-states-of-america', 'CA', { year: '2022', url: '' }]
    ];
    for (const [type, code, body] of posts) {
      const response = await fetch(`${app.base}/api/visits/${type}/${code}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      assert.equal(response.status, 200);
    }

    const newestRes = await fetch(`${app.base}/timeline`);
    const newest = await newestRes.text();
    assert.match(newest, /21 days \/ 3 weeks/);
    assert.match(newest, /4 visits/);
    assert.match(newest, /Photos/);
    assert.doesNotMatch(newest, /California/);
    assert.ok(newest.indexOf('2019-12-20') < newest.indexOf('2019-06-01'));
    assert.ok(newest.indexOf('2019-06-01') < newest.indexOf('2019-01-05'));
    assert.ok(newest.indexOf('2019-01-05') < newest.indexOf('undated'));
    assert.ok(newest.indexOf('undated') < newest.indexOf('Germany'));

    const oldestRes = await fetch(`${app.base}/timeline?order=oldest`);
    const oldest = await oldestRes.text();
    assert.match(oldest, /data-order="oldest"/);
    assert.ok(oldest.indexOf('Germany') < oldest.indexOf('2019-01-05'));
    assert.ok(oldest.indexOf('2019-01-05') < oldest.indexOf('2019-06-01'));
    assert.ok(oldest.indexOf('2019-06-01') < oldest.indexOf('2019-12-20'));

    const fallback = await fetch(`${app.base}/timeline?order=sideways`);
    assert.match(await fallback.text(), /data-order="newest"/);

    const home = await fetch(`${app.base}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /href="\/timeline"/);
  } finally {
    await app.cleanup();
  }
});
