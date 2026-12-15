import assert from 'node:assert/strict';
import { test } from 'node:test';

import { inclusiveDays, mergedInclusiveDays } from '../utils/visit-dates.js';
import { buildTimeline, rankCountries, timelineStats } from '../utils/timeline.js';

const entries = [{
  code: 'FR',
  visits: [
    { date: '06-01-2019 - 06-10-2019', url: '' },
    { date: '06-08-2019 - 06-12-2019', url: '' }
  ]
}, {
  code: 'ES',
  visits: [{ date: '12-20-2019 - 01-09-2020', url: '' }]
}];

test('overlapping days are counted once and a long span is not walked day by day', () => {
  assert.equal(mergedInclusiveDays([
    { start: '2019-06-01', end: '2019-06-10' },
    { start: '2019-06-08', end: '2019-06-12' }
  ]), 12);
  const started = Date.now();
  assert.equal(
    mergedInclusiveDays([{ start: '1000-01-01', end: '3000-01-01' }]),
    inclusiveDays('1000-01-01', '3000-01-01')
  );
  assert.ok(Date.now() - started < 50);
});

test('timeline groups by start year and ranks unique days', () => {
  const groups = buildTimeline(entries, { FR: 'France', ES: 'Spain' }, 'newest');
  assert.deepEqual(groups.map((group) => group.year), ['2019']);
  const stats = timelineStats(groups.flatMap((group) => group.visits));
  assert.equal(stats.visits, 3);
  assert.equal(stats.countries, 2);
  assert.equal(stats.days, 12 + 21);
  const ranking = rankCountries(groups.flatMap((group) => group.visits));
  assert.equal(ranking[0].name, 'Spain');
  assert.equal(ranking[0].days, 21);
  assert.equal(ranking[1].days, 12);
});
