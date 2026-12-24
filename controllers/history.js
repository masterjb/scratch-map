import { validTypes, getConnection } from '../utils/database.js';
import { mapLabel, resolveMapType } from '../utils/maps.js';
import {
  buildHistory,
  countryLabel,
  csvFilename,
  historyHref,
  historyPlainText,
  historyToCsv,
  resolvePeriod,
  todayISO
} from '../utils/history.js';

const PRESETS = [3, 5, 7, 10];

export const getHistory = (req, res) => {
  const today = todayISO();
  const order = req.query.order === 'newest' ? 'newest' : 'oldest';
  const selected = resolveMapType(req.query.map);
  const map = selected.ok ? selected.map : 'world';
  const resolved = resolvePeriod(req.query, today);
  const period = resolved.ok ? resolved : resolvePeriod({ years: '5' }, today);
  const report = reportFor(map, period, order);
  const errors = [selected.ok ? '' : selected.message, resolved.ok ? '' : resolved.message].filter(Boolean);

  res.render('history', {
    title: 'Travel history',
    // The country list label comes from utils/history.js, the same as in the plain text.
    countryLabel,
    order,
    map,
    useFlags: map === 'world',
    period,
    error: errors.join(' '),
    maps: validTypes.map((type) => ({
      type,
      label: mapLabel(type),
      href: historyHref({ ...hrefPeriod(period), order, map: type }),
      active: type === map
    })),
    presets: PRESETS.map((years) => ({
      years,
      href: historyHref({ years, order, map }),
      active: !period.custom && period.preset === years
    })),
    oldestHref: historyHref({ ...hrefPeriod(period), order: 'oldest', map }),
    newestHref: historyHref({ ...hrefPeriod(period), order: 'newest', map }),
    csvHref: historyHref({ ...hrefPeriod(period), order, map, csv: true }),
    csvExcelHref: historyHref({ ...hrefPeriod(period), order, map, csv: true, sep: ';' }),
    plain: historyPlainText({ period, ...report }),
    ...report
  });
};

export const getHistoryCsv = (req, res) => {
  const selected = resolveMapType(req.query.map);
  if (!selected.ok) return res.status(422).type('text/plain').send(selected.message);
  const resolved = resolvePeriod(req.query, todayISO());
  if (!resolved.ok) {
    return res.status(422).type('text/plain').send(resolved.message);
  }

  const separator = new URLSearchParams((req.originalUrl || '').split('?')[1] || '').get('sep');
  if (separator != null && separator !== ',' && separator !== ';') {
    return res.status(422).type('text/plain').send('Invalid separator');
  }
  const semicolon = separator === ';';

  const order = req.query.order === 'newest' ? 'newest' : 'oldest';
  const report = reportFor(selected.map, resolved, order);
  res
    .status(200)
    .type('text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="${csvFilename(resolved)}"`)
    .send(historyToCsv(report.rows, { separator: semicolon ? ';' : ',', bom: semicolon }));
};

function reportFor(map, period, order) {
  const data = getConnection().data;
  // HOME_COUNTRY is a world map code, so it applies to the world map only.
  const home = map === 'world' ? global.HOME_COUNTRY || '' : '';
  return buildHistory(data.scratched[map] || [], data[map] || {}, period, order, { home });
}

function hrefPeriod(period) {
  if (period.custom) return { from: period.from, to: period.to };
  return { years: period.preset };
}
