import { mergedInclusiveDays } from './days.js';
import { isHomeCode, normalizeCode } from './home.js';
import { compareVisits, formatDateRange, isTransit, parseISODate, visitLinkUrl, visitTypeLabel } from './visits.js';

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

// With a home country, each visit gets `home` (true for that country). Without
// one the visit objects stay exactly as they were, key for key.
export function buildTimeline(entries, names = {}, order = 'newest', { home = '' } = {}) {
  const direction = order === 'oldest' ? 'oldest' : 'newest';
  const flat = [];

  for (const entry of entries || []) {
    if (!entry || typeof entry !== 'object') continue;
    const visits = Array.isArray(entry.visits)
      ? entry.visits
      : [
          {
            id: '',
            year: entry.year == null ? '' : String(entry.year),
            start: '',
            end: '',
            url: entry.url || ''
          }
        ];

    for (const visit of visits) {
      if (!visit || typeof visit !== 'object') continue;
      const days = visitDurationDays(visit);
      const endYear = visit.end ? visit.end.slice(0, 4) : '';
      const transit = isTransit(visit);
      flat.push({
        code: entry.code,
        // Names are keyed by the upper-case code; old or hand-edited data may store `de`.
        name: (names && names[normalizeCode(entry.code)]) || entry.code || '',
        id: visit.id || '',
        year: visit.year || '',
        start: visit.start || '',
        end: visit.end || '',
        url: visit.url || '',
        // The photo link the page may render: http(s) only, decoded once (see visitLinkUrl).
        href: visitLinkUrl(visit.url),
        type: transit ? 'transit' : 'stay',
        typeLabel: visitTypeLabel(visit && visit.type),
        transit,
        comment: typeof visit.comment === 'string' ? visit.comment : '',
        days,
        crosses: Boolean(visit.start && endYear && endYear !== visit.start.slice(0, 4)),
        endYear,
        rangeLabel: formatDateRange(visit),
        durationLabel: transit ? '' : formatDuration(days),
        ...(home ? { home: isHomeCode(entry.code, home) } : {})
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

// Totals for the timeline header. Days are unique calendar days across
// stays, so two overlapping trips do not count the same day twice.
// Passing through is still a visit and still marks the country, and it
// adds no days and cannot be the longest trip. A tie for the longest
// stay goes to the earlier start date. Visits in the home country are not
// travel: they add no country, visit, day or longest trip (docs/VISITS.md).
export function timelineStats(allVisits, { home = '' } = {}) {
  const visits = withoutHome(allVisits, home);
  const countries = new Set();
  const ranges = [];
  let longest = null;

  for (const visit of visits) {
    // One country per normalised code, so `de` and `DE` in old data count once.
    if (visit && visit.code) countries.add(normalizeCode(visit.code));
    if (isTransit(visit)) continue;
    const count = visitDayCount(visit);
    if (!count) continue;
    ranges.push({ start: visit.start, end: visit.end || visit.start });
    const start = visit.start || '';
    if (!longest || count > longest.days || (count === longest.days && start < longest.start)) {
      longest = {
        days: count,
        start,
        label: `${visit.name || visit.code || 'Trip'}, ${visit.rangeLabel || formatDateRange(visit)}`
      };
    }
  }

  return {
    countries: countries.size,
    visits: visits.length,
    days: mergedInclusiveDays(ranges),
    longestDays: longest ? longest.days : 0,
    longestLabel: longest ? longest.label : ''
  };
}

function withoutHome(visits, home) {
  const list = visits || [];
  if (!home) return list;
  return list.filter((visit) => !visit || !isHomeCode(visit.code, home));
}

function visitDayCount(visit) {
  if (!visit) return null;
  if (typeof visit.days === 'number') return visit.days;
  return visitDurationDays(visit);
}

// One row per country, most days first. Days are unique stays inside
// that country. Passing through adds a visit and no days. A year-only
// visit adds to the visit count and sets undated, and it does not
// invent any days. The home country gets no row (docs/VISITS.md).
export function rankCountries(visits, { home = '' } = {}) {
  const byCode = new Map();

  for (const visit of withoutHome(visits, home)) {
    if (!visit || !visit.code) continue;
    // Keyed by the normalised code, so `de` and `DE` are one row; the row shows the first stored code.
    const key = normalizeCode(visit.code);
    if (!byCode.has(key)) {
      byCode.set(key, {
        code: visit.code,
        name: visit.name || visit.code,
        visits: 0,
        undated: false,
        transit: false,
        ranges: []
      });
    }
    const row = byCode.get(key);
    row.visits += 1;
    if (visit.name) row.name = visit.name;
    if (isTransit(visit)) row.transit = true;
    if (!visit.start) {
      row.undated = true;
    } else if (!isTransit(visit)) {
      row.ranges.push({ start: visit.start, end: visit.end || visit.start });
    }
  }

  const ranked = [...byCode.values()].map((row) => ({
    code: row.code,
    name: row.name,
    visits: row.visits,
    undated: row.undated,
    transit: row.transit,
    days: mergedInclusiveDays(row.ranges)
  }));
  ranked.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name) || a.code.localeCompare(b.code));

  const widest = ranked.reduce((max, row) => Math.max(max, row.days), 0);
  return ranked.map((row) => ({
    ...row,
    share: widest ? Math.round((row.days / widest) * 1000) / 10 : 0
  }));
}
