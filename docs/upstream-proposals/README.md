# Upstream proposals for ad3m3r5/scratch-map

Nothing here has been opened on `ad3m3r5/scratch-map`. These texts are ready to paste after Johann says which ones to send.

## Which base, and why

`main` is 1.2.4 (`04e333f`, November 2026). That is the line the maintainer releases.

`develop` is 1.3.0 (`0981e94`, 29 November 2024, `merge feature/multivisit`). It already stores several visits per country as `visits[].date` in `MM-DD-YYYY` or `MM-DD-YYYY - MM-DD-YYYY`, and its migration turns a 1.2 year into `01-01-YYYY` and drops `year` and `url`. It has not moved since 2024.

A second visit schema on `main` would collide with that unreleased work, so the visit pages are based on `develop` and keep that date string. Flags and the 1.2 guardrails do not need visits, so they are based on `main` and can ship without waiting for 1.3.

Not proposed, on purpose:

- Replacing `visits[].date` with the fork's `{year, start, end}` ISO records.
- Restoring year-only visits. Develop already turns a bare year into January 1.
- Fork CI, GHCR tags, `docs/FORK.md`, and fork-only README notes.

`utils/visit-dates.js` is copied into the timeline, history, and date-guard branches so each pull request stands alone. The file text matches. If more than one of those three is merged, take the date-guard branch first and rebase the other two; the overlap in that file should be the same lines.

## Order

| # | Branch | Base | Depends on | Diff |
| --- | --- | --- | --- | --- |
| 1 | `cursor/upstream-01-flags-8c07` | `main` | none | 223 files, +8308/−3 (213 SVGs) |
| 2 | `cursor/upstream-02-guardrails-8c07` | `main` | none | 9 files, +156/−7 |
| 3 | `cursor/upstream-06-date-guards-8c07` | `develop` | none | 9 files, +233/−28 |
| 4 | `cursor/upstream-03-home-visits-8c07` | `develop` | none | 5 files, +66/−14 |
| 5 | `cursor/upstream-04-timeline-8c07` | `develop` | none; shares `visit-dates.js` with 3 and 6 | 10 files, +444/−1 |
| 6 | `cursor/upstream-05-history-8c07` | `develop` | none; shares `visit-dates.js` with 3 and 5 | 11 files, +613/−1 |

Compare links and paste-ready titles are in the files next to this one. The overview issue is `ISSUE.md`.

## Tests

Each branch adds `"test": "node --test test/*.test.js"`. `npm test` passed on all six branches (14 tests total). Upstream had no test script; no new dependencies were added.
