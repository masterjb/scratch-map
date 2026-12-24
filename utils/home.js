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

// Country codes as one key: stored codes come from the maps and from older or
// hand-edited data in any case or with spaces, so `de`, `DE` and ` DE ` are one
// country. Every code compare and name lookup goes through this one function;
// the stored code itself is never rewritten. Anything but a string is no code.
export function normalizeCode(code) {
  return typeof code === 'string' ? code.trim().toUpperCase() : '';
}

// True when a stored country code is the home country. Both sides are
// normalised, so a caller that passes HOME_COUNTRY unparsed still matches.
// Every home check goes through this one function.
export function isHomeCode(code, home) {
  const key = normalizeCode(code);
  return key !== '' && key === normalizeCode(home);
}

// Returns { code, error }. An unset or empty value is no home country and no
// error; a value that is not a world map code is no home country plus an error
// line for the log, so a typo never stops the server. The raw value is quoted
// with JSON.stringify, so a newline in it cannot forge a second log line.
export function parseHomeCountry(raw, codes = worldCodes()) {
  if (raw == null) return { code: '', error: '' };
  const code = normalizeCode(String(raw));
  if (code === '') return { code: '', error: '' };
  if (Object.prototype.hasOwnProperty.call(codes, code)) return { code, error: '' };
  return { code: '', error: `Invalid HOME_COUNTRY provided [${JSON.stringify(String(raw))}], no home country set` };
}
