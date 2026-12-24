import fs from 'fs';

import { writeBackup } from './backup.js';
import { convertDevelopEntry, fromUpstreamDevelopVisit } from './visits-compat.js';
import { createVisit, repairStoredComment, VISIT_TYPE_STAY, VISIT_TYPE_TRANSIT } from './visits.js';

/**
 * Visits are stored additively and the database version stays "1.2".
 * Upstream's unreleased develop branch plans to use version "1.3" for a
 * different visits shape, so this fork must not claim that number.
 * visitsSchema: 1 means every scratched entry has been given a visits array.
 * An entry whose visits array is empty but that has its own year or url
 * (hand-edited data) is given one visit too, whatever the schema flag says.
 * visitsSchema: 2 means every fork visit also has type (stay or transit)
 * and a string comment. A missing type becomes stay. A missing comment
 * becomes "". An unmodified 1.2 app ignores the flag and the arrays and
 * keeps reading entry.year / entry.url.
 */
export const VISITS_SCHEMA = 2;

export function migrateVisitsIfNeeded(db, dbFile) {
  const data = db && db.data;
  if (!data || typeof data !== 'object') {
    return { migrated: false, backup: null, added: 0 };
  }

  const pending = collectEntriesMissingVisits(data);
  const develop = collectDevelopEntries(data).filter((entry) => entry.visits.some(isConvertibleDevelopVisit));
  const needsFields = collectVisitsNeedingFields(data);
  const upstreamVersion = data.version === '1.3';
  const schemaCurrent = data.visitsSchema === VISITS_SCHEMA;

  if (schemaCurrent && pending.length === 0 && develop.length === 0 && needsFields.length === 0 && !upstreamVersion) {
    return { migrated: false, backup: null, added: 0, converted: 0, typed: 0 };
  }

  let backup = null;
  if (dbFile && fs.existsSync(dbFile)) {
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
    console.warn(
      'scratch-map: some upstream 1.3 visit dates could not be converted and were left unchanged. See docs/FORK.md.'
    );
  }

  for (const entry of pending) {
    entry.visits = [
      createVisit({
        year: entry.year == null ? '' : String(entry.year),
        start: '',
        end: '',
        url: entry.url == null ? '' : String(entry.url)
      })
    ];
  }

  let typed = 0;
  for (const visit of collectVisitsNeedingFields(data)) {
    applyVisitFields(visit);
    typed += 1;
  }

  if (upstreamVersion) data.version = '1.2';
  data.visitsSchema = VISITS_SCHEMA;
  return { migrated: true, backup, added: pending.length, converted, typed };
}

function applyVisitFields(visit) {
  if (visit.type !== VISIT_TYPE_STAY && visit.type !== VISIT_TYPE_TRANSIT) {
    visit.type = VISIT_TYPE_STAY;
  }
  visit.comment = repairStoredComment(visit.comment);
}

function collectEntriesMissingVisits(data) {
  const scratched = data.scratched;
  if (!scratched || typeof scratched !== 'object') return [];

  const pending = [];
  for (const list of Object.values(scratched)) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      if (Array.isArray(entry.visits) && !holdsLegacyVisitOnly(entry)) continue;
      pending.push(entry);
    }
  }
  return pending;
}

// An empty visits list next to an entry-level year or url is hand-edited data: the app never
// writes it (refreshMirror clears year and url when the last visit goes, and POST /scratch always
// adds a visit). The home page already shows such an entry as a visit row, so it is given that one
// visit, like an entry without a visits array; otherwise the visits API could not list or delete
// it, and the next added visit would overwrite its year and url. Same truthiness as homeVisitRows.
function holdsLegacyVisitOnly(entry) {
  return entry.visits.length === 0 && Boolean(entry.year || entry.url);
}

function collectVisitsNeedingFields(data) {
  const scratched = data.scratched;
  if (!scratched || typeof scratched !== 'object') return [];
  const found = [];
  for (const list of Object.values(scratched)) {
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      if (!entry || !Array.isArray(entry.visits)) continue;
      for (const visit of entry.visits) {
        if (visitNeedsFields(visit)) found.push(visit);
      }
    }
  }
  return found;
}

function visitNeedsFields(visit) {
  if (!isForkVisit(visit)) return false;
  if (visit.type !== VISIT_TYPE_STAY && visit.type !== VISIT_TYPE_TRANSIT) return true;
  if (typeof visit.comment !== 'string') return true;
  return visit.comment !== repairStoredComment(visit.comment);
}

// A develop visit is still { date, url }. Leave it alone until it converts.
function isForkVisit(visit) {
  if (!visit || typeof visit !== 'object') return false;
  if (typeof visit.date === 'string' && visit.start === undefined && visit.year === undefined) return false;
  return visit.year !== undefined || visit.start !== undefined;
}

function isConvertibleDevelopVisit(visit) {
  if (!isDevelopVisit(visit)) return false;
  return fromUpstreamDevelopVisit(visit).ok === true;
}

function isDevelopVisit(visit) {
  return Boolean(
    visit &&
    typeof visit === 'object' &&
    typeof visit.date === 'string' &&
    visit.start === undefined &&
    visit.year === undefined
  );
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
