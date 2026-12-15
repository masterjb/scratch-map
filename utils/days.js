// A visit year has to be plausible, and a single visit cannot span more
// than about three years (leap days included). Documented in docs/VISITS.md.
export const YEAR_MIN = 1900;
export const YEAR_MAX_OFFSET = 10;
export const MAX_SPAN_DAYS = 1098;

export function yearMax(now = new Date()) {
  return localYear(now) + YEAR_MAX_OFFSET;
}

const plausibleYearPattern = /^(0|[1-9]\d{0,3})$/;

export function isPlausibleYear(year, now = new Date()) {
  if (!plausibleYearPattern.test(String(year))) return false;
  const number = Number(year);
  return number >= YEAR_MIN && number <= yearMax(now);
}

export function localYear(now = new Date(), timeZone = process.env.TZ) {
  return Number(localISODate(now, timeZone).slice(0, 4));
}

// Calendar date in the container timezone (the TZ environment variable).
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

export function inclusiveDays(startIso, endIso) {
  const start = utcMidnight(startIso);
  const end = utcMidnight(endIso || startIso);
  if (start == null || end == null || end < start) return null;
  return Math.round((end - start) / 86400000) + 1;
}

// Unique inclusive days across ranges. Overlaps and touching days merge.
// Each range is { start, end } as YYYY-MM-DD. This does not walk each day.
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

export function yearRangeMessage(now = new Date()) {
  return `Year must be between ${YEAR_MIN} and ${yearMax(now)}`;
}

export function spanLimitMessage() {
  return `A visit cannot be longer than ${MAX_SPAN_DAYS} days`;
}

function utcMidnight(iso) {
  if (typeof iso !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date.getTime();
}

function spanDays(startMs, endMs) {
  return Math.round((endMs - startMs) / 86400000) + 1;
}
