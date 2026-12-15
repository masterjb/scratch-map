# Timeline

Base: `develop` (`0981e94`)
Branch: `cursor/upstream-04-timeline-8c07`
Compare: https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-04-timeline-8c07

## PR title

Add a timeline of visits with day totals

## PR body

`/timeline` reads the visits develop already stores. It groups them by the year the trip started, newest or oldest first. Totals are countries, visits, days away, and the longest trip. A ranking lists countries by unique days.

A range is `MM-DD-YYYY - MM-DD-YYYY`. Overlapping and touching days are merged, so a day in two trips counts once, and a long range is not expanded into a list of days. `?map=` selects another map. The default is world. An unknown map name says so and shows the world list.

Dates stay in `MM-DD-YYYY`. No new fields. No migration. Breaking changes: none.

`utils/visit-dates.js` is also in the history and date-guard branches, with the same text, so this pull request does not require those.

### How to test

- `npm test`
- Add France `06-01-2019 - 06-21-2019` and `01-05-2019 - 01-08-2019`, and Spain `12-20-2019 - 01-09-2020`. Open `/timeline`. France ranks above Spain on total days. Spain's cross-year trip stays under 2019.
- `/timeline?map=united-states-of-america` shows that map only.

Screenshot: timeline with the four totals and the 2019 list.
