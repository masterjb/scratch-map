// Visit list and the initial scratch form. Loaded after scratch.js.
// scratch.js calls openVisitsPopup and keeps the legacy popup as a fallback.

const visitDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

async function openVisitsPopup(e) {
  const object = readClickedObject(e);
  if (!object.code) return;

  if (findScratched(object.code)) {
    await openVisitManager(object);
  } else {
    await openInitialScratch(object);
  }
}

function readClickedObject(e) {
  const object = { code: '', name: '' };
  const group = e.target.closest('.entities > g');
  if (!group) return object;

  object.code = group.id;
  for (const key of Object.keys(objectList)) {
    if (object.code.toUpperCase() === key.toUpperCase()) {
      object.name = objectList[key];
    }
  }
  return object;
}

function findScratched(code) {
  for (let i = 0; i < scratchedObjects.length; i++) {
    if (scratchedObjects[i].code.toUpperCase() === code.toUpperCase()) {
      return scratchedObjects[i];
    }
  }
  return null;
}

async function openInitialScratch(object) {
  const slug = escapeHtml(object.name.toLowerCase());
  const saResponse = await Swal.fire({
    title: `Scratch ${object.name}?`,
    icon: 'question',
    target: getPopupTarget(),
    width: 520,
    customClass: { popup: 'visits-popup' },
    html:
      `<label for="visit-year" class="swal2-input-label">Year you visited</label>` +
      `<input id="visit-year" class="swal2-input" placeholder="${new Date().getFullYear()}" type="text" maxlength="5" style="width: -webkit-fill-available;">` +
      `<label for="visit-start" class="swal2-input-label">Start date (optional)</label>` +
      `<input id="visit-start" class="swal2-input" type="date" style="width: -webkit-fill-available;">` +
      `<label for="visit-end" class="swal2-input-label">End date (optional)</label>` +
      `<input id="visit-end" class="swal2-input" type="date" style="width: -webkit-fill-available;">` +
      `<label for="visit-url" class="swal2-input-label">Link to Photo Album</label>` +
      `<input id="visit-url" class="swal2-input" placeholder="https://cloud.mydomain.com/${slug}-trip-photos" type="url" style="width: -webkit-fill-available;">`,
    didOpen: () => {
      const yearInput = document.getElementById('visit-year');
      const startInput = document.getElementById('visit-start');
      startInput.addEventListener('change', () => {
        if (startInput.value) yearInput.value = String(Number(startInput.value.slice(0, 4)));
      });
    },
    preConfirm: () => {
      const result = validateVisitFields(
        document.getElementById('visit-year').value,
        document.getElementById('visit-start').value,
        document.getElementById('visit-end').value,
        document.getElementById('visit-url').value
      );
      if (typeof result === 'string') {
        Swal.showValidationMessage(result);
        return false;
      }
      return result;
    },
    showConfirmButton: true,
    showDenyButton: true,
    confirmButtonText: 'Yes',
    denyButtonText: 'No',
    confirmButtonColor: '#4d9e1b',
    denyButtonColor: '#f54b38'
  });

  if (!saResponse.isConfirmed) return;

  const fields = saResponse.value;
  const scratchResponse = await postLegacyScratch(object, {
    scratch: true,
    year: fields.year,
    url: fields.url
  });
  if (!scratchResponse) return;

  if (!fields.start) return;

  const entry = (scratchResponse.scratched || []).find((item) => item.code.toUpperCase() === object.code.toUpperCase());
  const visit = entry && Array.isArray(entry.visits) ? entry.visits[0] : null;
  if (!visit) {
    Toast.fire({
      target: getPopupTarget(),
      icon: 'error',
      title: 'Scratched, but the date could not be saved'
    });
    return;
  }

  const dated = await sendVisit(object, 'PUT', `/${encodeURIComponent(visit.id)}`, fields);
  if (!dated) {
    Toast.fire({
      target: getPopupTarget(),
      icon: 'error',
      title: 'Scratched, but the date could not be saved'
    });
  }
}

async function openVisitManager(object) {
  let entry = findScratched(object.code);

  const result = await Swal.fire({
    title: object.name,
    target: getPopupTarget(),
    width: 560,
    customClass: { popup: 'visits-popup', htmlContainer: 'visits-popup-html' },
    html: visitManagerHtml(),
    focusConfirm: false,
    showConfirmButton: true,
    confirmButtonText: 'Done',
    confirmButtonColor: '#4d9e1b',
    didOpen: () => {
      paintVisitList();
      const root = Swal.getHtmlContainer();
      root.addEventListener('click', onManagerClick);
      document.getElementById('visit-start').addEventListener('change', () => {
        const startInput = document.getElementById('visit-start');
        if (startInput.value) {
          document.getElementById('visit-year').value = String(Number(startInput.value.slice(0, 4)));
        }
      });
      root.querySelectorAll('input').forEach((input) => {
        input.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          event.stopPropagation();
          if (!document.getElementById('visit-editor').hidden) {
            document.getElementById('visit-save').click();
          }
        });
      });
    },
    preConfirm: () => {
      if (!document.getElementById('visit-editor').hidden) {
        Swal.showValidationMessage('Save or cancel the visit you are editing.');
        return false;
      }
      return {
        unscratch: !document.getElementById('visit-scratched').checked
      };
    }
  });

  if (result.isConfirmed && result.value && result.value.unscratch) {
    const count = (findScratched(object.code) && findScratched(object.code).visits || []).length;
    const confirmed = await Swal.fire({
      title: 'Remove country?',
      text: removalWarning(count),
      icon: 'warning',
      target: getPopupTarget(),
      showCancelButton: true,
      confirmButtonText: 'Remove',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#f54b38',
      focusCancel: true
    });
    if (confirmed.isConfirmed) {
      await postLegacyScratch(object, { scratch: false, year: '', url: '' });
    }
  }

  function paintVisitList() {
    const list = document.getElementById('visit-list');
    if (!list) return;
    const visits = entry && Array.isArray(entry.visits) ? entry.visits : [];
    list.innerHTML = renderVisitRows(visits);
  }

  function setEditorOpen(open) {
    document.getElementById('visit-editor').hidden = !open;
    document.getElementById('visit-add').hidden = open;
    if (!open) document.getElementById('visit-message').textContent = '';
  }

  function openEditor(visit) {
    document.getElementById('visit-id').value = visit ? visit.id : '';
    document.getElementById('visit-year').value = visit ? (visit.year || '') : '';
    document.getElementById('visit-start').value = visit ? (visit.start || '') : '';
    document.getElementById('visit-end').value = visit ? (visit.end || '') : '';
    document.getElementById('visit-url').value = visit ? decodeHtml(visit.url || '') : '';
    document.getElementById('visit-message').textContent = '';
    setEditorOpen(true);
    document.getElementById('visit-year').focus();
  }

  async function onManagerClick(event) {
    if (event.target.closest('#visit-add')) {
      openEditor(null);
      return;
    }
    if (event.target.closest('#visit-cancel')) {
      setEditorOpen(false);
      return;
    }
    const editButton = event.target.closest('[data-action="edit"]');
    if (editButton) {
      const visit = (entry.visits || []).find((item) => item.id === editButton.getAttribute('data-id'));
      if (visit) openEditor(visit);
      return;
    }
    if (event.target.closest('#visit-save')) {
      const fields = validateVisitFields(
        document.getElementById('visit-year').value,
        document.getElementById('visit-start').value,
        document.getElementById('visit-end').value,
        document.getElementById('visit-url').value
      );
      if (typeof fields === 'string') {
        document.getElementById('visit-message').textContent = fields;
        return;
      }
      const id = document.getElementById('visit-id').value;
      const json = await sendVisit(
        object,
        id ? 'PUT' : 'POST',
        id ? `/${encodeURIComponent(id)}` : '',
        fields
      );
      if (!json) return;
      entry = json.entry;
      setEditorOpen(false);
      paintVisitList();
      return;
    }

    const button = event.target.closest('[data-action="delete"]');
    if (!button) return;
    if (!window.confirm('Delete this visit?')) return;

    const json = await sendVisit(object, 'DELETE', `/${encodeURIComponent(button.getAttribute('data-id'))}`, null);
    if (!json) return;
    if (json.removed) {
      Toast.fire({
        target: getPopupTarget(),
        icon: 'success',
        title: json.message
      });
      Swal.close();
      return;
    }
    entry = json.entry;
    paintVisitList();
  }
}

function visitManagerHtml() {
  return (
    `<label for="visit-scratched" class="visit-scratched">` +
      `<span>Scratched:</span>` +
      `<input type="checkbox" id="visit-scratched" checked>` +
    `</label>` +
    `<p class="visit-hint">Uncheck Scratched and press Done to remove this country.</p>` +
    `<div id="visit-list" class="visit-list"></div>` +
    `<button type="button" id="visit-add" class="visit-add">Add visit</button>` +
    `<div id="visit-editor" hidden>` +
      `<input type="hidden" id="visit-id" value="">` +
      `<label for="visit-year" class="swal2-input-label">Year you visited</label>` +
      `<input id="visit-year" class="swal2-input" type="text" maxlength="5" style="width: -webkit-fill-available;">` +
      `<label for="visit-start" class="swal2-input-label">Start date (optional)</label>` +
      `<input id="visit-start" class="swal2-input" type="date" style="width: -webkit-fill-available;">` +
      `<label for="visit-end" class="swal2-input-label">End date (optional)</label>` +
      `<input id="visit-end" class="swal2-input" type="date" style="width: -webkit-fill-available;">` +
      `<label for="visit-url" class="swal2-input-label">Link to Photo Album</label>` +
      `<input id="visit-url" class="swal2-input" type="url" style="width: -webkit-fill-available;">` +
      `<div class="visit-editor-actions">` +
        `<button type="button" id="visit-save">Save visit</button>` +
        `<button type="button" id="visit-cancel">Cancel</button>` +
      `</div>` +
    `</div>` +
    `<p id="visit-message" class="visit-message"></p>`
  );
}

function renderVisitRows(visits) {
  if (!visits.length) return '<p class="visit-empty">No visits yet.</p>';

  return sortVisits(visits).map((visit) => {
    const link = visit.url
      ? `<a href="${visit.url}" target="_blank" rel="noopener noreferrer">Photos</a>`
      : '';
    return (
      `<div class="visit-row">` +
        `<div class="visit-row-main">` +
          `<span class="visit-year">${escapeHtml(visit.year || '—')}</span>` +
          `<span class="visit-range">${escapeHtml(formatRange(visit))}</span>` +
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

function sortVisits(visits) {
  return [...visits].sort((a, b) => {
    const yearA = a.year ? Number(a.year) : Infinity;
    const yearB = b.year ? Number(b.year) : Infinity;
    if (yearA !== yearB) return yearA - yearB;
    if (!!a.start !== !!b.start) return a.start ? -1 : 1;
    if ((a.start || '') !== (b.start || '')) return (a.start || '') < (b.start || '') ? -1 : 1;
    if ((a.end || '') !== (b.end || '')) return (a.end || '') < (b.end || '') ? -1 : 1;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function formatRange(visit) {
  if (!visit.start) return 'undated';
  if (!visit.end || visit.end === visit.start) return visit.start;
  return `${visit.start} – ${visit.end}`;
}

function validateVisitFields(year, start, end, url) {
  year = year.trim();
  start = start.trim();
  end = end.trim();
  url = url.trim();

  if (year.length > 5 || (year.length > 0 && !isValidYear(year))) {
    return 'Invalid Year - must be a number and less than 6 characters.';
  }
  if (start && !isISODate(start)) return 'Invalid start date.';
  if (end && !isISODate(end)) return 'Invalid end date.';
  if (end && !start) return 'End date requires a start date.';
  if (start && end && end < start) return 'End date must be on or after the start date.';
  if (start) {
    const derived = String(Number(start.slice(0, 4)));
    if (year && year !== derived) return 'Year must match the start date.';
    year = derived;
  }
  if ((url.length > 0 && !validator.isURL(url, validatorURLOptions)) || url.length > maxURLLength) {
    return `Invalid URL - must contain a protocol and be less than ${maxURLLength} characters.`;
  }

  return { year, start, end, url };
}

function isISODate(value) {
  const match = visitDatePattern.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

async function postLegacyScratch(object, { scratch, year, url }) {
  try {
    const raw = await fetch('/scratch', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        type: mapType,
        code: object.code,
        scratch,
        year,
        url
      })
    });
    const json = await raw.json();
    if (json.status == 200) {
      applyScratched(json.scratched);
      Toast.fire({
        target: getPopupTarget(),
        icon: 'success',
        title: json.message
      });
      return json;
    }
    Toast.fire({
      target: getPopupTarget(),
      icon: 'error',
      title: json.message || 'Request failed'
    });
    return null;
  } catch (err) {
    Toast.fire({
      target: getPopupTarget(),
      icon: 'error',
      title: 'An unknown error has occurred'
    });
    return null;
  }
}

async function sendVisit(object, method, suffix, fields) {
  try {
    const options = {
      method,
      headers: { 'Accept': 'application/json' }
    };
    if (fields) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify({
        year: fields.year,
        start: fields.start,
        end: fields.end,
        url: fields.url
      });
    }
    const raw = await fetch(
      `/api/visits/${encodeURIComponent(mapType)}/${encodeURIComponent(object.code.toUpperCase())}${suffix}`,
      options
    );
    const json = await raw.json();
    if (json.status == 200) {
      if (json.scratched) applyScratched(json.scratched);
      return json;
    }
    const message = document.getElementById('visit-message');
    if (message) message.textContent = json.message || 'Request failed';
    return null;
  } catch (err) {
    Toast.fire({
      target: getPopupTarget(),
      icon: 'error',
      title: 'An unknown error has occurred'
    });
    return null;
  }
}

function applyScratched(list) {
  scratchedObjects = list;
  if (validTypes.includes(mapType)) {
    objectClass = document.querySelector('.entities');
    objectGroups = objectClass.querySelectorAll(':scope > g');
  }
  renderScratched(objectGroups);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeHtml(value) {
  const el = document.createElement('textarea');
  el.innerHTML = value || '';
  return el.value;
}
