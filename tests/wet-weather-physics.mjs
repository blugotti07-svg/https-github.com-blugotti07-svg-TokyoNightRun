import assert from 'node:assert/strict';
import { createTireDynamics } from '../src/tire-dynamics.js';

// Deterministic wet-weather progression: grip represents the sampled road
// surface condition delivered to each tire, not a global weather toggle.
const weatherStages = [
  { name: 'dry baseline', grip: 1.00 },
  { name: 'rain onset', grip: 0.94 },
  { name: 'steady rain', grip: 0.82 },
  { name: 'heavy rain', grip: 0.58 },
  { name: 'rain easing', grip: 0.76 },
  { name: 'light drizzle', grip: 0.91 },
  { name: 'dry recovery', grip: 1.00 }
];

function stoppingRun(surfaceGrip) {
  const solver = createTireDynamics();
  const radius = 0.448;
  const mass = 1350;
  const dt = 1 / 120;
  let velocity = 30;
  let distance = 0;
  let frames = 0;
  const wheels = [0, 1, 2, 3].map(id => ({
    id, radius, normalLoad: 3500, surfaceGrip,
    brake: 1, brakeTorque: 2600, abs: true, dt
  }));

  for (; frames < 2400 && velocity > 0.15; frames++) {
    for (const wheel of wheels) {
      wheel.longitudinalVelocity = velocity;
      wheel.angularVelocity = solver.getState(wheel.id)?.angularVelocity ?? velocity / radius;
    }
    const result = solver.step(wheels);
    const deceleration = result.totalLongitudinalForce / mass;
    velocity = Math.max(0, velocity + deceleration * dt);
    distance += velocity * dt;
  }
  return { distance, frames, finalVelocity: velocity };
}

// Verify the entire weather curve in order, including recovery after the rain.
// Separate repeatable stops isolate surface grip from accumulated tire heat.
const results = weatherStages.map(stage => ({
  ...stage,
  stop: stoppingRun(stage.grip)
}));

for (const result of results) {
  assert.ok(Number.isFinite(result.stop.distance) && result.stop.distance > 0,
    `${result.name}: stopping distance must be finite and positive`);
  assert.ok(result.stop.finalVelocity <= 0.15,
    `${result.name}: ABS braking run must settle to a stop`);
  assert.ok(result.stop.frames < 2400,
    `${result.name}: braking run must finish within the simulation limit`);
}

for (let i = 1; i < results.length; i++) {
  const previous = results[i - 1];
  const current = results[i];
  if (current.grip < previous.grip) {
    assert.ok(current.stop.distance > previous.stop.distance,
      `${current.name}: lower grip must increase stopping distance`);
  } else if (current.grip > previous.grip) {
    assert.ok(current.stop.distance < previous.stop.distance,
      `${current.name}: recovering grip must shorten stopping distance`);
  }
}

assert.ok(results[3].stop.distance > results[0].stop.distance * 1.12,
  'heavy rain must produce a meaningful stopping-distance penalty versus dry asphalt');
assert.ok(Math.abs(results[6].stop.distance - results[0].stop.distance) < 0.05,
  'fully dry recovery should return to the dry-baseline stopping distance');

function tireResponse(surfaceGrip) {
  const solver = createTireDynamics();
  return solver.solveWheel('weather-response', {
    longitudinalVelocity: 24,
    lateralVelocity: 3,
    angularVelocity: 24 / 0.34,
    radius: 0.34,
    normalLoad: 3500,
    surfaceGrip,
    steerAngle: 0.12
  });
}

// A single tire follows a changing surface sample without requiring a reset.
// Use a fresh solver for each point so thermal history cannot mask grip response.
const response = weatherStages.map(stage => ({
  ...stage,
  tire: tireResponse(stage.grip)
}));
for (let i = 1; i < response.length; i++) {
  const previous = response[i - 1];
  const current = response[i];
  if (current.grip < previous.grip) {
    assert.ok(current.tire.frictionCoefficient < previous.tire.frictionCoefficient,
      `${current.name}: tire friction coefficient must fall with surface grip`);
  } else if (current.grip > previous.grip) {
    assert.ok(current.tire.frictionCoefficient > previous.tire.frictionCoefficient,
      `${current.name}: tire friction coefficient must recover with surface grip`);
  }
}

console.log('Wet-weather progression passed: dry → rain onset → steady rain → heavy rain → drying → dry recovery.');
