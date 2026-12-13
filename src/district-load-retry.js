export function districtRetryDelay(attempt) {
  const count = Number.isFinite(attempt) ? Math.max(1, Math.floor(attempt)) : 1;
  return Math.min(30000, 500 * (2 ** Math.min(count - 1, 16)));
}
