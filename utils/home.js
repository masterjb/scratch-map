// Home country: the one country whose visits are not travel. It is instance
// configuration (the HOME_COUNTRY environment variable, read in globals.js),
// not data in db.json, so setting or removing it never changes stored visits.
// The counting rule is documented in docs/VISITS.md.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const worldFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'codes', 'world.json');
let worldCache = null;

// ISO codes and English names of the world map, keyed by upper-case code.
export function worldCodes() {
  if (!worldCache) worldCache = JSON.parse(readFileSync(worldFile, 'utf8'));
  return worldCache;
}

export function homeCountryName(code) {
  if (!code) return '';
  return worldCodes()[code] || '';
}

// Returns { code, error }. An unset or empty value is no home country and no
// error; a value that is not a world map code is no home country plus an error
// line for the log, so a typo never stops the server.
export function parseHomeCountry(raw, codes = worldCodes()) {
  if (raw == null) return { code: '', error: '' };
  const code = String(raw).trim().toUpperCase();
  if (code === '') return { code: '', error: '' };
  if (Object.prototype.hasOwnProperty.call(codes, code)) return { code, error: '' };
  return { code: '', error: `Invalid HOME_COUNTRY provided [${raw}], no home country set` };
}
