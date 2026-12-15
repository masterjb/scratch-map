# Fork notes

This repository is Johann's fork of [ad3m3r5/scratch-map](https://github.com/ad3m3r5/scratch-map). Application behavior is described in [VISITS](./VISITS.md). This page is only about running the fork and taking upstream updates.

## Image

After a push to `main` passes tests, GitHub Actions publishes:

- `ghcr.io/masterjb/scratch-map:latest`
- `ghcr.io/masterjb/scratch-map:1.2.4` (the `version` in `package.json`)
- `ghcr.io/masterjb/scratch-map:sha-<commit>`

Pull requests run the tests and do not push an image. The workflow file is `.github/workflows/fork-ci.yaml`. It does not log in to Docker Hub.

GitHub Container Registry packages are private until you change them. Unraid can pull a private image only if the Docker client is logged in. For a home server, open the package (Package settings → Change visibility → Public) after the first successful publish: `https://github.com/masterjb/scratch-map/pkgs/container/scratch-map`

## Unraid

Back up the appdata folder that holds `db.json` before changing the image. Stop the container, copy that directory somewhere else, then start again only after the copy finishes.

In the existing scratch-map template, change the repository from `ad3m3r5/scratch-map` to `ghcr.io/masterjb/scratch-map` and the tag to `latest`, or pin `1.2.4` or a `sha-` tag. Leave the port, `DATA_DIR`, and the appdata volume as they are.

On the first start, an old `{code, year, url}` database is converted in place. The previous file is kept beside it as `db.json.bak-<timestamp>`. The same backup runs before a country or a visit is deleted, and again when the newest backup is more than a day old. `BACKUP_KEEP` (default `10`) is how many of those files to retain in `DATA_DIR`. The database `version` stays `1.2`.

## Upstream Docker Hub workflows

`main.yaml`, `develop.yaml`, `debug.yaml`, `pr.yaml`, and `buildx-debug.yaml` are upstream's. They are not edited here, so a later merge does not have to reconcile them. On this fork, disable them in the Actions tab (open the workflow, then Disable workflow). `main.yaml` and `develop.yaml` push to Docker Hub and fail without `DOCKERHUB_TOKEN`. `pr.yaml` only builds, but it runs a multi-arch image build on every pull request.

## Merging upstream

```
git remote add upstream https://github.com/ad3m3r5/scratch-map.git
git fetch upstream
git checkout main
git merge upstream/main
git push origin main
```

New behavior lives in its own files (`utils/visits.js`, `utils/visits-migrate.js`, `utils/visits-compat.js`, `utils/timeline.js`, `controllers/visits.js`, `public/js/visits-popup.js`, `public/css/visits.css`, `public/css/timeline.css`, `views/timeline.pug`, `test/`). Upstream files touched on purpose are `utils/database.js`, `controllers/index.js`, `routes/index.js`, `public/js/scratch.js`, `views/map.pug`, `views/includes/navbar.pug`, `package.json`, `README.md`, and `docs/CHANGELOG.md`.

Do not merge upstream `develop`. That branch is an unreleased 1.3 with a different visit shape (`MM-DD-YYYY` strings, database version `1.3`). This fork keeps version `1.2` and uses `visitsSchema: 1` so the two do not collide. `utils/visits-compat.js` can convert a visit either way; startup does not run that conversion. If upstream later releases its own multi-visit format, convert deliberately instead of letting the two writers share one `db.json`.
