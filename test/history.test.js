import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildHistory, historyPlainText, historyToCsv, resolvePeriod, todayISO } from '../utils/history.js';

const entries = [{
  code: 'TH',
  visits: [{ date: '', url: '' }, { date: '06-01-2018 - 06-03-2018', url: '' }]
}, {
  code: 'FR',
  visits: [{ date: '06-01-2019 - 06-21-2019', url: '' }]
}];
const names = { TH: 'Thailand', FR: 'France' };

test('today follows the container timezone', () => {
  const instant = new Date('2026-12-15T23:30:00Z');
  assert.equal(todayISO(instant, 'UTC'), '2026-12-15');
  assert.equal(todayISO(instant, 'Europe/Berlin'), '2026-12-16');
});

test('a preset counts back from today and a bad date is rejected', () => {
  const five = resolvePeriod({ years: '5' }, '2026-12-15');
  assert.equal(five.from, '2021-12-15');
  assert.equal(resolvePeriod({ from: '2019-02-31' }, '2026-12-15').message, 'Invalid from date');
});

test('history keeps real dates for a partial overlap and skips undated visits', () => {
  const history = buildHistory(entries, names, { from: '2019-06-01', to: '2019-06-30' });
  assert.equal(history.rows.length, 1);
  assert.equal(history.rows[0].fromLabel, '06-01-2019');
  assert.equal(history.rows[0].daysLabel, '21');
  assert.equal(history.undatedCount, 1);
  const text = historyPlainText({ period: { from: '2019-06-01', to: '2019-06-30' }, ...history });
  assert.equal(text.includes('\t'), false);
  assert.match(text, /France/);
});

test('semicolon csv adds a BOM and neutralizes a formula cell', () => {
  const csv = historyToCsv([
    { name: '=HYPERLINK("http://evil")', code: 'FR', yearLabel: '2019', fromLabel: '06-01-2019', toLabel: '06-02-2019', daysLabel: '2', note: '+cmd' }
  ], { separator: ';', bom: true });
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /'\+cmd/);
  assert.match(csv, /;/);
});
