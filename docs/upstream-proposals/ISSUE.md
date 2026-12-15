# Title

Which of these scratch-map additions would you like as pull requests?

# Body

Hello,

I have been using scratch-map and prepared a few small branches on my fork. Nothing is opened as a pull request yet. I would rather send only the ones you want.

`main` (1.2.4) is what I based the two changes on that do not need the 1.3 visit list. `develop` already has multiple visits (`MM-DD-YYYY`, including a range). The other branches sit on `develop` and keep that date string. I am not proposing a different visit schema.

On `main`:

1. A flag for every world-map country on the home page (flag-icons, MIT). Other maps stay without those flags.
   https://github.com/ad3m3r5/scratch-map/compare/main...masterjb:scratch-map:cursor/upstream-01-flags-8c07
2. A plausible year range, a confirm step before a country is removed, and rotating `db.json` backups (`BACKUP_KEEP`, default 10).
   https://github.com/ad3m3r5/scratch-map/compare/main...masterjb:scratch-map:cursor/upstream-02-guardrails-8c07

On `develop`:

3. Reject a visit year outside 1900 through ten years ahead, a reversed range, or a span longer than 1098 days. Confirm before deleting every visit, and keep rotating backups.
   https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-06-date-guards-8c07
4. Home page: one row per visit, instead of only the latest date.
   https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-03-home-visits-8c07
5. `/timeline` with totals and a countries-by-days ranking. Overlapping days are counted once.
   https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-04-timeline-8c07
6. `/history` for a chosen period, with aligned plain text and a CSV that can use `;` for German Excel.
   https://github.com/ad3m3r5/scratch-map/compare/develop...masterjb:scratch-map:cursor/upstream-05-history-8c07

Each branch has its own tests (`npm test`). Happy to retarget the flags or the 1.2 guardrails onto `develop` if you would rather keep everything there.

Which of these should I open?
