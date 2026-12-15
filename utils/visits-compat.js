import { createVisit, parseISODate, refreshMirror, validateVisitInput, yearFromISODate } from './visits.js';

/**
 * Upstream's unreleased develop branch (tagged in source as 1.3) stores
 *   { code, color, visits: [{ date: 'MM-DD-YYYY' | 'MM-DD-YYYY - MM-DD-YYYY', url }] }
 * with no separate year and no way to record an undated year. These helpers
 * convert a single visit either way. Startup converts a 1.3 database into
 * this fork's visits and sets version back to 1.2. A dated visit converts
 * without dropping its dates. An undated year cannot be recovered if upstream
 * stored it as January 1.
 *
 * Year-only visits become 01-01-YYYY in the develop shape. That conversion
 * is lossy: reading it back produces a real January 1 visit, not an undated one.
 */

const usDatePattern = /^(\d{2})-(\d{2})-(\d{4})$/;

export function toUpstreamDevelopVisit(visit) {
  const url = visit && visit.url ? visit.url : '';
  if (!visit || !visit.start) {
    if (!visit || !visit.year) return { date: '', url };
    const year = String(visit.year).padStart(4, '0');
    return { date: `01-01-${year}`, url, undatedAssumed: true };
  }

  const start = isoToUS(visit.start);
  if (!start) return { date: '', url };
  if (!visit.end || visit.end === visit.start) return { date: start, url };
  const end = isoToUS(visit.end);
  if (!end) return { date: start, url };
  return { date: `${start} - ${end}`, url };
}

export function fromUpstreamDevelopVisit(developVisit) {
  const source = developVisit && typeof developVisit === 'object' ? developVisit : {};
  const url = typeof source.url === 'string' ? source.url : '';
  const date = typeof source.date === 'string' ? source.date.trim() : '';

  if (!date) {
    return validateVisitInput({ year: '', start: '', end: '', url });
  }

  const parts = date.split(' - ');
  if (parts.length > 2) {
    return { ok: false, message: 'Invalid develop date' };
  }

  const start = usToISO(parts[0]);
  if (!start) return { ok: false, message: 'Invalid develop date' };
  const end = parts[1] ? usToISO(parts[1]) : '';
  if (parts[1] && !end) return { ok: false, message: 'Invalid develop date' };

  return validateVisitInput({
    year: yearFromISODate(start),
    start,
    end,
    url
  });
}

// Convert one scratched entry in memory. Unknown visits are left in place.
export function convertDevelopEntry(entry) {
  if (!entry || !Array.isArray(entry.visits)) return entry;

  entry.visits = entry.visits.map((visit) => {
    if (!visit || typeof visit !== 'object') return visit;
    if (visit.start !== undefined || visit.year !== undefined) return visit;
    if (typeof visit.date !== 'string') return visit;

    const parsed = fromUpstreamDevelopVisit(visit);
    if (!parsed.ok) return visit;
    return createVisit({ ...parsed.value, id: visit.id });
  });

  refreshMirror(entry);
  return entry;
}

function isoToUS(iso) {
  const parsed = parseISODate(iso);
  if (!parsed) return '';
  const month = String(parsed.month).padStart(2, '0');
  const day = String(parsed.day).padStart(2, '0');
  const year = String(parsed.year).padStart(4, '0');
  return `${month}-${day}-${year}`;
}

function usToISO(value) {
  const match = usDatePattern.exec(value.trim());
  if (!match) return '';
  const iso = `${match[3]}-${match[1]}-${match[2]}`;
  if (!parseISODate(iso)) return '';
  return iso;
}
