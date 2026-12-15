import { inclusiveDays, parseVisitDate } from './visit-dates.js';

export function collectVisits(entries, names) {
  const visits = [];
  for (const entry of entries || []) {
    for (const visit of entry.visits || []) {
      const parsed = parseVisitDate(visit.date || '');
      if (!parsed.ok) continue;
      visits.push({
        code: entry.code,
        name: (names && names[entry.code]) || entry.code,
        date: visit.date || '',
        url: visit.url || '',
        year: parsed.empty ? '' : String(parsed.year),
        start: parsed.empty ? '' : parsed.start,
        end: parsed.empty ? '' : parsed.end,
        days: parsed.empty ? null : inclusiveDays(parsed.start, parsed.end),
        undated: Boolean(parsed.empty)
      });
    }
  }
  return visits;
}
