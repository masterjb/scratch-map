import { inclusiveDays, mergedInclusiveDays, parseVisitDate } from './visit-dates.js';

export function collectVisits(entries, names) {
  const visits = [];
  for (const entry of entries || []) {
    const list = Array.isArray(entry.visits) ? entry.visits : [];
    for (const visit of list) {
      const parsed = parseVisitDate(visit.date || '');
      if (!parsed.ok) continue;
      const start = parsed.empty ? '' : parsed.start;
      const end = parsed.empty ? '' : parsed.end;
      visits.push({
        code: entry.code,
        name: (names && names[entry.code]) || entry.code,
        date: visit.date || '',
        url: visit.url || '',
        year: parsed.empty ? '' : String(parsed.year),
        start,
        end,
        days: parsed.empty ? null : inclusiveDays(start, end),
        undated: Boolean(parsed.empty)
      });
    }
  }
  return visits;
}

export function buildTimeline(entries, names, order = 'newest') {
  const direction = order === 'oldest' ? 'oldest' : 'newest';
  const visits = collectVisits(entries, names);
  const byYear = new Map();
  for (const visit of visits) {
    const key = visit.year || '';
    if (!byYear.has(key)) byYear.set(key, []);
    byYear.get(key).push(visit);
  }
  const years = [...byYear.keys()].sort((a, b) => {
    if (a === '') return 1;
    if (b === '') return -1;
    return direction === 'oldest' ? a.localeCompare(b) : b.localeCompare(a);
  });
  return years.map((year) => ({
    year: year || 'Undated',
    visits: byYear.get(year).sort(compareVisits)
  }));
}

export function timelineStats(visits) {
  const dated = (visits || []).filter((visit) => visit.start);
  const countries = new Set((visits || []).map((visit) => visit.code));
  let longest = null;
  for (const visit of dated) {
    if (!longest || visit.days > longest.days) longest = visit;
  }
  return {
    countries: countries.size,
    visits: (visits || []).length,
    days: mergedInclusiveDays(dated.map((visit) => ({ start: visit.start, end: visit.end }))),
    longestDays: longest ? longest.days : 0,
    longestLabel: longest ? `${longest.name}, ${longest.date}` : ''
  };
}

export function rankCountries(visits) {
  const rows = new Map();
  for (const visit of visits || []) {
    if (!rows.has(visit.code)) {
      rows.set(visit.code, { code: visit.code, name: visit.name, ranges: [], visits: 0, undated: false });
    }
    const row = rows.get(visit.code);
    row.visits += 1;
    if (visit.start) row.ranges.push({ start: visit.start, end: visit.end });
    else row.undated = true;
  }
  const ranked = [...rows.values()].map((row) => ({
    ...row,
    days: mergedInclusiveDays(row.ranges)
  }));
  ranked.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name) || a.code.localeCompare(b.code));
  const top = ranked[0] ? ranked[0].days : 0;
  return ranked.map((row) => ({
    ...row,
    share: top > 0 ? Math.round((row.days / top) * 100) : 0
  }));
}

function compareVisits(a, b) {
  if (a.undated !== b.undated) return a.undated ? 1 : -1;
  if (a.start !== b.start) return a.start < b.start ? -1 : 1;
  return String(a.name).localeCompare(String(b.name));
}
