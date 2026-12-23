import { getConnection } from '../utils/database.js';
import { buildCountryOverview, resolveCountryFilter } from '../utils/countries.js';

const FILTER_LINKS = [
  { key: 'all', label: 'All', href: '/countries' },
  { key: 'visited', label: 'Visited', href: '/countries?show=visited' },
  { key: 'not-yet', label: 'Not yet', href: '/countries?show=not-yet' }
];

// Countries overview of the world map (utils/countries.js, docs/VISITS.md).
export const getCountries = (req, res) => {
  const data = getConnection().data;
  const overview = buildCountryOverview(data.scratched.world || [], {
    // HOME_COUNTRY is a world map code, and this page shows the world map only.
    home: global.HOME_COUNTRY || '',
    show: resolveCountryFilter(req.query.show)
  });

  res.render('countries', {
    title: 'Countries',
    ...overview,
    filters: FILTER_LINKS.map((link) => ({ ...link, active: link.key === overview.show }))
  });
};
