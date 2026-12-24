# 0001: Dark mode through semantic colour tokens with `light-dark()`

- Status: accepted
- Date: 2026-12-17

## Context

The fork gets a dark mode. Every page follows the system theme by default; a switch (Auto, Light,
Dark) overrides it per browser. Print stays light. Before this change the stylesheets held about
130 hard-coded colours, the map colours lived only in `public/css/map.css`, and the map SVGs are
inlined into the HTML without colours of their own, so CSS can recolour them completely.

The choices below are made for a codebase that should stay easy to maintain for years, by a reader
who only has the repository: few moving parts, web standards over libraries, one place per fact,
and tests that keep the rules from eroding.

## Decisions

1. **One definition per colour with `light-dark()`.** Each colour is a custom property whose value
   holds the light and the dark variant side by side, for example
   `--color-surface: light-dark(#ffffff, #16181c)`. `:root` declares `color-scheme: light dark`;
   `html[data-theme='light']` and `html[data-theme='dark']` pin it. `color-scheme` also makes the
   browser draw form controls, scrollbars and date pickers in the matching theme.
   Rejected: separate light and dark blocks (each colour kept in three places that drift apart);
   a second stylesheet for dark (duplication and a flash while it loads).
   Fallback: `light-dark()` needs a browser from 2024 or later (Safari 17.5, Chrome 123,
   Firefox 120). Each token is therefore also declared as a plain light value in `:root`; the
   `light-dark()` pairs and every `color-scheme` declaration sit inside
   `@supports (color: light-dark(#000, #fff))`. An older browser skips that block and shows the
   complete light theme, form controls included, instead of losing every colour. A test requires
   the fallback for every token and keeps it equal to the light variant, so the duplicated value
   cannot drift. Rejected: a build step that generates the fallback (new tooling for a few dozen
   lines). Print forces `color-scheme: light` in the same block.

2. **Semantic tokens only.** About 20 to 25 tokens named after their purpose (`--color-text`,
   `--color-surface`, `--color-border`, `--map-land`, `--map-scratched`, ...). No separate palette
   layer: it pays off only with hundreds of colours or several themes.

3. **The choice lives in the browser.** The switch stores `auto`, `light` or `dark` in
   `localStorage`. A small inline script in `<head>` sets `html[data-theme]` before the first paint,
   so there is no light flash; an unknown stored value counts as `auto`. Without JavaScript the
   system theme applies. Rejected: a cookie read by the server (no script at all, but cookie
   parsing and a change in every render path, only to store a display preference); `db.json`
   (changes the data model for a per-device setting).

4. **Tests guard the rules.** A test fails when a stylesheet or view holds a hard-coded colour
   outside the token file, so new code cannot bring back light patches in dark mode. A second test
   computes the WCAG contrast of the token pairs in both themes (text on its background at least
   4.5:1, map areas and UI parts at least 3:1). No dependency: the contrast formula is the one
   from WCAG 2.

5. **Tokens in their own file.** The tokens live in `public/css/theme.css`, inlined by the layout
   like `style.css`, so there is no extra request and no flash. Upstream files only swap their
   colour values for `var(...)` references, which keeps upstream merges small. The dark mode can be
   offered upstream later as one pull request.

## Consequences

- A new colour is added to `theme.css` with both variants; using a literal colour elsewhere turns
  the colour test red.
- Changing a colour that breaks readability turns the contrast test red.
- Some light values changed with the token switch, for contrast or for one token per role: the
  map label text went from white to dark (white on the scratched gold was 2.4:1), the popup text
  from the SweetAlert2 grey to the text token, toggle and flag borders onto the one card border
  token, and the visit transit border and the muted visit text (date range, comment) onto existing
  tokens.
- The colour test finds its files by walking `public/` and `views/` (every `.css`, `.js` and
  `.pug` except `theme.css` and vendored `*.min.*` builds), so a new file is guarded without a list
  to keep up to date.
- SweetAlert2 dialogs and toasts are themed through their `--swal2-*` variables on `.swal2-popup`
  in `public/css/visits.css`; inline button colour options are not used, because inline styles
  beat the variables.
- The upstream Docker Hub pull request workflow (`[pr] Build`) is disabled in this fork's Actions
  settings (not edited), as `docs/FORK.md` describes.
