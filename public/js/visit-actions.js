function removalWarning(count) {
  const visits = Number(count) || 0;
  const label = visits === 1 ? '1 visit' : `${visits} visits`;
  return `Remove this country and its ${label}? This cannot be undone.`;
}
