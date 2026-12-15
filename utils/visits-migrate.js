import fs from 'fs';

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
  warnIfDevelopVisits(data);

  if (data.visitsSchema === VISITS_SCHEMA && pending.length === 0) {
    return { migrated: false, backup: null, added: 0 };
  }

  let backup = null;
  if (pending.length > 0 && dbFile && fs.existsSync(dbFile)) {
    backup = backupDatabase(dbFile);
  }

  for (const entry of pending) {
    entry.visits = [createVisit({
      year: entry.year == null ? '' : String(entry.year),
      start: '',
      end: '',
      url: entry.url == null ? '' : String(entry.url)
    })];
  }

  data.visitsSchema = VISITS_SCHEMA;
  return { migrated: true, backup, added: pending.length };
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

export function entryHasDevelopVisits(entry) {
  if (!entry || !Array.isArray(entry.visits)) return false;
  return entry.visits.some((visit) => {
    return visit
      && typeof visit === 'object'
      && typeof visit.date === 'string'
      && visit.start === undefined
      && visit.year === undefined;
  });
}

function warnIfDevelopVisits(data) {
  const scratched = data.scratched;
  if (!scratched || typeof scratched !== 'object') return;

  for (const list of Object.values(scratched)) {
    if (!Array.isArray(list)) continue;
    if (list.some((entry) => entryHasDevelopVisits(entry))) {
      console.warn('scratch-map: found upstream-develop visit dates (MM-DD-YYYY). These are not migrated automatically. See docs/VISITS.md.');
      return;
    }
  }
}

function backupDatabase(dbFile) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let dest = `${dbFile}.bak-${stamp}`;
  let suffix = 1;
  while (fs.existsSync(dest)) {
    dest = `${dbFile}.bak-${stamp}-${suffix}`;
    suffix += 1;
  }
  fs.copyFileSync(dbFile, dest);
  console.info(`scratch-map: backed up ${dbFile} to ${dest} before visits migration`);
  return dest;
}
