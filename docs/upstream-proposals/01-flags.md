# Flags for world-map countries

Base: `main` (`04e333f`)
Branch: `cursor/upstream-01-flags-8c07`
Compare: https://github.com/ad3m3r5/scratch-map/compare/main...masterjb:scratch-map:cursor/upstream-01-flags-8c07

## PR title

Show a flag for every world-map country

## PR body

The home page listed a scratched country by name only. World-map rows now show the 4×3 SVG from flag-icons 7.8.0 (MIT, `public/images/flags/LICENSE`). A code with no file shows a small badge. USA, UK, and the other maps do not use these flags, so a state code such as CA is not drawn as Canada.

No data migration. Breaking changes: none.

### How to test

- `npm test`
- Scratch France, Thailand, and Sri Lanka on the world map and open Home. Each row has a flag.
- Scratch California on the USA map. That row has no country flag.

Screenshot: home page with France, Thailand, and Sri Lanka flagged.
