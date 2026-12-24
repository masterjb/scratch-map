import { writeBackup } from '../utils/backup.js';
import { validTypes, getConnection, getDatabaseFile } from '../utils/database.js';
import { mapLabel, resolveMapType } from '../utils/maps.js';
import { homeCountryName, normalizeCode } from '../utils/home.js';
import { buildTimeline, rankCountries, timelineStats } from '../utils/timeline.js';
import { compareVisits, createVisit, refreshMirror, sanitizeInput, validateVisitInput } from '../utils/visits.js';

const visitIdPattern = /^[A-Za-z0-9-]{1,80}$/;

function timelineHref(order, ranks, map) {
  const params = new URLSearchParams();
  if (map && map !== 'world') params.set('map', map);
  if (order === 'oldest') params.set('order', 'oldest');
  if (ranks === 'all') params.set('ranks', 'all');
  const query = params.toString();
  return query ? `/timeline?${query}` : '/timeline';
}

export const getTimeline = (req, res) => {
  const order = req.query.order === 'oldest' ? 'oldest' : 'newest';
  const ranks = req.query.ranks === 'all' ? 'all' : 'top';
  const selected = resolveMapType(req.query.map);
  const map = selected.ok ? selected.map : 'world';
  const data = getConnection().data;
  // HOME_COUNTRY is a world map code, so it applies to the world map only.
  const home = map === 'world' ? global.HOME_COUNTRY || '' : '';
  const groups = buildTimeline(data.scratched[map] || [], data[map] || {}, order, { home });
  const visits = groups.flatMap((group) => group.visits);
  const ranking = rankCountries(visits, { home });
  const rankingShown = ranks === 'all' ? ranking : ranking.slice(0, 10);

  res.render('timeline', {
    title: 'Timeline',
    groups,
    order,
    ranks,
    map,
    useFlags: map === 'world',
    mapError: selected.ok ? '' : selected.message,
    maps: validTypes.map((type) => ({
      type,
      label: mapLabel(type),
      href: timelineHref(order, ranks, type),
      active: type === map
    })),
    stats: timelineStats(visits, { home }),
    homeName: homeCountryName(home),
    ranking,
    rankingShown,
    newestHref: timelineHref('newest', ranks, map),
    oldestHref: timelineHref('oldest', ranks, map),
    ranksHref: timelineHref(order, ranks === 'all' ? 'top' : 'all', map)
  });
};

export const getVisits = (req, res) => {
  const located = locateCountry(req, res);
  if (!located) return;

  const entry = findEntry(located.type, located.code);
  sortStoredVisits(entry);
  return res.status(200).json({
    status: 200,
    entry: entry || null,
    visits: entry && Array.isArray(entry.visits) ? entry.visits : []
  });
};

export const postVisit = (req, res) => {
  const located = locateCountry(req, res);
  if (!located) return;

  const parsed = validateVisitInput(req.body || {});
  if (!parsed.ok) {
    return res.status(422).json({ status: 422, message: parsed.message });
  }

  const visit = createVisit({
    ...parsed.value,
    url: sanitizeInput(parsed.value.url)
  });

  const scratched = getConnection().data.scratched[located.type];
  let entry = findEntry(located.type, located.code);
  if (!entry) {
    entry = {
      code: located.code,
      year: '',
      url: '',
      visits: []
    };
    scratched.push(entry);
  }
  if (!Array.isArray(entry.visits)) entry.visits = [];
  entry.visits.push(visit);
  refreshMirror(entry);
  sortStoredVisits(entry);
  getConnection().write();

  return res.status(200).json({
    status: 200,
    message: `${located.code} visit added`,
    entry,
    scratched
  });
};

export const putVisit = (req, res) => {
  const located = locateCountry(req, res);
  if (!located) return;
  if (!isVisitId(req.params.visitId)) {
    return res.status(422).json({ status: 422, message: 'Invalid visit id' });
  }

  const parsed = validateVisitInput(req.body || {});
  if (!parsed.ok) {
    return res.status(422).json({ status: 422, message: parsed.message });
  }

  const entry = findEntry(located.type, located.code);
  if (!entry || !Array.isArray(entry.visits)) {
    return res.status(422).json({ status: 422, message: 'Visit not found' });
  }

  const visit = entry.visits.find((item) => item.id === req.params.visitId);
  if (!visit) {
    return res.status(422).json({ status: 422, message: 'Visit not found' });
  }

  visit.year = parsed.value.year;
  visit.start = parsed.value.start;
  visit.end = parsed.value.end;
  visit.url = sanitizeInput(parsed.value.url);
  visit.type = parsed.value.type;
  visit.comment = parsed.value.comment;
  refreshMirror(entry);
  sortStoredVisits(entry);
  getConnection().write();

  return res.status(200).json({
    status: 200,
    message: `${located.code} visit updated`,
    entry,
    scratched: getConnection().data.scratched[located.type]
  });
};

export const deleteVisit = (req, res) => {
  const located = locateCountry(req, res);
  if (!located) return;
  if (!isVisitId(req.params.visitId)) {
    return res.status(422).json({ status: 422, message: 'Invalid visit id' });
  }

  const scratched = getConnection().data.scratched[located.type];
  const entryIndex = scratched.findIndex((item) => normalizeCode(item.code) === located.code);
  if (entryIndex === -1 || !Array.isArray(scratched[entryIndex].visits)) {
    return res.status(422).json({ status: 422, message: 'Visit not found' });
  }

  const entry = scratched[entryIndex];
  const visitIndex = entry.visits.findIndex((item) => item.id === req.params.visitId);
  if (visitIndex === -1) {
    return res.status(422).json({ status: 422, message: 'Visit not found' });
  }

  writeBackup(getDatabaseFile());
  entry.visits.splice(visitIndex, 1);

  let removed = false;
  if (entry.visits.length === 0) {
    scratched.splice(entryIndex, 1);
    removed = true;
  } else {
    refreshMirror(entry);
    sortStoredVisits(entry);
  }

  getConnection().write();

  return res.status(200).json({
    status: 200,
    message: removed ? `${located.code} unscratched` : `${located.code} visit deleted`,
    removed,
    entry: removed ? null : entry,
    scratched
  });
};

function sortStoredVisits(entry) {
  if (!entry || !Array.isArray(entry.visits)) return entry;
  entry.visits.sort(compareVisits);
  return entry;
}

function locateCountry(req, res) {
  const type = req.params.mapType;
  const code = normalizeCode(req.params.code);

  if (typeof type !== 'string' || !validTypes.includes(type)) {
    res.status(422).json({ status: 422, message: 'Invalid object type' });
    return null;
  }
  if (!code || code.length > 3 || !(code in getConnection().data[type])) {
    res.status(422).json({ status: 422, message: 'Invalid object code' });
    return null;
  }

  return { type, code };
}

// Stored codes from older or hand-edited data may differ in case or carry spaces (` fr `);
// normalizeCode makes them the same country as the URL code, and the stored code is never rewritten.
function findEntry(type, code) {
  const scratched = getConnection().data.scratched[type] || [];
  return scratched.find((item) => normalizeCode(item.code) === code) || null;
}

function isVisitId(id) {
  return typeof id === 'string' && visitIdPattern.test(id);
}
