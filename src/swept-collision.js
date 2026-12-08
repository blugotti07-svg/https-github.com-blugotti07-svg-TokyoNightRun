/**
 * Continuous swept-circle collision against an axis-aligned XZ rectangle.
 * Uses the true rounded-rectangle Minkowski boundary, avoiding the overly
 * conservative square-corner expansion that made tight Tokyo turns snag.
 * Hot-path helpers are module-scoped to avoid per-obstacle closure/array churn.
 */
function pointRectDistanceSquared(x, z, left, top, right, bottom) {
  const ox = Math.max(left - x, 0, x - right);
  const oz = Math.max(top - z, 0, z - bottom);
  return ox * ox + oz * oz;
}

function pointSegmentDistanceSquared(x, z, x0, z0, dx, dz) {
  const lengthSq = dx * dx + dz * dz;
  const t = lengthSq > 1e-12
    ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / lengthSq))
    : 0;
  const ox = x - (x0 + dx * t), oz = z - (z0 + dz * t);
  return ox * ox + oz * oz;
}

function segmentSegmentDistanceSquared(ax, az, bx, bz, cx, cz, dx, dz) {
  const abx = bx - ax, abz = bz - az;
  const cdx = dx - cx, cdz = dz - cz;
  const denominator = abx * cdz - abz * cdx;
  const qpx = cx - ax, qpz = cz - az;
  if (Math.abs(denominator) > 1e-12) {
    const t = (qpx * cdz - qpz * cdx) / denominator;
    const u = (qpx * abz - qpz * abx) / denominator;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 0;
  }
  return Math.min(
    pointSegmentDistanceSquared(ax, az, cx, cz, cdx, cdz),
    pointSegmentDistanceSquared(bx, bz, cx, cz, cdx, cdz),
    pointSegmentDistanceSquared(cx, cz, ax, az, abx, abz),
    pointSegmentDistanceSquared(dx, dz, ax, az, abx, abz)
  );
}

export function sweptCircleIntersectsAabb(x0, z0, x1, z1, minX, minZ, maxX, maxZ, radius = 0) {
  if (!Number.isFinite(x0) || !Number.isFinite(z0) ||
      !Number.isFinite(x1) || !Number.isFinite(z1) ||
      !Number.isFinite(minX) || !Number.isFinite(minZ) ||
      !Number.isFinite(maxX) || !Number.isFinite(maxZ) ||
      !Number.isFinite(radius)) return false;

  const left = Math.min(minX, maxX), right = Math.max(minX, maxX);
  const top = Math.min(minZ, maxZ), bottom = Math.max(minZ, maxZ);
  const r = Math.max(0, radius);
  const dx = x1 - x0, dz = z1 - z0;

  // Liang-Barsky segment/rectangle test catches all direct crossings.
  let enter = 0, exit = 1, intersects = true, p = -dx, q = x0 - left;
  if (Math.abs(p) < 1e-12) { if (q < 0) intersects = false; }
  else { const t = q / p; if (p < 0) enter = Math.max(enter, t); else exit = Math.min(exit, t); if (enter > exit) intersects = false; }
  p = dx; q = right - x0;
  if (Math.abs(p) < 1e-12) { if (q < 0) intersects = false; }
  else { const t = q / p; if (p < 0) enter = Math.max(enter, t); else exit = Math.min(exit, t); if (enter > exit) intersects = false; }
  p = -dz; q = z0 - top;
  if (Math.abs(p) < 1e-12) { if (q < 0) intersects = false; }
  else { const t = q / p; if (p < 0) enter = Math.max(enter, t); else exit = Math.min(exit, t); if (enter > exit) intersects = false; }
  p = dz; q = bottom - z0;
  if (Math.abs(p) < 1e-12) { if (q < 0) intersects = false; }
  else { const t = q / p; if (p < 0) enter = Math.max(enter, t); else exit = Math.min(exit, t); if (enter > exit) intersects = false; }
  if (intersects && enter <= exit) return true;

  // When the centre segment misses the rectangle, test the exact rounded
  // corners plus both segment endpoints against the rectangle perimeter.
  const nearest = Math.min(
    pointRectDistanceSquared(x0, z0, left, top, right, bottom),
    pointRectDistanceSquared(x1, z1, left, top, right, bottom),
    pointSegmentDistanceSquared(left, top, x0, z0, dx, dz),
    pointSegmentDistanceSquared(right, top, x0, z0, dx, dz),
    pointSegmentDistanceSquared(left, bottom, x0, z0, dx, dz),
    pointSegmentDistanceSquared(right, bottom, x0, z0, dx, dz),
    segmentSegmentDistanceSquared(x0, z0, x1, z1, left, top, right, top),
    segmentSegmentDistanceSquared(x0, z0, x1, z1, right, top, right, bottom),
    segmentSegmentDistanceSquared(x0, z0, x1, z1, right, bottom, left, bottom),
    segmentSegmentDistanceSquared(x0, z0, x1, z1, left, bottom, left, top)
  );
  return nearest <= r * r + 1e-9;
}
