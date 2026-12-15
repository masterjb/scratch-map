# Year bounds, delete confirm, backups

Base: `main` (`04e333f`)
Branch: `cursor/upstream-02-guardrails-8c07`
Compare: https://github.com/ad3m3r5/scratch-map/compare/main...masterjb:scratch-map:cursor/upstream-02-guardrails-8c07

## PR title

Bound visit years, confirm country removal, and rotate database backups

## PR body

`POST /scratch` accepted a year of any length up to five digits, including `0` and `99999`. A year now has to be from 1900 through ten years after the current year, and at most four digits. The same check is in the map popup.

Unchecking Scratched and pressing Yes deleted the country immediately. A second dialog now asks, and says that the saved year and photo link will be deleted.

Before that delete, and again when the newest copy is more than a day old, the app copies `db.json` to `db.json.bak-<timestamp>` in `DATA_DIR`. `BACKUP_KEEP` (default 10) drops older copies. Documented in `docs/INSTALL.md`.

No data migration. Breaking changes: none. A year outside the new range that used to be stored will now get 422.

### How to test

- `npm test`
- Scratch a country, open it, uncheck Scratched, press Yes. The confirm dialog appears. Cancel leaves the country in place.
- `POST /scratch` with year `99` returns 422 and the year-range message. Year `2019` still saves.

Screenshot: the remove-country dialog.
