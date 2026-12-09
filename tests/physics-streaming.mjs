import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrainCollision } from '../src/terrain-collision.js';
import { sweptCircleIntersectsAabb } from '../src/swept-collision.js';
import { createTireDynamics } from '../src/tire-dynamics.js';
import { createVehiclePhysics } from '../src/vehicle-physics.js';
import { createAirSuspension } from '../src/air-suspension.js';
import { createDistrictAssetStreamer } from '../src/district-asset-streamer.js';

// Continuous collision coverage: fast sweeps cannot tunnel through walls,
// while the rounded corner avoids the false-positive square expansion.
assert.equal(sweptCircleIntersectsAabb(-10, 0, 10, 0, -1, -2, 1, 2, 0.5), true,
  'fast vehicle sweep should hit a thin wall');
assert.equal(sweptCircleIntersectsAabb(-3, -3, -2, -2, 0, 0, 1, 1, 1), false,
  'nearby diagonal corner should not behave like an expanded square');
assert.equal(sweptCircleIntersectsAabb(-3, -3, -2, -2, 0, 0, 1, 1, 3), true,
  'larger swept footprint should contact the rounded corner');
assert.equal(sweptCircleIntersectsAabb(0.5, 0.5, 0.5, 0.5, 0, 0, 1, 1, 0), true,
  'stationary overlap should remain a collision');
assert.equal(sweptCircleIntersectsAabb(NaN, 0, 1, 1, 0, 0, 2, 2, 1), false,
  'invalid coordinates should fail closed');

const terrain = createTerrainCollision({ cellSize: 4 });
terrain.addHeightfield('slope', {
  originX: 0, originZ: 0, spacing: 1, width: 3, height: 3,
  heights: new Float32Array([0, 0, 0, 0, 1, 2, 0, 2, 4]),
  surface: 'heightfield-asphalt'
});
const heightHit = terrain.sample(.5, .5);
assert.ok(heightHit && Number.isFinite(heightHit.height), 'heightfield should return an interpolated contact');
assert.ok(heightHit.normal.y > .5, 'heightfield should return a normalized upward normal');
assert.equal(heightHit.source, 'heightfield');

terrain.addTriangleMesh('ramp', {
  positions: new Float32Array([0,0,0, 10,10,0, 0,0,10]),
  indices: new Uint16Array([0,1,2]),
  surface: 'mesh-ramp', grip: .84
});
const meshHit = terrain.sample(2, 2, { minHeight: 1, maxHeight: 3 });
assert.ok(meshHit && Math.abs(meshHit.height - 2) < 1e-5, 'triangle mesh should return barycentric surface height');
assert.equal(meshHit.source, 'triangle-mesh');
assert.equal(meshHit.surface, 'mesh-ramp');
assert.ok(terrain.diagnostics().triangleTests > 0);
assert.ok(terrain.diagnostics().indexedWorldCells > 0, 'triangle meshes should share a world-space cell index');
terrain.addTriangleMesh('ramp', {
  positions: new Float32Array([20,5,0, 30,15,0, 20,5,10]),
  indices: new Uint16Array([0,1,2]),
  surface: 'replacement-ramp', grip: .9
});
const replacementHit = terrain.sample(22, 2, { minHeight: 4, maxHeight: 9 });
assert.ok(replacementHit && Math.abs(replacementHit.height - 7) < 1e-5, 'replacing a mesh id should rebuild its world-cell references');
assert.equal(replacementHit.surface, 'replacement-ramp');
assert.equal(terrain.removeTriangleMesh('ramp'), true);
assert.equal(terrain.sample(22, 2, { minHeight: 4, maxHeight: 9 }), null, 'removing a mesh should remove its shared-index references');

// Missing terrain contacts must not be treated as invisible ground.
const physicsChassis = new THREE.Group();
physicsChassis.position.y = 3;
const physicsWheels = [];
for (let i = 0; i < 4; i++) {
  const wheel = new THREE.Group();
  wheel.position.set(i % 2 ? 1 : -1, 0.5, i < 2 ? -1.2 : 1.2);
  physicsChassis.add(wheel);
  physicsWheels.push(wheel);
}
const unsupportedPhysics = createVehiclePhysics(THREE, {
  chassis: physicsChassis, wheels: physicsWheels,
  sampleSurface: () => ({ height: 0, normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'void', contact: false })
});
const wheelStart = physicsWheels.map(w => w.position.clone());
const unsupportedFrame = unsupportedPhysics.step(1 / 60);
assert.equal(unsupportedFrame.groundedWheels, 0, 'non-contact samples must not count as grounded wheels');
assert.ok(physicsWheels.every(w => w.userData.suspension.normalLoad === 0),
  'unsupported wheels must not generate phantom tire load');
assert.ok(physicsChassis.position.y >= 3 && physicsChassis.position.y < 3.01, 'unsupported samples must not pull the chassis down to a phantom floor');
assert.ok(physicsWheels.every((w, i) => w.position.distanceTo(wheelStart[i]) < 1e-8),
  'wheels without contact must keep their last valid positions');

// Acceleration and cornering must transfer normal load to the physically correct wheels.
const transferChassis = new THREE.Group();
const transferWheels = [];
for (const z of [-1.35, 1.35]) {
  for (const x of [-1.04, 1.04]) {
    const wheel = new THREE.Group();
    wheel.position.set(x, .45, z);
    wheel.userData.suspension = { front: z < 0, side: Math.sign(x) };
    transferChassis.add(wheel);
    transferWheels.push(wheel);
  }
}
const transferPhysics = createVehiclePhysics(THREE, {
  chassis: transferChassis, wheels: transferWheels,
  sampleSurface: () => ({ height: 0, normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'dry-asphalt', contact: true })
});
transferPhysics.step(1 / 60, { longitudinalAcceleration: 4, lateralAcceleration: 3 });
const transferLoads = transferWheels.map(wheel => ({
  front: wheel.userData.suspension.front,
  side: wheel.userData.suspension.side,
  load: wheel.userData.suspension.normalLoad
}));
const frontAverageLoad = transferLoads.filter(w => w.front).reduce((sum, w) => sum + w.load, 0) / 2;
const rearAverageLoad = transferLoads.filter(w => !w.front).reduce((sum, w) => sum + w.load, 0) / 2;
const leftAverageLoad = transferLoads.filter(w => w.side < 0).reduce((sum, w) => sum + w.load, 0) / 2;
const rightAverageLoad = transferLoads.filter(w => w.side > 0).reduce((sum, w) => sum + w.load, 0) / 2;
assert.ok(frontAverageLoad < rearAverageLoad,
  'positive acceleration must transfer load rearward');
assert.ok(rightAverageLoad > leftAverageLoad,
  'positive lateral acceleration must transfer load to the positive-side wheels');
assert.ok(Math.abs(transferLoads.reduce((sum, w) => sum + w.load, 0) - 4) < 1e-6,
  'longitudinal and lateral load transfer must conserve total normalized wheel load');

// Suspension hot-path records, normals and step summary are stable across frames.
const suspensionSummaryRef = unsupportedFrame;
const suspensionNormalRef = physicsWheels[0].userData.suspension.surfaceNormal;
const suspensionStateRef = physicsWheels[0].userData.suspension;
const secondSuspensionFrame = unsupportedPhysics.step(1 / 60);
assert.equal(secondSuspensionFrame, suspensionSummaryRef,
  'suspension step summary should be reused rather than allocated each frame');
assert.equal(physicsWheels[0].userData.suspension, suspensionStateRef,
  'suspension wheel state should remain stable');
assert.equal(physicsWheels[0].userData.suspension.surfaceNormal, suspensionNormalRef,
  'surface normal record should be mutated in place rather than reallocated');
assert.equal(secondSuspensionFrame.groundedWheels, 0);


const tires = createTireDynamics();
const tire = tires.solveWheel('front-left', {
  longitudinalVelocity: 18, lateralVelocity: 4, angularVelocity: 70,
  radius: .34, normalLoad: 3500, surfaceGrip: .72, steerAngle: .18, brake: .25
});
assert.ok(Number.isFinite(tire.slipRatio) && Number.isFinite(tire.slipAngle));
assert.ok(Math.hypot(tire.longitudinalForce, tire.lateralForce) <= tire.frictionCoefficient * tire.normalLoad + 1e-4,
  'combined tire force must remain inside the friction circle');

// Tire solver hot-path state is reused rather than allocating a new record per wheel per frame.
const stableTireState=tires.solveWheel('reuse-check',{longitudinalVelocity:12,lateralVelocity:1,angularVelocity:28,radius:.34,normalLoad:3200,surfaceGrip:.9});
const reusedTireState=tires.solveWheel('reuse-check',{longitudinalVelocity:13,lateralVelocity:1.2,angularVelocity:30,radius:.34,normalLoad:3200,surfaceGrip:.9});
assert.equal(stableTireState,reusedTireState,'tire state record should be reused for each wheel ID');
const firstTireSummary=tires.step([{id:'reuse-check',longitudinalVelocity:12,angularVelocity:28,normalLoad:3200}]);
const secondTireSummary=tires.step([{id:'reuse-check',longitudinalVelocity:13,angularVelocity:30,normalLoad:3200}]);
assert.equal(firstTireSummary,secondTireSummary,'tire step summary should be reused rather than reallocated');
assert.equal(secondTireSummary.wheels,1);

// Wheel rotational inertia must respond to engine torque and service brakes,
// rather than deriving wheel animation directly from chassis speed.
const rotationalTires=createTireDynamics({wheelInertia:1.35});
const poweredWheel=rotationalTires.solveWheel('rear-drive',{
  longitudinalVelocity:0,angularVelocity:0,radius:.448,normalLoad:3500,
  surfaceGrip:1,driveTorque:1450,dt:1/60
});
assert.ok(poweredWheel.angularVelocity>0,'engine torque should accelerate the driven wheel');
const omegaBeforeBrake=poweredWheel.angularVelocity;
const spinningBeforeBrake=rotationalTires.solveWheel('rear-drive',{
  longitudinalVelocity:8,angularVelocity:poweredWheel.angularVelocity,radius:.448,
  normalLoad:3500,surfaceGrip:1,brakeTorque:2600,brake:1,dt:1/60
});
assert.ok(spinningBeforeBrake.angularVelocity<omegaBeforeBrake,
  'service brake torque should slow the wheel rotational speed');
const lockedWheel=rotationalTires.solveWheel('rear-drive',{
  longitudinalVelocity:8,angularVelocity:spinningBeforeBrake.angularVelocity,radius:.448,
  normalLoad:3500,surfaceGrip:1,brakeTorque:2600,brake:1,dt:1/60
});
assert.ok(lockedWheel.angularVelocity>=0,
  'braking must not spin a forward-moving wheel backwards through zero');
const lowSpeedBrake = rotationalTires.solveWheel('low-speed-stop',{
  longitudinalVelocity:1.2,angularVelocity:0,radius:.448,normalLoad:3500,
  surfaceGrip:1,brakeTorque:2600,brake:1,abs:true,dt:1/60
});
assert.equal(lowSpeedBrake.absActive,false,
  'ABS modulation should disengage below the low-speed cutoff so the car can settle to a complete stop');


// Repeatable straight-line stopping runs: lower surface grip must increase
// stopping distance, while both cases must settle to a stop without reversing.
function stoppingRun(surfaceGrip) {
  const solver = createTireDynamics();
  const wheelRadius = .448, mass = 1350, dt = 1 / 120;
  let velocity = 30, distance = 0, frames = 0;
  const wheelInputs = [0, 1, 2, 3].map(id => ({
    id, radius: wheelRadius, normalLoad: 3500, surfaceGrip,
    brake: 1, brakeTorque: 2600, abs: true, dt
  }));
  for (; frames < 2400 && velocity > .15; frames++) {
    for (const input of wheelInputs) {
      input.longitudinalVelocity = velocity;
      input.angularVelocity = solver.getState(input.id)?.angularVelocity ?? velocity / wheelRadius;
    }
    const frame = solver.step(wheelInputs);
    const acceleration = frame.totalLongitudinalForce / mass;
    velocity = Math.max(0, velocity + acceleration * dt);
    distance += velocity * dt;
  }
  return { distance, frames, finalVelocity: velocity };
}
const dryStop = stoppingRun(1);
const wetStop = stoppingRun(.58);
assert.ok(dryStop.finalVelocity <= .15 && wetStop.finalVelocity <= .15,
  'ABS-equipped vehicle should complete both dry and wet braking runs');
assert.ok(wetStop.distance > dryStop.distance * 1.12,
  'reduced wet-road grip should measurably increase stopping distance');
assert.ok(dryStop.distance > 0 && dryStop.distance < 300,
  'dry stopping distance should remain finite and within the test track');

const scene = new THREE.Scene();
const mockLoader = {
  load(url, onLoad) {
    setTimeout(() => {
      const root = new THREE.Group();
      root.name = url;
      onLoad({ scene: root });
    }, 0);
  }
};
const streamer = createDistrictAssetStreamer(THREE, scene, {
  loader: mockLoader, maxConcurrent: 1, maxResidentBytes: 1024 * 1024
});
streamer.registerDistrict('shinjuku', { assets: [
  { id: 'block-a', url: '/districts/shinjuku/block-a.glb', estimatedBytes: 64 * 1024, position: { x: 0, z: 0 } }
] });
streamer.update({ x: 0, z: 0 }, ['shinjuku']);
await new Promise(resolve => setTimeout(resolve, 10));
assert.equal(streamer.diagnostics().loadedAssets, 1, 'visible district asset should load');
assert.ok(streamer.diagnostics().boundedMemory && streamer.diagnostics().boundedConcurrency);
streamer.unloadDistrict('shinjuku');
assert.equal(streamer.diagnostics().loadedAssets, 0, 'district unload should detach loaded asset');
streamer.update({ x: 0, z: 0 }, ['shinjuku']);
await new Promise(resolve => setTimeout(resolve, 10));
assert.equal(streamer.diagnostics().loadedAssets, 1, 'district should be able to stream back in after unloading');
streamer.dispose();


const pendingLoads = [];
const delayedLoader = { load(url, onLoad) { pendingLoads.push({ url, onLoad }); } };
const staleScene = new THREE.Scene();
const staleStreamer = createDistrictAssetStreamer(THREE, staleScene, {
  loader: delayedLoader, maxConcurrent: 2, maxResidentBytes: 1024 * 1024
});
staleStreamer.registerDistrict('shibuya', { assets: [
  { id: 'tower', url: '/districts/shibuya/tower.glb', estimatedBytes: 64 * 1024 }
] });
staleStreamer.update({ x: 0, z: 0 }, ['shibuya']);
assert.equal(pendingLoads.length, 1, 'first district request should start');
staleStreamer.update({ x: 0, z: 0 }, []);
staleStreamer.update({ x: 0, z: 0 }, ['shibuya']);
assert.equal(pendingLoads.length, 2, 're-entering district should start a new generation');
const staleRoot = new THREE.Group();
pendingLoads[0].onLoad({ scene: staleRoot });
assert.equal(staleStreamer.diagnostics().residentBytes, 0, 'stale completion must not enter the resident cache');
assert.equal(staleRoot.children.length, 0);
const freshRoot = new THREE.Group();
pendingLoads[1].onLoad({ scene: freshRoot });
assert.equal(staleStreamer.diagnostics().loadedAssets, 1, 'current generation should attach normally');
staleStreamer.dispose();

const disposeLoads = [];
const disposeLoader = { load(url, onLoad) { disposeLoads.push(onLoad); } };
const disposeStreamer = createDistrictAssetStreamer(THREE, new THREE.Scene(), {
  loader: disposeLoader, maxConcurrent: 1, maxResidentBytes: 1024 * 1024
});
disposeStreamer.registerDistrict('asakusa', { assets: [
  { id: 'gate', url: '/districts/asakusa/gate.glb', estimatedBytes: 64 * 1024 }
] });
disposeStreamer.update({ x: 0, z: 0 }, ['asakusa']);
disposeStreamer.dispose();
const disposedRoot = new THREE.Group();
disposeLoads[0]({ scene: disposedRoot });
assert.equal(disposeStreamer.diagnostics().residentBytes, 0, 'completion after dispose must not repopulate cache');

console.log('Terrain heightfield/mesh, tire friction-circle and bounded district-streaming tests passed.');


// Load transfer should move normal load to the outside/front tires while
// conserving the four-corner normalized load on a flat, fully grounded car.
const loadChassis = new THREE.Group();
const loadWheels = [];
for (let i = 0; i < 4; i++) {
  const wheel = new THREE.Group();
  wheel.position.set(i % 2 ? 1.04 : -1.04, .45, i < 2 ? -1.35 : 1.35);
  wheel.userData.suspension = { front: i < 2, side: i % 2 ? 1 : -1 };
  loadChassis.add(wheel); loadWheels.push(wheel);
}
const loadPhysics = createVehiclePhysics(THREE, {
  chassis: loadChassis, wheels: loadWheels,
  sampleSurface: () => ({ height: 0, normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'dry', contact: true })
});
loadPhysics.step(1 / 60, { longitudinalAcceleration: -8, lateralAcceleration: 7 });
const transferredLoads = loadWheels.map(w => w.userData.suspension.normalLoad);
assert.ok(transferredLoads[0] > transferredLoads[2], 'braking should transfer load to the front axle');
assert.ok(transferredLoads[1] > transferredLoads[0], 'cornering should load the outside wheels');
assert.ok(Math.abs(transferredLoads.reduce((a, b) => a + b, 0) - 4) < .03,
  'longitudinal and lateral transfer should conserve total normalized tire load');

// Build a steady cornering load before testing the opposite-direction transient.
for (let frame = 0; frame < 120; frame++) loadPhysics.step(1 / 60, { lateralAcceleration: 7 });
// Direction reversals should not teleport tire load across the chassis. The
// outside load first decays, then transfers to the opposite side over the
// configured roll-response time constant.
const initialRightLoad = loadWheels[1].userData.suspension.normalLoad;
const initialLeftLoad = loadWheels[0].userData.suspension.normalLoad;
assert.ok(initialRightLoad > initialLeftLoad, 'positive lateral acceleration should load the right-side tires');
loadPhysics.step(1 / 60, { lateralAcceleration: -7 });
const reversalRightLoad = loadWheels[1].userData.suspension.normalLoad;
const reversalLeftLoad = loadWheels[0].userData.suspension.normalLoad;
assert.ok(reversalRightLoad > reversalLeftLoad,
  'first frame of a direction reversal should retain the previous roll load before transferring');
for (let frame = 0; frame < 120; frame++) loadPhysics.step(1 / 60, { lateralAcceleration: -7 });
assert.ok(loadWheels[0].userData.suspension.normalLoad > loadWheels[1].userData.suspension.normalLoad,
  'sustained opposite cornering should transfer load to the new outside tires');
assert.ok(loadPhysics.diagnostics().filteredLateralAcceleration < -6,
  'load-transfer telemetry should follow the reversed lateral acceleration');


// Uneven terrain must move each corner independently and engage progressive bump stops.
const bumpChassis = new THREE.Group();
const bumpWheels = [];
for (const x of [-1.04, 1.04]) {
  for (const z of [-1.35, 1.35]) {
    const wheel = new THREE.Group();
    wheel.position.set(x, .45, z);
    wheel.userData.suspension = { front: z < 0, side: Math.sign(x) };
    bumpChassis.add(wheel);
    bumpWheels.push(wheel);
  }
}
const bumpPhysics = createVehiclePhysics(THREE, {
  chassis: bumpChassis, wheels: bumpWheels,
  sampleSurface: x => ({ height: x > 0 ? .19 : -.15,
    normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'split-height-bump', contact: true })
});
for (let frame = 0; frame < 180; frame++) bumpPhysics.step(1 / 60);
const bumpStates = bumpWheels.map(w => w.userData.suspension);
assert.ok(Math.abs(bumpStates[0].offset - bumpStates[2].offset) > .025,
  'left and right wheels must respond independently to different terrain heights');
const bumpDiagnostics = bumpPhysics.diagnostics();
assert.ok(bumpDiagnostics.bumpStopWheels > 0 && bumpDiagnostics.peakBumpStopEngagement > .05,
  'large terrain compression must engage the progressive jounce stop');
assert.ok(bumpStates.every(state => Number.isFinite(state.velocity) && Number.isFinite(state.offset)),
  'uneven-terrain suspension state must remain finite');

// Anti-roll coupling should resist body roll while retaining independent wheel travel.
function measureAxleRoll(antiRollRate) {
  const chassis = new THREE.Group();
  const wheels = [];
  for (const x of [-1.04, 1.04]) for (const z of [-1.35, 1.35]) {
    const wheel = new THREE.Group();
    wheel.position.set(x, .45, z);
    wheel.userData.suspension = { front: z < 0, side: Math.sign(x) };
    chassis.add(wheel); wheels.push(wheel);
  }
  const physics = createVehiclePhysics(THREE, {
    chassis, wheels, antiRollRate,
    sampleSurface: x => ({ height: x > 0 ? .12 : -.12,
      normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'roll-test', contact: true })
  });
  for (let frame = 0; frame < 180; frame++) physics.step(1 / 60);
  const left = wheels.filter(w => w.userData.suspension.side < 0);
  const right = wheels.filter(w => w.userData.suspension.side > 0);
  const leftMean = left.reduce((sum,w) => sum+w.userData.suspension.offset,0)/left.length;
  const rightMean = right.reduce((sum,w) => sum+w.userData.suspension.offset,0)/right.length;
  return { roll: Math.abs(leftMean-rightMean), diagnostics: physics.diagnostics() };
}
const freeRoll = measureAxleRoll(0);
const controlledRoll = measureAxleRoll(112 * .28);
assert.ok(controlledRoll.roll < freeRoll.roll,
  'anti-roll coupling must reduce left/right suspension displacement under split-height loading');
assert.ok(controlledRoll.diagnostics.antiRollActiveWheels > 0,
  'suspension diagnostics must confirm the anti-roll bar is contributing force');

// ABS must pulse/reduce brake torque before a wheel remains deeply locked;
// disabling ABS retains full requested brake torque for comparison.
const absTires = createTireDynamics();
const absWheel = absTires.solveWheel('abs-wheel', {
  longitudinalVelocity: 20, angularVelocity: 10, radius: .34, normalLoad: 3500,
  surfaceGrip: 1, brake: 1, brakeTorque: 2600, abs: true, dt: 1 / 60
});
const lockedReference = createTiresForAbsReference();
function createTiresForAbsReference() {
  return createTireDynamics().solveWheel('locked', {
    longitudinalVelocity: 20, angularVelocity: 10, radius: .34, normalLoad: 3500,
    surfaceGrip: 1, brake: 1, brakeTorque: 2600, abs: false, dt: 1 / 60
  });
}
assert.ok(absWheel.absFactor < 1, 'ABS should reduce brake pressure when wheel slip indicates lock');
assert.ok(lockedReference.brakeTorque >= absWheel.brakeTorque,
  'ABS pressure modulation must not exceed the non-ABS brake request');
assert.ok(Number.isFinite(absWheel.temperature) && absWheel.temperature >= 22,
  'tire temperature should integrate slip energy and cooling');
const hotTire = absTires.solveWheel('abs-wheel', {
  longitudinalVelocity: 22, lateralVelocity: 5, angularVelocity: 20, radius: .34,
  normalLoad: 3500, surfaceGrip: 1, brake: 0, dt: .033, ambientTemperature: 22
});
assert.ok(hotTire.temperature >= absWheel.temperature, 'sustained slip should heat the tire');

// Air suspension stance, scrape threshold and progressive paint abrasion.
const air=createAirSuspension({maxHeight:.22,initialHeight:0,step:.01});
assert.equal(air.height,0);
assert.equal(air.raise(),0,'suspension cannot raise beyond factory height');
assert.equal(air.lower(),.01);
assert.equal(air.setHeight(.5),.22,'stance height is safely clamped');
assert.equal(air.getScrapeIntensity(.2,40),0,'normal ride height should not scrape');
assert.ok(air.getScrapeIntensity(.04,20)>0,'low chassis at speed should scrape');
assert.equal(air.getScrapeIntensity(.04,0),0,'stationary chassis should not paint a road streak');
const abrasionVehicle=new THREE.Group();
const paintedPanel=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshPhysicalMaterial({color:0xb80e37,roughness:.19,clearcoat:1}));
paintedPanel.userData.paintSurface=true;abrasionVehicle.add(paintedPanel);
const unpaintedPanel=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x222222,roughness:.4}));
abrasionVehicle.add(unpaintedPanel);
const originalRoughness=paintedPanel.material.roughness;
assert.ok(air.applyPaintAbrasion(abrasionVehicle,.25)>.2,'scraping should accumulate paint abrasion');
assert.ok(paintedPanel.material.roughness>originalRoughness,'abraded paint should become rougher');
assert.equal(unpaintedPanel.material.roughness,.4,'abrasion must not alter unpainted trim');
assert.equal(air.applyPaintAbrasion(abrasionVehicle,0),abrasionVehicle.userData.paintAbrasion,'zero abrasion should not add damage');



// Vehicle side-rub damage is time-based: sparks begin immediately, vinyl burns
// after sustained friction, glass progressively cracks, then shatters.
const { createVehicleRubDamage } = await import('../src/vehicle-rub-damage.js');
const rubDamage = createVehicleRubDamage({ glassDelay: 1, shatterDelay: 3, vinylBurnDelay: .5 });
let rubFrame;
for (let i = 0; i < 12; i++) rubFrame = rubDamage.step('player:traffic-a', { touching: true, dt: .1, relativeSpeed: 12, pressure: 1.2 });
assert.ok(rubFrame.sparks > 0, 'continuous metal contact should emit sparks');
assert.ok(rubFrame.paintTransfer > 0, 'friction should accumulate a measurable opposing-paint transfer amount');
assert.ok(rubFrame.vinylBurn > 0, 'sustained sparks should progressively burn nearby vinyl');
assert.ok(rubFrame.glassDamage > 0 && rubFrame.glassDamage < 1, 'window damage should progress through a crack stage');
let shatterTriggered = rubFrame.shouldShatter;
for (let i = 0; i < 20; i++) {
  rubFrame = rubDamage.step('player:traffic-a', { touching: true, dt: .1, relativeSpeed: 12, pressure: 1.2 });
  shatterTriggered ||= rubFrame.shouldShatter;
}
assert.equal(shatterTriggered, true, 'prolonged rubbing should emit a one-time glass-shatter event');
assert.equal(rubFrame.shattered, true, 'shattered state should persist while contact continues');
assert.equal(rubFrame.shouldShatter, false, 'shatter event should not retrigger on every frame');
const separated = rubDamage.step('player:traffic-a', { touching: false, dt: .1 });
assert.ok(separated.contactSeconds < rubFrame.contactSeconds, 'separating vehicles should cool the contact timer');
assert.equal(separated.shattered, true, 'glass must remain broken after the cars separate');
const resumed = rubDamage.step('player:traffic-a', { touching: true, dt: .1, relativeSpeed: 8, pressure: .8 });
assert.equal(resumed.shattered, true, 'recontact must not repair previously shattered glass');
rubDamage.end('player:traffic-a');
assert.equal(rubDamage.diagnostics().trackedPairs, 0, 'ended contacts should release pair state');


// Oriented vehicle side-contact checks cover drift angles and reject nose-to-tail overlap.
const { getOrientedSideRubContact } = await import('../src/vehicle-contact.js');
const contactPlayer = new THREE.Group();
const contactTraffic = new THREE.Group();
contactPlayer.position.set(0,0,0); contactTraffic.position.set(2.05,0,0);
const straightSideContact = getOrientedSideRubContact(THREE,contactPlayer,contactTraffic);
assert.ok(straightSideContact, 'parallel side-by-side vehicles should register side contact');
assert.ok(Math.abs(contactPlayer.worldToLocal(straightSideContact.playerPoint.clone()).x) > .9,
  'player contact point should lie on its actual side panel');
assert.ok(Math.abs(contactTraffic.worldToLocal(straightSideContact.otherPoint.clone()).x) > .9,
  'traffic contact point should lie on its actual side panel');
contactTraffic.position.set(0,0,-4.05);
assert.equal(getOrientedSideRubContact(THREE,contactPlayer,contactTraffic),null,
  'front-to-rear overlap must not be classified as side rubbing');
contactTraffic.position.set(2.65,0,0); contactTraffic.rotation.y=.38;
assert.ok(getOrientedSideRubContact(THREE,contactPlayer,contactTraffic),
  'angled drifting vehicles should retain side contact detection');
for (const angle of [-.38, .2, -.2]) {
  contactTraffic.rotation.y=angle;
  // Find a physically overlapping lateral offset for each yaw. A fixed center
  // offset changes the SAT overlap as the car rotates and can test separation
  // rather than drift-angle support.
  let angledContact=null;
  for (let x=1.8; x<=2.9 && !angledContact; x+=.025) {
    contactTraffic.position.set(x,0,0);
    angledContact=getOrientedSideRubContact(THREE,contactPlayer,contactTraffic);
  }
  assert.ok(angledContact,
    `side contact should remain detectable at drift angle ${angle}`);
}
contactTraffic.position.set(-2.05,0,0); contactTraffic.rotation.y=0;
assert.ok(getOrientedSideRubContact(THREE,contactPlayer,contactTraffic),
  'opposite-side contact must also register on the left side');
contactTraffic.position.set(3.5,0,0); contactTraffic.rotation.y=0;
assert.equal(getOrientedSideRubContact(THREE,contactPlayer,contactTraffic),null,
  'separated vehicles must not emit rubbing effects');
// Contact side is determined independently in each vehicle's local frame.
contactTraffic.position.set(2.05,0,0); contactTraffic.rotation.y=0; contactPlayer.rotation.y=0;
let sideResult=getOrientedSideRubContact(THREE,contactPlayer,contactTraffic);
assert.equal(sideResult.playerSide,1,'traffic on the player right should damage the player right side');
assert.equal(sideResult.otherSide,-1,'player should contact the traffic vehicle left side');
contactTraffic.position.set(-2.05,0,0);
sideResult=getOrientedSideRubContact(THREE,contactPlayer,contactTraffic);
assert.equal(sideResult.playerSide,-1,'traffic on the player left should damage the player left side');
assert.equal(sideResult.otherSide,1,'player should contact the traffic vehicle right side');
contactTraffic.rotation.y=.62;
sideResult=null;
for (let x=1.8; x<=2.9 && !sideResult; x+=.025) {
  contactTraffic.position.set(x,0,0);
  sideResult=getOrientedSideRubContact(THREE,contactPlayer,contactTraffic);
}
assert.ok(sideResult && Math.abs(sideResult.playerSide)===1 && Math.abs(sideResult.otherSide)===1,
  'both contact sides should remain resolved during a larger drift angle');

