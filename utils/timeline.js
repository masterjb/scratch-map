import { compareVisits, formatDateRange, parseISODate } from './visits.js';

// Inclusive day count. A start date with no end date is one day.
export function visitDurationDays(visit) {
  if (!visit || !visit.start) return null;
  const start = parseISODate(visit.start);
  if (!start) return null;
  const end = visit.end ? parseISODate(visit.end) : start;
  if (!end) return null;

  const ms = Date.UTC(end.year, end.month - 1, end.day) - Date.UTC(start.year, start.month - 1, start.day);
  return Math.round(ms / 86400000) + 1;
}

export function formatDuration(days) {
  if (days == null) return '';
  if (days === 1) return '1 day';

  const weeks = Math.floor(days / 7);
  const remainder = days % 7;
  if (weeks === 0) return `${days} days`;

  const weekPart = weeks === 1 ? '1 week' : `${weeks} weeks`;
  if (remainder === 0) return `${days} days / ${weekPart}`;

  const remainderPart = remainder === 1 ? '1 day' : `${remainder} days`;
  return `${days} days / ${weekPart} ${remainderPart}`;
}

// Undated visits stay at the end of their year in both directions.
// Visits with no year stay after every dated year.
export function orderVisits(visits, order = 'newest') {
  const sorted = [...visits].sort(compareVisits);
  if (order !== 'newest') return sorted;

  const byYear = new Map();
  for (const visit of sorted) {
    const key = visit.year || '';
    if (!byYear.has(key)) byYear.set(key, []);
    byYear.get(key).push(visit);
  }

  const years = [...byYear.keys()].filter((key) => key !== '').sort((a, b) => Number(b) - Number(a));
  const keys = years.concat([...byYear.keys()].filter((key) => key === ''));
  const ordered = [];
  for (const key of keys) {
    const list = byYear.get(key);
    const dated = list.filter((visit) => visit.start);
    const undated = list.filter((visit) => !visit.start);
    ordered.push(...dated.reverse(), ...undated);
  }
  return ordered;
}

export function buildTimeline(entries, names = {}, order = 'newest') {
  const direction = order === 'oldest' ? 'oldest' : 'newest';
  const flat = [];

  for (const entry of entries || []) {
    if (!entry || typeof entry !== 'object') continue;
    const visits = Array.isArray(entry.visits)
      ? entry.visits
      : [{
          id: '',
          year: entry.year == null ? '' : String(entry.year),
          start: '',
          end: '',
          url: entry.url || ''
        }];

    for (const visit of visits) {
      if (!visit || typeof visit !== 'object') continue;
      const days = visitDurationDays(visit);
      flat.push({
        code: entry.code,
        name: (names && names[entry.code]) || entry.code || '',
        id: visit.id || '',
        year: visit.year || '',
        start: visit.start || '',
        end: visit.end || '',
        url: visit.url || '',
        rangeLabel: formatDateRange(visit),
        durationLabel: formatDuration(days)
      });
    }
  }

  const groups = [];
  for (const visit of orderVisits(flat, direction)) {
    const key = visit.year || '';
    let group = groups.find((item) => item.year === key);
    if (!group) {
      group = {
        year: key,
        label: key || 'Undated',
        visits: []
      };
      groups.push(group);
    }
    group.visits.push(visit);
  }
  return groups;
}
