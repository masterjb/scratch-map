import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { mergedInclusiveDays } from '../utils/days.js';
import { buildTimeline, formatDuration, rankCountries, timelineStats, visitDurationDays } from '../utils/timeline.js';
import { sanitizeInput, visitLinkUrl } from '../utils/visits.js';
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

describe('merged days', () => {
  test('merges overlaps without walking every day of a long span', () => {
    const started = Date.now();
    const days = mergedInclusiveDays([
      { start: '1900-01-01', end: '1902-12-31' },
      { start: '1901-06-01', end: '1901-06-10' }
    ]);
    assert.ok(Date.now() - started < 50);
    assert.equal(days, visitDurationDays({ start: '1900-01-01', end: '1902-12-31' }));
    assert.equal(
      mergedInclusiveDays([
        { start: '2019-06-01', end: '2019-06-10' },
        { start: '2019-06-08', end: '2019-06-12' }
      ]),
      12
    );
  });
});

describe('totals', () => {
  test('counts countries, visits, unique days, and the longest trip', () => {
    const stats = timelineStats([
      {
        code: 'FR',
        name: 'France',
        start: '2019-06-01',
        end: '2019-06-21',
        rangeLabel: '2019-06-01 – 2019-06-21',
        days: 21
      },
      {
        code: 'FR',
        name: 'France',
        start: '2019-01-05',
        end: '2019-01-08',
        rangeLabel: '2019-01-05 – 2019-01-08',
        days: 4
      },
      { code: 'FR', name: 'France', start: '', end: '', rangeLabel: 'undated', days: null },
      {
        code: 'IT',
        name: 'Italy',
        start: '2019-12-20',
        end: '2020-01-09',
        rangeLabel: '2019-12-20 – 2020-01-09',
        days: 21
      },
      { code: 'DE', name: 'Germany', start: '', end: '', rangeLabel: 'undated', days: null }
    ]);

    assert.equal(stats.countries, 3);
    assert.equal(stats.visits, 5);
    assert.equal(stats.days, 46);
    assert.equal(stats.longestDays, 21);
    assert.match(stats.longestLabel, /^France,/);
  });

  test('does not count an overlapping day twice', () => {
    const stats = timelineStats([
      { code: 'FR', name: 'France', start: '2019-06-01', end: '2019-06-10', rangeLabel: 'a', days: 10 },
      { code: 'FR', name: 'France', start: '2019-06-08', end: '2019-06-12', rangeLabel: 'b', days: 5 }
    ]);

    assert.equal(stats.days, 12);
    assert.equal(stats.longestDays, 10);
  });
});

describe('country ranking', () => {
  test('sums unique days, keeps undated visits, and sorts by days', () => {
    const ranked = rankCountries([
      { code: 'FR', name: 'France', start: '2019-06-01', end: '2019-06-10', days: 10 },
      { code: 'FR', name: 'France', start: '2019-06-08', end: '2019-06-20', days: 13 },
      { code: 'FR', name: 'France', start: '', end: '', year: '2019' },
      { code: 'ES', name: 'Spain', start: '2019-12-20', end: '2020-01-09', days: 21 },
      { code: 'DE', name: 'Germany', start: '', end: '', year: '2018' },
      { code: 'IT', name: 'Italy', start: '2018-09-02', end: '2018-09-06', days: 5 }
    ]);

    assert.deepEqual(
      ranked.map((row) => row.code),
      ['ES', 'FR', 'IT', 'DE']
    );
    assert.equal(ranked[0].days, 21);
    assert.equal(ranked[0].visits, 1);
    assert.equal(ranked[0].share, 100);
    assert.equal(ranked[1].days, 20);
    assert.equal(ranked[1].visits, 3);
    assert.equal(ranked[1].undated, true);
    assert.equal(ranked[1].share, 95.2);
    assert.equal(ranked[2].days, 5);
    assert.equal(ranked[3].days, 0);
    assert.equal(ranked[3].visits, 1);
    assert.equal(ranked[3].undated, true);
  });
});

describe('passing through', () => {
  test('keeps the country and the visit, and leaves the days and the longest trip alone', () => {
    const visits = [
      {
        code: 'FR',
        name: 'France',
        type: 'stay',
        start: '2019-06-01',
        end: '2019-06-03',
        rangeLabel: '2019-06-01 – 2019-06-03',
        days: 3
      },
      {
        code: 'LU',
        name: 'Luxembourg',
        type: 'transit',
        start: '2019-06-01',
        end: '2019-06-20',
        rangeLabel: '2019-06-01 – 2019-06-20',
        days: 20
      },
      {
        code: 'AT',
        name: 'Austria',
        type: 'transit',
        start: '2019-07-01',
        end: '2019-07-01',
        rangeLabel: '2019-07-01',
        days: 1
      }
    ];
    const stats = timelineStats(visits);
    assert.equal(stats.countries, 3);
    assert.equal(stats.visits, 3);
    assert.equal(stats.days, 3);
    assert.equal(stats.longestDays, 3);
    assert.match(stats.longestLabel, /^France,/);

    const ranked = rankCountries(visits);
    assert.deepEqual(
      ranked.map((row) => [row.code, row.days, row.visits, row.transit]),
      [
        ['FR', 3, 1, false],
        ['AT', 0, 1, true],
        ['LU', 0, 1, true]
      ]
    );
  });

  test('a stay on the same days as a drive-through is counted once', () => {
    const ranked = rankCountries([
      { code: 'FR', name: 'France', type: 'stay', start: '2019-06-01', end: '2019-06-05' },
      { code: 'FR', name: 'France', type: 'transit', start: '2019-06-01', end: '2019-06-20' }
    ]);
    assert.equal(ranked[0].days, 5);
    assert.equal(ranked[0].visits, 2);
    assert.equal(ranked[0].transit, true);
  });

  test('keeps the comment on the card and does not print a day count for a drive-through', () => {
    const groups = buildTimeline(
      [
        {
          code: 'LU',
          visits: [
            {
              id: 'lu',
              year: '2019',
              start: '2019-07-01',
              end: '2019-07-01',
              url: '',
              type: 'transit',
              comment: '<i>drove through</i>'
            }
          ]
        }
      ],
      { LU: 'Luxembourg' },
      'newest'
    );
    const visit = groups[0].visits[0];
    assert.equal(visit.transit, true);
    assert.equal(visit.typeLabel, 'Passing through');
    assert.equal(visit.comment, '<i>drove through</i>');
    assert.equal(visit.durationLabel, '');
    assert.equal(visit.days, 1);
    assert.equal(visit.rangeLabel, '2019-07-01');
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
      visits: [{ id: 'ny', year: '2019', start: '2019-12-20', end: '2020-01-09', url: '' }]
    },
    {
      code: 'DE',
      year: '2018',
      url: ''
    },
    {
      code: 'ES',
      visits: [{ id: 'blank', year: '', start: '', end: '', url: '' }]
    }
  ];
  const names = { FR: 'France', IT: 'Italy', DE: 'Germany', ES: 'Spain' };

  test('groups by start year, oldest first, with undated visits last in the year', () => {
    const groups = buildTimeline(entries, names, 'oldest');
    assert.deepEqual(
      groups.map((group) => group.label),
      ['2018', '2019', 'Undated']
    );
    assert.equal(groups[0].visits[0].name, 'Germany');
    assert.equal(groups[0].visits[0].rangeLabel, 'undated');
    assert.deepEqual(
      groups[1].visits.map((visit) => visit.id),
      ['jan', 'june', 'ny', 'plain']
    );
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
    assert.deepEqual(
      groups.map((group) => group.year),
      ['2019', '2018', '']
    );
    assert.deepEqual(
      groups[0].visits.map((visit) => visit.id),
      ['ny', 'june', 'jan', 'plain']
    );
    assert.equal(groups[1].visits[0].name, 'Germany');
  });

  test('builds a few hundred visits quickly', () => {
    const many = [];
    for (let i = 0; i < 300; i++) {
      const year = 2000 + (i % 20);
      many.push({
        code: 'FR',
        visits: [
          {
            id: String(i),
            year: String(year),
            start: `${year}-03-01`,
            end: `${year}-03-10`,
            url: ''
          }
        ]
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
    assert.match(newest, /Countries by days/);
    assert.match(newest, /Includes undated visits/);
    const ranks = newest.slice(newest.indexOf('Countries by days'), newest.indexOf('timeline-spine'));
    assert.ok(ranks.indexOf('France') < ranks.indexOf('Italy'));
    assert.ok(ranks.indexOf('Italy') < ranks.indexOf('Germany'));
    assert.match(ranks, /25 days/);
    assert.match(newest, /Days away[\s\S]{0,80}46/);
    assert.match(newest, /Countries[\s\S]{0,40}3/);
    assert.match(newest, /Continues into 2020/);
    assert.doesNotMatch(newest, /California/);
    const states = await (await fetch(`${app.base}/timeline?map=united-states-of-america`)).text();
    assert.match(states, /California/);
    assert.doesNotMatch(states, /\/images\/flags\/ca\.svg/);
    assert.match(states, /<dd>—<\/dd>/);
    assert.doesNotMatch(states, />0 days</);
    const badMap = await (await fetch(`${app.base}/timeline?map=nope`)).text();
    assert.match(badMap, /Invalid map/);
    const spine = newest.slice(newest.indexOf('timeline-spine'));
    assert.ok(spine.indexOf('2019-12-20') < spine.indexOf('2019-06-01'));
    assert.ok(spine.indexOf('2019-06-01') < spine.indexOf('2019-01-05'));
    assert.ok(spine.indexOf('2019-01-05') < spine.indexOf('undated'));
    assert.ok(spine.indexOf('undated') < spine.indexOf('Germany'));

    const oldestRes = await fetch(`${app.base}/timeline?order=oldest`);
    const oldestPage = await oldestRes.text();
    const oldest = oldestPage.slice(oldestPage.indexOf('timeline-spine'));
    assert.match(oldestPage, /data-order="oldest"/);
    assert.ok(oldest.indexOf('Germany') < oldest.indexOf('2019-01-05'));
    assert.ok(oldest.indexOf('2019-01-05') < oldest.indexOf('2019-06-01'));
    assert.ok(oldest.indexOf('2019-06-01') < oldest.indexOf('2019-12-20'));

    const fallback = await fetch(`${app.base}/timeline?order=sideways`);
    assert.match(await fallback.text(), /data-order="newest"/);

    const rankedCodes = ['SE', 'PT', 'PL', 'NO', 'NL', 'IE', 'GR', 'DK', 'CH', 'BE', 'AT'];
    for (let i = 0; i < rankedCodes.length; i += 1) {
      const length = rankedCodes.length - i;
      const end = `2018-01-${String(length).padStart(2, '0')}`;
      const response = await fetch(`${app.base}/api/visits/world/${rankedCodes[i]}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ start: '2018-01-01', end, url: '' })
      });
      assert.equal(response.status, 200);
    }

    const top = await (await fetch(`${app.base}/timeline`)).text();
    assert.match(top, /Show all/);
    assert.doesNotMatch(top.slice(top.indexOf('Countries by days'), top.indexOf('timeline-spine')), /Austria/);

    const all = await (await fetch(`${app.base}/timeline?ranks=all`)).text();
    const allRanks = all.slice(all.indexOf('Countries by days'), all.indexOf('timeline-spine'));
    assert.match(allRanks, /Austria/);
    assert.match(all, /Show top 10/);
    assert.match(all, /href="\/timeline\?order=oldest&amp;ranks=all"|href="\/timeline\?order=oldest&ranks=all"/);

    const home = await fetch(`${app.base}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /href="\/timeline"/);
  } finally {
    await app.cleanup();
  }
});

test('timeline shows a drive-through and leaves it out of the day totals', async () => {
  const app = await startApp();
  try {
    const stay = await fetch(`${app.base}/api/visits/world/FR`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start: '2019-06-01', end: '2019-06-03', type: 'stay', comment: '' })
    });
    assert.equal(stay.status, 200);
    const transit = await fetch(`${app.base}/api/visits/world/LU`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        start: '2019-06-01',
        end: '2019-06-20',
        type: 'transit',
        comment: 'Drove through on the way to France'
      })
    });
    assert.equal(transit.status, 200);

    const html = await (await fetch(`${app.base}/timeline`)).text();
    assert.match(html, /timeline-card-transit/);
    assert.match(html, /Passing through/);
    assert.match(html, /Drove through on the way to France/);
    assert.match(html, /Days away and the longest trip count stays only/);
    assert.match(html, /Days away[\s\S]{0,80}>3</);
    assert.match(html, /Longest[\s\S]{0,120}>3 days</);
    assert.match(html, /Countries[\s\S]{0,40}>2</);
    const ranks = html.slice(html.indexOf('Countries by days'), html.indexOf('timeline-spine'));
    assert.match(ranks, /France/);
    assert.match(ranks, /Luxembourg/);
    assert.match(ranks, /Passing through/);
    assert.doesNotMatch(ranks, />20 days</);
  } finally {
    await app.cleanup();
  }
});

describe('home country', () => {
  const entries = [
    { code: 'DE', visits: [{ id: 'de', year: '2019', start: '2019-06-01', end: '2019-06-10', url: '' }] },
    { code: 'FR', visits: [{ id: 'fr', year: '2019', start: '2019-06-05', end: '2019-06-07', url: '' }] },
    { code: 'AT', visits: [{ id: 'at', year: '2019', start: '2019-06-04', end: '2019-06-04', type: 'transit' }] }
  ];
  const names = { DE: 'Germany', FR: 'France', AT: 'Austria' };
  const visits = (options) => buildTimeline(entries, names, 'newest', options).flatMap((group) => group.visits);

  test('totals and ranking leave the home country out', () => {
    const flat = visits({ home: 'DE' });
    const stats = timelineStats(flat, { home: 'DE' });
    assert.equal(stats.countries, 2);
    assert.equal(stats.visits, 2);
    // The DE stay overlaps the FR stay; FR keeps its own 3 days.
    assert.equal(stats.days, 3);
    assert.equal(stats.longestDays, 3);
    assert.match(stats.longestLabel, /^France/);

    const ranking = rankCountries(flat, { home: 'DE' });
    assert.deepEqual(
      ranking.map((row) => row.code),
      ['FR', 'AT']
    );
    assert.equal(ranking[0].days, 3);
    assert.equal(ranking[0].share, 100);
  });

  test('timeline visits of the home country are marked', () => {
    const flat = visits({ home: 'DE' });
    assert.equal(flat.find((visit) => visit.code === 'DE').home, true);
    assert.equal(flat.find((visit) => visit.code === 'FR').home, false);
  });

  test('a lower-case stored home code is left out and tagged', () => {
    const mixed = [{ ...entries[0], code: 'de' }, entries[1]];
    const flat = buildTimeline(mixed, names, 'newest', { home: 'DE' }).flatMap((group) => group.visits);
    assert.equal(flat.find((visit) => visit.code === 'de').home, true);
    assert.equal(flat.find((visit) => visit.code === 'FR').home, false);

    const stats = timelineStats(flat, { home: 'DE' });
    assert.equal(stats.countries, 1);
    assert.equal(stats.visits, 1);
    assert.equal(stats.days, 3);
    assert.deepEqual(
      rankCountries(flat, { home: 'DE' }).map((row) => row.code),
      ['FR']
    );
  });

  test('no home country changes nothing', () => {
    const plain = visits();
    assert.deepEqual(visits({ home: '' }), plain);
    assert.ok(plain.every((visit) => !('home' in visit)));
    assert.deepEqual(timelineStats(plain, { home: '' }), timelineStats(plain));
    assert.deepEqual(rankCountries(plain, { home: '' }), rankCountries(plain));
    assert.equal(timelineStats(plain).days, 10);
    assert.equal(rankCountries(plain)[0].code, 'DE');
  });
});

describe('mixed code spellings', () => {
  // Old or hand-edited db.json data can hold the same country as `de` and `DE`.
  const mixed = [
    { code: 'de', visits: [{ id: 'a', year: '2019', start: '2019-06-01', end: '2019-06-03', url: '' }] },
    { code: 'DE', visits: [{ id: 'b', year: '2020', start: '2020-06-01', end: '2020-06-02', url: '' }] },
    { code: ' fr ', visits: [{ id: 'c', year: '2020', start: '2020-07-01', end: '2020-07-01', url: '' }] }
  ];
  const names = { DE: 'Germany', FR: 'France' };

  test('lower-case and upper-case codes are one country with its name', () => {
    const flat = buildTimeline(mixed, names, 'oldest').flatMap((group) => group.visits);
    assert.deepEqual(
      flat.map((visit) => visit.name),
      ['Germany', 'Germany', 'France']
    );
    assert.deepEqual(
      flat.map((visit) => visit.code),
      ['de', 'DE', ' fr '],
      'rows keep the stored code'
    );
    assert.equal(timelineStats(flat).countries, 2);
    const ranking = rankCountries(flat);
    assert.equal(ranking.length, 2);
    assert.deepEqual(
      { name: ranking[0].name, visits: ranking[0].visits, days: ranking[0].days },
      { name: 'Germany', visits: 2, days: 5 }
    );
  });
});

describe('home country page', () => {
  const db = {
    version: '1.2',
    visitsSchema: 2,
    scratched: {
      world: [
        { code: 'DE', visits: [{ id: 'de', year: '2019', start: '2019-06-01', end: '2019-06-10', url: '' }] },
        { code: 'FR', visits: [{ id: 'fr', year: '2019', start: '2019-07-01', end: '2019-07-03', url: '' }] }
      ],
      'united-states-of-america': [
        { code: 'CA', visits: [{ id: 'ca', year: '2019', start: '2019-08-01', end: '2019-08-02', url: '' }] }
      ]
    }
  };

  test('timeline marks the home country and leaves it out of the totals', async () => {
    const app = await startApp({ db, env: { HOME_COUNTRY: 'de' } });
    try {
      const html = await (await fetch(`${app.base}/timeline`)).text();
      assert.match(html, /Your home country, Germany, is not counted in these totals or in Countries by days\./);
      assert.match(html, /Days away[\s\S]{0,80}>3</);
      assert.match(html, /Countries<\/dt>[\s\S]{0,20}>1</);
      const ranks = html.slice(html.indexOf('Countries by days'), html.indexOf('timeline-spine'));
      assert.match(ranks, /France/);
      assert.doesNotMatch(ranks, /Germany/);
      const spine = html.slice(html.indexOf('timeline-spine'));
      const germanyCard = spine.slice(spine.indexOf('Germany'), spine.indexOf('</article>', spine.indexOf('Germany')));
      assert.match(germanyCard, /Home country/);
      const franceCard = spine.slice(spine.indexOf('France'), spine.indexOf('</article>', spine.indexOf('France')));
      assert.doesNotMatch(franceCard, /Home country/);

      const states = await (await fetch(`${app.base}/timeline?map=united-states-of-america`)).text();
      assert.doesNotMatch(states, /Home country|home country/);
    } finally {
      await app.cleanup();
    }
  });

  test('without HOME_COUNTRY the timeline shows no home country', async () => {
    const app = await startApp({ db });
    try {
      const html = await (await fetch(`${app.base}/timeline`)).text();
      assert.doesNotMatch(html, /Home country|home country/);
      assert.match(html, /Days away[\s\S]{0,80}>13</);
    } finally {
      await app.cleanup();
    }
  });
});

test('timeline photo links render only http(s) urls, escaped once', async () => {
  assert.equal(visitLinkUrl(sanitizeInput('https://example.com/a?b=1&c=2')), 'https://example.com/a?b=1&c=2');
  assert.equal(visitLinkUrl(' https://example.com/raw '), 'https://example.com/raw');
  assert.equal(visitLinkUrl(sanitizeInput('javascript:alert(1)')), '');
  assert.equal(visitLinkUrl('data:text/html,x'), '');
  assert.equal(visitLinkUrl(undefined), '');

  const visit = (id, year, url) => ({ id, year, start: `${year}-05-01`, end: `${year}-05-02`, url });
  const app = await startApp({
    db: {
      version: '1.2',
      visitsSchema: 2,
      scratched: {
        world: [
          {
            code: 'FR',
            year: '2019',
            url: '',
            visits: [visit('fr-a', '2019', sanitizeInput('https://example.com/a?b=1&c=2'))]
          },
          {
            code: 'IT',
            year: '2020',
            url: '',
            visits: [visit('it-a', '2020', 'https://example.com/x" onmouseover="alert(1)')]
          },
          { code: 'ES', year: '2021', url: '', visits: [visit('es-a', '2021', 'javascript:alert(1)')] }
        ]
      }
    }
  });
  try {
    const html = await (await fetch(`${app.base}/timeline`)).text();
    const links = html.match(/<a class="timeline-album"[^>]*>/g) || [];
    assert.equal(links.length, 2, 'no link for the javascript: url');
    assert.ok(
      links.some((link) => link.includes('href="https://example.com/a?b=1&amp;c=2"')),
      links.join('\n')
    );
    assert.ok(
      links.some((link) => link.includes('href="https://example.com/x&quot; onmouseover=&quot;alert(1)"')),
      links.join('\n')
    );
    assert.doesNotMatch(html, /" onmouseover="/);
    assert.doesNotMatch(html, /javascript:alert/);
  } finally {
    await app.cleanup();
  }
});
