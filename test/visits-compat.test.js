import assert from 'node:assert/strict';
import { test } from 'node:test';

import { convertDevelopEntry, fromUpstreamDevelopVisit, toUpstreamDevelopVisit } from '../utils/visits-compat.js';

test('dated visits round-trip through the upstream develop date string', () => {
  const range = toUpstreamDevelopVisit({
    year: '2019',
    start: '2019-06-01',
    end: '2019-06-21',
    url: 'https://example.com/a'
  });
  assert.equal(range.date, '06-01-2019 - 06-21-2019');
  assert.equal(range.undatedAssumed, undefined);

  const back = fromUpstreamDevelopVisit(range);
  assert.equal(back.ok, true);
  assert.equal(back.value.year, '2019');
  assert.equal(back.value.start, '2019-06-01');
  assert.equal(back.value.end, '2019-06-21');

  const oneDay = toUpstreamDevelopVisit({ year: '2019', start: '2019-08-03', end: '', url: '' });
  assert.equal(oneDay.date, '08-03-2019');
  const oneDayBack = fromUpstreamDevelopVisit(oneDay);
  assert.equal(oneDayBack.value.start, '2019-08-03');
  assert.equal(oneDayBack.value.end, '');
});

test('a year-only visit becomes January 1 and does not come back as undated', () => {
  const developed = toUpstreamDevelopVisit({ year: '2019', start: '', end: '', url: '' });
  assert.equal(developed.date, '01-01-2019');
  assert.equal(developed.undatedAssumed, true);

  const back = fromUpstreamDevelopVisit(developed);
  assert.equal(back.value.start, '2019-01-01');
  assert.equal(back.value.end, '');
});

test('rejects a develop date that is not a real day', () => {
  const result = fromUpstreamDevelopVisit({ date: '02-31-2019', url: '' });
  assert.equal(result.ok, false);
});

test('convertDevelopEntry fills year and url from the earliest converted visit', () => {
  const entry = {
    code: 'FR',
    color: '#ccc',
    visits: [
      { date: '06-01-2019 - 06-21-2019', url: 'https://example.com/june' },
      { date: '01-05-2018', url: 'https://example.com/older' }
    ]
  };

  convertDevelopEntry(entry);
  assert.equal(entry.color, '#ccc');
  assert.equal(entry.visits[0].start, '2019-06-01');
  assert.equal(entry.visits[0].end, '2019-06-21');
  assert.equal(entry.visits[0].year, '2019');
  assert.equal(entry.year, '2018');
  assert.equal(entry.url, 'https://example.com/older');
});
