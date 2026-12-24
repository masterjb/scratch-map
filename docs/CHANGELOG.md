# Changelog

This changelog will be based on the syntax provided by [keep a changelog](https://keepachangelog.com/)

## Table of Contents
  - [README](../README.md)
  - Changes
    - [Unreleased](#unreleased---tbd)
    - [1.2.9](#129---2026-12-24)
    - [1.2.8](#128---2026-12-23)
    - [1.2.7](#127---2026-12-22)
    - [1.2.6](#126---2026-12-22)
    - [1.2.5](#125---2026-12-22)
    - [1.2.4](#124---2026-11-08)
    - [1.2.3](#123---2024-12-08)
    - [1.2.2](#122---2024-11-27)
    - [1.2.1](#121---2024-11-26)
    - [1.2.0](#120---2024-11-26)
    - [1.1.12](#1112---2023-11-23)

## [Unreleased] - TBD

### Planned
- Authentication
  - Local
  - OAuth2
- Full date-picker rather than just "Year"

## [1.2.9] - 2026-12-24

### Fixed
- Navbar menu button below 1280 px: named "Menu" for screen readers, announces open or closed, and Tab goes from it into the open menu
- No line under the navbar while the menu is closed
- The menu opens without sliding when the system asks for reduced motion, and its colours fade again on a theme change
- Menu button breakpoint checked with a wider font than Lucida Grande: the row fits at 1280 px, the breakpoint stays
- A country stored with spaces around its code (for example ` fr ` in older or hand-edited data) is shown visited on /countries, and its visits can be added, edited and deleted; adding one no longer creates a second entry for the same country
- A country stored twice (for example ` fr ` and `FR`) shows the visits of both entries in the visits popup, and each of them can be edited and deleted
- Deleting the last visit of a country stored in two entries now removes an empty second entry too, so the countries overview no longer counts it; a second entry that still carries its own year or photo link is kept, and the country stays scratched
- A country entry with its own year or photo link but an empty visit list (hand-edited data) becomes a visit at startup, so it can be edited and deleted and a new visit no longer overwrites it
- The visit list in the map popup and the timeline show a photo link only for an http, https or ftp address and escape it, so a hand-edited link in the database cannot run script

### Changed
- Dialogs and toasts: the keyboard focus ring on buttons and fields follows the theme (a gap, then a ring in the text colour, like the visits popup) instead of SweetAlert2's blue or button-coloured ring
- Dialogs: Cancel buttons have an outline, so they stand out from the dark dialog background

## [1.2.8] - 2026-12-23

### Added
- Countries overview at `/countries`: every world map country A to Z as a flag grid
  - Visited countries in full colour with a check mark, the others dimmed; the home country counts as visited
  - Counter "N of 213 visited" and the filters All, Visited and Not yet, without JavaScript
  - See [VISITS](./VISITS.md#countries-overview)

### Fixed
- Navbar no longer overflows: with the Countries link the row overflowed from 768 up to about 1336 px; tighter link spacing, and the menu button now shows below 1280 px (before: below 768 px)
- The closed navbar menu below 1280 px no longer takes keyboard focus

## [1.2.7] - 2026-12-22

### Added
- Home country: set `HOME_COUNTRY` (for example `DE`) and its visits no longer count as travel
  - Timeline totals and Countries by days leave it out; its cards carry a Home country tag
  - The travel history keeps its visits and marks them, also in the CSV and the plain-text copy
  - World map only; see [VISITS](./VISITS.md#home-country)
  - Stored country codes match the home country in any letter case

## [1.2.6] - 2026-12-22

### Fixed
- Dark mode: the countdown bar of the map page toasts was invisible on the dark toast; it now follows the theme

## [1.2.5] - 2026-12-22

### Added
- Dark mode
  - Every page follows the system theme; the navbar switch picks Auto, Light, or Dark and remembers it in the browser
  - No light flash on load; printing is always light
  - Map, popups, dialogs, toasts, timeline, history, and the share page use one set of colour tokens (`public/css/theme.css`)
  - Browsers without `light-dark()` (before Safari 17.5, Chrome 123, Firefox 120) get the light theme
  - Tests keep every colour in `theme.css` and check WCAG AA contrast in both themes
  - See [decision 0001](./decisions/0001-dark-mode-theming.md)
- A visit can be a Stay or Passing through, and it can have a short comment
  - Passing through is a drive through a country. It is listed everywhere a visit is listed, and it still counts as a country
  - Days away, the longest trip, and the countries-by-days totals leave it out
  - History, its plain-text copy, and the CSV add Type and Comment columns
  - Existing visits become stays with no comment (`visitsSchema: 2`, same `db.json` backup)
  - The country popup uses one size for the year, dates, type, comment, and link fields
  - See [VISITS](./VISITS.md)
- Multiple visits per scratched country
  - Each visit stores a year, an optional `YYYY-MM-DD` start/end, and its own photo link
  - The same year can be used more than once
  - Existing `{code, year, url}` data is migrated on startup (timestamped `db.json` backup, database version stays `1.2`)
  - Travel timeline at `/timeline` for world-country visits, grouped by year, with trip totals and a ranking of countries by days away
  - Travel history at `/history` for a chosen period, with a plain table, copy, CSV, and print view
  - A flag for every world-map country on the timeline, ranking, and travel history. A country code badge is used when no flag file exists.
  - See [VISITS](./VISITS.md)

### Fixed
- Visit dates are limited to 1900 through ten years ahead, and one visit cannot run longer than 1098 days. Day totals merge ranges instead of listing every day.
- Removing a scratched country asks first and says how many visits will be deleted. `db.json` is copied before a delete and about once a day. `BACKUP_KEEP` (default 10) drops older copies.
- Timeline, ranking, and history can show any map (`?map=`). Flags stay on the world map.
- The home page and the share page list every visit, with its year, dates, and link.
- History copy works over plain HTTP. A year-only visit keeps its year. CSV can use `;` for German Excel, and formula-like cells are quoted.
- An upstream 1.3 database is converted on startup. The first scratch with dates is one request. "Today" follows the container `TZ`.

### Changed
- Light theme colours adjusted for contrast: map labels are dark instead of white, card and flag borders are one shade, secondary visit text is darker, and dialog buttons use the theme's green, red, and grey

## [1.2.4] - 2026-11-08

### Added
- Italian Map
- Docker `HEALTHCHECK`
- Autofit map to screen

### Changed
- Base image bumped to Node 22 and Alpine 3.23
- Updated packages in `package.json`
- `.dockerignore` excludes `data`, `.env`, `.github`, `docs`, and `compose.yaml`
- Dockerfile installs dependencies first faster caching
- Updating GitHub Actions dependencies and added build caching
- Change home page dropdown icon

### Fixed
- Fixed 404 response code
- Leading and trailing whitespace is trimmed from the year and photo album link
- Photo album links on the home page now render correctly
- Zoom buttons now use the same max zoom as scrolling
- Year validation consistency with length limit message
- Update broken links in documentation pages
- Popups were not visible when fullscreen was enabled

## [1.2.3] - 2024-12-08

### Fixed
- Rendering some symbols of Links/URLs on the index page was broken due to the hex encoding for input sanitization introduced in 1.2.0. The Pug template was adjusted to fix this. Mentioned in [issue #30](https://github.com/ad3m3r5/scratch-map/issues/30)

## [1.2.2] - 2024-11-27

### Fixed
- Reordered imports on `server.js` for `dotenv` to work properly
- Removed duplicate typo in `scratch.js`

## [1.2.1] - 2024-11-26

### Fixed
- Updated validator.js to load locally

## [1.2.0] - 2024-11-26

This release includes a breaking change noted below.

### Added
- View-only page using `/view/:map` URL path
  - Enabled with `ENABLE_SHARE` environment variable
  - Button provided on `/map/:map` page to create and copy link
- Public GitHub Actions - these were previously in a private repository for debugging
- Environment variable `LOG_LEVEL`
- Express/Node now listen for `SIGTERM` and `SIGINT` for better shutdown processes
- Fullscreen button for map view

### Changed
- BREAKING: Renamed `DBLOCATION` environment variable to `DATA_DIR`
  - Update your `docker run` command, `compose.yaml` file, or other applications environment variable locations
  - Although it is labeled as breaking, there is currently a remap for backwards compatibility
- Database attributes `countries` and `states` have been changed to `world` and `united-states-of-america`
  - The db.json file should be automatically updated for you, including the db version label
- Moved from `npm` to `yarn` due to performance inconsistencies
- Docs are more organized
- Base Docker image to bump Node and Alpine versions
- Dockerfile logic to update alpine packages with apk
- `console.log` has been replaced with `console.info` and `console.debug` to match `LOG_LEVEL`
- json code files moved to subdirectory under `utils/`
- Updated primary packages in `package.json`

### Fixed
- There was an XSS vulnerability with the URL input for a photo album. This was fixed with input sanitization and validation. Discovered by [l4rm4nd](https://github.com/l4rm4nd)
- The map had an issue where dragging and releasing on the same entity would cause a click event. A timeout has been added to decrease the chance of that.

## [1.1.12] - 2023-11-23

This is a placeholder for the already-released 1.1.12 and previous versions.
