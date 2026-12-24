import { isPlausibleYear, localISODate } from './days.js';
import { parseISODate } from './visits.js';
import { isHomeCode, normalizeCode } from './home.js';
import { buildTimeline, orderVisits, visitDurationDays } from './timeline.js';

const DEFAULT_PRESET = 5;
export const PLAIN_COMMENT_WIDTH = 40;

export function todayISO(now = new Date(), timeZone = process.env.TZ) {
  return localISODate(now, timeZone);
}

/**
 * Last N years runs from the same month and day N years ago through today.
 * An explicit from date replaces the preset. to defaults to today.
 * The HTML page falls back when this is not ok. The CSV route returns 422.
 */
export function resolvePeriod(query, today) {
  const source = query && typeof query === 'object' ? query : {};
  const fromRaw = oneString(source.from);
  const toRaw = oneString(source.to);
  const yearsRaw = oneString(source.years);

  if (fromRaw === null || toRaw === null || yearsRaw === null) {
    return { ok: false, message: 'Invalid period' };
  }

  const to = toRaw || today;
  if (!parseISODate(to)) {
    return { ok: false, message: 'Invalid to date' };
  }

  if (fromRaw) {
    if (!parseISODate(fromRaw)) return { ok: false, message: 'Invalid from date' };
    if (fromRaw > to) return { ok: false, message: 'From date must be on or before the to date' };
    return { ok: true, from: fromRaw, to, preset: null, custom: true };
  }

  if (yearsRaw && !['3', '5', '7', '10'].includes(yearsRaw)) {
    return { ok: false, message: 'Invalid year preset' };
  }
  const preset = yearsRaw ? Number(yearsRaw) : DEFAULT_PRESET;

  return {
    ok: true,
    from: shiftYears(to, -(preset || DEFAULT_PRESET)),
    to,
    preset: preset || DEFAULT_PRESET,
    custom: false
  };
}

// The home country stays in the history (a form may ask for it); its rows and
// its entry in `countries` carry `home: true` when a home country is set.
export function buildHistory(entries, names, period, order = 'oldest', { home = '' } = {}) {
  const direction = order === 'newest' ? 'newest' : 'oldest';
  const flat = buildTimeline(entries, names, 'oldest', { home }).flatMap((group) => group.visits);
  const rows = [];

  for (const visit of flat) {
    if (!overlapsPeriod(visit, period.from, period.to)) continue;
    const undated = !visit.start;
    const year = visit.year || (visit.start ? String(visit.start).slice(0, 4) : '');
    const yearOnly = undated && Boolean(year);
    const end = visit.end || visit.start || '';
    rows.push({
      ...visit,
      undated,
      yearOnly,
      yearLabel: year || '—',
      fromLabel: yearOnly ? `${year} (no exact dates)` : undated ? 'Undated' : visit.start,
      toLabel: undated ? '—' : end,
      daysLabel: undated || visit.days == null ? '—' : String(visit.days),
      type: visit.transit ? 'transit' : 'stay',
      typeLabel: visit.typeLabel || (visit.transit ? 'Passing through' : 'Stay'),
      comment: typeof visit.comment === 'string' ? visit.comment : '',
      note: yearOnly
        ? `${year} (no exact dates)`
        : undated
          ? 'Undated. Complete the dates before using this on a form.'
          : outsideNote(visit.start, end, period.from, period.to)
    });
  }

  const ordered = orderVisits(rows, direction);
  const countries = [];
  const seen = new Set();
  for (const row of orderVisits(rows, 'oldest')) {
    // One entry per normalised code, so `de` and `DE` in old data are one country.
    const key = normalizeCode(row.code);
    if (seen.has(key)) continue;
    seen.add(key);
    countries.push(
      home ? { code: row.code, name: row.name, home: isHomeCode(row.code, home) } : { code: row.code, name: row.name }
    );
  }

  return {
    rows: ordered,
    countries,
    visitCount: ordered.length,
    undatedCount: ordered.filter((row) => row.undated).length
  };
}

export function historyToCsv(rows, options = {}) {
  const separator = options.separator === ';' ? ';' : ',';
  const header = ['Country', 'Code', 'Year', 'From', 'To', 'Days', 'Type', 'Comment', 'Note'];
  const lines = [header.map((cell) => csvCell(cell, separator)).join(separator)];
  for (const row of rows) {
    lines.push(
      [
        row.name,
        row.code,
        row.yearLabel && row.yearLabel !== '—' ? row.yearLabel : row.year || '',
        row.undated ? '' : row.start,
        row.undated ? '' : row.end || row.start,
        row.undated ? '' : String(visitDurationDays(row) ?? ''),
        rowTypeLabel(row),
        row.comment || '',
        row.note || ''
      ]
        .map((cell) => csvCell(cell, separator))
        .join(separator)
    );
  }
  const bom = options.bom ? '\uFEFF' : '';
  return `${bom}${lines.join('\r\n')}\r\n`;
}

const PLAIN_TEXT_GAP = '  ';

export function historyPlainText({ period, countries, undatedCount, rows }) {
  const lines = [
    `Travel history ${period.from} to ${period.to}`,
    `${countries.length === 1 ? '1 country' : `${countries.length} countries`}, ${rows.length === 1 ? '1 visit' : `${rows.length} visits`}`,
    `Countries, in order of first visit: ${countries.map(countryLabel).join(', ') || 'none'}`,
    undatedCount
      ? `${undatedCount === 1 ? '1 undated visit' : `${undatedCount} undated visits`}. Complete the dates before using this on a form.`
      : 'No undated visits.',
    '',
    alignedTable(
      ['Country', 'Year', 'From', 'To', 'Days', 'Type', 'Comment'],
      (rows || []).map((row) => [
        row.name,
        row.yearLabel || row.year || '—',
        row.fromLabel,
        row.toLabel,
        row.daysLabel,
        rowTypeLabel(row),
        plainComment(row.comment)
      ])
    )
  ];
  return `${lines.join('\n')}\n`;
}

function alignedTable(header, data) {
  const widths = header.map((cell, index) => {
    let width = codePointLength(cell);
    for (const row of data) width = Math.max(width, codePointLength(row[index]));
    return width;
  });
  return [header, ...data]
    .map((cells) =>
      cells
        .map((cell, index) => {
          if (index === cells.length - 1) return String(cell ?? '');
          return padCodePoints(cell, widths[index]);
        })
        .join(PLAIN_TEXT_GAP)
    )
    .join('\n');
}

function padCodePoints(value, width) {
  const text = String(value ?? '');
  const extra = width - codePointLength(text);
  return extra > 0 ? text + ' '.repeat(extra) : text;
}

function codePointLength(value) {
  return Array.from(String(value ?? '')).length;
}

export function historyHref({ years, from, to, order, map, csv = false, sep } = {}) {
  const params = new URLSearchParams();
  if (map && map !== 'world') params.set('map', map);
  if (from) {
    params.set('from', from);
    if (to) params.set('to', to);
  } else if (years) {
    params.set('years', String(years));
  }
  if (order === 'newest') params.set('order', 'newest');
  if (sep === ';') params.set('sep', ';');
  const query = params.toString();
  const path = csv ? '/history.csv' : '/history';
  return query ? `${path}?${query}` : path;
}

export function csvFilename(period) {
  return `travel-history_${period.from}_to_${period.to}.csv`;
}

function overlapsPeriod(visit, from, to) {
  if (visit.start && parseISODate(visit.start)) {
    const end = visit.end && parseISODate(visit.end) ? visit.end : visit.start;
    return visit.start <= to && end >= from;
  }
  if (visit.year && isPlausibleYear(String(visit.year))) {
    const year = String(visit.year).padStart(4, '0');
    return `${year}-01-01` <= to && `${year}-12-31` >= from;
  }
  return false;
}

function outsideNote(start, end, from, to) {
  const before = start < from;
  const after = end > to;
  if (before && after) return 'Extends outside this period';
  if (before) return 'Starts before this period';
  if (after) return 'Ends after this period';
  return '';
}

function oneString(value) {
  if (value == null || value === '') return '';
  if (Array.isArray(value)) return null;
  if (typeof value !== 'string') return null;
  return value.trim();
}

function shiftYears(iso, delta) {
  const parsed = parseISODate(iso);
  const year = parsed.year + delta;
  const lastDay = new Date(Date.UTC(year, parsed.month, 0)).getUTCDate();
  const day = Math.min(parsed.day, lastDay);
  return `${String(year).padStart(4, '0')}-${String(parsed.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// CSV and plain text have no tags, so the home mark goes into the type text.
// The HTML table shows a tag instead and uses row.typeLabel directly.
function rowTypeLabel(row) {
  const label = row && row.typeLabel ? row.typeLabel : row && row.type === 'transit' ? 'Passing through' : 'Stay';
  return row && row.home ? `${label} (home country)` : label;
}

export function countryLabel(country) {
  return country.home ? `${country.name} (home country)` : country.name;
}

// Plain text keeps the columns aligned. The CSV and the HTML table keep
// the full comment.
export function plainComment(comment) {
  const text = typeof comment === 'string' ? comment : '';
  const points = Array.from(text);
  if (points.length <= PLAIN_COMMENT_WIDTH) return text;
  return `${points.slice(0, PLAIN_COMMENT_WIDTH - 1).join('')}…`;
}

function csvCell(value, separator = ',') {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  const pattern = new RegExp(`["${separator === ';' ? ';' : ','}\\r\\n]`);
  if (pattern.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}
