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

function formatRange(visit) {
  if (!visit || !visit.start) return 'undated';
  if (!visit.end || visit.end === visit.start) return visit.start;
  return `${visit.start} – ${visit.end}`;
}

function visitFormFieldsHtml() {
  return (
    `<label for="visit-type" class="swal2-input-label">Type</label>` +
    `<select id="visit-type" class="swal2-select">` +
      `<option value="stay" selected>Stay</option>` +
      `<option value="transit">Passing through</option>` +
    `</select>` +
    `<label for="visit-comment" class="swal2-input-label">Comment (optional)</label>` +
    `<input id="visit-comment" class="swal2-input" type="text" maxlength="${VISIT_COMMENT_LIMIT}" style="width: -webkit-fill-available;">` +
    `<p id="visit-comment-count" class="visit-comment-count">${commentCountLabel('')}</p>`
  );
}

function renderVisitRows(visits) {
  if (!visits || !visits.length) return '<p class="visit-empty">No visits yet.</p>';

  return visits.map((visit) => {
    const link = visit.url
      ? `<a href="${visit.url}" target="_blank" rel="noopener noreferrer">Photos</a>`
      : '';
    const comment = visit.comment
      ? `<span class="visit-comment">${escapeHtml(visit.comment)}</span>`
      : '';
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
  }).join('');
}
