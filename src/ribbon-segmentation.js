/**
 * Split a long ribbon around perpendicular crossing strips so two
 * coplanar surfaces never occupy the same footprint at a junction.
 * Returns non-empty [start, end] intervals in ascending world coordinates.
 */
export function segmentRibbonIntervals(start, end, crossingCenters, halfWidth) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || !(end > start) ||
      !Number.isFinite(halfWidth) || halfWidth < 0 || !Array.isArray(crossingCenters)) {
    throw new TypeError('Ribbon segmentation requires finite bounds, crossing centers and a non-negative half-width.');
  }
  const cuts = crossingCenters
    .filter(Number.isFinite)
    .map(center => [Math.max(start, center - halfWidth), Math.min(end, center + halfWidth)])
    .filter(([cutStart, cutEnd]) => cutEnd > cutStart)
    .sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const cut of cuts) {
    const previous = merged[merged.length - 1];
    if (previous && cut[0] <= previous[1]) previous[1] = Math.max(previous[1], cut[1]);
    else merged.push(cut);
  }
  const segments = [];
  let cursor = start;
  for (const [cutStart, cutEnd] of merged) {
    if (cutStart > cursor) segments.push([cursor, cutStart]);
    cursor = Math.max(cursor, cutEnd);
  }
  if (cursor < end) segments.push([cursor, end]);
  return segments;
}
