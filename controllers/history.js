import { getConnection } from '../utils/database.js';
import {
  buildHistory,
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
  const resolved = resolvePeriod(req.query, today);
  const period = resolved.ok ? resolved : resolvePeriod({ years: '5' }, today);
  const report = reportFor(period, order);

  res.render('history', {
    title: 'Travel history',
    order,
    period,
    error: resolved.ok ? '' : resolved.message,
    presets: PRESETS.map((years) => ({
      years,
      href: historyHref({ years, order }),
      active: !period.custom && period.preset === years
    })),
    oldestHref: historyHref({ ...hrefPeriod(period), order: 'oldest' }),
    newestHref: historyHref({ ...hrefPeriod(period), order: 'newest' }),
    csvHref: historyHref({ ...hrefPeriod(period), order, csv: true }),
    plain: historyPlainText({ period, ...report }),
    ...report
  });
};

export const getHistoryCsv = (req, res) => {
  const resolved = resolvePeriod(req.query, todayISO());
  if (!resolved.ok) {
    return res.status(422).type('text/plain').send(resolved.message);
  }

  const order = req.query.order === 'newest' ? 'newest' : 'oldest';
  const report = reportFor(resolved, order);
  res.status(200)
    .type('text/csv; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="${csvFilename(resolved)}"`)
    .send(historyToCsv(report.rows));
};

function reportFor(period, order) {
  const data = getConnection().data;
  return buildHistory(data.scratched.world || [], data.world || {}, period, order);
}

function hrefPeriod(period) {
  if (period.custom) return { from: period.from, to: period.to };
  return { years: period.preset };
}
