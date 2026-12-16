import assert from 'node:assert/strict';
import { createTireDynamics } from '../src/tire-dynamics.js';

// Ordered road-surface progression. Grip is the sampled surface condition
// supplied to the tire model, not a global weather toggle.
const weatherStages = [
  { name: 'dry baseline', grip: 1.00 },
  { name: 'rain onset', grip: 0.94 },
  { name: 'steady rain', grip: 0.82 },
  { name: 'heavy rain', grip: 0.58 },
  { name: 'rain easing', grip: 0.76 },
  { name: 'light drizzle', grip: 0.91 },
  { name: 'dry recovery', grip: 1.00 }
];

// A locked-wheel limit run isolates the tire/surface friction envelope.
// ABS is validated separately below; disabling it here prevents ABS pressure
// modulation from obscuring the direct grip-to-stopping-distance relationship.
function stoppingRun(surfaceGrip) {
  const solver = createTireDynamics();
  const mass = 1350;
  const radius = 0.448;
  const dt = 1 / 120;
  let velocity = 30;
  let distance = 0;
  let frames = 0;

  while (frames < 2400 && velocity > 0.15) {
    const wheels = [0, 1, 2, 3].map(id => ({
      id,
      longitudinalVelocity: velocity,
      angularVelocity: 0,
      radius,
      normalLoad: 3500,
      surfaceGrip,
      brake: 1,
      brakeTorque: 2600,
      abs: false,
      dt: 0
    }));
    const force = solver.step(wheels).totalLongitudinalForce;
    velocity = Math.max(0, velocity + (force / mass) * dt);
    distance += velocity * dt;
    frames++;
  }

  return { distance, frames, finalVelocity: velocity };
}

const stoppingResults = weatherStages.map(stage => ({
  ...stage,
  stop: stoppingRun(stage.grip)
}));

for (const result of stoppingResults) {
  assert.ok(Number.isFinite(result.stop.distance) && result.stop.distance > 0,
    `${result.name}: stopping distance must be finite and positive`);
  assert.ok(result.stop.finalVelocity <= 0.15,
    `${result.name}: braking run must settle to a stop`);
  assert.ok(result.stop.frames < 2400,
    `${result.name}: braking run must finish within the simulation limit`);
}

for (let i = 1; i < stoppingResults.length; i++) {
  const previous = stoppingResults[i - 1];
  const current = stoppingResults[i];
  if (current.grip < previous.grip) {
    assert.ok(current.stop.distance > previous.stop.distance,
      `${current.name}: lower grip must increase stopping distance`);
  } else if (current.grip > previous.grip) {
    assert.ok(current.stop.distance < previous.stop.distance,
      `${current.name}: recovering grip must shorten stopping distance`);
  }
}

assert.ok(stoppingResults[3].stop.distance > stoppingResults[0].stop.distance * 1.12,
  'heavy rain must produce a meaningful stopping-distance penalty versus dry asphalt');
assert.ok(Math.abs(stoppingResults[6].stop.distance - stoppingResults[0].stop.distance) < 0.05,
  'fully dry recovery should return to the dry-baseline stopping distance');

// Follow one tire through the complete weather curve. dt=0 intentionally
// freezes thermal history so this assertion isolates surface-grip response.
const responseSolver = createTireDynamics();
const response = weatherStages.map(stage => ({
  ...stage,
  frictionCoefficient: responseSolver.solveWheel('weather-response', {
    longitudinalVelocity: 24,
    lateralVelocity: 3,
    angularVelocity: 24 / 0.34,
    radius: 0.34,
    normalLoad: 3500,
    surfaceGrip: stage.grip,
    steerAngle: 0.12,
    dt: 0
  }).frictionCoefficient
}));

for (let i = 1; i < response.length; i++) {
  const previous = response[i - 1];
  const current = response[i];
  if (current.grip < previous.grip) {
    assert.ok(current.frictionCoefficient < previous.frictionCoefficient,
      `${current.name}: tire friction coefficient must fall with surface grip`);
  } else if (current.grip > previous.grip) {
    assert.ok(current.frictionCoefficient > previous.frictionCoefficient,
      `${current.name}: tire friction coefficient must recover with surface grip`);
  }
}

// Exercise the real ABS controller independently at each weather stage.
// Require both ABS engagement and a completed stop; do not assume ABS stopping
// distances are strictly monotonic because its pressure modulation is dynamic.
function absBrakingRun(surfaceGrip) {
  const solver = createTireDynamics();
  const mass = 1350;
  const radius = 0.448;
  const dt = 1 / 120;
  let velocity = 30;
  let frames = 0;
  let peakAbsWheels = 0;
  const wheels = [0, 1, 2, 3].map(id => ({
    id, radius, normalLoad: 3500, surfaceGrip,
    brake: 1, brakeTorque: 2600, abs: true, dt
  }));

  while (frames < 2400 && velocity > 0.15) {
    for (const wheel of wheels) {
      wheel.longitudinalVelocity = velocity;
      wheel.angularVelocity = solver.getState(wheel.id)?.angularVelocity ?? velocity / radius;
    }
    const result = solver.step(wheels);
    peakAbsWheels = Math.max(peakAbsWheels, result.absActiveWheels);
    velocity = Math.max(0, velocity + (result.totalLongitudinalForce / mass) * dt);
    frames++;
  }
  return { frames, finalVelocity: velocity, peakAbsWheels };
}

for (const stage of weatherStages) {
  const result = absBrakingRun(stage.grip);
  assert.ok(result.finalVelocity <= 0.15 && result.frames < 2400,
    `${stage.name}: ABS braking run must complete within the simulation limit`);
  assert.ok(result.peakAbsWheels > 0,
    `${stage.name}: ABS must engage during hard braking`);
}

console.log('Wet-weather progression passed: dry → rain onset → steady rain → heavy rain → drying → dry recovery, including ABS checks.');
