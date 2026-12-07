/**
 * Continuous swept-circle collision against an axis-aligned XZ rectangle.
 * Uses the true rounded-rectangle Minkowski boundary, avoiding the overly
 * conservative square-corner expansion that made tight Tokyo turns snag.
 */
export function sweptCircleIntersectsAabb(x0, z0, x1, z1, minX, minZ, maxX, maxZ, radius = 0) {
  const values = [x0, z0, x1, z1, minX, minZ, maxX, maxZ, radius];
  if (!values.every(Number.isFinite)) return false;
  const left = Math.min(minX, maxX), right = Math.max(minX, maxX);
  const top = Math.min(minZ, maxZ), bottom = Math.max(minZ, maxZ);
  const r = Math.max(0, radius);
  const dx = x1 - x0, dz = z1 - z0;

  // Liang-Barsky segment/rectangle test catches all direct crossings.
  let enter = 0, exit = 1;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const t = q / p;
    if (p < 0) enter = Math.max(enter, t);
    else exit = Math.min(exit, t);
    return enter <= exit;
  };
  if (clip(-dx, x0 - left) && clip(dx, right - x0) &&
      clip(-dz, z0 - top) && clip(dz, bottom - z0) && enter <= exit) return true;

  const pointRectDistanceSquared = (x, z) => {
    const ox = Math.max(left - x, 0, x - right);
    const oz = Math.max(top - z, 0, z - bottom);
    return ox * ox + oz * oz;
  };
  const pointSegmentDistanceSquared = (x, z) => {
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq > 1e-12
      ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / lengthSq))
      : 0;
    const ox = x - (x0 + dx * t), oz = z - (z0 + dz * t);
    return ox * ox + oz * oz;
  };

  let nearest = Math.min(
    pointRectDistanceSquared(x0, z0),
    pointRectDistanceSquared(x1, z1),
    pointSegmentDistanceSquared(left, top),
    pointSegmentDistanceSquared(right, top),
    pointSegmentDistanceSquared(left, bottom),
    pointSegmentDistanceSquared(right, bottom)
  );
  return nearest <= r * r + 1e-9;
}
