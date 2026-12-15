function initialScratchPlan(fields) {
  const source = fields || {};
  return {
    requests: 1,
    method: 'POST',
    body: {
      year: source.year || '',
      start: source.start || '',
      end: source.end || '',
      url: source.url || ''
    }
  };
}

function removalWarning(count) {
  const visits = Number(count) || 0;
  const label = visits === 1 ? '1 visit' : `${visits} visits`;
  return `Remove this country and its ${label}? This cannot be undone.`;
}
