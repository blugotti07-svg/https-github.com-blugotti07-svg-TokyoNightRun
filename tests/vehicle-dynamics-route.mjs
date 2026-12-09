import assert from 'node:assert/strict';
import { createTireDynamics } from '../src/tire-dynamics.js';
import { createVehicleBodyDynamics, calculateLongitudinalTractionTorqueCapacity } from '../src/vehicle-body-dynamics.js';
import { normalizeWheelLoads, calculateSuspensionMoments, calculateSuspensionReactionForce } from '../src/vehicle-physics.js';

// Fixed SI-unit baseline shared by every scenario. Keep these values stable
// when comparing changes to the tire/vehicle model.
export const ROUTE_BASELINE = Object.freeze({
  vehicleMassKg: 1350,
  wheelRadiusM: 0.448,
  wheelbaseM: 2.70,
  trackWidthM: 1.68,
  startSpeedMps: 30,
  cornerSpeedMps: 18,
  fixedStepSeconds: 1 / 120,
  brakeTorqueNmPerWheel: 2600,
  ambientTemperatureC: 22,
  lapCount: 5
});

const { vehicleMassKg: mass, wheelRadiusM: radius, fixedStepSeconds: dt } = ROUTE_BASELINE;
// Match runtime order: front-left, rear-left, front-right, rear-right.
const wheelIds = ['front-left', 'rear-left', 'front-right', 'rear-right'];

function runBraking(surfaceGrip, turnInput = 0) {
  const tires = createTireDynamics();
  let speed = ROUTE_BASELINE.startSpeedMps;
  let distance = 0;
  let elapsed = 0;
  let peakYawProxy = 0;
  for (let frame = 0; frame < 2400 && speed > 0.15; frame++) {
    const wheels = wheelIds.map((id, index) => {
      const front = index === 0 || index === 2;
      const side = index < 2 ? -1 : 1;
      return {
        id,
        longitudinalVelocity: speed,
        lateralVelocity: turnInput * speed,
        angularVelocity: tires.getState(id)?.angularVelocity ?? speed / radius,
        radius,
        normalLoad: mass * 9.81 / 4,
        surfaceGrip,
        steerAngle: front ? turnInput * 0.22 : 0,
        brake: 1,
        brakeTorque: ROUTE_BASELINE.brakeTorqueNmPerWheel,
        abs: true,
        dt
      };
    });
    const result = tires.step(wheels);
    const previousSpeed = speed;
    speed = Math.max(0, speed + result.totalLongitudinalForce / mass * dt);
    distance += (previousSpeed + speed) * 0.5 * dt;
    elapsed += dt;
    peakYawProxy = Math.max(peakYawProxy, Math.abs(result.totalLateralForce) / mass);
  }
  return { distanceM: distance, stoppingTimeS: elapsed, finalSpeedMps: speed, peakLateralAccelerationProxy: peakYawProxy };
}

function runCorner(frontGrip, rearGrip, lateralVelocity = 5.5) {
  const tires = createTireDynamics();
  let states = null;
  // Hold a constant-radius corner long enough for carcass relaxation to reach
  // steady state; a one-frame pulse should not be used to compare axle grip.
  for (let frame = 0; frame < 120; frame++) {
    const wheels = wheelIds.map((id, index) => {
      const front = index === 0 || index === 2;
      return {
        id,
        longitudinalVelocity: ROUTE_BASELINE.cornerSpeedMps,
        lateralVelocity,
        angularVelocity: tires.getState(id)?.angularVelocity ?? ROUTE_BASELINE.cornerSpeedMps / radius,
        radius,
        normalLoad: mass * 9.81 / 4,
        surfaceGrip: front ? frontGrip : rearGrip,
        steerAngle: front ? 0.18 : 0,
        dt
      };
    });
    states = tires.step(wheels);
  }
  const frontLateralForce = [0, 2].reduce((sum, index) => sum + Math.abs(tires.getState(wheelIds[index]).lateralForce), 0);
  const rearLateralForce = [1, 3].reduce((sum, index) => sum + Math.abs(tires.getState(wheelIds[index]).lateralForce), 0);
  return { frontLateralForceN: frontLateralForce, rearLateralForceN: rearLateralForce, totalLateralForceN: states.totalLateralForce };
}

function runDriftLaps() {
  const tires = createTireDynamics();
  const secondsPerLap = 24;
  const samples = [];
  for (let lap = 1; lap <= ROUTE_BASELINE.lapCount; lap++) {
    let temperatureTotal = 0;
    let gripTotal = 0;
    let samplesInLap = 0;
    for (let frame = 0; frame < secondsPerLap / dt; frame++) {
      for (const id of ['rear-left', 'rear-right']) {
        const state = tires.solveWheel(id, {
          longitudinalVelocity: ROUTE_BASELINE.cornerSpeedMps,
          lateralVelocity: 8,
          angularVelocity: (ROUTE_BASELINE.cornerSpeedMps / radius) * 1.12,
          radius,
          normalLoad: mass * 9.81 / 4,
          surfaceGrip: 1,
          ambientTemperature: ROUTE_BASELINE.ambientTemperatureC,
          cooling: 0.24,
          dt
        });
        temperatureTotal += state.temperature;
        gripTotal += state.temperatureGrip;
        samplesInLap++;
      }
    }
    samples.push({
      lap,
      averageTireTemperatureC: temperatureTotal / samplesInLap,
      averageThermalGrip: gripTotal / samplesInLap
    });
  }
  return samples;
}

// 1–2: same car, speed, brake command and route distance; only surface grip changes.
const dry = runBraking(1);
const wet = runBraking(0.58);
const snow = runBraking(0.34);
assert.ok(dry.finalSpeedMps <= 0.15 && wet.finalSpeedMps <= 0.15 && snow.finalSpeedMps <= 0.15,
  'dry, wet and snow braking runs must all reach a stop');
assert.ok(dry.distanceM > 0 && Number.isFinite(dry.distanceM), 'dry stopping distance must be finite and positive');
assert.ok(wet.distanceM > dry.distanceM * 1.05, 'wet asphalt must produce a longer stopping distance');
assert.ok(snow.distanceM > wet.distanceM * 1.05,
  'low-grip snow surface must produce a longer stopping distance than wet asphalt');

// Combined longitudinal and lateral demand on each road material. Rear drive
// torque and front braking share the same tire friction circle with cornering.
function runCombinedManeuver(surfaceGrip) {
  const tires = createTireDynamics();
  const observations = [];
  for (let frame = 0; frame < 180; frame++) {
    const wheels = wheelIds.map((id, index) => {
      const front = index === 0 || index === 2;
      return {
        id, radius, normalLoad: mass * 9.81 / 4, surfaceGrip,
        longitudinalVelocity: 18, lateralVelocity: 3.2,
        angularVelocity: tires.getState(id)?.angularVelocity ?? 18 / radius,
        steerAngle: front ? .16 : 0,
        driveTorque: !front ? 620 : 0,
        brake: front ? .28 : 0,
        brakeTorque: front ? 520 : 0,
        abs: true, ambientTemperature: ROUTE_BASELINE.ambientTemperatureC, dt
      };
    });
    tires.step(wheels);
    for (const id of wheelIds) {
      const state = tires.getState(id);
      const forceMagnitude = Math.hypot(state.longitudinalForce, state.lateralForce);
      observations.push({ state, forceMagnitude });
    }
  }
  const lastStates = wheelIds.map(id => tires.getState(id));
  return {
    longitudinal: lastStates.reduce((sum, state) => sum + Math.abs(state.longitudinalForce), 0),
    lateral: lastStates.reduce((sum, state) => sum + Math.abs(state.lateralForce), 0),
    insideFrictionCircle: lastStates.every(state =>
      Math.hypot(state.longitudinalForce, state.lateralForce) <= state.frictionCoefficient * state.normalLoad + 1e-4),
    averageTemperature: lastStates.reduce((sum, state) => sum + state.temperature, 0) / 4,
    averageWear: lastStates.reduce((sum, state) => sum + state.wear, 0) / 4
  };
}
const combinedDry = runCombinedManeuver(1);
const combinedWet = runCombinedManeuver(.58);
const combinedSnow = runCombinedManeuver(.34);
for (const [surface, result] of [['dry', combinedDry], ['wet', combinedWet], ['snow', combinedSnow]]) {
  assert.ok(result.longitudinal > 0 && result.lateral > 0,
    surface + ' combined maneuver must retain both longitudinal and lateral tire forces');
  assert.ok(result.insideFrictionCircle,
    surface + ' combined drive/brake/cornering forces must stay inside the friction circle');
}
assert.ok(combinedDry.longitudinal > combinedWet.longitudinal &&
  combinedWet.longitudinal > combinedSnow.longitudinal,
  'combined longitudinal authority must decrease from dry to wet to snow');
assert.ok(combinedDry.lateral > combinedWet.lateral &&
  combinedWet.lateral > combinedSnow.lateral,
  'combined lateral authority must decrease from dry to wet to snow');

// 3: braking while cornering must produce a measurable lateral force response.
const combinedBrake = runBraking(1, 0.12);
assert.ok(combinedBrake.peakLateralAccelerationProxy > 0, 'combined braking/cornering must produce lateral tire forces');

// 4: front-limited grip should reduce front-axle authority; rear-limited grip
// should reduce rear-axle authority and leave a larger front/rear force imbalance.
const balancedCorner = runCorner(1, 1);
const understeerCorner = runCorner(0.62, 1);
const oversteerCorner = runCorner(1, 0.62);
assert.ok(understeerCorner.frontLateralForceN < balancedCorner.frontLateralForceN,
  'front grip reduction must reduce front axle cornering force');
assert.ok(oversteerCorner.rearLateralForceN < balancedCorner.rearLateralForceN,
  'rear grip reduction must reduce rear axle cornering force');

// Tire force telemetry must report the exact coefficient used to clamp the combined-force circle.
const hotTireSolver = createTireDynamics();
const hotTire = hotTireSolver.solveWheel('hot-corner', {
  longitudinalVelocity: 12, lateralVelocity: 9, angularVelocity: 0,
  radius, normalLoad: mass * 9.81 / 4, surfaceGrip: 0.8,
  ambientTemperature: ROUTE_BASELINE.ambientTemperatureC, dt: 0
});
hotTire.temperature = 118;
const hotSlip = hotTireSolver.solveWheel('hot-corner', {
  longitudinalVelocity: 12, lateralVelocity: 9, angularVelocity: 0,
  radius, normalLoad: mass * 9.81 / 4, surfaceGrip: 0.8,
  ambientTemperature: ROUTE_BASELINE.ambientTemperatureC, dt
});
assert.ok(Math.hypot(hotSlip.longitudinalForce, hotSlip.lateralForce) <=
  hotSlip.frictionCoefficient * hotSlip.normalLoad + 1e-4,
  'reported hot-tire friction coefficient must match the force limiter');
assert.ok(hotSlip.frictionCoefficient < dryMuForTemperatureReference(),
  'overheated tire temperature must reduce the available friction coefficient');
function tireForceAtSlip(slipAngleRad, slipRatio = 0) {
  const solver = createTireDynamics();
  return solver.solveWheel('curve', {
    longitudinalVelocity: 20,
    lateralVelocity: 20 * Math.tan(slipAngleRad),
    angularVelocity: (20 * (1 + slipRatio)) / radius,
    radius, normalLoad: mass * 9.81 / 4, surfaceGrip: 1,
    ambientTemperature: 75, dt: .0333, relaxationLength: .12
  });
}
function dryMuForTemperatureReference() {
  return createTireDynamics().solveWheel('temperature-reference', {
    longitudinalVelocity: 20, lateralVelocity: 0, angularVelocity: 20 / radius,
    radius, normalLoad: mass * 9.81 / 4, surfaceGrip: 1,
    ambientTemperature: 75, dt: .0333, relaxationLength: .12
  }).frictionCoefficient;
}
const lowSlipCurve = tireForceAtSlip(.04);
const highSlipCurve = tireForceAtSlip(.30);
assert.ok(Math.abs(highSlipCurve.lateralForce) > Math.abs(lowSlipCurve.lateralForce),
  'nonlinear lateral slip curve must build force as slip angle increases');
assert.ok(Math.abs(highSlipCurve.lateralForce) <= highSlipCurve.frictionCoefficient * highSlipCurve.normalLoad + 1e-4,
  'nonlinear lateral slip curve must remain inside the tire friction limit');
const lowRatioCurve = tireForceAtSlip(0, .02);
const highRatioCurve = tireForceAtSlip(0, .25);
const postPeakLateral = tireForceAtSlip(.55);
assert.ok(Math.abs(postPeakLateral.lateralForce) < Math.abs(tireForceAtSlip(.14).lateralForce),
  'lateral tire force must fall after peak slip angle instead of increasing monotonically');
const postPeakLongitudinal = tireForceAtSlip(0, .45);
assert.ok(Math.abs(postPeakLongitudinal.longitudinalForce) < Math.abs(tireForceAtSlip(0, .12).longitudinalForce),
  'longitudinal tire force must fall after peak slip ratio instead of increasing monotonically');

assert.ok(Math.abs(highRatioCurve.longitudinalForce) > Math.abs(lowRatioCurve.longitudinalForce),
  'nonlinear longitudinal slip curve must build drive/braking force with slip ratio');
assert.ok(Math.abs(highRatioCurve.longitudinalForce) <= highRatioCurve.frictionCoefficient * highRatioCurve.normalLoad + 1e-4,
  'nonlinear longitudinal slip curve must remain inside the tire friction limit');

// With matched wheel/road speed and no normal load, airflow alone must cool a hot tire faster.
function coolAtSpeed(speedMps) {
  const solver = createTireDynamics();
  const initial = solver.solveWheel('airflow', {
    longitudinalVelocity: 0, angularVelocity: 0, radius,
    normalLoad: 0, ambientTemperature: ROUTE_BASELINE.ambientTemperatureC, dt: 0
  });
  initial.temperature = 110;
  return solver.solveWheel('airflow', {
    longitudinalVelocity: speedMps, angularVelocity: speedMps / radius, radius,
    normalLoad: 0, ambientTemperature: ROUTE_BASELINE.ambientTemperatureC, dt: 1
  });
}
const stationaryCooling = coolAtSpeed(0);
const highwayCooling = coolAtSpeed(30);
assert.ok(highwayCooling.temperature < stationaryCooling.temperature,
  'airflow must increase tire cooling at highway speed');
assert.ok(highwayCooling.coolingRate > stationaryCooling.coolingRate,
  'tire telemetry must expose speed-dependent cooling rate');

// Wet film must build and drain smoothly, not snap between dry and wet grip.
const wetTransitionSolver = createTireDynamics();
const wetInput = { longitudinalVelocity: 24, angularVelocity: 24 / radius, radius,
  normalLoad: 0, surfaceGrip: 1, ambientTemperature: ROUTE_BASELINE.ambientTemperatureC,
  dt: 1 / 60, wetness: 0 };
const dryReference = wetTransitionSolver.solveWheel('wet-transition', wetInput);
const dryMu = dryReference.frictionCoefficient;
let previousWetMu = dryMu;
for (let frame = 0; frame < 90; frame++) {
  const state = wetTransitionSolver.solveWheel('wet-transition', { ...wetInput, wetness: 1 });
  assert.ok(state.frictionCoefficient <= previousWetMu + 1e-8,
    'grip must decrease monotonically while water film builds');
  previousWetMu = state.frictionCoefficient;
}
assert.ok(previousWetMu < dryMu * .75, 'fully developed water film must materially reduce tire grip');
let previousDryingMu = previousWetMu;
for (let frame = 0; frame < 240; frame++) {
  const state = wetTransitionSolver.solveWheel('wet-transition', { ...wetInput, wetness: 0 });
  assert.ok(state.frictionCoefficient >= previousDryingMu - 1e-8,
    'grip must recover monotonically while the road dries');
  previousDryingMu = state.frictionCoefficient;
}
assert.ok(previousDryingMu > previousWetMu, 'drying must restore grip without an instantaneous jump');

// Tread wear accumulates from slip work, accelerates with heat, and never repairs itself.
const wearSolver = createTireDynamics();
const wearInput = { longitudinalVelocity: 18, lateralVelocity: 8, angularVelocity: 18 / radius,
  radius, normalLoad: 3500, surfaceGrip: 1, ambientTemperature: 22, dt: 1 / 60 };
let wornState = null;
for (let frame = 0; frame < 1800; frame++) {
  wornState = wearSolver.solveWheel('wear-test', wearInput);
}
const accumulatedWear = wornState.wear;
assert.ok(accumulatedWear > 0 && accumulatedWear < 1, 'sustained slip must produce bounded, measurable tread wear');
for (let frame = 0; frame < 1800; frame++) {
  wornState = wearSolver.solveWheel('wear-test', { ...wearInput, longitudinalVelocity: 0, lateralVelocity: 0, angularVelocity: 0 });
}
assert.ok(wornState.wear >= accumulatedWear, 'tread wear must not decrease when the tire cools or stops slipping');
assert.ok(wornState.wearGrip < 1, 'tread wear must reduce available grip');

// Tire carcass relaxation prevents instantaneous lateral-force steps after steering input.
const transientSolver = createTireDynamics();
const transientInput = { longitudinalVelocity: 22, lateralVelocity: 0, angularVelocity: 22 / radius,
  radius, normalLoad: 3500, surfaceGrip: 1, dt: 1 / 120 };
const straightState = transientSolver.solveWheel('transient', transientInput);
const firstTurn = transientSolver.solveWheel('transient', { ...transientInput, lateralVelocity: 8 });
const firstTurnEffectiveSlipAngle = Math.abs(firstTurn.effectiveSlipAngle);
assert.ok(firstTurnEffectiveSlipAngle < Math.abs(firstTurn.slipAngle),
  'tire lateral force should lag a sudden steering/slip-angle change');
let settledTurn = firstTurn;
for (let frame = 0; frame < 120; frame++) {
  settledTurn = transientSolver.solveWheel('transient', { ...transientInput, lateralVelocity: 8 });
}
assert.ok(Math.abs(settledTurn.effectiveSlipAngle) > firstTurnEffectiveSlipAngle,
  'relaxed slip angle should converge toward steady-state cornering');
assert.ok(Math.abs(settledTurn.effectiveSlipAngle) <= Math.abs(settledTurn.slipAngle) + 1e-8,
  'relaxed slip angle must remain bounded by the requested slip');

// Brake rotors heat under sustained brake work and fade smoothly at high temperature.
const brakeHeatSolver = createTireDynamics();
let brakeState = brakeHeatSolver.solveWheel('brake-heat', {
  longitudinalVelocity: 28, angularVelocity: 60, radius, normalLoad: 3500,
  ambientTemperature: 22, dt: 0
});
const initialBrakeTemperature = brakeState.brakeTemperature;
for (let frame = 0; frame < 3600; frame++) {
  brakeState = brakeHeatSolver.solveWheel('brake-heat', {
    longitudinalVelocity: 28, angularVelocity: 60, radius, normalLoad: 3500,
    ambientTemperature: 22, brake: 1, brakeTorque: 2600, driveTorque: 5200, dt: 1 / 120
  });
}
assert.ok(brakeState.brakeTemperature > initialBrakeTemperature + 80,
  'sustained braking work must heat the brake rotor');
assert.ok(brakeState.brakeFade < 1,
  'high brake temperature must reduce available brake torque');
assert.ok(brakeState.brakeTorque <= brakeState.requestedBrakeTorque,
  'thermal brake fade and ABS must never amplify requested brake torque');

// A sustained drift heats and wears the tread; a low-slip cooldown phase must
// restore temperature-dependent grip without reversing permanent wear.
const recoveryTires = createTireDynamics();
const recoveryInput = {
  longitudinalVelocity: 18, lateralVelocity: 2.5, angularVelocity: (18 / radius) * 1.12,
  radius, normalLoad: mass * 9.81 / 4, surfaceGrip: 1,
  ambientTemperature: ROUTE_BASELINE.ambientTemperatureC, cooling: .24, dt
};
let hotDriftState = null;
for (let frame = 0; frame < 3600; frame++) hotDriftState = recoveryTires.solveWheel('recovery', recoveryInput);
const driftWear = hotDriftState.wear;
const driftTemperature = hotDriftState.temperature;
const driftGrip = hotDriftState.temperatureGrip;
assert.ok(driftWear > 0, 'sustained tire slip must accumulate measurable tread wear');
for (let frame = 0; frame < 2400; frame++) {
  recoveryTires.solveWheel('recovery', {
    ...recoveryInput, lateralVelocity: 0, cooling: .8, angularVelocity: 18 / radius,
    driveTorque: 0, brake: 0, brakeTorque: 0
  });
}
const cooledState = recoveryTires.getState('recovery');
assert.ok(cooledState.temperature < driftTemperature,
  'low-slip cooldown must reduce sustained-drift tire temperature');
assert.ok(cooledState.wear >= driftWear,
  'tire wear must remain permanent during cooldown');
assert.ok(cooledState.temperatureGrip >= driftGrip,
  'thermal grip should recover as an overheated tire cools');

// 5: sustained rear-tire slip across fixed-length laps must accumulate heat and
// expose thermal grip fade rather than silently resetting tire state per lap.
const driftLaps = runDriftLaps();
assert.equal(driftLaps.length, ROUTE_BASELINE.lapCount);
assert.ok(driftLaps.every(lap => Number.isFinite(lap.averageTireTemperatureC) &&
  Number.isFinite(lap.averageThermalGrip)), 'every drift lap must report finite tire telemetry');
assert.ok(driftLaps.at(-1).averageTireTemperatureC > driftLaps[0].averageTireTemperatureC,
  'repeated drift laps must accumulate tire heat');
assert.ok(driftLaps.at(-1).averageThermalGrip <= driftLaps[0].averageThermalGrip,
  'thermal grip must not increase as the tires overheat');
assert.ok(driftLaps.at(-1).averageTireTemperatureC < 180,
  'five-lap drift baseline must not drive every tire into the hard thermal ceiling');

console.log(JSON.stringify({
  route: 'TNR repeatable vehicle dynamics route',
  baseline: ROUTE_BASELINE,
  results: { dryBraking: dry, wetBraking: wet, snowBraking: snow, brakingWhileTurning: combinedBrake,
    balancedCorner, understeerCorner, oversteerCorner, driftLaps }
}, null, 2));


// Suspension load transfer must conserve total normal load across grounded
// contact patches, including when an individual corner reaches a clamp.
const transferredLoads = [
  { contact: true, normalLoad: 10 },
  { contact: true, normalLoad: 1 },
  { contact: true, normalLoad: .01 },
  { contact: true, normalLoad: .01 }
];
const loadSummary = normalizeWheelLoads(transferredLoads, 4, .08, 2.2);
assert.equal(loadSummary.contactCount, 4, 'all grounded wheels must participate in load normalization');
assert.ok(Math.abs(loadSummary.totalLoad - 4) < 1e-8,
  'per-wheel load clamping must conserve the four-wheel static load');
assert.ok(transferredLoads.every(wheel => wheel.normalLoad >= .08 && wheel.normalLoad <= 2.2),
  'normalized wheel loads must remain inside solver bounds');
const threeContactLoads = [
  { contact: true, normalLoad: .2 },
  { contact: true, normalLoad: 1.8 },
  { contact: true, normalLoad: 2 },
  { contact: false, normalLoad: 0 }
];
const threeContactSummary = normalizeWheelLoads(threeContactLoads, 4, .08, 2.2);
assert.equal(threeContactSummary.contactCount, 3,
  'airborne wheels must not receive normal load');
assert.ok(Math.abs(threeContactSummary.totalLoad - 4) < 1e-8,
  'remaining grounded tires must support the vehicle load when one wheel is airborne');

// Planar body dynamics: yaw inertia bounds response, grip limits the target,
// measured tire forces govern drift recovery, and the rear LSD biases torque away
// from the wheel with greater slip without creating or losing torque.
const bodyDynamics = createVehicleBodyDynamics({
  massKg: ROUTE_BASELINE.vehicleMassKg,
  wheelbaseM: ROUTE_BASELINE.wheelbaseM,
  trackWidthM: ROUTE_BASELINE.trackWidthM,
  yawInertiaScale: 1.08,
  rearDifferentialBias: 2.5
});
const bodyStart = bodyDynamics.step(dt, {
  speedMps: 22, yawRateRadS: 0, steeringAngleRad: .24, surfaceGrip: 1
});
assert.ok(bodyStart.yawInertiaKgM2 > 0, 'body model must expose a positive physical yaw inertia');
assert.ok(bodyStart.yawRate > 0 && bodyStart.yawRate < bodyStart.targetYawRate,
  'yaw inertia should prevent an instantaneous heading-rate jump');
assert.ok(Math.abs(bodyStart.yawAcceleration) <= 8.5,
  'yaw angular acceleration must remain within the stability limit');
const lowGripBody = bodyDynamics.step(dt, {
  speedMps: 22, yawRateRadS: bodyStart.yawRate, steeringAngleRad: .24, surfaceGrip: .35
});
assert.ok(Math.abs(lowGripBody.targetYawRate) < Math.abs(bodyStart.targetYawRate),
  'low grip must limit achievable yaw response');
const recoveryNormal = bodyDynamics.step(dt, {
  speedMps: 16, yawRateRadS: lowGripBody.yawRate, lateralVelocityMps: 7,
  steeringAngleRad: -.12, surfaceGrip: .9, handbrake: false, counterSteer: false
});
const recoveryCounter = bodyDynamics.step(dt, {
  speedMps: 16, yawRateRadS: recoveryNormal.yawRate, lateralVelocityMps: 7,
  steeringAngleRad: -.12, surfaceGrip: .9, handbrake: false, counterSteer: true
});
assert.equal(recoveryNormal.lateralRecoveryRate, 0,
  'lateral recovery must not use artificial velocity damping');
assert.equal(recoveryCounter.lateralRecoveryRate, 0,
  'countersteer must not receive a hidden damping multiplier');
assert.equal(recoveryCounter.measuredAxleForces, false,
  'standalone body tests should retain the documented bicycle-model fallback');
const measuredForceBody = bodyDynamics.step(dt, {
  speedMps: 20, yawRateRadS: 0, lateralVelocityMps: 0,
  steeringAngleRad: 0, surfaceGrip: 1,
  frontLateralForceN: 2200, rearLateralForceN: 900
});
assert.equal(measuredForceBody.measuredAxleForces, true,
  'gameplay body dynamics must accept measured front/rear tire forces');
assert.ok(measuredForceBody.yawAcceleration > 0,
  'front/rear measured force imbalance must create yaw acceleration');
assert.ok(Number.isFinite(measuredForceBody.lateralAcceleration),
  'measured tire forces must produce finite body-frame lateral acceleration');
const expectedMidpointLateralAcceleration = 3100 / mass - 20 * (measuredForceBody.yawRate * .5);
assert.ok(Math.abs(measuredForceBody.lateralAcceleration - expectedMidpointLateralAcceleration) < 1e-8,
  'lateral acceleration must use midpoint yaw rate for stable force integration');
const staticCornerReaction = calculateSuspensionReactionForce({massKg:mass});
const brakingFrontReaction = calculateSuspensionReactionForce({
  massKg:mass, staticLoadScale:.96, longitudinalLoadTransfer:.15
});
const brakingRearReaction = calculateSuspensionReactionForce({
  massKg:mass, staticLoadScale:1.04, longitudinalLoadTransfer:-.15
});
const leftCornerReaction = calculateSuspensionReactionForce({
  massKg:mass, lateralLoadTransfer:-.18
});
const rightCornerReaction = calculateSuspensionReactionForce({
  massKg:mass, lateralLoadTransfer:.18
});
assert.ok(brakingFrontReaction.reactionForceN > staticCornerReaction.reactionForceN*.96,
  'braking must transfer supported load toward the front axle');
assert.ok(brakingRearReaction.reactionForceN < staticCornerReaction.reactionForceN*1.04,
  'braking must unload the rear axle');
assert.ok(rightCornerReaction.reactionForceN > leftCornerReaction.reactionForceN,
  'cornering must transfer vertical reaction toward the outside tires');
assert.ok(Math.abs(2*(brakingFrontReaction.reactionForceN+brakingRearReaction.reactionForceN)
  - mass*9.81) < 1e-5,
  'opposing axle load transfer must conserve total static chassis weight');

const compressedCornerReaction = calculateSuspensionReactionForce({
  massKg:mass, compressionM:.04, suspensionVelocityMps:0
});
const extendingCornerReaction = calculateSuspensionReactionForce({
  massKg:mass, compressionM:.04, suspensionVelocityMps:.5
});
assert.ok(Math.abs(staticCornerReaction.reactionForceN - mass*9.81/4) < 1e-6,
  'static suspension reaction must equal one quarter of chassis weight');
assert.ok(compressedCornerReaction.reactionForceN > staticCornerReaction.reactionForceN,
  'spring compression must increase the corner reaction force');
assert.ok(extendingCornerReaction.reactionForceN < compressedCornerReaction.reactionForceN,
  'damper extension velocity must oppose compression and unload the tire');
assert.ok(compressedCornerReaction.springForceN > 0 && extendingCornerReaction.damperForceN < 0,
  'spring and damper reactions must be exposed separately in newtons');

const staticSuspensionMoments = calculateSuspensionMoments([
  { front: true, side: -1, contact: true, normalLoad: .96 },
  { front: true, side: 1, contact: true, normalLoad: .96 },
  { front: false, side: -1, contact: true, normalLoad: 1.04 },
  { front: false, side: 1, contact: true, normalLoad: 1.04 }
]);
assert.ok(Math.abs(staticSuspensionMoments.pitchMomentNm) < 1e-6,
  'static front/rear suspension loads must balance pitch moment');
assert.ok(Math.abs(staticSuspensionMoments.rollMomentNm) < 1e-6,
  'static left/right suspension loads must balance roll moment');
const brakingSuspensionMoments = calculateSuspensionMoments([
  { front: true, side: -1, contact: true, normalLoad: 1.18 },
  { front: true, side: 1, contact: true, normalLoad: 1.18 },
  { front: false, side: -1, contact: true, normalLoad: .82 },
  { front: false, side: 1, contact: true, normalLoad: .82 }
]);
assert.ok(brakingSuspensionMoments.pitchMomentNm > 0,
  'braking load transfer must produce pitch moment');
const slalomSuspensionMoments = calculateSuspensionMoments([
  { front: true, side: -1, contact: true, normalLoad: .72 },
  { front: true, side: 1, contact: true, normalLoad: 1.2 },
  { front: false, side: -1, contact: true, normalLoad: .84 },
  { front: false, side: 1, contact: true, normalLoad: 1.24 }
]);
assert.ok(slalomSuspensionMoments.rollMomentNm > 0,
  'slalom load transfer must produce roll moment');
const reactionForces = transferredLoads.map(wheel => wheel.normalLoad * mass * 9.81 / 4);
assert.ok(Math.abs(reactionForces.reduce((sum, force) => sum + force, 0) - mass * 9.81) < 1e-6,
  'four grounded wheel reactions must sum to chassis weight after load normalization');
assert.ok(reactionForces.every(force => Number.isFinite(force) && force > 0),
  'each grounded wheel must expose a finite positive suspension reaction force');
const straightLineCapacity = calculateLongitudinalTractionTorqueCapacity({
  normalLoadN:3500, frictionCoefficient:1, lateralForceN:0, wheelRadiusM:radius
});
const corneringCapacity = calculateLongitudinalTractionTorqueCapacity({
  normalLoadN:3500, frictionCoefficient:1, lateralForceN:3000, wheelRadiusM:radius
});
assert.ok(corneringCapacity.torqueCapacityNm < straightLineCapacity.torqueCapacityNm,
  'cornering lateral force must reduce the differential torque available at that tire');
assert.ok(Math.abs(corneringCapacity.longitudinalCapacityN**2 + 3000**2 - 3500**2) < 1e-5,
  'remaining drive force must follow the tire friction circle');

const openDifferential = bodyDynamics.distributeRearTorque(1000, .2, .2, 0);
assert.ok(Math.abs(openDifferential.left - 500) < 1e-8 &&
  Math.abs(openDifferential.right - 500) < 1e-8,
  'open differential baseline should split rear torque equally');
const limitedSlip = bodyDynamics.distributeRearTorque(1000, .82, .12, .9);
assert.ok(limitedSlip.right > limitedSlip.left,
  'limited-slip differential should bias torque toward the lower-slip rear tire');
assert.ok(limitedSlip.left >= 1000 / 3.5 && limitedSlip.right <= 1000 * 2.5 / 3.5,
  'differential torque bias must respect its configured 2.5:1 limit');
assert.ok(Math.abs(limitedSlip.left + limitedSlip.right - 1000) < 1e-8,
  'differential must conserve total rear axle torque');
const tractionLimitedDiff = bodyDynamics.distributeRearTorque(1800, .1, .1, .9, 1, 1, 350, 500);
assert.ok(Math.abs(tractionLimitedDiff.left) <= 350 + 1e-8 &&
  Math.abs(tractionLimitedDiff.right) <= 500 + 1e-8,
  'each rear wheel torque must remain below its own tire traction capacity');
assert.ok(Math.abs(tractionLimitedDiff.deliveredTorque) <= 850 + 1e-8 &&
  tractionLimitedDiff.untransmittedTorque > 0,
  'the differential must leave excess engine torque untransmitted when both tires saturate');
const singleWheelCapacity = bodyDynamics.distributeRearTorque(1000, .1, .1, 1, 1, 1, 250, 2000);
assert.ok(Math.abs(singleWheelCapacity.left) <= 250 + 1e-8 &&
  Math.abs(singleWheelCapacity.right) <= 750 + 1e-8,
  'LSD must reallocate torque only up to the receiving tire capacity');
const unloadedInsideWheel = bodyDynamics.distributeRearTorque(1000, .2, .2, 1, .12, 1.88);
assert.ok(unloadedInsideWheel.right > unloadedInsideWheel.left,
  'limited-slip differential must bias torque away from the unloaded inside wheel');
assert.ok(Math.abs(unloadedInsideWheel.left + unloadedInsideWheel.right - 1000) < 1e-8,
  'load-aware differential must conserve rear axle torque');
function sampleAxleTransient(frontForce, rearForce, initialYawRate = 0) {
  const model = createVehicleBodyDynamics({
    massKg:mass, wheelbaseM:ROUTE_BASELINE.wheelbaseM,
    trackWidthM:ROUTE_BASELINE.trackWidthM
  });
  return model.step(dt, {
    speedMps:18, yawRateRadS:initialYawRate, lateralVelocityMps:1.2,
    steeringAngleRad:.18, surfaceGrip:1,
    frontLateralForceN:frontForce, rearLateralForceN:rearForce
  });
}
const neutralAxleResponse = sampleAxleTransient(8000, 5000);
const frontLimitedResponse = sampleAxleTransient(2000, 5000);
const rearLimitedResponse = sampleAxleTransient(8000, 1000);
assert.ok(frontLimitedResponse.yawAcceleration < neutralAxleResponse.yawAcceleration,
  'front axle saturation must reduce steering yaw response and produce understeer');
assert.ok(rearLimitedResponse.yawAcceleration > neutralAxleResponse.yawAcceleration,
  'rear axle saturation must increase yaw response and expose transient oversteer');
const countersteerResponse = sampleAxleTransient(-5000, -3000, rearLimitedResponse.yawRate);
assert.ok(countersteerResponse.yawAcceleration < 0,
  'opposing front/rear tire forces must generate a countersteer yaw moment');

const pitchRollBody = bodyDynamics.step(dt, {
  speedMps: 18, yawRateRadS: 0, surfaceGrip: 1,
  pitchMomentNm: brakingSuspensionMoments.pitchMomentNm,
  rollMomentNm: slalomSuspensionMoments.rollMomentNm
});
assert.ok(Number.isFinite(pitchRollBody.pitchAngleRad) && Number.isFinite(pitchRollBody.rollAngleRad),
  'suspension moments must produce finite sprung-mass pitch and roll');
assert.ok(Math.abs(pitchRollBody.pitchAngleRad) <= .18 && Math.abs(pitchRollBody.rollAngleRad) <= .22,
  'sprung-mass pitch and roll must remain bounded');
const differentialTires = createTireDynamics();
const rearWheelInputs = [
  { id: 'rear-left', radius, normalLoad: 3500, surfaceGrip: 1,
    longitudinalVelocity: 10, lateralVelocity: 0, angularVelocity: 10 / radius,
    driveTorque: limitedSlip.left, dt },
  { id: 'rear-right', radius, normalLoad: 3500, surfaceGrip: 1,
    longitudinalVelocity: 10, lateralVelocity: 0, angularVelocity: 10 / radius,
    driveTorque: limitedSlip.right, dt }
];
differentialTires.step(rearWheelInputs);
const leftDrivenState = differentialTires.getState('rear-left');
const rightDrivenState = differentialTires.getState('rear-right');
assert.equal(leftDrivenState.driveTorque, limitedSlip.left,
  'left limited-slip allocation must reach the left rear tire solver');
assert.equal(rightDrivenState.driveTorque, limitedSlip.right,
  'right limited-slip allocation must reach the right rear tire solver');
assert.ok(Math.abs(leftDrivenState.driveTorque + rightDrivenState.driveTorque - 1000) < 1e-8,
  'rear tire solvers must receive the full conserved differential torque');




// Repeatable turn-in / handbrake drift / countersteer exit scenario. This is a
// closed-loop planar drive trace rather than a single-input assertion: axle
// forces feed yaw, yaw feeds lateral velocity, and the exit phase restores grip.
function runDriftExit(countersteerEnabled) {
  const model = createVehicleBodyDynamics({
    massKg: mass, wheelbaseM: ROUTE_BASELINE.wheelbaseM,
    trackWidthM: ROUTE_BASELINE.trackWidthM, maxYawRate: 2.4
  });
  const tires = createTireDynamics();
  let yaw = 0, lateralVelocity = 0;
  const scenarioDt = ROUTE_BASELINE.fixedStepSeconds;
  const speedMps = 18;
  const wheelOmega = [0, 0, 0, 0].map(() => speedMps / radius);
  const inputs = wheelIds.map((id, index) => ({
    id, radius, normalLoad: mass * 9.81 / 4, surfaceGrip: 1,
    longitudinalVelocity: speedMps, lateralVelocity: 0,
    angularVelocity: speedMps / radius, ambientTemperature: 22,
    dt: scenarioDt
  }));
  function advance(steeringAngleRad, handbrake) {
    let frontForce = 0, rearForce = 0;
    for (let wheel = 0; wheel < inputs.length; wheel++) {
      const front = wheel === 0 || wheel === 2;
      const input = inputs[wheel];
      input.longitudinalVelocity = speedMps;
      input.lateralVelocity = lateralVelocity + (front
        ? ROUTE_BASELINE.wheelbaseM * .52
        : -ROUTE_BASELINE.wheelbaseM * .48) * yaw;
      input.angularVelocity = wheelOmega[wheel];
      input.steerAngle = front ? steeringAngleRad : 0;
      input.brake = handbrake && !front ? 1 : 0;
      input.brakeTorque = handbrake && !front ? 1800 : 0;
      input.driveTorque = !front ? 120 : 0;
    }
    tires.step(inputs);
    for (let wheel = 0; wheel < inputs.length; wheel++) {
      const state = tires.getState(wheelIds[wheel]);
      wheelOmega[wheel] = state.angularVelocity;
      const steerAngle = inputs[wheel].steerAngle || 0;
      const chassisLateralForce = state.longitudinalForce * Math.sin(steerAngle)
        + state.lateralForce * Math.cos(steerAngle);
      if (wheel === 0 || wheel === 2) frontForce += chassisLateralForce;
      else rearForce += chassisLateralForce;
    }
    const frameState = model.step(scenarioDt, {
      speedMps, yawRateRadS: yaw, lateralVelocityMps: lateralVelocity,
      steeringAngleRad, surfaceGrip: 1, handbrake,
      counterSteer: steeringAngleRad * lateralVelocity < 0,
      frontLateralForceN: frontForce, rearLateralForceN: rearForce
    });
    yaw = frameState.yawRate;
    lateralVelocity = Math.max(-speedMps * .48,
      Math.min(speedMps * .48, lateralVelocity + frameState.lateralAcceleration * scenarioDt));
  }
  for (let frame = 0; frame < 90; frame++) advance(.22, true);
  const driftState = { yawRate: yaw, lateralVelocity };
  for (let frame = 0; frame < 240; frame++) {
    advance(countersteerEnabled ? (lateralVelocity >= 0 ? -.12 : .12) : 0, false);
  }
  return { driftState, finalYawRate: yaw, finalLateralVelocity: lateralVelocity };
}
const countersteerExit = runDriftExit(true);
const straightExit = runDriftExit(false);
assert.ok(Math.abs(countersteerExit.driftState.yawRate) > .1,
  'handbrake turn-in should generate measurable yaw rotation');
assert.ok(Math.abs(countersteerExit.driftState.lateralVelocity) > .5,
  'drift phase should build lateral velocity rather than only rotate the visual body');
assert.ok(Math.abs(countersteerExit.finalYawRate) < Math.abs(straightExit.finalYawRate),
  'countersteer must reduce residual yaw through tire forces after rear grip is restored');
assert.ok(Math.abs(countersteerExit.finalLateralVelocity) <= 18 * .48 + 1e-8,
  'lateral velocity must remain inside the configured handling envelope');
assert.ok(Math.abs(countersteerExit.finalYawRate) <= 2.4,
  'yaw rate must remain bounded throughout the drift exit');
