import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  compareVisits,
  createVisit,
  homeVisitRows,
  refreshMirror,
  syncLegacyVisit,
  validateVisitInput
} from '../utils/visits.js';

describe('validateVisitInput', () => {
  test('allows a year-only visit and a blank visit', () => {
    const yearOnly = validateVisitInput({ year: '2019', start: '', end: '', url: '' });
    assert.equal(yearOnly.ok, true);
    assert.deepEqual(yearOnly.value, {
      year: '2019',
      start: '',
      end: '',
      url: '',
      type: 'stay',
      comment: ''
    });

    const blank = validateVisitInput({});
    assert.equal(blank.ok, true);
    assert.equal(blank.value.year, '');
  });

  test('derives the year from the start date and treats a missing end as one day', () => {
    const result = validateVisitInput({ year: '', start: '2019-06-01', end: '', url: '' });
    assert.equal(result.ok, true);
    assert.equal(result.value.year, '2019');
    assert.equal(result.value.start, '2019-06-01');
    assert.equal(result.value.end, '');
  });

  test('keeps a cross-year range on the start year', () => {
    const result = validateVisitInput({
      start: '2019-12-20',
      end: '2020-01-09',
      url: ''
    });
    assert.equal(result.ok, true);
    assert.equal(result.value.year, '2019');
    assert.equal(result.value.end, '2020-01-09');
  });

  test('accepts equal start and end and a leap day', () => {
    assert.equal(validateVisitInput({ start: '2020-02-29', end: '2020-02-29' }).ok, true);
    assert.match(validateVisitInput({ year: '0' }).message, /Year must be between 1900 and /);
    assert.match(
      validateVisitInput({ start: '0100-01-01', end: '9999-12-31' }).message,
      /cannot be longer than 1098 days|Year must be between/
    );
    assert.match(
      validateVisitInput({ start: '2000-01-01', end: '2010-01-01' }).message,
      /cannot be longer than 1098 days/
    );
  });

  test('rejects an end date without a start, a reversed range, and impossible days', () => {
    assert.equal(validateVisitInput({ end: '2019-06-02' }).message, 'End date requires a start date');
    assert.equal(
      validateVisitInput({ start: '2019-06-10', end: '2019-06-01' }).message,
      'End date must be on or after the start date'
    );
    assert.equal(validateVisitInput({ start: '2019-02-31' }).message, 'Invalid start date');
    assert.equal(validateVisitInput({ start: '2019-02-29' }).message, 'Invalid start date');
    assert.equal(validateVisitInput({ start: '06-01-2019' }).message, 'Invalid start date');
  });

  test('rejects a year that disagrees with the start date', () => {
    const result = validateVisitInput({ year: '2018', start: '2019-06-01' });
    assert.equal(result.ok, false);
    assert.equal(result.message, 'Year must match the start date');
  });

  test('rejects bad years, bad urls, and non-strings', () => {
    assert.equal(validateVisitInput({ year: '20a' }).message, 'Invalid year');
    assert.equal(validateVisitInput({ year: '123456' }).message, 'Invalid year length');
    assert.equal(validateVisitInput({ year: '02019' }).message, 'Invalid year length');
    assert.equal(validateVisitInput({ url: 'example.com' }).message, 'Invalid url');
    assert.equal(validateVisitInput({ url: 'x'.repeat(1025) }).message, 'Invalid url length');
    assert.equal(validateVisitInput({ year: 2019 }).message, 'Invalid data type');
    assert.equal(validateVisitInput({ start: 20190601 }).message, 'Invalid data type');
  });

  test('trims surrounding whitespace', () => {
    const result = validateVisitInput({
      year: ' 2019 ',
      url: ' https://example.com/a '
    });
    assert.equal(result.ok, true);
    assert.equal(result.value.year, '2019');
    assert.equal(result.value.url, 'https://example.com/a');
    assert.equal(result.value.type, 'stay');
    assert.equal(result.value.comment, '');
  });

  test('defaults type to stay and keeps a transit comment', () => {
    const stay = validateVisitInput({ year: '2019' });
    assert.equal(stay.value.type, 'stay');
    assert.equal(stay.value.comment, '');

    const transit = validateVisitInput({
      type: ' transit ',
      comment: '  Drove through\nwithout stopping.  '
    });
    assert.equal(transit.ok, true);
    assert.equal(transit.value.type, 'transit');
    assert.equal(transit.value.comment, 'Drove through without stopping.');
  });

  test('rejects an unknown type, a non-string, and a comment over 200 characters', () => {
    assert.equal(validateVisitInput({ type: 'holiday' }).message, 'Invalid visit type');
    assert.equal(validateVisitInput({ type: 'Stay' }).message, 'Invalid visit type');
    assert.equal(validateVisitInput({ type: 1 }).message, 'Invalid data type');
    assert.equal(validateVisitInput({ comment: 12 }).message, 'Invalid data type');
    assert.equal(validateVisitInput({ comment: 'x'.repeat(201) }).message, 'Comment is too long');
    assert.equal(validateVisitInput({ comment: 'x'.repeat(200) }).ok, true);
  });
});

describe('mirror and legacy sync', () => {
  test('mirrors the earliest visit and puts undated visits after dated ones in that year', () => {
    const entry = {
      year: '',
      url: '',
      visits: [
        createVisit({ id: 'b', year: '2019', start: '2019-06-01', end: '2019-06-21', url: 'june' }),
        createVisit({ id: 'c', year: '2019', start: '', end: '', url: 'undated' }),
        createVisit({ id: 'a', year: '2019', start: '2019-01-05', end: '2019-01-08', url: 'jan' })
      ]
    };

    refreshMirror(entry);
    assert.equal(entry.year, '2019');
    assert.equal(entry.url, 'jan');

    entry.visits.push(createVisit({ id: 'd', year: '2018', start: '', end: '', url: 'older' }));
    refreshMirror(entry);
    assert.equal(entry.year, '2018');
    assert.equal(entry.url, 'older');
  });

  test('syncs a new scratch and a single undated visit without dropping the id', () => {
    const created = { code: 'FR', year: '2019', url: 'https://example.com/a' };
    syncLegacyVisit(created);
    assert.equal(created.visits.length, 1);
    assert.equal(created.visits[0].year, '2019');
    assert.equal(created.visits[0].start, '');
    const id = created.visits[0].id;
    assert.equal(created.visits[0].type, 'stay');
    assert.equal(created.visits[0].comment, '');

    created.visits[0].type = 'transit';
    created.visits[0].comment = 'Night train';
    created.year = '2020';
    created.url = '';
    syncLegacyVisit(created);
    assert.equal(created.visits.length, 1);
    assert.equal(created.visits[0].id, id);
    assert.equal(created.visits[0].year, '2020');
    assert.equal(created.visits[0].url, '');
    assert.equal(created.visits[0].type, 'transit');
    assert.equal(created.visits[0].comment, 'Night train');
  });

  test('does not rewrite dated or multiple visits', () => {
    const entry = {
      year: '2021',
      url: 'new',
      visits: [
        createVisit({ id: '1', year: '2019', start: '2019-06-01', end: '2019-06-03', url: 'old' }),
        createVisit({ id: '2', year: '2019', start: '', end: '', url: '' })
      ]
    };
    syncLegacyVisit(entry);
    assert.equal(entry.visits[0].start, '2019-06-01');
    assert.equal(entry.visits[0].url, 'old');
    assert.equal(entry.visits.length, 2);
    assert.equal(entry.year, '2021');
  });
});

test('equal start dates sort by country name, then code, then id', () => {
  const shared = { year: '2019', start: '2019-06-01', end: '2019-06-03' };
  const rows = [
    { ...shared, name: 'Spain', code: 'ES', id: 'a' },
    { ...shared, name: 'France', code: 'FR', id: 'b' },
    { ...shared, name: 'France', code: 'FR', id: 'a' },
    { ...shared, name: 'France', code: 'AA', id: 'z' }
  ];
  const ordered = [...rows].sort(compareVisits).map((row) => `${row.name}:${row.code}:${row.id}`);
  assert.deepEqual(ordered, ['France:AA:z', 'France:FR:a', 'France:FR:b', 'Spain:ES:a']);
});

test('home rows list every visit with its year and dates', () => {
  const rows = homeVisitRows(
    [
      {
        code: 'FR',
        year: '2019',
        url: 'https://example.com/a',
        visits: [
          { year: '2019', start: '2019-06-01', end: '2019-06-10', url: 'https://example.com/a' },
          { year: '2020', start: '', end: '', url: '' }
        ]
      }
    ],
    { FR: 'France' }
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].dates, '2019-06-01 – 2019-06-10');
  assert.equal(rows[1].dates, '2020 (no exact dates)');
  assert.equal(rows[1].name, 'France');
  assert.equal(rows[0].type, 'stay');
  assert.equal(rows[0].comment, '');
});

test('homeVisitRows names a lower-case code', () => {
  // Old or hand-edited data can store `de`; the names are keyed by the upper-case code.
  const rows = homeVisitRows(
    [{ code: 'de', visits: [{ year: '2019', start: '2019-06-01', end: '2019-06-02', url: '' }] }],
    { DE: 'Germany' }
  );
  assert.equal(rows[0].name, 'Germany');
});

test('home rows carry a transit marker and the comment text', () => {
  const rows = homeVisitRows(
    [
      {
        code: 'LU',
        visits: [
          {
            year: '2019',
            start: '2019-07-01',
            end: '2019-07-01',
            url: '',
            type: 'transit',
            comment: '<b>drove through</b>'
          }
        ]
      }
    ],
    { LU: 'Luxembourg' }
  );
  assert.equal(rows[0].transit, true);
  assert.equal(rows[0].typeLabel, 'Passing through');
  assert.equal(rows[0].comment, '<b>drove through</b>');
});
