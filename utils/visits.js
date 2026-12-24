import { randomUUID } from 'node:crypto';
import validator from 'validator';
import { inclusiveDays, isPlausibleYear, MAX_SPAN_DAYS, spanLimitMessage, yearRangeMessage } from './days.js';
import { normalizeCode } from './home.js';

// Same limits as controllers/index.js so a visit URL is accepted exactly
// when a legacy scratch URL would be accepted.
export const MAX_URL_LENGTH = 1024;
export const MAX_COMMENT_LENGTH = 200;
export const VISIT_TYPE_STAY = 'stay';
export const VISIT_TYPE_TRANSIT = 'transit';

const validatorURLOptions = {
  require_protocol: true
};

const yearPattern = /^(0|[1-9]\d*)$/;
const isoDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidYear(year) {
  return yearPattern.test(year);
}

// Returns the UTC date parts when value is a real calendar day, otherwise null.
export function parseISODate(value) {
  if (typeof value !== 'string') return null;
  const match = isoDatePattern.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }

  return { year, month, day, iso: value };
}

export function yearFromISODate(iso) {
  return String(Number(iso.slice(0, 4)));
}

export function visitTypeLabel(type) {
  return type === VISIT_TYPE_TRANSIT ? 'Passing through' : 'Stay';
}

// Collapse whitespace and cap a comment already in the database. The API
// rejects an over-long comment instead of clipping it.
export function repairStoredComment(value) {
  if (typeof value !== 'string') return '';
  const flat = value.replace(/\s+/g, ' ').trim();
  if (flat.length <= MAX_COMMENT_LENGTH) return flat;
  let out = '';
  for (const point of Array.from(flat)) {
    if (out.length + point.length > MAX_COMMENT_LENGTH) break;
    out += point;
  }
  return out;
}

export function isTransit(visit) {
  return Boolean(visit && visit.type === VISIT_TYPE_TRANSIT);
}

export function createVisit({
  id,
  year = '',
  start = '',
  end = '',
  url = '',
  type = VISIT_TYPE_STAY,
  comment = ''
} = {}) {
  return {
    id: id || randomUUID(),
    year: year || '',
    start: start || '',
    end: end || '',
    url: url || '',
    type: type === VISIT_TYPE_TRANSIT ? VISIT_TYPE_TRANSIT : VISIT_TYPE_STAY,
    comment: typeof comment === 'string' ? comment : ''
  };
}

// Mirrors the encoding in controllers/index.js so stored links render the
// same way on the home page (href!=...).
// Embed JSON inside a <script> block without letting a comment close the tag.
export function jsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function sanitizeInput(string) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#x27;',
    '/': '&#x2F;'
  };
  const reg = /[&<>"'/]/gi;
  return String(string).replace(reg, (match) => map[match]);
}

// The plain url for a visit's photo link, or '' when there is no safe link. Stored urls carry the
// entities sanitizeInput writes, so exactly those are decoded (`&amp;` last); hand-edited db.json
// urls can be raw. Only http, https and ftp count as photo links (no javascript: or data:): exactly
// the default protocols of validator.isURL behind validatorURLOptions (here and in
// controllers/index.js), so every link the API stores is shown. Pug escapes the result once in href. The client twin for the map popup is visitLinkHref in
// public/js/visit-actions.js, which cannot import this module (plain script tag).
export function visitLinkUrl(url) {
  const decoded = String(url ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&amp;/g, '&')
    .trim();
  return /^(https?|ftp):\/\//i.test(decoded) ? decoded : '';
}

function readString(value) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  return value.trim();
}

// Omitted, null, or blank means stay. Any other non-string is rejected.
function readType(value) {
  if (value === undefined || value === null || value === '') return VISIT_TYPE_STAY;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || VISIT_TYPE_STAY;
}

function normalizeComment(value) {
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Normalize one visit. Year-only visits are allowed. A start date sets the
 * year. An end date requires a start date and must be on or after it. A
 * start date with no end date is a one-day visit.
 */
export function validateVisitInput(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const yearInput = readString(source.year);
  const startInput = readString(source.start);
  const endInput = readString(source.end);
  const urlInput = readString(source.url);
  const commentInput = readString(source.comment);
  const typeInput = readType(source.type);

  if (
    yearInput === null ||
    startInput === null ||
    endInput === null ||
    urlInput === null ||
    commentInput === null ||
    typeInput === null
  ) {
    return { ok: false, message: 'Invalid data type' };
  }

  let year = yearInput;
  const start = startInput;
  const end = endInput;
  const url = urlInput;

  if (year.length > 4) {
    return { ok: false, message: 'Invalid year length' };
  }
  if (year.length > 0 && !isValidYear(year)) {
    return { ok: false, message: 'Invalid year' };
  }
  if (year.length > 0 && !isPlausibleYear(year)) {
    return { ok: false, message: yearRangeMessage() };
  }
  if (start && !parseISODate(start)) {
    return { ok: false, message: 'Invalid start date' };
  }
  if (end && !parseISODate(end)) {
    return { ok: false, message: 'Invalid end date' };
  }
  if (end && !start) {
    return { ok: false, message: 'End date requires a start date' };
  }
  if (start && end && end < start) {
    return { ok: false, message: 'End date must be on or after the start date' };
  }
  if (start) {
    const derived = yearFromISODate(start);
    if (!isPlausibleYear(derived)) {
      return { ok: false, message: yearRangeMessage() };
    }
    if (year && year !== derived) {
      return { ok: false, message: 'Year must match the start date' };
    }
    year = derived;
    const span = inclusiveDays(start, end || start);
    if (span > MAX_SPAN_DAYS) {
      return { ok: false, message: spanLimitMessage() };
    }
  }
  if (url.length > MAX_URL_LENGTH) {
    return { ok: false, message: 'Invalid url length' };
  }
  if (url.length > 0 && !validator.isURL(url, validatorURLOptions)) {
    return { ok: false, message: 'Invalid url' };
  }
  if (typeInput !== VISIT_TYPE_STAY && typeInput !== VISIT_TYPE_TRANSIT) {
    return { ok: false, message: 'Invalid visit type' };
  }
  const comment = normalizeComment(commentInput);
  if (comment.length > MAX_COMMENT_LENGTH) {
    return { ok: false, message: 'Comment is too long' };
  }

  return {
    ok: true,
    value: {
      year,
      start,
      end,
      url,
      type: typeInput,
      comment
    }
  };
}

function yearNumber(year) {
  if (!year) return Number.POSITIVE_INFINITY;
  const number = Number(year);
  return Number.isFinite(number) ? number : Number.POSITIVE_INFINITY;
}

/**
 * Oldest first. Empty years sort last. Within a year, dated visits sort by
 * start date and undated visits sort after them. Equal start and end dates
 * break ties by country name, then code, then visit id.
 */
export function compareVisits(a, b) {
  const yearDiff = yearNumber(a.year) - yearNumber(b.year);
  if (yearDiff !== 0) return yearDiff;

  const aDated = a.start ? 0 : 1;
  const bDated = b.start ? 0 : 1;
  if (aDated !== bDated) return aDated - bDated;

  if ((a.start || '') !== (b.start || '')) {
    return (a.start || '') < (b.start || '') ? -1 : 1;
  }
  if ((a.end || '') !== (b.end || '')) {
    return (a.end || '') < (b.end || '') ? -1 : 1;
  }
  const nameDiff = String(a.name || '').localeCompare(String(b.name || ''));
  if (nameDiff !== 0) return nameDiff;
  const codeDiff = String(a.code || '').localeCompare(String(b.code || ''));
  if (codeDiff !== 0) return codeDiff;
  return String(a.id || '').localeCompare(String(b.id || ''));
}

// Entry-level year/url stay in sync with the earliest visit so an
// unmodified 1.2 reader still shows a sensible single value.
export function refreshMirror(entry) {
  const visits = Array.isArray(entry.visits) ? entry.visits : [];
  if (visits.length === 0) {
    entry.year = '';
    entry.url = '';
    return entry;
  }

  const earliest = [...visits].sort(compareVisits)[0];
  entry.year = earliest.year || '';
  entry.url = earliest.url || '';
  return entry;
}

/**
 * Keep a legacy single year/url scratch aligned with visits.
 * Multiple visits, or a visit that already has dates, are left alone so
 * POST /scratch cannot wipe them. The posted year/url are still stored on
 * the entry by the caller, matching the 1.2 contract.
 */
export function syncLegacyVisit(entry) {
  const year = entry.year || '';
  const url = entry.url || '';

  if (!Array.isArray(entry.visits) || entry.visits.length === 0) {
    entry.visits = [createVisit({ year, url, start: '', end: '' })];
    return entry;
  }

  if (entry.visits.length === 1 && !entry.visits[0].start && !entry.visits[0].end) {
    entry.visits[0].year = year;
    entry.visits[0].url = url;
    entry.visits[0].start = entry.visits[0].start || '';
    entry.visits[0].end = entry.visits[0].end || '';
    return entry;
  }

  return entry;
}

export function formatDateRange(visit) {
  if (!visit || !visit.start) return 'undated';
  if (!visit.end || visit.end === visit.start) return visit.start;
  return `${visit.start} – ${visit.end}`;
}

export function homeVisitRows(entries, names = {}) {
  const rows = [];
  for (const entry of entries || []) {
    // Names are keyed by the upper-case code; old or hand-edited data may store `de`.
    const name = names[normalizeCode(entry.code)] || entry.code;
    const visits =
      Array.isArray(entry.visits) && entry.visits.length
        ? entry.visits
        : [{ year: entry.year || '', start: '', end: '', url: entry.url || '' }];
    for (const visit of visits) {
      const year = visit.year || (visit.start ? String(visit.start).slice(0, 4) : '');
      rows.push({
        name,
        year: year || '—',
        dates: visit.start ? formatDateRange(visit) : year ? `${year} (no exact dates)` : '—',
        url: visit.url || '',
        type: isTransit(visit) ? VISIT_TYPE_TRANSIT : VISIT_TYPE_STAY,
        typeLabel: visitTypeLabel(visit.type),
        transit: isTransit(visit),
        comment: typeof visit.comment === 'string' ? visit.comment : ''
      });
    }
  }
  return rows;
}
