import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { buildCountryOverview, COUNTRY_FILTERS, resolveCountryFilter } from '../utils/countries.js';
import { worldCodes } from '../utils/home.js';
import { startApp } from './helpers.js';

const TOTAL = Object.keys(worldCodes()).length;

describe('buildCountryOverview', () => {
  test('lists every world map country sorted by name', () => {
    const overview = buildCountryOverview([]);
    assert.equal(TOTAL, 213);
    assert.equal(overview.total, TOTAL);
    assert.equal(overview.countries.length, TOTAL);
    const names = overview.countries.map((country) => country.name);
    const sorted = [...names].sort((a, b) => a.localeCompare(b, 'en'));
    assert.deepEqual(names, sorted);
    const germany = overview.countries.find((country) => country.code === 'DE');
    assert.deepEqual(germany, {
      code: 'DE',
      name: 'Germany',
      flag: '/images/flags/de.svg',
      visited: false,
      home: false
    });
  });

  test('ignores codes outside the world map', () => {
    const overview = buildCountryOverview([{ code: 'ZZ' }, { code: 'XX' }, { code: 'FR' }]);
    assert.equal(overview.total, TOTAL);
    assert.equal(overview.countries.length, TOTAL);
    assert.equal(overview.visitedCount, 1);
    assert.equal(
      overview.countries.some((country) => country.code === 'ZZ'),
      false
    );
  });

  test('a scratched code counts as visited in any case', () => {
    const overview = buildCountryOverview([{ code: 'DE' }, { code: 'fr' }, { code: 'DE' }, { code: 'de' }]);
    const visited = overview.countries.filter((country) => country.visited).map((country) => country.code);
    assert.deepEqual(visited, ['FR', 'DE']);
    assert.equal(overview.visitedCount, 2);
    assert.equal(overview.total, TOTAL);
  });

  test('a padded stored code counts as visited', () => {
    // Stored codes from older or hand-edited data may carry spaces; utils/home.js normalizeCode
    // makes ` fr ` the same country as FR, as on the timeline and the history.
    const overview = buildCountryOverview([{ code: ' fr ' }, { code: 'DE ' }]);
    const visited = overview.countries.filter((country) => country.visited).map((country) => country.code);
    assert.deepEqual(visited, ['FR', 'DE']);
    assert.equal(overview.visitedCount, 2);
  });

  test('no scratched list means nothing visited', () => {
    for (const scratched of [[], undefined, null, [null, {}, { code: 7 }, { code: '' }]]) {
      const overview = buildCountryOverview(scratched);
      assert.equal(overview.visitedCount, 0, String(scratched));
      assert.equal(overview.countries.length, TOTAL);
    }
  });

  test('the home country counts as visited and is marked', () => {
    const overview = buildCountryOverview([{ code: 'de' }, { code: 'FR' }], { home: 'DE' });
    const germany = overview.countries.find((country) => country.code === 'DE');
    assert.equal(germany.visited, true);
    assert.equal(germany.home, true);
    assert.equal(overview.visitedCount, 2);
    assert.deepEqual(
      overview.countries.filter((country) => country.home).map((country) => country.code),
      ['DE']
    );
    const withoutHome = buildCountryOverview([{ code: 'DE' }]);
    assert.equal(
      withoutHome.countries.some((country) => country.home),
      false
    );
  });

  test('an unscratched home country carries the home mark but is not visited', () => {
    const overview = buildCountryOverview([{ code: 'FR' }], { home: 'DE' });
    const germany = overview.countries.find((country) => country.code === 'DE');
    assert.equal(germany.visited, false);
    assert.equal(germany.home, true);
    assert.equal(overview.visitedCount, 1);
  });

  test('show filters visited and not yet', () => {
    const scratched = [{ code: 'DE' }, { code: 'FR' }];
    const visited = buildCountryOverview(scratched, { show: 'visited' });
    assert.equal(visited.show, 'visited');
    assert.deepEqual(
      visited.countries.map((country) => country.code),
      ['FR', 'DE']
    );
    assert.equal(visited.visitedCount, 2);
    assert.equal(visited.total, TOTAL);

    const notYet = buildCountryOverview(scratched, { show: 'not-yet' });
    assert.equal(notYet.show, 'not-yet');
    assert.equal(notYet.countries.length, TOTAL - 2);
    assert.equal(
      notYet.countries.some((country) => country.visited),
      false
    );
    assert.equal(notYet.visitedCount, 2);
    assert.equal(notYet.total, TOTAL);
  });

  test('an unknown show value falls back to all', () => {
    assert.deepEqual(COUNTRY_FILTERS, ['all', 'visited', 'not-yet']);
    for (const value of [undefined, '', 'all', 'x', ['visited'], 'VISITED']) {
      assert.equal(resolveCountryFilter(value), 'all', JSON.stringify(value));
      const overview = buildCountryOverview([{ code: 'DE' }], { show: value });
      assert.equal(overview.show, 'all', JSON.stringify(value));
      assert.equal(overview.countries.length, TOTAL);
    }
    assert.equal(resolveCountryFilter('visited'), 'visited');
    assert.equal(resolveCountryFilter('not-yet'), 'not-yet');
  });
});

describe('countries page', () => {
  const db = {
    version: '1.2',
    visitsSchema: 2,
    scratched: {
      world: [
        { code: 'de', visits: [{ id: 'de', year: '2020', start: '2020-03-01', end: '2020-03-05', url: '' }] },
        { code: 'FR', visits: [{ id: 'fr', year: '2020', url: '' }] }
      ]
    }
  };
  let app;
  let empty;

  before(async () => {
    app = await startApp({ db, env: { HOME_COUNTRY: 'DE' } });
    empty = await startApp();
  });

  after(async () => {
    await app?.cleanup();
    await empty?.cleanup();
  });

  async function page(base, query = '') {
    const response = await fetch(`${base}/countries${query}`);
    assert.equal(response.status, 200, query);
    return response.text();
  }

  function cards(html) {
    return [...html.matchAll(/<li class="country-card ([^"]+)">([\s\S]*?)<\/li>/g)].map((match) => ({
      state: match[1],
      body: match[2]
    }));
  }

  function card(html, name) {
    return cards(html).find((item) => item.body.includes(`<span class="country-card-name">${name}</span>`));
  }

  test('countries page lists every country with counter and filters', async () => {
    const html = await page(app.base);
    assert.match(html, /<title id="title">Countries<\/title>/);
    assert.match(html, /<h1 id="title">Countries<\/h1>/);
    assert.match(html, new RegExp(`2 of ${TOTAL} visited`));
    assert.equal(cards(html).length, TOTAL);
    assert.match(html, /href="\/countries"/);
    assert.match(html, /href="\/countries\?show=visited"/);
    assert.match(html, /href="\/countries\?show=not-yet"/);
    const visited = cards(await page(app.base, '?show=visited'));
    assert.equal(visited.length, 2);
    assert.equal(cards(await page(app.base, '?show=not-yet')).length, TOTAL - 2);
  });

  test('each filter link marks itself active', async () => {
    const expected = { '': 'All', '?show=visited': 'Visited', '?show=not-yet': 'Not yet', '?show=nope': 'All' };
    for (const [query, label] of Object.entries(expected)) {
      const html = await page(app.base, query);
      const current = [
        ...html.matchAll(/<a class="countries-toggle active"[^>]*aria-current="page"[^>]*>([^<]+)<\/a>/g)
      ];
      assert.deepEqual(
        current.map((match) => match[1]),
        [label],
        query
      );
      assert.match(html, new RegExp(`2 of ${TOTAL} visited`), query);
    }
  });

  test('visited and not yet entries are marked', async () => {
    const html = await page(app.base);
    const germany = card(html, 'Germany');
    const france = card(html, 'France');
    const spain = card(html, 'Spain');
    assert.equal(germany.state, 'country-visited');
    assert.equal(france.state, 'country-visited');
    assert.equal(spain.state, 'country-not-yet');
    for (const visited of [germany, france]) {
      assert.match(visited.body, /class="country-check" aria-hidden="true"/);
      assert.match(visited.body, /<span class="visually-hidden">Visited<\/span>/);
    }
    assert.doesNotMatch(spain.body, /country-check|Visited/);
    assert.match(germany.body, /<span class="country-tag">Home<\/span>/);
    assert.doesNotMatch(france.body, /country-tag/);
    assert.equal((html.match(/class="country-tag"/g) || []).length, 1);
  });

  test('flags load lazily and the page has no script of its own', async () => {
    const html = await page(app.base);
    const images = html.match(/<img [^>]*>/g) || [];
    assert.equal(images.length, TOTAL);
    for (const image of images) {
      assert.match(image, /loading="lazy"/);
      assert.match(image, /alt=""/);
      assert.match(image, /width="48"/);
      assert.match(image, /height="32"/);
    }
    const sources = [...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(sources, ['/js/nav-menu.js', '/js/theme-switch.js']);
    // The one inline script is the layout's theme-init (views/layout.pug), which sets the theme
    // before the first paint; the page adds none of its own.
    const inline = (html.match(/<script(?![^>]*\ssrc=)[^>]*>/g) || []).length;
    assert.equal(inline, 1);
  });

  test('empty visited filter says no countries visited yet', async () => {
    const html = await page(empty.base, '?show=visited');
    assert.match(html, new RegExp(`0 of ${TOTAL} visited`));
    assert.match(html, /No countries visited yet\./);
    assert.equal(cards(html).length, 0);
    assert.equal(cards(await page(empty.base)).length, TOTAL);
  });

  test('navbar links to countries', async () => {
    for (const path of ['/', '/countries']) {
      const html = await (await fetch(`${app.base}${path}`)).text();
      assert.match(html, /<a href="\/history">History<\/a><\/li><li><a href="\/countries">Countries<\/a>/, path);
    }
  });
});
