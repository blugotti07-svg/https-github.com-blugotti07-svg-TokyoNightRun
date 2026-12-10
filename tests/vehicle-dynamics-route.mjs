import assert from 'node:assert/strict';
import { createTireDynamics } from '../src/tire-dynamics.js';
import { getLimitedSlipLeftShare } from '../src/limited-slip-differential.js';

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
const wheelIds = ['front-left', 'front-right', 'rear-left', 'rear-right'];

function runBraking(surfaceGrip, turnInput = 0) {
  const tires = createTireDynamics();
  let speed = ROUTE_BASELINE.startSpeedMps;
  let distance = 0;
  let elapsed = 0;
  let peakYawProxy = 0;
  for (let frame = 0; frame < 2400 && speed > 0.15; frame++) {
    const wheels = wheelIds.map((id, index) => {
      const front = index < 2;
      const side = index % 2 === 0 ? -1 : 1;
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
  const wheels = wheelIds.map((id, index) => {
    const front = index < 2;
    return {
      id,
      longitudinalVelocity: ROUTE_BASELINE.cornerSpeedMps,
      lateralVelocity,
      angularVelocity: ROUTE_BASELINE.cornerSpeedMps / radius,
      radius,
      normalLoad: mass * 9.81 / 4,
      surfaceGrip: front ? frontGrip : rearGrip,
      steerAngle: front ? 0.18 : 0,
      dt
    };
  });
  const states = tires.step(wheels);
  const frontLateralForce = wheelIds.slice(0, 2).reduce((sum, id) => sum + Math.abs(tires.getState(id).lateralForce), 0);
  const rearLateralForce = wheelIds.slice(2).reduce((sum, id) => sum + Math.abs(tires.getState(id).lateralForce), 0);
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

// Limited-slip differential must bias torque toward the tire with more usable grip,
 // preserve total axle torque, and cap the bias so a low-grip wheel remains driven.
const equalGripShare=getLimitedSlipLeftShare(1,1);
const leftHighGripShare=getLimitedSlipLeftShare(4,1);
const rightHighGripShare=getLimitedSlipLeftShare(1,4);
assert.equal(equalGripShare,.5,'equal rear tire traction must retain an even torque split');
assert.ok(leftHighGripShare>.5&&leftHighGripShare<=1/1.6,'left wheel must receive more torque when it has more traction, within the 1.6:1 bias limit');
assert.ok(rightHighGripShare<.5&&rightHighGripShare>=1-1/1.6,'right wheel must receive more torque when it has more traction, within the 1.6:1 bias limit');
assert.ok(Math.abs(leftHighGripShare+rightHighGripShare-1)<1e-9,'differential torque shares must conserve total axle torque');
assert.equal(getLimitedSlipLeftShare(0,0),.5,'zero-traction fallback must remain symmetric');

// 1–2: same car, speed, brake command and route distance; only surface grip changes.
const dry = runBraking(1);
const wet = runBraking(0.58);
assert.ok(dry.finalSpeedMps <= 0.15 && wet.finalSpeedMps <= 0.15, 'both braking runs must reach a stop');
assert.ok(dry.distanceM > 0 && Number.isFinite(dry.distanceM), 'dry stopping distance must be finite and positive');
assert.ok(wet.distanceM > dry.distanceM * 1.05, 'wet asphalt must produce a longer stopping distance');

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

console.log(JSON.stringify({
  route: 'TNR repeatable vehicle dynamics route',
  baseline: ROUTE_BASELINE,
  results: { dryBraking: dry, wetBraking: wet, brakingWhileTurning: combinedBrake,
    balancedCorner, understeerCorner, oversteerCorner, driftLaps }
}, null, 2));
