/**
 * Deterministic four-corner vehicle suspension and surface-contact solver.
 *
 * The solver is intentionally independent of rendering and input. A surface
 * sampler supplies world-space height, normal and material grip at each tire.
 * Scratch contacts, normals and the step summary are reused to avoid per-step
 * garbage collection pressure on browser, Android and iOS runtimes.
 */
/**
 * Renormalize supported wheel loads after transfer/clamping so grounded
 * contact patches carry the requested total vehicle load. A bounded water-fill
 * keeps each tire inside its configured minimum/maximum share.
 */
/** Convert suspension travel, damper velocity and chassis acceleration into
 * a per-corner vertical tire reaction. Positive compression increases support;
 * positive extension velocity unloads the contact patch through damper force.
 */
export function calculateSuspensionReactionForce({
  massKg = 1350, staticLoadScale = 1, compressionM = 0,
  suspensionVelocityMps = 0, springRate = 112, damperRate = 19,
  springRateScale = 1, antiRollAcceleration = 0,
  longitudinalLoadTransfer = 0, lateralLoadTransfer = 0
} = {}) {
  const quarterMass = Math.max(1, massKg) / 4;
  const staticLoadN = quarterMass * 9.81 * Math.max(0, staticLoadScale);
  const springForceN = quarterMass * Math.max(0, compressionM)
    * Math.max(0, springRate) * clampSpringScale(springRateScale);
  const damperForceN = -quarterMass * Math.max(0, damperRate)
    * (Number.isFinite(suspensionVelocityMps) ? suspensionVelocityMps : 0);
  const antiRollForceN = quarterMass
    * (Number.isFinite(antiRollAcceleration) ? antiRollAcceleration : 0);
  // Acceleration transfer is expressed as a fraction of one static quarter
  // load, independent of the front/rear static distribution multiplier.
  const transferForceN = quarterMass * 9.81
    * ((Number.isFinite(longitudinalLoadTransfer) ? longitudinalLoadTransfer : 0)
      + (Number.isFinite(lateralLoadTransfer) ? lateralLoadTransfer : 0));
  return {
    reactionForceN: Math.max(0, staticLoadN + springForceN + damperForceN + antiRollForceN + transferForceN),
    staticLoadN, springForceN, damperForceN, antiRollForceN, transferForceN
  };
}
function clampSpringScale(value) { return Math.max(.65, Math.min(1.65, Number.isFinite(value) ? value : 1)); }

export function normalizeWheelLoads(contacts, totalLoad = 4, minLoad = .08, maxLoad = 2.2) {
  const active = [];
  for (let i = 0; i < contacts.length; i++) {
    const state = contacts[i].state || contacts[i];
    if (state.contact === false || !Number.isFinite(state.normalLoad) || state.normalLoad <= 0) continue;
    active.push(state);
  }
  if (!active.length) return { contactCount: 0, totalLoad: 0 };
  const target = Math.max(active.length * minLoad,
    Math.min(active.length * maxLoad, Number.isFinite(totalLoad) ? totalLoad : active.length));
  let remaining = target;
  let free = active.slice();
  while (free.length) {
    const weightSum = free.reduce((sum, state) => sum + Math.max(.001, state.normalLoad), 0);
    let clampedIndex = -1;
    let clampedValue = 0;
    for (let i = 0; i < free.length; i++) {
      const proposed = remaining * Math.max(.001, free[i].normalLoad) / weightSum;
      if (proposed < minLoad) { clampedIndex = i; clampedValue = minLoad; break; }
      if (proposed > maxLoad) { clampedIndex = i; clampedValue = maxLoad; break; }
    }
    if (clampedIndex < 0) {
      for (const state of free) state.normalLoad = remaining * Math.max(.001, state.normalLoad) / weightSum;
      break;
    }
    free[clampedIndex].normalLoad = clampedValue;
    remaining -= clampedValue;
    free.splice(clampedIndex, 1);
  }
  let supportedLoad = 0;
  for (const state of active) supportedLoad += state.normalLoad;
  return { contactCount: active.length, totalLoad: supportedLoad };
}

export function calculateSuspensionMoments(contacts, {
  massKg = 1350, wheelbaseM = 2.7, trackWidthM = 2.08
} = {}) {
  const quarterLoadN = massKg * 9.81 / 4;
  const frontArm = wheelbaseM * .52;
  const rearArm = wheelbaseM - frontArm;
  let frontLoadN = 0, rearLoadN = 0, leftLoadN = 0, rightLoadN = 0;
  for (const contact of contacts) {
    const state = contact.state || contact;
    if (state.contact === false) continue;
    const loadN = Math.max(0, state.normalLoad || 0) * quarterLoadN;
    if (state.front) frontLoadN += loadN; else rearLoadN += loadN;
    if ((state.side || 0) < 0) leftLoadN += loadN; else rightLoadN += loadN;
  }
  return {
    pitchMomentNm: frontLoadN * frontArm - rearLoadN * rearArm,
    rollMomentNm: (rightLoadN - leftLoadN) * trackWidthM * .5,
    frontLoadN, rearLoadN, leftLoadN, rightLoadN
  };
}

export function createVehiclePhysics(T, {
  chassis,
  wheels,
  sampleSurface,
  nominalSurfaceHeight = 0,
  wheelRadius = .45,
  contactClearance = .007,
  travel = .14,
  springRate = 112,
  damperRate = 19,
  antiRollRate = springRate * .08,
  massKg = 1350,
  wheelbaseM = 2.7,
  trackWidthM = 2.08
}) {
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
  for (let i = 0; i < contacts.length; i++) {
    const state = contacts[i].state;
    contacts[i].antiRollIndex = Number.isFinite(state.side) && Math.abs(state.side) > .5
      ? contacts.findIndex((other, index) => index !== i
        && other.state.front === state.front
        && Number.isFinite(other.state.side)
        && Math.abs(other.state.side) > .5
        && other.state.side === -state.side)
      : -1;
  }
  const lastStepSummary = {
    bodyOffset: 0,
    pitchMomentNm: 0,
    rollMomentNm: 0,
    averageCompression: 0,
    averageNormalLoad: 1,
    groundedWheels: 0,
    wheelCount: contacts.length,
    surface: 'unknown'
  };
  let bodyOffset = 0;
  const chassisRestY = chassis?.position?.y || 0;
  let lastContactCount = 0;
  let lastAverageLoad = 1;
  let lastSurface = 'unknown';
  let filteredLateralAcceleration = 0;
  let filteredLongitudinalAcceleration = 0;

  const clamp = T.MathUtils.clamp;
  const damp = T.MathUtils.damp;

  function step(dt, {
    longitudinalAcceleration = 0,
    lateralAcceleration = 0,
    steer = 0,
    speed = 0,
    rideHeightMeters = 0,
    springRateScale = 1
  } = {}) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, .0333);
    if (safeDt <= 0 || !chassis || !contacts.length) return diagnostics();

    // Chassis roll/pitch inertia delays load transfer during fast steering and
    // braking reversals. This prevents tire normal loads from teleporting from
    // one side of the car to the other in a single frame.
    const lateralTransferAlpha = 1 - Math.exp(-safeDt / .115);
    const longitudinalTransferAlpha = 1 - Math.exp(-safeDt / .085);
    filteredLateralAcceleration += (lateralAcceleration - filteredLateralAcceleration) * lateralTransferAlpha;
    filteredLongitudinalAcceleration += (longitudinalAcceleration - filteredLongitudinalAcceleration) * longitudinalTransferAlpha;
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
      const sample = sampleSurface?.(worldPosition.x, worldPosition.z) || fallbackSample;
      normal.set(sample.normal?.x || 0, sample.normal?.y ?? 1, sample.normal?.z || 0).normalize();
      if (normal.y < .25) normal.set(0, 1, 0);

      // Quasi-static load transfer from CG height and track/wheelbase geometry.
      // Per-wheel loads are normalized to the static quarter-car load (1.0).
      const frontTransfer = state.front
        ? -filteredLongitudinalAcceleration * (2 * .55 / 2.7) / 9.81
        : filteredLongitudinalAcceleration * (2 * .55 / 2.7) / 9.81;
      const sideTransfer = (state.side || 0) * filteredLateralAcceleration * (2 * .55 / 2.08) / 9.81;
      const terrainOffset = (Number.isFinite(sample.height) ? sample.height : nominalSurfaceHeight) - nominalSurfaceHeight;
      const previousTerrainOffset = Number.isFinite(state.previousTerrainOffset) ? state.previousTerrainOffset : terrainOffset;
      const terrainVelocity = safeDt > 0 ? clamp((terrainOffset - previousTerrainOffset) / safeDt, -12, 12) : 0;
      state.previousTerrainOffset = terrainOffset;
      state.terrainVelocity = terrainVelocity;
      const loadTransfer = 0; // Geometry-based transfer is applied to tire normal load below.
      const hasContact = sample.contact !== false;
      const targetOffset = hasContact
        ? clamp(terrainOffset + loadTransfer, -travel * .86, travel * .54)
        : travel * .54;

      // Semi-implicit spring integration remains stable with the frame delta cap.
      const compressionRatio = clamp((-(state.offset || 0)) / Math.max(.01, travel * .86), 0, 1);
      const extensionRatio = clamp((state.offset || 0) / Math.max(.01, travel * .54), 0, 1);
      // Progressive jounce/rebound stops resist the final part of travel without
      // making the normal ride-height spring excessively stiff.
      const bumpStopForce = Math.pow(clamp((compressionRatio - .68) / .32, 0, 1), 2) * springRate * 2.4;
      const reboundStopForce = Math.pow(clamp((extensionRatio - .72) / .28, 0, 1), 2) * springRate * 1.35;
      const relativeDamperVelocity = (state.velocity || 0) - terrainVelocity;
      const oppositeState = contact.antiRollIndex >= 0 ? contacts[contact.antiRollIndex].state : null;
      const antiRollAcceleration = oppositeState
        ? clamp(((oppositeState.offset || 0) - (state.offset || 0)) * antiRollRate, -8, 8)
        : 0;
      state.antiRollAcceleration = antiRollAcceleration;
      const acceleration = (targetOffset - (state.offset || 0)) * springRate * clamp(springRateScale, .65, 1.65)
        - relativeDamperVelocity * damperRate * clamp(springRateScale, .72, 1.5)
        + bumpStopForce - reboundStopForce + antiRollAcceleration;
      state.bumpStopEngagement = clamp((compressionRatio - .68) / .32, 0, 1);
      state.reboundStopEngagement = clamp((extensionRatio - .72) / .28, 0, 1);
      state.velocity = clamp((state.velocity || 0) + acceleration * safeDt, -3.2, 3.2);
      state.offset = clamp((state.offset || 0) + state.velocity * safeDt, -travel * .86, travel * .54);
      state.compression = clamp(-state.offset, 0, travel * .86);
      state.extension = Math.max(0, state.offset);
      const staticAxleLoad = state.front ? .96 : 1.04;
      const suspensionReaction = hasContact ? calculateSuspensionReactionForce({
        massKg, staticLoadScale: staticAxleLoad, compressionM: state.compression,
        suspensionVelocityMps: relativeDamperVelocity, springRate, damperRate,
        springRateScale, antiRollAcceleration,
        longitudinalLoadTransfer: frontTransfer, lateralLoadTransfer: sideTransfer
      }) : { reactionForceN: 0, springForceN: 0, damperForceN: 0,
        antiRollForceN: 0, transferForceN: 0, staticLoadN: 0 };
      state.springForceN = suspensionReaction.springForceN;
      state.damperForceN = suspensionReaction.damperForceN;
      state.antiRollForceN = suspensionReaction.antiRollForceN;
      state.transferForceN = suspensionReaction.transferForceN;
      state.rawReactionForceN = suspensionReaction.reactionForceN;
      state.normalLoad = hasContact
        ? clamp(suspensionReaction.reactionForceN / (massKg * 9.81 / 4), .08, 2.2) : 0;
      state.reactionForceN = state.normalLoad * (massKg * 9.81 / 4);
      state.longitudinalLoadTransfer = frontTransfer;
      state.lateralLoadTransfer = sideTransfer;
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

    // Renormalize after per-corner limits so load transfer cannot create or
    // destroy the total normal load supported by grounded tires.
    const normalizedLoads = normalizeWheelLoads(contacts, 4, .08, 2.2);
    loadSum = normalizedLoads.totalLoad;
    // Normalization is the final load-transfer constraint, so publish reaction
    // forces only after it has conserved the grounded chassis load.
    for (let i = 0; i < contacts.length; i++) {
      const state = contacts[i].state;
      state.reactionForceN = state.contact ? state.normalLoad * (massKg * 9.81 / 4) : 0;
    }
    const suspensionMoments = calculateSuspensionMoments(contacts, { massKg, wheelbaseM, trackWidthM });
    const averageOffset = offsetSum / contacts.length;
    bodyOffset = damp(bodyOffset, averageOffset * .72, 9, safeDt);
    // Only confirmed contacts may support the chassis. A missing bridge/terrain
    // sample must not become an invisible ground plane under a free wheel.
    const minimumRideHeight = Number.isFinite(supportHeight)
      ? supportHeight + wheelRadius + contactClearance + .002 - clamp(rideHeightMeters, 0, .22)
      : nominalSurfaceHeight + wheelRadius + contactClearance - clamp(rideHeightMeters, 0, .22);
    chassis.position.y = Math.max(chassisRestY + bodyOffset - clamp(rideHeightMeters, 0, .22), minimumRideHeight);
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
    lastStepSummary.pitchMomentNm = suspensionMoments.pitchMomentNm;
    lastStepSummary.rollMomentNm = suspensionMoments.rollMomentNm;
    lastStepSummary.frontLoadN = suspensionMoments.frontLoadN;
    lastStepSummary.perWheelReactionForcesN = contacts.map(contact => contact.state.reactionForceN || 0);
    lastStepSummary.totalReactionForceN = lastStepSummary.perWheelReactionForcesN.reduce((sum, force) => sum + force, 0);
    lastStepSummary.rearLoadN = suspensionMoments.rearLoadN;
    lastStepSummary.leftLoadN = suspensionMoments.leftLoadN;
    lastStepSummary.rightLoadN = suspensionMoments.rightLoadN;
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
    let bumpStopWheels = 0, reboundStopWheels = 0;
    let peakBumpStopEngagement = 0, peakTerrainVelocityMps = 0, antiRollActiveWheels = 0;
    for (let i = 0; i < contacts.length; i++) {
      const state = contacts[i].state;
      const value = state.compression || 0;
      compression.push(value);
      normals.push(state.surfaceNormal || { x: 0, y: 1, z: 0 });
      grips.push(state.surfaceGrip || 1);
      compressionTotal += value;
      const bump = state.bumpStopEngagement || 0;
      const rebound = state.reboundStopEngagement || 0;
      const terrainSpeed = Math.abs(state.terrainVelocity || 0);
      if (Math.abs(state.antiRollAcceleration || 0) > .01) antiRollActiveWheels++;
      if (bump > .01) bumpStopWheels++;
      if (rebound > .01) reboundStopWheels++;
      if (bump > peakBumpStopEngagement) peakBumpStopEngagement = bump;
      if (terrainSpeed > peakTerrainVelocityMps) peakTerrainVelocityMps = terrainSpeed;
    }
    return {
      solver: 'four-corner-surface-sampled-spring-damper',
      terrainAware: true,
      wheelCount: contacts.length,
      groundedWheels: lastContactCount,
      allWheelsGrounded: lastContactCount === contacts.length,
      averageCompressionMeters: compressionTotal / Math.max(1, contacts.length),
      chassisRideHeightOffset: bodyOffset,
      averageNormalLoad: lastAverageLoad,
      totalNormalLoadUnits: lastAverageLoad * contacts.length,
      normalizedGroundedWheelLoads: true,
      pitchMomentNm: lastStepSummary.pitchMomentNm,
      rollMomentNm: lastStepSummary.rollMomentNm,
      frontLoadN: lastStepSummary.frontLoadN,
      rearLoadN: lastStepSummary.rearLoadN,
      leftLoadN: lastStepSummary.leftLoadN,
      rightLoadN: lastStepSummary.rightLoadN,
      filteredLateralAcceleration,
      filteredLongitudinalAcceleration,
      lateralTransferTimeConstantSeconds: .115,
      longitudinalTransferTimeConstantSeconds: .085,
      surface: lastSurface,
      sampledSurfaceNormals: normals,
      springRate,
      damperRate,
      travelMeters: travel,
      bumpStopWheels,
      reboundStopWheels,
      peakBumpStopEngagement,
      peakTerrainVelocityMps,
      antiRollActiveWheels,
      antiRollRate,
      contactRadiusMeters: wheelRadius,
      perWheelSurfaceGrip: grips,
      perWheelReactionForcesN: contacts.map(contact => contact.state.reactionForceN || 0),
      perWheelSpringForcesN: contacts.map(contact => contact.state.springForceN || 0),
      perWheelDamperForcesN: contacts.map(contact => contact.state.damperForceN || 0),
      perWheelAntiRollForcesN: contacts.map(contact => contact.state.antiRollForceN || 0),
      perWheelRawReactionForcesN: contacts.map(contact => contact.state.rawReactionForceN || 0),
      totalReactionForceN: contacts.reduce((sum, contact) => sum + (contact.state.reactionForceN || 0), 0),
      perWheelLongitudinalLoadTransfer: contacts.map(contact => contact.state.longitudinalLoadTransfer || 0),
      perWheelLateralLoadTransfer: contacts.map(contact => contact.state.lateralLoadTransfer || 0),
      independentWheelTravel: true,
      worldToChassisContactProjection: true
    };
  }

  function reset() {
    bodyOffset = 0;
    lastContactCount = 0;
    lastAverageLoad = 1;
    lastSurface = 'unknown';
    filteredLateralAcceleration = 0;
    filteredLongitudinalAcceleration = 0;
    lastStepSummary.bodyOffset = 0;
    lastStepSummary.pitchMomentNm = 0;
    lastStepSummary.rollMomentNm = 0;
    lastStepSummary.frontLoadN = 0;
    lastStepSummary.rearLoadN = 0;
    lastStepSummary.leftLoadN = 0;
    lastStepSummary.rightLoadN = 0;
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
      state.antiRollAcceleration = 0;
      state.normalLoad = 0;
      state.reactionForceN = 0;
      state.rawReactionForceN = 0;
      state.springForceN = 0;
      state.damperForceN = 0;
      state.antiRollForceN = 0;
      state.transferForceN = 0;
      state.longitudinalLoadTransfer = 0;
      state.lateralLoadTransfer = 0;
      state.previousTerrainOffset = undefined;
      state.contact = false;
    }
  }

  return { step, diagnostics, reset, getAverageNormalLoad: () => lastAverageLoad };
}
