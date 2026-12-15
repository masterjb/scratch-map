# Plausible dates, delete confirm, backups

Base: `develop` (`0981e94`)
Branch: `cursor/upstream-06-date-guards-8c07`
Compare: https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-06-date-guards-8c07

## PR title

Reject implausible visit dates and confirm a full delete

## PR body

`POST /scratch` accepted any real `MM-DD-YYYY` range, including `01-01-0100 - 12-31-9999`. A year now has to be from 1900 through ten years after the current year (`TZ` is used for that year). The end must be on or after the start. One visit cannot be longer than 1098 days (about three years, including leap days). The 422 message says which rule failed.

Unchecking the scratched box and confirming the popup deleted every visit with no second question. The popup now asks and names the number of visits.

Before that delete, and about once a day, the app copies `db.json` to `db.json.bak-<timestamp>`. `BACKUP_KEEP` (default 10) drops older copies. The existing `db.v1.2.backup` migration file is unchanged. Documented in `docs/INSTALL.md`.

No migration. Breaking changes: none. A date that used to be stored and is outside these limits will now get 422.

### How to test

- `npm test`
- `POST /scratch` with `01-01-0100 - 12-31-9999` returns 422. `06-01-2019 - 06-21-2019` still saves.
- Open a country that has two visits, uncheck scratched, and press Yes. The dialog says 2 visits. Cancel leaves them in place.

This branch does not change the date format. It only refuses values the current checker treated as valid.
