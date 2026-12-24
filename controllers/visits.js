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

  const entries = findEntries(located.type, located.code);
  entries.forEach(sortStoredVisits);
  const entry = countryView(entries);
  return res.status(200).json({
    status: 200,
    entry,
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
  const entries = findEntries(located.type, located.code);
  let entry = entries[0];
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
    entry: countryView(entries.length > 0 ? entries : [entry]),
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

  const entries = findEntries(located.type, located.code);
  const entry = entryHoldingVisit(entries, req.params.visitId);
  if (!entry) {
    return res.status(422).json({ status: 422, message: 'Visit not found' });
  }

  const visit = entry.visits.find((item) => item.id === req.params.visitId);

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
    entry: countryView(entries),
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
  const entries = findEntries(located.type, located.code);
  const entry = entryHoldingVisit(entries, req.params.visitId);
  if (!entry) {
    return res.status(422).json({ status: 422, message: 'Visit not found' });
  }

  writeBackup(getDatabaseFile());
  entry.visits.splice(
    entry.visits.findIndex((item) => item.id === req.params.visitId),
    1
  );

  // The country stays scratched while another entry with the same code still holds visits.
  const withVisits = entries.filter((item) => Array.isArray(item.visits) && item.visits.length > 0);

  if (withVisits.length === 0) {
    // The last visit is gone. The emptied entry goes: its year/url are only the stale mirror of
    // that visit (refreshMirror has not run). An empty sibling (` fr ` with `visits: []` from
    // hand-edited data) goes too, or /countries would still count the country. A sibling with its
    // own year or url is normally given a visit by the startup migration (utils/visits-migrate.js);
    // should one reach this point anyway, it stays untouched, because the home page still shows it
    // as a visit row (homeVisitRows), and the country stays scratched. The backup above was written first.
    for (const item of entries) {
      if (item === entry || !(item.year || item.url)) scratched.splice(scratched.indexOf(item), 1);
    }
  } else if (entry.visits.length === 0) {
    scratched.splice(scratched.indexOf(entry), 1);
  } else {
    refreshMirror(entry);
    sortStoredVisits(entry);
  }

  getConnection().write();

  // `removed` reports db.json: true only when no entry of the country is stored any more.
  const stillStored = entries.filter((item) => scratched.includes(item));
  const removed = stillStored.length === 0;

  return res.status(200).json({
    status: 200,
    message: removed ? `${located.code} unscratched` : `${located.code} visit deleted`,
    removed,
    entry: countryView(stillStored),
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
// One country can even sit in several entries: ` fr ` from hand-edited data plus the `FR` entry that
// adding a visit created before this lookup normalised codes. Every matching entry counts, in stored
// order; they are not merged in db.json, because stored entries are never rewritten.
function findEntries(type, code) {
  const scratched = getConnection().data.scratched[type] || [];
  return scratched.filter((item) => normalizeCode(item.code) === code);
}

function entryHoldingVisit(entries, visitId) {
  return (
    entries.find((item) => Array.isArray(item.visits) && item.visits.some((visit) => visit.id === visitId)) || null
  );
}

// What the API returns for a country: its entry, or for a country stored in several entries a copy
// of the first one with the visits of all of them. The copy gets a new visits array, so a later
// write() never copies one entry's visits into another.
function countryView(entries) {
  if (entries.length === 0) return null;
  if (entries.length === 1) return entries[0];
  const visits = entries.flatMap((item) => (Array.isArray(item.visits) ? item.visits : [])).sort(compareVisits);
  return refreshMirror({ ...entries[0], visits });
}

function isVisitId(id) {
  return typeof id === 'string' && visitIdPattern.test(id);
}
