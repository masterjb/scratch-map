import { inclusiveDays, isoToUs, localISODate, parseVisitDate } from './visit-dates.js';

function collectVisits(entries, names) {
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

export function todayISO(now = new Date(), timeZone = process.env.TZ) {
  return localISODate(now, timeZone);
}

const PRESETS = ['3', '5', '7', '10'];

export function resolvePeriod(query, today) {
  const source = query && typeof query === 'object' ? query : {};
  const fromRaw = oneString(source.from);
  const toRaw = oneString(source.to);
  const yearsRaw = oneString(source.years);
  if (fromRaw === null || toRaw === null || yearsRaw === null) return { ok: false, message: 'Invalid period' };

  const to = toRaw || today;
  if (!isoDate(to)) return { ok: false, message: 'Invalid to date' };
  if (fromRaw) {
    if (!isoDate(fromRaw)) return { ok: false, message: 'Invalid from date' };
    if (fromRaw > to) return { ok: false, message: 'From date must be on or before the to date' };
    return { ok: true, from: fromRaw, to, preset: null, custom: true };
  }
  if (yearsRaw && !PRESETS.includes(yearsRaw)) return { ok: false, message: 'Invalid year preset' };
  const preset = yearsRaw ? Number(yearsRaw) : 5;
  return { ok: true, from: shiftYears(to, -preset), to, preset, custom: false };
}

export function buildHistory(entries, names, period) {
  const rows = [];
  let undatedCount = 0;
  for (const visit of collectVisits(entries, names)) {
    if (visit.undated) {
      undatedCount += 1;
      continue;
    }
    if (visit.start > period.to || visit.end < period.from) continue;
    const outside = outsideNote(visit.start, visit.end, period.from, period.to);
    rows.push({
      ...visit,
      yearLabel: visit.year,
      fromLabel: isoToUs(visit.start),
      toLabel: isoToUs(visit.end),
      daysLabel: String(visit.days),
      note: outside
    });
  }
  rows.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.name.localeCompare(b.name)));
  const countries = [];
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.code)) continue;
    seen.add(row.code);
    countries.push({ code: row.code, name: row.name });
  }
  return { rows, countries, visitCount: rows.length, undatedCount };
}

export function historyToCsv(rows, options = {}) {
  const separator = options.separator === ';' ? ';' : ',';
  const header = ['Country', 'Code', 'Year', 'From', 'To', 'Days', 'Note'];
  const lines = [header.join(separator)];
  for (const row of rows || []) {
    lines.push([
      row.name,
      row.code,
      row.yearLabel,
      row.fromLabel,
      row.toLabel,
      row.daysLabel,
      row.note || ''
    ].map((cell) => csvCell(cell, separator)).join(separator));
  }
  const bom = options.bom ? '\uFEFF' : '';
  return `${bom}${lines.join('\r\n')}\r\n`;
}

const GAP = '  ';

export function historyPlainText({ period, countries, undatedCount, rows }) {
  const table = alignedTable(
    ['Country', 'Year', 'From', 'To', 'Days'],
    (rows || []).map((row) => [row.name, row.yearLabel, row.fromLabel, row.toLabel, row.daysLabel])
  );
  const lines = [
    `Travel history ${period.from} to ${period.to}`,
    `${countries.length} countries, ${rows.length} visits`,
    undatedCount ? `${undatedCount} undated visits are not listed.` : 'No undated visits.',
    '',
    table
  ];
  return `${lines.join('\n')}\n`;
}

export function historyHref({ years, from, to, map, csv = false, sep } = {}) {
  const params = new URLSearchParams();
  if (map && map !== 'world') params.set('map', map);
  if (from) {
    params.set('from', from);
    if (to) params.set('to', to);
  } else if (years) {
    params.set('years', String(years));
  }
  if (sep === ';') params.set('sep', ';');
  const query = params.toString();
  const path = csv ? '/history.csv' : '/history';
  return query ? `${path}?${query}` : path;
}

function outsideNote(start, end, from, to) {
  if (start < from && end > to) return 'Extends outside this period';
  if (start < from) return 'Starts before this period';
  if (end > to) return 'Ends after this period';
  return '';
}

function csvCell(value, separator) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (text.includes('"') || text.includes(separator) || /[\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function alignedTable(header, data) {
  const widths = header.map((cell, index) => {
    let width = [...String(cell)].length;
    for (const row of data) width = Math.max(width, [...String(row[index] ?? '')].length);
    return width;
  });
  return [header, ...data].map((cells) => cells.map((cell, index) => {
    const text = String(cell ?? '');
    if (index === cells.length - 1) return text;
    const extra = widths[index] - [...text].length;
    return extra > 0 ? text + ' '.repeat(extra) : text;
  }).join(GAP)).join('\n');
}

function oneString(value) {
  if (value == null || value === '') return '';
  if (Array.isArray(value) || typeof value !== 'string') return null;
  return value.trim();
}

function isoDate(value) {
  return Boolean(parseVisitDate(isoToUs(value)).ok && !parseVisitDate(isoToUs(value)).empty);
}

function shiftYears(iso, delta) {
  const [yearText, monthText, dayText] = iso.split('-');
  const year = Number(yearText) + delta;
  const month = Number(monthText);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(Number(dayText), lastDay);
  return `${String(year).padStart(4, '0')}-${monthText}-${String(day).padStart(2, '0')}`;
}

export { inclusiveDays };
