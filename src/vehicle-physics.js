/**
 * Deterministic four-corner vehicle suspension and surface-contact solver.
 *
 * The solver is intentionally independent of rendering and input. A surface
 * sampler supplies world-space height, normal and material grip at each tire.
 * The current Tokyo grid uses its real road/ground planes; Unreal migration can
 * replace the sampler with Chaos suspension traces against streamed collision.
 */
export function createVehiclePhysics(T, {
  chassis,
  wheels,
  sampleSurface,
  nominalSurfaceHeight = 0,
  wheelRadius = .45,
  contactClearance = .007,
  travel = .14,
  springRate = 112,
  damperRate = 19
}) {
  const worldPosition = new T.Vector3();
  const targetWorldPosition = new T.Vector3();
  const normal = new T.Vector3(0, 1, 0);
  let bodyOffset = 0;
  const chassisRestY = chassis?.position?.y || 0;
  let lastContactCount = 0;
  let lastAverageLoad = 1;
  let lastSurface = 'unknown';

  const clamp = T.MathUtils.clamp;
  const damp = T.MathUtils.damp;

  function step(dt, {
    longitudinalAcceleration = 0,
    lateralAcceleration = 0,
    steer = 0,
    speed = 0
  } = {}) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, .0333);
    if (safeDt <= 0 || !chassis || !wheels?.length) return diagnostics();

    chassis.updateMatrixWorld(true);
    let compressionSum = 0;
    let offsetSum = 0;
    let loadSum = 0;
    let contactCount = 0;
    const contacts = [];

    for (const wheel of wheels) {
      const state = wheel.userData.suspension || (wheel.userData.suspension = {});
      wheel.getWorldPosition(worldPosition);
      const sample = sampleSurface?.(worldPosition.x, worldPosition.z) || {
        height: nominalSurfaceHeight, normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'default'
      };
      normal.set(sample.normal?.x || 0, sample.normal?.y ?? 1, sample.normal?.z || 0).normalize();
      if (normal.y < .25) normal.set(0, 1, 0);

      const frontTransfer = state.front ? -longitudinalAcceleration : longitudinalAcceleration;
      const sideTransfer = (state.side || 0) * lateralAcceleration;
      const terrainOffset = (Number.isFinite(sample.height) ? sample.height : nominalSurfaceHeight) - nominalSurfaceHeight;
      const loadTransfer = -frontTransfer * .0024 - sideTransfer * .0016;
      const hasContact = sample.contact !== false;
      const targetOffset = hasContact
        ? clamp(terrainOffset + loadTransfer, -travel * .86, travel * .54)
        : travel * .54;

      // Semi-implicit spring integration remains stable with the frame delta cap.
      const acceleration = (targetOffset - (state.offset || 0)) * springRate - (state.velocity || 0) * damperRate;
      state.velocity = clamp((state.velocity || 0) + acceleration * safeDt, -3.2, 3.2);
      state.offset = clamp((state.offset || 0) + state.velocity * safeDt, -travel * .86, travel * .54);
      state.compression = clamp(-state.offset, 0, travel * .86);
      state.extension = Math.max(0, state.offset);
      state.normalLoad = hasContact ? clamp(
        1 + frontTransfer * .035 - sideTransfer * .012,
        .2,
        2
      ) : 0;
      state.surface = sample.surface || 'unknown';
      state.surfaceGrip = clamp(Number.isFinite(sample.grip) ? sample.grip : 1, .1, 1.25);
      state.surfaceNormal = { x: normal.x, y: normal.y, z: normal.z };
      state.contact = hasContact;
      state.contactHeight = Number.isFinite(sample.height) ? sample.height : nominalSurfaceHeight;
      state.steerAngle = state.front ? steer * .34 : 0;
      wheel.rotation.y = state.steerAngle;
      wheel.rotation.z = Math.atan2(-normal.x, Math.max(.25, normal.y));

      compressionSum += state.compression;
      offsetSum += state.offset;
      loadSum += state.normalLoad;
      if (state.contact) contactCount++;
      contacts.push({ wheel, state, x: worldPosition.x, z: worldPosition.z, height: state.contactHeight, normal: normal.clone() });
    }

    const averageOffset = offsetSum / wheels.length;
    bodyOffset = damp(bodyOffset, averageOffset * .72, 9, safeDt);
    // Only confirmed contacts may support the chassis. A missing bridge/terrain
    // sample must not become an invisible ground plane under a free wheel.
    const supportContacts = contacts.filter(contact => contact.state.contact);
    const supportHeight = supportContacts.reduce((highest, contact) => Math.max(highest, contact.height), -Infinity);
    const minimumRideHeight = Number.isFinite(supportHeight) ? supportHeight + wheelRadius + contactClearance + .002 : nominalSurfaceHeight + wheelRadius + contactClearance;
    chassis.position.y = Math.max(chassisRestY + bodyOffset, minimumRideHeight);
    chassis.updateMatrixWorld(true);

    // Place each tire centre along the sampled surface normal, then convert back
    // to chassis-local space. This keeps all four tire footprints grounded on
    // uneven surfaces while the sprung body moves independently above them.
    for (const contact of supportContacts) {
      targetWorldPosition.set(contact.x, contact.height, contact.z);
      targetWorldPosition.addScaledVector(contact.normal, wheelRadius + contactClearance);
      chassis.worldToLocal(targetWorldPosition);
      contact.wheel.position.copy(targetWorldPosition);
    }
    chassis.updateMatrixWorld(true);

    lastContactCount = contactCount;
    lastAverageLoad = loadSum / wheels.length;
    lastSurface = contacts.map(c => c.state.surface).sort()[0] || 'unknown';
    return {
      bodyOffset,
      averageCompression: compressionSum / wheels.length,
      averageNormalLoad: lastAverageLoad,
      groundedWheels: lastContactCount,
      wheelCount: wheels.length,
      surface: lastSurface
    };
  }

  function diagnostics() {
    const compression = wheels.map(w => w.userData.suspension?.compression || 0);
    const normals = wheels.map(w => w.userData.suspension?.surfaceNormal || { x: 0, y: 1, z: 0 });
    return {
      solver: 'four-corner-surface-sampled-spring-damper',
      terrainAware: true,
      wheelCount: wheels.length,
      groundedWheels: lastContactCount,
      allWheelsGrounded: lastContactCount === wheels.length,
      averageCompressionMeters: compression.reduce((a, b) => a + b, 0) / Math.max(1, compression.length),
      chassisRideHeightOffset: bodyOffset,
      averageNormalLoad: lastAverageLoad,
      surface: lastSurface,
      sampledSurfaceNormals: normals,
      springRate,
      damperRate,
      travelMeters: travel,
      contactRadiusMeters: wheelRadius,
      perWheelSurfaceGrip: wheels.map(w => w.userData.suspension?.surfaceGrip || 1),
      independentWheelTravel: true,
      worldToChassisContactProjection: true
    };
  }

  function reset() {
    bodyOffset = 0;
    lastContactCount = 0;
    lastAverageLoad = 1;
    for (const wheel of wheels || []) {
      const state = wheel.userData.suspension;
      if (state) {
        state.offset = 0;
        state.velocity = 0;
        state.compression = 0;
        state.extension = 0;
        state.contact = false;
      }
    }
  }

  return { step, diagnostics, reset, getAverageNormalLoad: () => lastAverageLoad };
}
