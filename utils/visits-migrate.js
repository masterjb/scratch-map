import fs from 'fs';

import { writeBackup } from './backup.js';
import { convertDevelopEntry, fromUpstreamDevelopVisit } from './visits-compat.js';
import { createVisit } from './visits.js';

/**
 * Visits are stored additively and the database version stays "1.2".
 * Upstream's unreleased develop branch plans to use version "1.3" for a
 * different visits shape, so this fork must not claim that number.
 * visitsSchema: 1 means every scratched entry has been given a visits array.
 * An unmodified 1.2 app ignores both the flag and the arrays and keeps
 * reading entry.year / entry.url.
 */
export const VISITS_SCHEMA = 1;

export function migrateVisitsIfNeeded(db, dbFile) {
  const data = db && db.data;
  if (!data || typeof data !== 'object') {
    return { migrated: false, backup: null, added: 0 };
  }

  const pending = collectEntriesMissingVisits(data);
  const develop = collectDevelopEntries(data).filter((entry) => entry.visits.some(isConvertibleDevelopVisit));
  const upstreamVersion = data.version === '1.3';

  if (data.visitsSchema === VISITS_SCHEMA && pending.length === 0 && develop.length === 0 && !upstreamVersion) {
    return { migrated: false, backup: null, added: 0, converted: 0 };
  }

  let backup = null;
  if ((pending.length > 0 || develop.length > 0) && dbFile && fs.existsSync(dbFile)) {
    backup = writeBackup(dbFile);
  }

  let converted = 0;
  for (const entry of develop) {
    const before = entry.visits.filter(isConvertibleDevelopVisit).length;
    convertDevelopEntry(entry);
    converted += before;
  }
  const failed = collectDevelopEntries(data).length;
  if (failed > 0) {
    console.warn('scratch-map: some upstream 1.3 visit dates could not be converted and were left unchanged. See docs/FORK.md.');
  }

  for (const entry of pending) {
    entry.visits = [createVisit({
      year: entry.year == null ? '' : String(entry.year),
      start: '',
      end: '',
      url: entry.url == null ? '' : String(entry.url)
    })];
  }

  if (upstreamVersion) data.version = '1.2';
  data.visitsSchema = VISITS_SCHEMA;
  return { migrated: true, backup, added: pending.length, converted };
}

function collectEntriesMissingVisits(data) {
  const scratched = data.scratched;
  if (!scratched || typeof scratched !== 'object') return [];

  const pending = [];
  for (const list of Object.values(scratched)) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      if (Array.isArray(entry.visits)) continue;
      pending.push(entry);
    }
  }
  return pending;
}

function isConvertibleDevelopVisit(visit) {
  if (!isDevelopVisit(visit)) return false;
  return fromUpstreamDevelopVisit(visit).ok === true;
}

function isDevelopVisit(visit) {
  return Boolean(visit
    && typeof visit === 'object'
    && typeof visit.date === 'string'
    && visit.start === undefined
    && visit.year === undefined);
}

export function entryHasDevelopVisits(entry) {
  if (!entry || !Array.isArray(entry.visits)) return false;
  return entry.visits.some((visit) => isDevelopVisit(visit));
}

function collectDevelopEntries(data) {
  const scratched = data.scratched;
  if (!scratched || typeof scratched !== 'object') return [];
  const found = [];
  for (const list of Object.values(scratched)) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (entryHasDevelopVisits(entry)) found.push(entry);
    }
  }
  return found;
}

