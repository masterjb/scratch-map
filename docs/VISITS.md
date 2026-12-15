# Visits

A scratched country can hold any number of visits. Coloring is unchanged: a country is scratched when it has an entry, which means it has at least one visit.

## Record

Each entry in `scratched.<map>`:

```json
{
  "code": "FR",
  "year": "2019",
  "url": "https:&#x2F;&#x2F;photos.example&#x2F;jan",
  "visits": [
    {
      "id": "7d6c...",
      "year": "2019",
      "start": "2019-01-05",
      "end": "2019-01-08",
      "url": "https:&#x2F;&#x2F;photos.example&#x2F;jan"
    },
    {
      "id": "a91e...",
      "year": "2019",
      "start": "",
      "end": "",
      "url": ""
    }
  ]
}
```

- `year` on a visit is required only in the sense that a start date fills it in. A visit may be year-only (`start` and `end` empty), including a blank year carried over from older data.
- `start` and `end` are `YYYY-MM-DD` or `""`. `end` without `start` is rejected. `end` must be on or after `start`. `start` without `end` is a one-day visit.
- A year, and the year of a start date, must be from 1900 through ten years after the current year. `POST /scratch` uses that same range. One visit cannot be longer than 1098 days (about three years, including leap days). Totals add unique days by merging ranges, not by listing every day. A year longer than four digits is ignored by history period matching.
- The year is the start date's year when `start` is set. A range that crosses New Year's Day stays on the start year (`2019-12-20`–`2020-01-09` is a 2019 visit).
- The same year may appear on several visits.
- `url` is optional and is stored with the same encoding as a legacy scratch link.
- Entry-level `year` and `url` mirror the earliest visit (oldest year, then earliest start; undated visits in that year come after dated ones). An unmodified 1.2 app ignores `visits` and still shows that one year and link.

The database `version` stays `"1.2"`. Upstream's unreleased develop branch plans to use `"1.3"` for a different shape (`visits[].date` as `MM-DD-YYYY`), so this change uses a separate flag, `visitsSchema: 1`, instead of taking `1.3`.

## Migration

On startup, any scratched entry that has no `visits` array is given one visit copied from its `year` and `url`. Dates are left blank. Existing `year` and `url` are not rewritten. The copy runs once; a later startup sees `visitsSchema: 1` and does nothing.

Before the first conversion that adds visits, the current `db.json` is copied to `db.json.bak-<timestamp>` in `DATA_DIR`. Take your own backup of the Unraid appdata folder as well before upgrading the container.

## `POST /scratch`

The legacy body is unchanged: `type`, `code`, `scratch`, `year`, `url`. Validation messages and status codes are unchanged.

- A new scratch also creates one undated visit for that year and link.
- Updating a country that still has a single undated visit updates that visit and keeps its id.
- Updating a country that already has dates or more than one visit does not change the `visits` array. The posted `year` and `url` are still written onto the entry, as in 1.2.

The map popup uses `POST /scratch` for the first scratch and for removing a country. Adding, editing, and deleting later visits uses `/api/visits/:mapType/:code`.

## Upstream develop format

`utils/visits-compat.js` converts one visit to or from develop's `MM-DD-YYYY` strings. Startup runs that conversion when it finds a 1.3 database: dated visits become `start` and `end`, and `version` is set back to `1.2`. A year-only visit written out as January 1 cannot be read back as undated. A date that does not parse is left unchanged and logged. See `docs/FORK.md` before running an upstream 1.3 image on this fork's data.

## Timeline

`/timeline` lists world-country visits as a journal, grouped by year, with totals for countries, visits, days away, and the longest trip. Under the totals, countries are ranked by days spent. Days inside one country are unique, so overlapping visits are not added twice. A year-only visit counts in the visit total and is marked as undated, and it adds no days. The list shows ten countries until `?ranks=all`. Newest first is the default; `?order=oldest` reverses the years and the dated visits inside each year. Undated visits stay at the bottom of their year either way. Visits with no year at all are grouped under "Undated" after every year. A range is listed under the year it started. Days away are unique calendar days across every country, so overlapping trips do not count the same day twice.

Duration is inclusive. `2019-06-01` through `2019-06-21` is `21 days / 3 weeks`. A start date with no end date is `1 day`. Year-only visits are marked undated and have no duration. Visits on the other maps are not listed.

## Travel history

`/history` is a compact table for forms that ask which countries were visited in a period. Presets are the last 3, 5, 7, or 10 years. A `from` date, and an optional `to` date, replace the preset, so a longer span is a link such as `/history?from=1998-01-01`. The default order is oldest first. A visit that only overlaps the period is included with its real dates. A year-only visit is included when that year meets the period, marked undated, and counted at the top. The page also lists the countries in order of first visit. `/history.csv` uses the same query and returns ISO dates. An invalid period is reported on the page and the last 5 years are shown. The CSV route answers `422` instead of guessing.

## Flags

Timeline cards, the country ranking, and the travel-history table use the same flag. The files in `public/images/flags/` are the 4×3 SVGs from [flag-icons](https://github.com/lipis/flag-icons) 7.8.0, one per world-map code, kept in the repository so the page does not fetch them from a network. They are MIT licensed; the notice is `public/images/flags/LICENSE`. A code with no file is shown as the two-letter badge instead.
