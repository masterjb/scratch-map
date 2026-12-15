import { validTypes, getConnection } from '../utils/database.js';
import { buildTimeline, collectVisits, rankCountries, timelineStats } from '../utils/timeline.js';

export const getTimeline = (req, res) => {
  const selected = resolveMap(req.query.map);
  const map = selected.ok ? selected.map : 'world';
  const order = req.query.order === 'oldest' ? 'oldest' : 'newest';
  const data = getConnection().data;
  const groups = buildTimeline(data.scratched[map] || [], data[map] || {}, order);
  const visits = collectVisits(data.scratched[map] || [], data[map] || {});
  const ranks = req.query.ranks === 'all' ? 'all' : 'top';
  const ranking = rankCountries(visits);

  res.render('timeline', {
    title: 'Timeline',
    groups,
    order,
    map,
    mapError: selected.ok ? '' : selected.message,
    maps: validTypes.map((type) => ({
      type,
      label: labelFor(type),
      href: timelineHref(order, ranks, type),
      active: type === map
    })),
    stats: timelineStats(visits),
    ranking: ranks === 'all' ? ranking : ranking.slice(0, 10),
    rankingHasMore: ranking.length > 10 && ranks !== 'all',
    newestHref: timelineHref('newest', ranks, map),
    oldestHref: timelineHref('oldest', ranks, map),
    ranksHref: timelineHref(order, ranks === 'all' ? 'top' : 'all', map)
  });
};

function resolveMap(value) {
  if (value == null || value === '' || value === 'world') return { ok: true, map: 'world' };
  if (typeof value !== 'string' || !validTypes.includes(value)) return { ok: false, message: 'Invalid map' };
  return { ok: true, map: value };
}

function timelineHref(order, ranks, map) {
  const params = new URLSearchParams();
  if (map && map !== 'world') params.set('map', map);
  if (order === 'oldest') params.set('order', 'oldest');
  if (ranks === 'all') params.set('ranks', 'all');
  const query = params.toString();
  return query ? `/timeline?${query}` : '/timeline';
}

function labelFor(name) {
  return String(name).split('-').map((word) => word ? word[0].toUpperCase() + word.slice(1) : word).join(' ');
}
