/**
 * Return the nearest point on a traffic vehicle's swept X/Z segment to the
 * player's current X/Z position. Long discontinuities are treated as
 * teleports and tested only at the new position, never as a wall of collision.
 */
export function closestPointOnSweptSegment(ax, az, bx, bz, px, pz, maxSegmentLengthSq = 10000) {
  const values = [ax, az, bx, bz, px, pz];
  if (!values.every(Number.isFinite)) {
    return { x: Number.isFinite(bx) ? bx : 0, z: Number.isFinite(bz) ? bz : 0, projection: 1, distanceSq: Infinity, teleported: true, valid: false };
  }
  const limit = Number.isFinite(maxSegmentLengthSq) && maxSegmentLengthSq > 0 ? maxSegmentLengthSq : 10000;
  const sx = bx - ax, sz = bz - az;
  const lengthSq = sx * sx + sz * sz;
  if (lengthSq > limit) {
    const dx = bx - px, dz = bz - pz;
    return { x: bx, z: bz, projection: 1, distanceSq: dx * dx + dz * dz, teleported: true, valid: true };
  }
  const projection = lengthSq > 1e-6
    ? Math.max(0, Math.min(1, ((px - ax) * sx + (pz - az) * sz) / lengthSq))
    : 1;
  const x = ax + sx * projection, z = az + sz * projection;
  const dx = x - px, dz = z - pz;
  return { x, z, projection, distanceSq: dx * dx + dz * dz, teleported: false, valid: true };
}
