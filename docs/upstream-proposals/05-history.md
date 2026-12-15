# Travel history

Base: `develop` (`0981e94`)
Branch: `cursor/upstream-05-history-8c07`
Compare: https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-05-history-8c07

## PR title

Add a travel-history page for a chosen period

## PR body

`/history` lists visits inside a period for forms that ask where you have been. Presets are the last 3, 5, 7, and 10 years, and the page also accepts `from` and `to` as `YYYY-MM-DD` (the date inputs). The table still shows `MM-DD-YYYY`. A trip that starts before the period or ends after it is included, with its real dates and a short note.

A visit with an empty date is counted at the top and left out of the table, because develop does not keep a year once the date is blank.

Plain text pads Country, Year, From, To, and Days with spaces. Copy uses the clipboard, and falls back to a hidden textarea when the page is plain HTTP. CSV is RFC 4180. `?sep=;` writes semicolons and a UTF-8 BOM for German Excel. A cell that starts with `=`, `+`, `-`, `@`, tab, or CR is prefixed with a quote.

`?map=` works the same way as on the timeline. Today follows `TZ` (set `TZ=Europe/Berlin` on Unraid).

No new fields. No migration. Breaking changes: none.

### How to test

- `npm test`
- Add Thailand `06-01-2018 - 06-03-2018` and an empty date, plus France in June 2019. Open `/history?from=2018-01-01&to=2019-12-31`. Both dated trips are listed, and the empty one is only in the undated count.
- `/history.csv?sep=;` starts with a UTF-8 BOM and uses semicolons.

Screenshot: history for 2018–2019 with the map tabs and the Excel link.
