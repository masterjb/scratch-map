import { validTypes, getConnection } from '../utils/database.js';
import { buildHistory, historyHref, historyPlainText, historyToCsv, resolvePeriod, todayISO } from '../utils/history.js';

const PRESETS = [3, 5, 7, 10];

export const getHistory = (req, res) => {
  const today = todayISO();
  const selected = resolveMap(req.query.map);
  const map = selected.ok ? selected.map : 'world';
  const resolved = resolvePeriod(req.query, today);
  const period = resolved.ok ? resolved : resolvePeriod({ years: '5' }, today);
  const report = reportFor(map, period);
  const errors = [selected.ok ? '' : selected.message, resolved.ok ? '' : resolved.message].filter(Boolean);

  res.render('history', {
    title: 'Travel history',
    map,
    period,
    error: errors.join(' '),
    maps: validTypes.map((type) => ({
      type,
      label: labelFor(type),
      href: historyHref({ ...hrefPeriod(period), map: type }),
      active: type === map
    })),
    presets: PRESETS.map((years) => ({
      years,
      href: historyHref({ years, map }),
      active: !period.custom && period.preset === years
    })),
    csvHref: historyHref({ ...hrefPeriod(period), map, csv: true }),
    csvExcelHref: historyHref({ ...hrefPeriod(period), map, csv: true, sep: ';' }),
    plain: historyPlainText({ period, ...report }),
    ...report
  });
};

export const getHistoryCsv = (req, res) => {
  const selected = resolveMap(req.query.map);
  if (!selected.ok) return res.status(422).type('text/plain').send(selected.message);
  const resolved = resolvePeriod(req.query, todayISO());
  if (!resolved.ok) return res.status(422).type('text/plain').send(resolved.message);
  const separator = new URLSearchParams((req.originalUrl || '').split('?')[1] || '').get('sep');
  if (separator != null && separator !== ',' && separator !== ';') {
    return res.status(422).type('text/plain').send('Invalid separator');
  }
  const report = reportFor(selected.map, resolved);
  const semicolon = separator === ';';
  res.status(200)
    .type('text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="travel-history_${resolved.from}_to_${resolved.to}.csv"`)
    .send(historyToCsv(report.rows, { separator: semicolon ? ';' : ',', bom: semicolon }));
};

function reportFor(map, period) {
  const data = getConnection().data;
  return buildHistory(data.scratched[map] || [], data[map] || {}, period);
}

function resolveMap(value) {
  if (value == null || value === '' || value === 'world') return { ok: true, map: 'world' };
  if (typeof value !== 'string' || !validTypes.includes(value)) return { ok: false, message: 'Invalid map' };
  return { ok: true, map: value };
}

function hrefPeriod(period) {
  if (period.custom) return { from: period.from, to: period.to };
  return { years: period.preset };
}

function labelFor(name) {
  return String(name).split('-').map((word) => word ? word[0].toUpperCase() + word.slice(1) : word).join(' ');
}
