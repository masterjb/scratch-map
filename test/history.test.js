import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildHistory,
  countryLabel,
  historyPlainText,
  historyToCsv,
  plainComment,
  resolvePeriod,
  todayISO
} from '../utils/history.js';
import { startApp } from './helpers.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const names = { FR: 'France', ES: 'Spain', DE: 'Germany', IT: 'Italy', NL: 'Netherlands, "Holland"' };

function book() {
  return [
    {
      code: 'ES',
      visits: [
        { id: 'es-aug', year: '2016', start: '2016-08-01', end: '2016-08-14', url: '' },
        { id: 'es-ny', year: '2019', start: '2019-12-20', end: '2020-01-09', url: '' }
      ]
    },
    {
      code: 'FR',
      visits: [
        { id: 'fr-jan', year: '2019', start: '2019-01-05', end: '2019-01-08', url: '' },
        { id: 'fr-jun', year: '2019', start: '2019-06-01', end: '2019-06-21', url: '' },
        { id: 'fr-plain', year: '2019', start: '', end: '', url: '' }
      ]
    },
    {
      code: 'DE',
      visits: [{ id: 'de-2018', year: '2018', start: '', end: '', url: '' }]
    },
    {
      code: 'NL',
      visits: [{ id: 'nl', year: '2020', start: '2020-07-03', end: '2020-07-03', url: '' }]
    }
  ];
}

test('today follows the container timezone instead of UTC', () => {
  const instant = new Date('2026-12-15T23:30:00Z');
  assert.equal(todayISO(instant, 'UTC'), '2026-12-15');
  assert.equal(todayISO(instant, 'Europe/Berlin'), '2026-12-16');
});

describe('resolvePeriod', () => {
  const today = '2026-12-15';

  test('presets count back from today and clamp a leap day', () => {
    const five = resolvePeriod({ years: '5' }, today);
    assert.equal(five.ok, true);
    assert.equal(five.from, '2021-12-15');
    assert.equal(five.to, today);
    assert.equal(five.preset, 5);

    const leap = resolvePeriod({}, '2024-02-29');
    assert.equal(leap.from, '2019-02-28');
    assert.equal(resolvePeriod({ years: '10' }, today).from, '2016-12-15');
  });

  test('a from date replaces the preset and to defaults to today', () => {
    const period = resolvePeriod({ years: '3', from: '1998-01-01' }, today);
    assert.equal(period.ok, true);
    assert.equal(period.from, '1998-01-01');
    assert.equal(period.to, today);
    assert.equal(period.custom, true);
  });

  test('rejects a bad date, a reversed range, and an unknown preset', () => {
    assert.equal(resolvePeriod({ from: '2019-02-31' }, today).message, 'Invalid from date');
    assert.equal(
      resolvePeriod({ from: '2020-06-01', to: '2020-01-01' }, today).message,
      'From date must be on or before the to date'
    );
    assert.equal(resolvePeriod({ years: '28' }, today).message, 'Invalid year preset');
    assert.equal(resolvePeriod({ to: 'yesterday' }, today).message, 'Invalid to date');
  });
});

describe('buildHistory', () => {
  test('includes partial overlaps with the real dates and flags undated years', () => {
    const period = { from: '2020-01-01', to: '2020-12-31' };
    const history = buildHistory(book(), names, period, 'oldest');
    const spain = history.rows.find((row) => row.id === 'es-ny');

    assert.ok(spain);
    assert.equal(spain.fromLabel, '2019-12-20');
    assert.equal(spain.toLabel, '2020-01-09');
    assert.equal(spain.daysLabel, '21');
    assert.match(spain.note, /Starts before/);
    assert.equal(
      history.rows.find((row) => row.id === 'fr-jun'),
      undefined
    );
    assert.equal(history.rows.find((row) => row.id === 'nl').daysLabel, '1');

    const year = buildHistory(book(), names, { from: '2019-06-01', to: '2019-06-30' }, 'oldest');
    assert.deepEqual(
      year.rows.map((row) => row.id),
      ['fr-jun', 'fr-plain']
    );
    assert.equal(year.undatedCount, 1);
    assert.equal(year.rows[1].fromLabel, '2019 (no exact dates)');
    assert.equal(year.rows[1].yearLabel, '2019');

    const thailand = buildHistory(book(), names, { from: '2018-06-01', to: '2018-06-30' }, 'oldest');
    assert.deepEqual(
      thailand.rows.map((row) => row.id),
      ['de-2018']
    );
    assert.equal(thailand.rows[0].fromLabel, '2018 (no exact dates)');
    assert.equal(buildHistory(book(), names, { from: '2017-01-01', to: '2017-12-31' }, 'oldest').rows.length, 0);
    const wideYear = buildHistory(
      [{ code: 'TH', visits: [{ id: 'th', year: '20180', start: '', end: '', url: '' }] }],
      { TH: 'Thailand' },
      { from: '2018-01-01', to: '2018-12-31' },
      'oldest'
    );
    assert.equal(wideYear.rows.length, 0);
    assert.equal(year.countries.map((country) => country.name).join(', '), 'France');
  });

  test('uses the boundary day and orders countries by the first visit', () => {
    const inside = buildHistory(book(), names, { from: '2016-08-14', to: '2016-08-14' }, 'newest');
    assert.deepEqual(
      inside.rows.map((row) => row.id),
      ['es-aug']
    );

    const before = buildHistory(book(), names, { from: '2016-08-15', to: '2016-08-20' }, 'oldest');
    assert.equal(before.rows.length, 0);

    const span = buildHistory(book(), names, { from: '2018-01-01', to: '2019-12-31' }, 'newest');
    assert.deepEqual(
      span.countries.map((country) => country.code),
      ['DE', 'FR', 'ES']
    );
    assert.ok(span.rows[0].start >= span.rows.at(-1).start || span.rows[0].undated || span.rows.at(-1).undated);
  });
});

describe('historyPlainText', () => {
  test('pads columns to the longest cell, including a long name and an undated row', () => {
    const congo = 'Democratic Republic of the Congo';
    const emirates = 'United Arab Emirates';
    const ivory = "Côte d'Ivoire";
    const surrogate = `WXYZ${String.fromCodePoint(0x1f1e6, 0x1f1ea)}`;
    assert.equal(Array.from(surrogate).length, 6);
    assert.equal(surrogate.length, 8);

    const text = historyPlainText({
      period: { from: '2016-01-01', to: '2026-12-15' },
      countries: [{ name: congo }, { name: emirates }, { name: ivory }, { name: surrogate }],
      undatedCount: 1,
      rows: [
        { name: emirates, yearLabel: '2018', fromLabel: 'Undated', toLabel: '—', daysLabel: '—' },
        { name: congo, yearLabel: '2019', fromLabel: '2019-01-05', toLabel: '2019-01-18', daysLabel: '14' },
        { name: ivory, yearLabel: '2020', fromLabel: '2020-02-01', toLabel: '2020-02-01', daysLabel: '1' },
        { name: surrogate, yearLabel: '2021', fromLabel: '2021-06-01', toLabel: '2021-06-03', daysLabel: '3' }
      ]
    });

    const table = text.trimEnd().split('\n').slice(-5);
    const header = ['Country', 'Year', 'From', 'To', 'Days', 'Type', 'Comment'];
    const body = [
      ['United Arab Emirates', '2018', 'Undated', '—', '—', 'Stay', ''],
      [congo, '2019', '2019-01-05', '2019-01-18', '14', 'Stay', ''],
      [ivory, '2020', '2020-02-01', '2020-02-01', '1', 'Stay', ''],
      [surrogate, '2021', '2021-06-01', '2021-06-03', '3', 'Stay', '']
    ];
    const widths = header.map((cell, index) =>
      Math.max(Array.from(cell).length, ...body.map((row) => Array.from(String(row[index])).length))
    );
    assert.equal(widths[0], Array.from(congo).length);
    assert.ok(widths[0] > Array.from(emirates).length);

    const starts = [];
    let cursor = 0;
    for (let index = 0; index < header.length; index += 1) {
      starts.push(cursor);
      cursor += widths[index] + 2;
    }
    for (const line of table) {
      const points = Array.from(line);
      header.forEach((cell, index) => {
        const slice = points.slice(starts[index], starts[index] + widths[index]).join('');
        const raw = index === header.length - 1 ? points.slice(starts[index]).join('') : slice;
        assert.equal(
          raw.trimEnd(),
          index === 0 ? lineStartsWithName(line, body, cell) : expectCell(line, body, index, cell)
        );
      });
    }

    const emiratesLine = table.find((line) => line.startsWith(emirates));
    const congoLine = table.find((line) => line.startsWith(congo));
    assert.equal(emiratesLine.indexOf('2018'), congoLine.indexOf('2019'));
    assert.equal(emiratesLine.indexOf('Undated'), congoLine.indexOf('2019-01-05'));
    assert.equal(emiratesLine.indexOf('—'), congoLine.indexOf('2019-01-18'));
    assert.doesNotMatch(text, /\t/);
  });
});

function lineStartsWithName(line, body, headerCell) {
  if (line.startsWith('Country')) return headerCell;
  return body.find((row) => line.startsWith(row[0]))[0];
}

function expectCell(line, body, index, headerCell) {
  if (line.startsWith('Country')) return headerCell;
  return body.find((row) => line.startsWith(row[0]))[index];
}

describe('historyToCsv', () => {
  test('writes headers, ISO dates, and escaped cells', () => {
    const history = buildHistory(book(), names, { from: '2020-01-01', to: '2020-12-31' }, 'oldest');
    const csv = historyToCsv(history.rows);
    assert.match(csv, /^Country,Code,Year,From,To,Days,Type,Comment,Note\r\n/);
    assert.match(csv, /Spain,ES,2019,2019-12-20,2020-01-09,21,Stay,,Starts before this period/);
    assert.match(csv, /"Netherlands, ""Holland""",NL,2020,2020-07-03,2020-07-03,1,/);
    const withYear = historyToCsv(buildHistory(book(), names, { from: '2018-01-01', to: '2018-12-31' }, 'oldest').rows);
    assert.match(withYear, /Germany,DE,2018,,,,Stay,,2018 \(no exact dates\)/);

    const excel = historyToCsv(
      [
        {
          name: '=HYPERLINK("http://evil")',
          code: 'FR',
          yearLabel: '2019',
          start: '2019-01-01',
          end: '2019-01-02',
          note: '+cmd'
        }
      ],
      { separator: ';', bom: true }
    );
    assert.equal(excel.charCodeAt(0), 0xfeff);
    assert.match(excel, /"'=HYPERLINK\(""http:\/\/evil""\)"/);
    assert.match(excel, /FR;2019;2019-01-01;2019-01-02;2;Stay;;'\+cmd/);
  });
});

test('history page and csv export', async () => {
  const app = await startApp();
  try {
    await fetch(`${app.base}/api/visits/world/FR`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2019-06-01', end: '2019-06-21', url: '' })
    });
    await fetch(`${app.base}/api/visits/world/FR`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year: '2019', url: '' })
    });
    await fetch(`${app.base}/api/visits/world/ES`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2019-12-20', end: '2020-01-09', url: '' })
    });
    await fetch(`${app.base}/api/visits/united-states-of-america/CA`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year: '2019', url: '' })
    });

    const page = await fetch(`${app.base}/history?from=2019-01-01&to=2019-12-31`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /Travel history/);
    assert.match(html, /1 undated visit/);
    assert.match(html, /2019-12-20/);
    assert.match(html, /Ends after this period/);
    assert.match(html, /Countries, in order of first visit/);
    assert.doesNotMatch(html, /California/);
    assert.match(html, /history-copy\.js/);
    assert.match(html, /href="\/history\.csv\?from=2019-01-01&amp;to=2019-12-31"/);

    const bad = await fetch(`${app.base}/history?from=2019-02-31`);
    assert.equal(bad.status, 200);
    assert.match(await bad.text(), /Invalid from date/);

    const csv = await fetch(`${app.base}/history.csv?from=2019-01-01&to=2019-12-31`);
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.headers.get('content-disposition'), /travel-history_2019-01-01_to_2019-12-31\.csv/);
    const body = await csv.text();
    assert.match(body, /^Country,Code,Year,From,To,Days,Type,Comment,Note/);
    assert.match(body, /France,FR,2019,2019-06-01,2019-06-21,21,/);
    assert.match(body, /2019 \(no exact dates\)/);

    const states = await fetch(`${app.base}/history?map=united-states-of-america&from=2019-01-01&to=2019-12-31`);
    const statesHtml = await states.text();
    assert.match(statesHtml, /California/);
    assert.doesNotMatch(statesHtml, /\/images\/flags\/ca\.svg/);
    const statesCsv = await fetch(`${app.base}/history.csv?map=united-states-of-america&from=2019-01-01&to=2019-12-31`);
    assert.match(await statesCsv.text(), /California,CA,/);
    const badMap = await fetch(`${app.base}/history.csv?map=nope`);
    assert.equal(badMap.status, 422);
    const excel = await fetch(`${app.base}/history.csv?sep=;&from=2019-01-01&to=2019-12-31`);
    const bytes = new Uint8Array(await excel.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [0xef, 0xbb, 0xbf]);
    const excelBody = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
    assert.match(excelBody, /Country;Code;Year;From;To;Days;Type;Comment;Note/);
    assert.match(html, /CSV for Excel/);
    const badSep = await fetch(`${app.base}/history.csv?sep=|`);
    assert.equal(badSep.status, 422);

    const rejected = await fetch(`${app.base}/history.csv?years=28`);
    assert.equal(rejected.status, 422);
    assert.match(await rejected.text(), /Invalid year preset/);

    const home = await fetch(`${app.base}/`);
    assert.match(await home.text(), /href="\/history"/);
  } finally {
    await app.cleanup();
  }
});

test('plain text shortens a long comment and csv keeps the full text', () => {
  const comment = `${'x'.repeat(50)} tail`;
  assert.equal(plainComment(comment), `${'x'.repeat(39)}…`);
  assert.equal(plainComment('short'), 'short');
  assert.equal(plainComment('🚗'.repeat(40)).length, '🚗'.repeat(40).length);
  assert.equal(Array.from(plainComment('🚗'.repeat(41))).length, 40);

  const text = historyPlainText({
    period: { from: '2019-01-01', to: '2019-12-31' },
    countries: [{ name: 'Luxembourg' }],
    undatedCount: 0,
    rows: [
      {
        name: 'Luxembourg',
        yearLabel: '2019',
        fromLabel: '2019-06-01',
        toLabel: '2019-06-01',
        daysLabel: '1',
        type: 'transit',
        typeLabel: 'Passing through',
        comment
      }
    ]
  });
  assert.match(text, /Passing through/);
  assert.match(text, /x{39}…/);
  assert.doesNotMatch(text, /tail/);

  const csv = historyToCsv([
    {
      name: 'Luxembourg',
      code: 'LU',
      yearLabel: '2019',
      start: '2019-06-01',
      end: '2019-06-01',
      undated: false,
      typeLabel: 'Passing through',
      comment: '=1+1, "hi"',
      note: ''
    }
  ]);
  assert.match(csv, /Passing through,"'=1\+1, ""hi"""/);
});

test('history lists a drive-through with its type and comment', async () => {
  const app = await startApp();
  try {
    await fetch(`${app.base}/api/visits/world/LU`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        start: '2019-06-01',
        end: '2019-06-01',
        type: 'transit',
        comment: 'Drove through, did not stop'
      })
    });
    const page = await fetch(`${app.base}/history?from=2019-01-01&to=2019-12-31`);
    const html = await page.text();
    assert.match(html, /history-type-transit/);
    assert.match(html, /Passing through/);
    assert.match(html, /Drove through, did not stop/);
    assert.match(html, />Type</);
    assert.match(html, />Comment</);

    const csv = await (await fetch(`${app.base}/history.csv?from=2019-01-01&to=2019-12-31`)).text();
    assert.match(csv, /Luxembourg,LU,2019,2019-06-01,2019-06-01,1,Passing through,"Drove through, did not stop"/);

    const plain = html.slice(html.indexOf('history-plain'));
    assert.match(plain, /Passing through/);
    assert.match(plain, /Drove through, did not stop/);
  } finally {
    await app.cleanup();
  }
});

describe('home country in the history', () => {
  const entries = [
    { code: 'DE', visits: [{ id: 'de', year: '2020', start: '2020-03-01', end: '2020-03-05', url: '' }] },
    {
      code: 'AT',
      visits: [{ id: 'at', year: '2020', start: '2020-03-06', end: '2020-03-06', type: 'transit', url: '' }]
    },
    { code: 'FR', visits: [{ id: 'fr', year: '2020', start: '2020-04-01', end: '2020-04-03', url: '' }] }
  ];
  const names = { DE: 'Germany', AT: 'Austria', FR: 'France' };
  const period = { from: '2020-01-01', to: '2020-12-31' };

  test('home rows stay and are marked in csv and plain text', () => {
    const report = buildHistory(entries, names, period, 'oldest', { home: 'DE' });
    assert.deepEqual(
      report.rows.map((row) => row.code),
      ['DE', 'AT', 'FR']
    );
    assert.equal(report.rows[0].home, true);
    assert.equal(report.rows[0].typeLabel, 'Stay');
    assert.deepEqual(report.countries[0], { code: 'DE', name: 'Germany', home: true });

    const csv = historyToCsv(report.rows).split('\r\n');
    assert.match(csv[1], /^Germany,DE,2020,2020-03-01,2020-03-05,5,Stay \(home country\),,$/);
    assert.match(csv[3], /^France,FR,2020,2020-04-01,2020-04-03,3,Stay,,$/);

    const plain = historyPlainText({ period, ...report });
    assert.match(plain, /Countries, in order of first visit: Germany \(home country\), Austria, France/);
    assert.match(plain, /Stay \(home country\)/);

    const transitHome = buildHistory(entries, names, period, 'oldest', { home: 'AT' });
    assert.match(historyToCsv(transitHome.rows), /Austria,AT,.*,Passing through \(home country\),/);
  });

  test('a lower-case stored home code is marked in table, list, CSV and text', () => {
    const mixed = [{ ...entries[0], code: 'de' }, entries[2]];
    const report = buildHistory(mixed, names, period, 'oldest', { home: 'DE' });
    const row = report.rows.find((item) => item.code === 'de');
    assert.equal(row.home, true);
    assert.equal(report.rows.find((item) => item.code === 'FR').home, false);

    const country = report.countries.find((item) => item.code === 'de');
    assert.equal(country.home, true);
    assert.equal(countryLabel(country), 'Germany (home country)');
    assert.doesNotMatch(countryLabel(report.countries.find((item) => item.code === 'FR')), /home country/);

    const csv = historyToCsv(report.rows).split('\r\n');
    assert.match(
      csv.find((line) => line.includes(',de,')),
      /,Stay \(home country\),/
    );
    assert.doesNotMatch(
      csv.find((line) => line.includes(',FR,')),
      /home country/
    );

    const plain = historyPlainText({ period, ...report });
    assert.match(plain, /Countries, in order of first visit: Germany \(home country\), France/);
    assert.match(plain, /Stay \(home country\)/);
  });

  test('no home country changes nothing', () => {
    const plain = buildHistory(entries, names, period, 'oldest');
    assert.deepEqual(buildHistory(entries, names, period, 'oldest', { home: '' }), plain);
    assert.ok(plain.rows.every((row) => !('home' in row)));
    assert.ok(plain.countries.every((country) => !('home' in country)));
    assert.doesNotMatch(historyToCsv(plain.rows), /home country/);
    assert.doesNotMatch(historyPlainText({ period, ...plain }), /home country/);
  });
});

describe('mixed code spellings in the history', () => {
  test('lower-case and upper-case codes are one country in the history list', () => {
    const entries = [
      { code: 'de', visits: [{ id: 'a', year: '2020', start: '2020-03-01', end: '2020-03-02', url: '' }] },
      { code: 'DE', visits: [{ id: 'b', year: '2020', start: '2020-05-01', end: '2020-05-02', url: '' }] },
      { code: 'FR', visits: [{ id: 'c', year: '2020', start: '2020-04-01', end: '2020-04-01', url: '' }] }
    ];
    const period = { from: '2020-01-01', to: '2020-12-31' };
    const report = buildHistory(entries, { DE: 'Germany', FR: 'France' }, period, 'oldest', { home: 'DE' });
    assert.equal(report.visitCount, 3);
    assert.deepEqual(report.countries.map(countryLabel), ['Germany (home country)', 'France']);
    assert.ok(report.rows.every((row) => row.name !== 'de'));
    assert.match(historyPlainText({ period, ...report }), /first visit: Germany \(home country\), France\n/);
  });
});

describe('home country history page', () => {
  const db = {
    version: '1.2',
    visitsSchema: 2,
    scratched: {
      world: [
        { code: 'DE', visits: [{ id: 'de', year: '2020', start: '2020-03-01', end: '2020-03-05', url: '' }] },
        { code: 'FR', visits: [{ id: 'fr', year: '2020', start: '2020-04-01', end: '2020-04-03', url: '' }] }
      ]
    }
  };
  const query = 'from=2020-01-01&to=2020-12-31';

  test('history page country list uses countryLabel', () => {
    // The view takes the label from utils/history.js, so HTML and plain text cannot drift apart.
    const view = readFileSync(path.join(root, 'views', 'history.pug'), 'utf8');
    assert.doesNotMatch(view, /\(home country\)/);
    assert.match(view, /countries\.map\(countryLabel\)/);
  });

  test('history page and csv mark the home country', async () => {
    const app = await startApp({ db, env: { HOME_COUNTRY: 'DE' } });
    try {
      const html = await (await fetch(`${app.base}/history?${query}`)).text();
      assert.match(html, /Germany<\/span><span class="history-tag">Home country<\/span>/);
      assert.match(html, /Countries, in order of first visit:<\/strong> Germany \(home country\), France/);
      const report = buildHistory(
        db.scratched.world,
        { DE: 'Germany', FR: 'France' },
        { from: '2020-01-01', to: '2020-12-31' },
        'oldest',
        { home: 'DE' }
      );
      assert.ok(html.includes(`first visit:</strong> ${report.countries.map(countryLabel).join(', ')}`));
      assert.doesNotMatch(html, /France<\/span><span class="history-tag">/);
      const csv = await (await fetch(`${app.base}/history.csv?${query}`)).text();
      assert.match(csv, /Germany,DE,2020,2020-03-01,2020-03-05,5,Stay \(home country\),,/);
      assert.match(csv, /France,FR,2020,2020-04-01,2020-04-03,3,Stay,,/);
    } finally {
      await app.cleanup();
    }
  });

  test('without HOME_COUNTRY the history shows no home country', async () => {
    const app = await startApp({ db });
    try {
      const html = await (await fetch(`${app.base}/history?${query}`)).text();
      assert.doesNotMatch(html, /Home country|home country/);
      const csv = await (await fetch(`${app.base}/history.csv?${query}`)).text();
      assert.doesNotMatch(csv, /home country/);
    } finally {
      await app.cleanup();
    }
  });
});
