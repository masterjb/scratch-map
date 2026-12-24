// Countries overview (page /countries, docs/VISITS.md): every country of the world map, A to Z,
// marked visited or not yet.
//
// Visited means scratched on the world map, nothing else. The home country is not left out here,
// unlike in the trip totals (utils/timeline.js): living there is having been there, so a scratched
// home country is visited. The home mark follows HOME_COUNTRY alone, so the home country carries it
// whether it is scratched or not; an unscratched one still stays not visited, because visited shows
// what is stored, not what is configured.
//
// Only world map codes count (utils/codes/world.json): the flags and HOME_COUNTRY exist for the
// world map only, and a stored code that is not on that map has no place in the grid. Stored codes
// are compared through normalizeCode, so older or hand-edited data in any case or with spaces is
// still found.
import { flagSrc } from './flags.js';
import { isHomeCode, normalizeCode, worldCodes } from './home.js';

export const COUNTRY_FILTERS = ['all', 'visited', 'not-yet'];

// The `show` query value, or 'all' for anything else (a typo, an array from a repeated key).
export function resolveCountryFilter(value) {
  return typeof value === 'string' && COUNTRY_FILTERS.includes(value) ? value : 'all';
}

export function buildCountryOverview(scratched, { home = '', show = 'all', names = worldCodes() } = {}) {
  const visitedCodes = new Set();
  for (const entry of Array.isArray(scratched) ? scratched : []) {
    const code = normalizeCode(entry && entry.code);
    if (code !== '') visitedCodes.add(code);
  }

  const all = Object.entries(names)
    .map(([code, name]) => ({
      code,
      name,
      flag: flagSrc(code),
      visited: visitedCodes.has(code),
      home: isHomeCode(code, home)
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.code.localeCompare(b.code));

  const filter = resolveCountryFilter(show);
  const countries =
    filter === 'visited'
      ? all.filter((country) => country.visited)
      : filter === 'not-yet'
        ? all.filter((country) => !country.visited)
        : all;

  return {
    countries,
    visitedCount: all.filter((country) => country.visited).length,
    total: all.length,
    show: filter
  };
}
