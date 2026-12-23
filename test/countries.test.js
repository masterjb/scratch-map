import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildCountryOverview, COUNTRY_FILTERS, resolveCountryFilter } from '../utils/countries.js';
import { worldCodes } from '../utils/home.js';

const TOTAL = Object.keys(worldCodes()).length;

describe('buildCountryOverview', () => {
  test('lists every world map country sorted by name', () => {
    const overview = buildCountryOverview([]);
    assert.equal(TOTAL, 213);
    assert.equal(overview.total, 213);
    assert.equal(overview.countries.length, 213);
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
    assert.equal(overview.total, 213);
    assert.equal(overview.countries.length, 213);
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
    assert.equal(overview.total, 213);
  });

  test('no scratched list means nothing visited', () => {
    for (const scratched of [[], undefined, null, [null, {}, { code: 7 }, { code: '' }]]) {
      const overview = buildCountryOverview(scratched);
      assert.equal(overview.visitedCount, 0, String(scratched));
      assert.equal(overview.countries.length, 213);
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

  test('a home country that is not scratched stays not visited', () => {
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
    assert.equal(visited.total, 213);

    const notYet = buildCountryOverview(scratched, { show: 'not-yet' });
    assert.equal(notYet.show, 'not-yet');
    assert.equal(notYet.countries.length, 211);
    assert.equal(
      notYet.countries.some((country) => country.visited),
      false
    );
    assert.equal(notYet.visitedCount, 2);
    assert.equal(notYet.total, 213);
  });

  test('an unknown show value falls back to all', () => {
    assert.deepEqual(COUNTRY_FILTERS, ['all', 'visited', 'not-yet']);
    for (const value of [undefined, '', 'all', 'x', ['visited'], 'VISITED']) {
      assert.equal(resolveCountryFilter(value), 'all', JSON.stringify(value));
      const overview = buildCountryOverview([{ code: 'DE' }], { show: value });
      assert.equal(overview.show, 'all', JSON.stringify(value));
      assert.equal(overview.countries.length, 213);
    }
    assert.equal(resolveCountryFilter('visited'), 'visited');
    assert.equal(resolveCountryFilter('not-yet'), 'not-yet');
  });
});
