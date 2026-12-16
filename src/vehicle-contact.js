// Reuse scratch math objects across sequential traffic-contact checks. The returned
// contact is consumed synchronously by the caller before the next vehicle is checked.
const contactScratchByThree = new WeakMap();
const PLAYER_HALF_EXTENTS = [1.12, 2.32];
const OTHER_HALF_EXTENTS = [1.08, 2.12];

function getContactScratch(THREE) {
  let scratch = contactScratchByThree.get(THREE);
  if (scratch) return scratch;
  const playerRight = new THREE.Vector3();
  const playerForward = new THREE.Vector3();
  const otherRight = new THREE.Vector3();
  const otherForward = new THREE.Vector3();
  scratch = {
    p: new THREE.Vector3(), q: new THREE.Vector3(),
    otherLocal: new THREE.Vector3(), playerLocal: new THREE.Vector3(),
    playerRight, playerForward, otherRight, otherForward,
    axes: [playerRight, playerForward, otherRight, otherForward],
    delta: new THREE.Vector3(), normal: new THREE.Vector3(),
    midpoint: new THREE.Vector3(), playerPoint: new THREE.Vector3(),
    otherPoint: new THREE.Vector3(), playerQuaternion: new THREE.Quaternion(),
    otherQuaternion: new THREE.Quaternion(),
    result: { overlap: 0, playerPoint: new THREE.Vector3(), otherPoint: new THREE.Vector3(), playerSide: 1, otherSide: 1 }
  };
  contactScratchByThree.set(THREE, scratch);
  return scratch;
}

export function getOrientedSideRubContact(THREE, player, other) {
  const s = getContactScratch(THREE);
  player.updateWorldMatrix(true, false);
  other.updateWorldMatrix(true, false);
  player.getWorldPosition(s.p);
  other.getWorldPosition(s.q);
  s.otherLocal.copy(s.q);
  player.worldToLocal(s.otherLocal);

  player.getWorldDirection(s.playerForward);
  s.playerForward.y = 0;
  s.playerForward.normalize();
  other.getWorldDirection(s.otherForward);
  s.otherForward.y = 0;
  s.otherForward.normalize();
  player.getWorldQuaternion(s.playerQuaternion);
  other.getWorldQuaternion(s.otherQuaternion);
  s.playerRight.set(1, 0, 0).applyQuaternion(s.playerQuaternion);
  s.playerRight.y = 0;
  s.playerRight.normalize();
  s.otherRight.set(1, 0, 0).applyQuaternion(s.otherQuaternion);
  s.otherRight.y = 0;
  s.otherRight.normalize();

  s.delta.copy(s.q).sub(s.p);
  let minOverlap = Infinity;
  let minAxis = null;
  for (let i = 0; i < 4; i++) {
    const axis = s.axes[i];
    const aRadius = PLAYER_HALF_EXTENTS[0] * Math.abs(axis.dot(s.playerRight)) + PLAYER_HALF_EXTENTS[1] * Math.abs(axis.dot(s.playerForward));
    const bRadius = OTHER_HALF_EXTENTS[0] * Math.abs(axis.dot(s.otherRight)) + OTHER_HALF_EXTENTS[1] * Math.abs(axis.dot(s.otherForward));
    const overlap = aRadius + bRadius - Math.abs(s.delta.dot(axis));
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      minAxis = axis;
    }
  }
  if ((Math.abs(minAxis.dot(s.playerRight)) <= .72 && Math.abs(minAxis.dot(s.otherRight)) <= .72) || minOverlap > .42) return null;

  s.normal.copy(minAxis).multiplyScalar(Math.sign(s.delta.dot(minAxis)) || 1);
  s.midpoint.copy(s.p).add(s.q).multiplyScalar(.5);
  s.midpoint.y = .82;
  s.playerPoint.copy(s.midpoint);
  s.otherPoint.copy(s.midpoint);
  player.worldToLocal(s.playerPoint);
  other.worldToLocal(s.otherPoint);

  const playerSide = Math.sign(s.otherLocal.x) || 1;
  s.playerLocal.copy(s.p);
  other.worldToLocal(s.playerLocal);
  const otherSide = Math.sign(s.playerLocal.x) || 1;
  s.playerPoint.x = playerSide * 1.02;
  s.playerPoint.y = THREE.MathUtils.clamp(s.playerPoint.y, .48, 1.08);
  s.playerPoint.z = THREE.MathUtils.clamp(s.playerPoint.z, -1.55, 1.55);
  s.otherPoint.x = otherSide * 1.0;
  s.otherPoint.y = THREE.MathUtils.clamp(s.otherPoint.y, .48, 1.08);
  s.otherPoint.z = THREE.MathUtils.clamp(s.otherPoint.z, -1.45, 1.45);
  player.localToWorld(s.playerPoint);
  other.localToWorld(s.otherPoint);

  s.result.overlap = minOverlap;
  s.result.playerPoint.copy(s.playerPoint);
  s.result.otherPoint.copy(s.otherPoint);
  s.result.playerSide = playerSide;
  s.result.otherSide = otherSide;
  return s.result;
}
