# One row per visit on the home page

Base: `develop` (`0981e94`)
Branch: `cursor/upstream-03-home-visits-8c07`
Compare: https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-03-home-visits-8c07

## PR title

List every visit on the home page

## PR body

The home page showed one row per country: a visit count and only the latest `MM-DD-YYYY` string. A second trip never appeared. Each visit is now its own row, with that date and its photo link. The visited count matches the rows.

The visit shape is unchanged (`date` and `url`). No migration. Breaking changes: none.

This does not add a new way to record visits. Develop already does that in the map popup.

### How to test

- `npm test`
- Scratch France twice, `06-01-2019 - 06-10-2019` and `08-01-2020`. Home shows two France rows.

Screenshot: home page with both France rows.
