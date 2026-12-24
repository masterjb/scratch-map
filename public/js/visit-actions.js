var VISIT_COMMENT_LIMIT = 200;

function initialScratchPlan(fields) {
  const source = fields || {};
  return {
    requests: 1,
    method: 'POST',
    body: {
      year: source.year || '',
      start: source.start || '',
      end: source.end || '',
      url: source.url || '',
      type: source.type === 'transit' ? 'transit' : 'stay',
      comment: source.comment || ''
    }
  };
}

function removalWarning(count) {
  const visits = Number(count) || 0;
  const label = visits === 1 ? '1 visit' : `${visits} visits`;
  return `Remove this country and its ${label}? This cannot be undone.`;
}

function visitTypeLabel(type) {
  return type === 'transit' ? 'Passing through' : 'Stay';
}

function commentCountLabel(value) {
  return `${String(value ?? '').length}/${VISIT_COMMENT_LIMIT}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// The href for a visit's photo link, or '' when there is no safe link. Stored urls are HTML-encoded
// by sanitizeInput on the server (utils/visits.js), so exactly those entities are decoded first
// (`&amp;` last, so `&amp;quot;` stays text), as the edit form does; escaping the stored value again
// would turn `&#x2F;` into `&amp;#x2F;` and break every link. Hand-edited db.json urls can be raw.
// Only http, https and ftp count as photo links, the default protocols of validator.isURL that the
// server's input check uses, so every stored link shows; anything else (javascript:, data:) is not rendered.
// The server-side twin for the timeline is visitLinkUrl in utils/visits.js.
function visitLinkHref(url) {
  const decoded = String(url ?? '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x2F;/gi, '/')
    .replace(/&amp;/g, '&')
    .trim();
  return /^(https?|ftp):\/\//i.test(decoded) ? escapeHtml(decoded) : '';
}

function formatRange(visit) {
  if (!visit || !visit.start) return 'undated';
  if (!visit.end || visit.end === visit.start) return visit.start;
  return `${visit.start} – ${visit.end}`;
}

function visitField(id, label, control) {
  return (
    `<div class="visit-field">` + `<label class="visit-field-label" for="${id}">${label}</label>` + control + `</div>`
  );
}

function visitFormFieldsHtml(urlPlaceholder) {
  const placeholder = escapeHtml(urlPlaceholder || '');
  return (
    `<div class="visit-fields">` +
    visitField(
      'visit-year',
      'Year you visited',
      `<input id="visit-year" class="visit-control" type="text" inputmode="numeric" maxlength="4" autocomplete="off">`
    ) +
    visitField('visit-start', 'Start date (optional)', `<input id="visit-start" class="visit-control" type="date">`) +
    visitField('visit-end', 'End date (optional)', `<input id="visit-end" class="visit-control" type="date">`) +
    visitField(
      'visit-type',
      'Type',
      `<select id="visit-type" class="visit-control">` +
        `<option value="stay" selected>Stay</option>` +
        `<option value="transit">Passing through</option>` +
        `</select>`
    ) +
    `<div class="visit-field">` +
    `<label class="visit-field-label" for="visit-comment">Comment (optional)</label>` +
    `<input id="visit-comment" class="visit-control" type="text" maxlength="${VISIT_COMMENT_LIMIT}" autocomplete="off" aria-describedby="visit-comment-count">` +
    `<p id="visit-comment-count" class="visit-comment-count">${commentCountLabel('')}</p>` +
    `</div>` +
    visitField(
      'visit-url',
      'Link to Photo Album',
      `<input id="visit-url" class="visit-control" type="url" inputmode="url" autocomplete="url" placeholder="${placeholder}">`
    ) +
    `</div>`
  );
}

function renderVisitRows(visits) {
  if (!visits || !visits.length) return '<p class="visit-empty">No visits yet.</p>';

  return visits
    .map((visit) => {
      const href = visitLinkHref(visit.url);
      const link = href ? `<a href="${href}" target="_blank" rel="noopener noreferrer">Photos</a>` : '';
      const comment = visit.comment ? `<span class="visit-comment">${escapeHtml(visit.comment)}</span>` : '';
      const typeClass = visit.type === 'transit' ? 'visit-type-transit' : 'visit-type-stay';
      return (
        `<div class="visit-row${visit.type === 'transit' ? ' visit-row-transit' : ''}">` +
        `<div class="visit-row-main">` +
        `<span class="visit-year">${escapeHtml(visit.year || '—')}</span>` +
        `<span class="visit-range">${escapeHtml(formatRange(visit))}</span>` +
        `<span class="visit-type ${typeClass}">${escapeHtml(visitTypeLabel(visit.type))}</span>` +
        comment +
        `</div>` +
        `<div class="visit-row-actions">` +
        link +
        `<button type="button" data-action="edit" data-id="${escapeHtml(visit.id)}">Edit</button>` +
        `<button type="button" data-action="delete" data-id="${escapeHtml(visit.id)}">Delete</button>` +
        `</div>` +
        `</div>`
      );
    })
    .join('');
}
