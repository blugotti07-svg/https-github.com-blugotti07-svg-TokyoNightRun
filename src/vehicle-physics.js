/**
 * Deterministic four-corner vehicle suspension and surface-contact solver.
 *
 * The solver is intentionally independent of rendering and input. A surface
 * sampler supplies world-space height, normal and material grip at each tire.
 * Scratch contacts, normals and the step summary are reused to avoid per-step
 * garbage collection pressure on browser, Android and iOS runtimes.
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
  nominalSurfaceHeight = Number.isFinite(nominalSurfaceHeight) ? nominalSurfaceHeight : 0;
  wheelRadius = Number.isFinite(wheelRadius) ? Math.max(.05, wheelRadius) : .45;
  contactClearance = Number.isFinite(contactClearance) ? Math.max(0, contactClearance) : .007;
  travel = Number.isFinite(travel) ? Math.max(.01, travel) : .14;
  springRate = Number.isFinite(springRate) ? Math.max(0, springRate) : 112;
  damperRate = Number.isFinite(damperRate) ? Math.max(0, damperRate) : 19;
  const worldPosition = new T.Vector3();
  const targetWorldPosition = new T.Vector3();
  const normal = new T.Vector3(0, 1, 0);
  const fallbackSample = Object.freeze({
    height: nominalSurfaceHeight,
    normal: Object.freeze({ x: 0, y: 1, z: 0 }),
    grip: 1,
    surface: 'default'
  });
  // One scratch record/vector per wheel, allocated once with the solver.
  const contacts = (wheels || []).map(wheel => ({
    wheel,
    state: wheel.userData.suspension || (wheel.userData.suspension = {}),
    normal: new T.Vector3(0, 1, 0),
    height: nominalSurfaceHeight,
    x: 0,
    z: 0
  }));
  const lastStepSummary = {
    bodyOffset: 0,
    averageCompression: 0,
    averageNormalLoad: contacts.length ? 1 : 0,
    groundedWheels: 0,
    wheelCount: contacts.length,
    surface: 'unknown'
  };
  let bodyOffset = 0;
  const chassisRestY = Number.isFinite(chassis?.position?.y) ? chassis.position.y : 0;
  let lastContactCount = 0;
  let lastAverageLoad = contacts.length ? 1 : 0;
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
    if (safeDt <= 0 || !chassis || !contacts.length) return diagnostics();

    chassis.updateMatrixWorld(true);
    let compressionSum = 0;
    let offsetSum = 0;
    let loadSum = 0;
    let contactCount = 0;
    let supportHeight = -Infinity;
    let firstSurface = '';

    for (let i = 0; i < contacts.length; i++) {
      const contact = contacts[i];
      const wheel = contact.wheel;
      const state = contact.state;
      wheel.getWorldPosition(worldPosition);
      const sampled = typeof sampleSurface === 'function'
        ? sampleSurface(worldPosition.x, worldPosition.z)
        : fallbackSample;
      const sample = sampled || fallbackSample;
      const sampleNormal = sample.normal || fallbackSample.normal;
      normal.set(
        Number.isFinite(sampleNormal.x) ? sampleNormal.x : 0,
        Number.isFinite(sampleNormal.y) ? sampleNormal.y : 1,
        Number.isFinite(sampleNormal.z) ? sampleNormal.z : 0
      ).normalize();
      if (normal.y < .25) normal.set(0, 1, 0);

      const frontTransfer = state.front ? -longitudinalAcceleration : longitudinalAcceleration;
      const sideTransfer = (state.side || 0) * lateralAcceleration;
      const terrainOffset = (Number.isFinite(sample.height) ? sample.height : nominalSurfaceHeight) - nominalSurfaceHeight;
      const loadTransfer = -frontTransfer * .0024 - sideTransfer * .0016;
      // A configured sampler returning null means the wheel is over a void or
      // outside loaded terrain. Only the no-sampler fallback uses a flat floor.
      const hasContact = typeof sampleSurface !== 'function' || (!!sampled && sample.contact !== false);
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
      const surfaceNormal = state.surfaceNormal || (state.surfaceNormal = { x: 0, y: 1, z: 0 });
      surfaceNormal.x = normal.x;
      surfaceNormal.y = normal.y;
      surfaceNormal.z = normal.z;
      state.contact = hasContact;
      state.contactHeight = Number.isFinite(sample.height) ? sample.height : nominalSurfaceHeight;
      state.steerAngle = state.front ? steer * .34 : 0;
      wheel.rotation.y = state.steerAngle;
      wheel.rotation.z = Math.atan2(-normal.x, Math.max(.25, normal.y));

      contact.height = state.contactHeight;
      contact.x = worldPosition.x;
      contact.z = worldPosition.z;
      contact.normal.copy(normal);
      compressionSum += state.compression;
      offsetSum += state.offset;
      loadSum += state.normalLoad;
      if (hasContact) {
        contactCount++;
        supportHeight = Math.max(supportHeight, contact.height);
      }
      if (!firstSurface || state.surface < firstSurface) firstSurface = state.surface;
    }

    const averageOffset = offsetSum / contacts.length;
    bodyOffset = damp(bodyOffset, averageOffset * .72, 9, safeDt);
    // Only confirmed contacts may support the chassis. A missing bridge/terrain
    // sample must not become an invisible ground plane under a free wheel.
    const minimumRideHeight = Number.isFinite(supportHeight)
      ? supportHeight + wheelRadius + contactClearance + .002
      : nominalSurfaceHeight + wheelRadius + contactClearance;
    chassis.position.y = Math.max(chassisRestY + bodyOffset, minimumRideHeight);
    chassis.updateMatrixWorld(true);

    // Place each tire centre along its sampled surface normal, then convert back
    // to chassis-local space. No temporary contact arrays or cloned vectors.
    for (let i = 0; i < contacts.length; i++) {
      const contact = contacts[i];
      if (!contact.state.contact) continue;
      targetWorldPosition.set(contact.x, contact.height, contact.z);
      targetWorldPosition.addScaledVector(contact.normal, wheelRadius + contactClearance);
      chassis.worldToLocal(targetWorldPosition);
      contact.wheel.position.copy(targetWorldPosition);
    }
    chassis.updateMatrixWorld(true);

    lastContactCount = contactCount;
    lastAverageLoad = loadSum / contacts.length;
    lastSurface = firstSurface || 'unknown';
    lastStepSummary.bodyOffset = bodyOffset;
    lastStepSummary.averageCompression = compressionSum / contacts.length;
    lastStepSummary.averageNormalLoad = lastAverageLoad;
    lastStepSummary.groundedWheels = lastContactCount;
    lastStepSummary.wheelCount = contacts.length;
    lastStepSummary.surface = lastSurface;
    return lastStepSummary;
  }

  function diagnostics() {
    const compression = [];
    const normals = [];
    const grips = [];
    let compressionTotal = 0;
    for (let i = 0; i < contacts.length; i++) {
      const state = contacts[i].state;
      const value = state.compression || 0;
      compression.push(value);
      normals.push(state.surfaceNormal || { x: 0, y: 1, z: 0 });
      grips.push(state.surfaceGrip || 1);
      compressionTotal += value;
    }
    return {
      solver: 'four-corner-surface-sampled-spring-damper',
      terrainAware: true,
      wheelCount: contacts.length,
      groundedWheels: lastContactCount,
      allWheelsGrounded: contacts.length > 0 && lastContactCount === contacts.length,
      averageCompressionMeters: compressionTotal / Math.max(1, contacts.length),
      chassisRideHeightOffset: bodyOffset,
      averageNormalLoad: lastAverageLoad,
      surface: lastSurface,
      sampledSurfaceNormals: normals,
      springRate,
      damperRate,
      travelMeters: travel,
      contactRadiusMeters: wheelRadius,
      perWheelSurfaceGrip: grips,
      independentWheelTravel: true,
      worldToChassisContactProjection: true
    };
  }

  function reset() {
    bodyOffset = 0;
    lastContactCount = 0;
    lastAverageLoad = 1;
    lastSurface = 'unknown';
    lastStepSummary.bodyOffset = 0;
    lastStepSummary.averageCompression = 0;
    lastStepSummary.averageNormalLoad = 1;
    lastStepSummary.groundedWheels = 0;
    lastStepSummary.surface = 'unknown';
    for (let i = 0; i < contacts.length; i++) {
      const state = contacts[i].state;
      state.offset = 0;
      state.velocity = 0;
      state.compression = 0;
      state.extension = 0;
      state.contact = false;
    }
  }

  return { step, diagnostics, reset, getAverageNormalLoad: () => lastAverageLoad };
}
