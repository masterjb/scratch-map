// Dates stored by the 1.3 visit model: "MM-DD-YYYY" or "MM-DD-YYYY - MM-DD-YYYY".
export const YEAR_MIN = 1900;
export const YEAR_MAX_OFFSET = 10;
export const MAX_SPAN_DAYS = 1098;

const US_DATE = /^(\d{2})-(\d{2})-(\d{4})$/;

export function localISODate(now = new Date(), timeZone = process.env.TZ) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || undefined,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now);
  const pick = (type) => parts.find((part) => part.type === type).value;
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

export function yearMax(now = new Date(), timeZone = process.env.TZ) {
  return Number(localISODate(now, timeZone).slice(0, 4)) + YEAR_MAX_OFFSET;
}

export function parseUsDate(value) {
  if (typeof value !== 'string') return null;
  const match = US_DATE.exec(value.trim());
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  const iso = `${match[3]}-${match[1]}-${match[2]}`;
  return { year, month, day, iso };
}

export function isoToUs(iso) {
  if (!iso) return '';
  const [year, month, day] = iso.split('-');
  return `${month}-${day}-${year}`;
}

export function parseVisitDate(value) {
  if (value == null || value === '') return { ok: true, empty: true };
  if (typeof value !== 'string') return { ok: false, empty: false };
  const parts = value.split(' - ');
  if (parts.length > 2) return { ok: false, empty: false };
  const start = parseUsDate(parts[0]);
  if (!start) return { ok: false, empty: false };
  const end = parts.length === 2 ? parseUsDate(parts[1]) : start;
  if (!end) return { ok: false, empty: false };
  return {
    ok: true,
    empty: false,
    start: start.iso,
    end: end.iso,
    year: start.year,
    endYear: end.year
  };
}

export function inclusiveDays(startIso, endIso) {
  const start = utcMidnight(startIso);
  const end = utcMidnight(endIso || startIso);
  if (start == null || end == null || end < start) return null;
  return Math.round((end - start) / 86400000) + 1;
}

export function mergedInclusiveDays(ranges) {
  const intervals = [];
  for (const range of ranges || []) {
    if (!range || !range.start) continue;
    const start = utcMidnight(range.start);
    const end = utcMidnight(range.end || range.start);
    if (start == null || end == null || end < start) continue;
    intervals.push([start, end]);
  }
  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  let total = 0;
  let currentStart = null;
  let currentEnd = null;
  for (const [start, end] of intervals) {
    if (currentEnd == null || start > currentEnd + 86400000) {
      if (currentEnd != null) total += spanDays(currentStart, currentEnd);
      currentStart = start;
      currentEnd = end;
    } else if (end > currentEnd) {
      currentEnd = end;
    }
  }
  if (currentEnd != null) total += spanDays(currentStart, currentEnd);
  return total;
}

export function visitDateError(value, now = new Date(), timeZone = process.env.TZ) {
  const parsed = parseVisitDate(value);
  if (!parsed.ok) return 'Invalid date';
  if (parsed.empty) return '';
  const max = yearMax(now, timeZone);
  if (parsed.year < YEAR_MIN || parsed.year > max || parsed.endYear < YEAR_MIN || parsed.endYear > max) {
    return `Year must be between ${YEAR_MIN} and ${max}`;
  }
  const days = inclusiveDays(parsed.start, parsed.end);
  if (days == null) return 'End date must be on or after the start date';
  if (days > MAX_SPAN_DAYS) return `A visit cannot be longer than ${MAX_SPAN_DAYS} days`;
  return '';
}

function utcMidnight(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.getTime();
}

function spanDays(startMs, endMs) {
  return Math.round((endMs - startMs) / 86400000) + 1;
}
