# Fork notes

This repository is Johann's fork of [ad3m3r5/scratch-map](https://github.com/ad3m3r5/scratch-map). Application behavior is described in [VISITS](./VISITS.md). This page is only about running the fork and taking upstream updates.

## Image

After a push to `main` passes tests, GitHub Actions publishes an amd64 image:

- `ghcr.io/masterjb/scratch-map:latest`
- `ghcr.io/masterjb/scratch-map:sha-<commit>`
- `ghcr.io/masterjb/scratch-map:1.2.4` only when `package.json` `version` changed on that push, or when the push is a git tag

Pull requests run the tests. A branch push that is not `main` does not run this workflow again, so a pull request is not tested twice. The workflow does not build arm images. The workflow file is `.github/workflows/fork-ci.yaml`. It does not log in to Docker Hub.

On Unraid, pin a `sha-` tag when you want the container to stay on the build you installed. `latest` moves on every push to `main`. The `sha-` tag is the commit that built that image, so it does not get overwritten.

GitHub Container Registry packages are private until you change them. Unraid can pull a private image only if the Docker client is logged in. For a home server, open the package (Package settings → Change visibility → Public) after the first successful publish: `https://github.com/masterjb/scratch-map/pkgs/container/scratch-map`

## Unraid

Back up the appdata folder that holds `db.json` before changing the image. Stop the container, copy that directory somewhere else, then start again only after the copy finishes.

In the existing scratch-map template, change the repository from `ad3m3r5/scratch-map` to `ghcr.io/masterjb/scratch-map` and the tag to `latest`, or pin `1.2.4` or a `sha-` tag. Leave the port, `DATA_DIR`, and the appdata volume as they are. Set `TZ=Europe/Berlin` (or your zone) on the container. "Today" on the history page uses that zone, not UTC.

On the first start, an old `{code, year, url}` database is converted in place. The previous file is kept beside it as `db.json.bak-<timestamp>`. The same backup runs before a country or a visit is deleted, and again when the newest backup is more than a day old. `BACKUP_KEEP` (default `10`) is how many of those files to retain in `DATA_DIR`. The database `version` stays `1.2`.

## Upstream Docker Hub workflows

`main.yaml`, `develop.yaml`, `debug.yaml`, `pr.yaml`, and `buildx-debug.yaml` are upstream's. They are not edited here, so a later merge does not have to reconcile them. On this fork, disable them in the Actions tab (open the workflow, then Disable workflow). `main.yaml` and `develop.yaml` push to Docker Hub and fail without `DOCKERHUB_TOKEN`. `pr.yaml` only builds, but it runs a multi-arch image build on every pull request.

## Lint, formatting and commit messages

`npm run check` runs ESLint, the Prettier check and the tests; CI runs the same three steps. Run it before every commit.

- ESLint (`eslint.config.js`) lints every file with the recommended rules. Files that come from upstream are checked for errors only, so they are not rewritten for style. The browser scripts share page-level names; they are listed in `PAGE_GLOBALS` there.
- Prettier (`.prettierrc.json`) formats only the fork's own `.js` and `.css` files. `.prettierignore` lists them; upstream files, vendored libraries, views, maps and docs keep their style so upstream merges stay small. Add a new fork-only file to `.prettierignore`.
- `test/neutral-wording.test.js` fails when a tracked file names a planning tool or a coding assistant, and the `commit-msg` hook in `.githooks/` refuses a commit message that names a planning tool. Both read the word list from `scripts/neutral-terms.js`, where the words are stored as SHA-256 digests. Use neutral wording such as "planning notes" or "project rules". `npm install` (or `yarn install`) points git at `.githooks/` through the `prepare` script; it skips this where there is no `.git`, as in the Docker build.

## Colour theme

Colours come from tokens in `public/css/theme.css` (light and dark variant side by side); the navbar switch stores Auto, Light or Dark in the browser. In upstream files only colour values were swapped for `var(...)` references, and the navbar got the switch, so a merge conflict there is usually a colour value: keep the token. Why and how: `docs/decisions/0001-dark-mode-theming.md`. SweetAlert2 dialogs and toasts take their colours from the `.swal2-popup` rule in `public/css/visits.css`; the inline `confirmButtonColor` / `denyButtonColor` options in `public/js/scratch.js` were removed on purpose, because inline colours beat the theme. Keep them out when merging upstream.

## Merging upstream

```
git remote add upstream https://github.com/ad3m3r5/scratch-map.git
git fetch upstream
git checkout main
git merge upstream/main
git push origin main
```

New behavior lives in its own files (`utils/visits.js`, `utils/visits-migrate.js`, `utils/visits-compat.js`, `utils/timeline.js`, `utils/history.js`, `utils/home.js`, `utils/countries.js`, `controllers/visits.js`, `controllers/history.js`, `controllers/countries.js`, `public/js/visits-popup.js`, `public/css/visits.css`, `public/css/timeline.css`, `public/css/countries.css`, `public/css/theme.css`, `public/js/theme-init.js`, `public/js/theme-switch.js`, `public/js/nav-menu.js`, `views/timeline.pug`, `views/countries.pug`, `test/`, `scripts/`, `.githooks/`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`). Upstream files touched on purpose are `utils/database.js`, `utils/globals.js` (the `HOME_COUNTRY` block), `controllers/index.js`, `routes/index.js`, `public/js/scratch.js`, `public/css/style.css`, `public/css/map.css`, `views/layout.pug`, `views/map.pug`, `views/includes/navbar.pug`, `package.json`, `yarn.lock`, `README.md`, `docs/INSTALL.md` (the `HOME_COUNTRY` entry), and `docs/CHANGELOG.md`.

Do not merge upstream `develop`. That branch is an unreleased 1.3 with a different visit shape (`visits[].date` as `MM-DD-YYYY`, database version `1.3`, and no entry `year` or `url`). This fork keeps version `1.2` and uses `visitsSchema: 2`.

On startup, a database that is already in that 1.3 shape is converted in place. A dated visit becomes `{year, start, end, url}` without dropping the dates. A visit upstream stored as January 1 because it had no exact date cannot be told apart from a real January 1, so that case is not recovered as "no exact dates". A date that does not parse is left as-is and a warning is logged. Copy `db.json` first if you want the 1.3 file unchanged.

Do not point the upstream 1.3 image at this fork's `db.json`. That image drops `year` and `url` and rewrites visits into its own shape. Back up `DATA_DIR` before trying an upstream image, and keep the backup outside the container. The rolling copies from `BACKUP_KEEP` are the files to restore from.
