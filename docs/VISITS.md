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
      "url": "https:&#x2F;&#x2F;photos.example&#x2F;jan",
      "type": "stay",
      "comment": "Paris and Lyon"
    },
    {
      "id": "a91e...",
      "year": "2019",
      "start": "2019-07-01",
      "end": "2019-07-01",
      "url": "",
      "type": "transit",
      "comment": ""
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
- `type` is `stay` or `transit`. `stay` is the default and is labeled Stay. `transit` is labeled Passing through: a drive through the country without staying. Any other value is rejected. There are no further types.
- `comment` is optional plain text. It is trimmed, internal whitespace is collapsed, and it cannot be longer than 200 characters. It is stored as text. Pages escape it, and it is never rendered as HTML. An empty string means there is no comment.
- Entry-level `year` and `url` mirror the earliest visit (oldest year, then earliest start; undated visits in that year come after dated ones). An unmodified 1.2 app ignores `visits` and still shows that one year and link.

The database `version` stays `"1.2"`. Upstream's unreleased develop branch plans to use `"1.3"` for a different shape (`visits[].date` as `MM-DD-YYYY`), so this change uses a separate flag, `visitsSchema`, instead of taking `1.3`. `visitsSchema: 1` means every scratched entry has a `visits` array. `visitsSchema: 2` means every visit in that shape also has `type` and `comment`.

## Migration

On startup, any scratched entry that has no `visits` array is given one visit copied from its `year` and `url`. Dates are left blank. That visit is a stay with no comment. Existing `year` and `url` are not rewritten. An entry whose `visits` list is empty but that has its own `year` or `url` (hand-edited data; the app never writes one) gets the same one visit, so it can be edited and deleted like any other. An empty entry with neither stays as it is.

A visit that already exists and has no `type` becomes `stay`. A visit with no `comment` gets `""`. A comment that is only whitespace becomes `""`. A stored comment longer than 200 characters is clipped to 200. A visit upstream could not convert (it still has `date` and no `start` or `year`) is left unchanged. The copy runs once; a later startup sees `visitsSchema: 2` and does nothing unless a visit is still missing a valid type or comment, or an entry still has an empty `visits` list next to its own `year` or `url`.

Before that rewrite, the current `db.json` is copied to `db.json.bak-<timestamp>` in `DATA_DIR`. `BACKUP_KEEP` still drops older copies. Take your own backup of the Unraid appdata folder as well before upgrading the container.

## `POST /scratch`

The legacy body is unchanged: `type`, `code`, `scratch`, `year`, `url`. Validation messages and status codes are unchanged.

- A new scratch also creates one undated stay for that year and link, with no comment.
- Updating a country that still has a single undated visit updates that visit's year and link and keeps its id, type, and comment.
- Updating a country that already has dates or more than one visit does not change the `visits` array. The posted `year` and `url` are still written onto the entry, as in 1.2.

`GET`, `POST`, and `PUT /api/visits` include `type` and `comment`. An omitted type is `stay`. An omitted comment is stored as `""`. An unknown type, or a comment longer than 200 characters, answers `422` and writes nothing. The server checks this again even when the form already limited the field.

The map popup posts a new visit, including the first scratch, to `/api/visits`. Removing a country still uses `POST /scratch`.

## Upstream develop format

`utils/visits-compat.js` converts one visit to or from develop's `MM-DD-YYYY` strings. Startup runs that conversion when it finds a 1.3 database: dated visits become `start` and `end`, and `version` is set back to `1.2`. A year-only visit written out as January 1 cannot be read back as undated. A date that does not parse is left unchanged and logged. See `docs/FORK.md` before running an upstream 1.3 image on this fork's data.

## Timeline

`/timeline` lists visits for one map as a journal, grouped by year, with totals for countries, visits, days away, and the longest trip. Under the totals, countries are ranked by days spent. Days inside one country are unique, so overlapping stays are not added twice. A year-only visit counts in the visit total and is marked as undated, and it adds no days. The list shows ten countries until `?ranks=all`. Newest first is the default; `?order=oldest` reverses the years and the dated visits inside each year. Undated visits stay at the bottom of their year either way. Visits with no year at all are grouped under "Undated" after every year. A range is listed under the year it started. Days away are unique calendar days across every country, so overlapping trips do not count the same day twice.

Passing through is listed on its own card, with a dashed marker and its comment. The card shows the dates and does not show a day count. Days away and the longest trip ignore those visits, including when a drive-through is longer than any stay or overlaps one. The visit total still includes them. Countries counts every country with at least one visit, including a country you only passed through: it is scratched on the map, so it counts as a country and shows in the ranking with no days. A country that also has a stay is ranked on the stay days only.

Duration is inclusive. `2019-06-01` through `2019-06-21` is `21 days / 3 weeks`. A start date with no end date is `1 day`. Year-only visits are marked undated and have no duration. Visits on the other maps are not listed.

## Travel history

`/history` is a compact table for forms that ask which countries were visited in a period. Presets are the last 3, 5, 7, or 10 years. A `from` date, and an optional `to` date, replace the preset, so a longer span is a link such as `/history?from=1998-01-01`. The default order is oldest first. A visit that only overlaps the period is included with its real dates. A year-only visit is included when that year meets the period, marked undated, and counted at the top. Passing through is included, with a Type column (`Stay` or `Passing through`) and a Comment column. The Days column is that visit's own length, not the timeline total. The page also lists the countries in order of first visit. `/history.csv` uses the same query and returns ISO dates, the full comment, and the same formula-injection guard as the other cells (a comment is quoted when it contains the separator, a quote, or a line break). The plain-text copy adds the same two columns. A comment longer than 40 characters is shortened there with an ellipsis so the columns still line up; the HTML table and the CSV keep the full text. An invalid period is reported on the page and the last 5 years are shown. The CSV route answers `422` instead of guessing.

The home page and the share page list every visit. A drive-through is marked Passing through, and the comment is shown as text.

## Home country

Set `HOME_COUNTRY` to a two-letter code from `utils/codes/world.json` (for example `DE`, any case; see [INSTALL](./INSTALL.md)) to name your home country. Days at home are not travel, so on the world map timeline its visits add nothing to Countries, Visits, Days away, or the longest trip, and it has no row in Countries by days. Its cards stay in the journal with a Home country tag, and a note under the totals names it. Days in other countries are counted as before, also when a home stay overlaps them.

The travel history keeps home-country visits, because a form may ask for them. The table marks them with a Home country tag, the country list names it as `Germany (home country)`, and the CSV and the plain-text copy write the type as `Stay (home country)` or `Passing through (home country)`. The other maps ignore the setting. It is configuration, not data: `db.json` does not change, and removing the variable brings back the old totals. An unknown code is logged once at startup and ignored, so the note under the timeline totals is missing then.

## Countries overview

`/countries` lists every country of the world map (`utils/codes/world.json`, 213 today) from A to Z as a grid of flags, with a counter such as `12 of 213 visited` above it. A country is visited when it is scratched on the world map; its flag is in full colour with a check mark. The others show a grey, dimmed flag, and their name stays fully readable. The home country is not left out here: it always carries a Home tag, and it counts as visited when it is scratched; when it is not scratched it stays not visited. The links All, Visited and Not yet filter the grid (`/countries`, `/countries?show=visited`, `/countries?show=not-yet`); any other `show` value shows all. The page needs no JavaScript and changes no data.

## Flags

Timeline cards, the country ranking, and the travel-history table use the same flag. The files in `public/images/flags/` are the 4×3 SVGs from [flag-icons](https://github.com/lipis/flag-icons) 7.8.0, one per world-map code, kept in the repository so the page does not fetch them from a network. They are MIT licensed; the notice is `public/images/flags/LICENSE`. A code with no file is shown as the two-letter badge instead.
