import assert from 'node:assert/strict';
import { test } from 'node:test';

import { homeVisitRows } from '../controllers/index.js';

test('every visit is its own home-page row', () => {
  const rows = homeVisitRows([
    {
      code: 'FR',
      name: 'France',
      visits: [
        { date: '06-01-2019 - 06-10-2019', url: 'https://example.com/a' },
        { date: '', url: '' }
      ]
    }
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].date, '06-01-2019 - 06-10-2019');
  assert.equal(rows[1].date, '—');
  assert.equal(rows[1].name, 'France');
});
