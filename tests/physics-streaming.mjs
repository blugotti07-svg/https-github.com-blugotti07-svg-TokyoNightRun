import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrainCollision } from '../src/terrain-collision.js';
import { sweptCircleIntersectsAabb } from '../src/swept-collision.js';
import { createTireDynamics } from '../src/tire-dynamics.js';
import { createVehiclePhysics } from '../src/vehicle-physics.js';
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
assert.equal(sweptCircleIntersectsAabb(-5, -0.4, 5, -0.4, -1, 0, 1, 2, 0.5), true,
  'a fast sweep parallel to a wall must hit when its circular footprint reaches the edge');
assert.equal(sweptCircleIntersectsAabb(-5, -0.6, 5, -0.6, -1, 0, 1, 2, 0.5), false,
  'a parallel sweep outside the circular edge radius must not collide');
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

// Disposers from replaced IDs must not remove a newer heightfield or mesh.
const oldHeightfieldDispose = terrain.addHeightfield('replace-safe', {
  originX: 0, originZ: 0, spacing: 1, width: 2, height: 2,
  heights: new Float32Array([1,1,1,1])
});
terrain.addHeightfield('replace-safe', {
  originX: 0, originZ: 0, spacing: 1, width: 2, height: 2,
  heights: new Float32Array([3,3,3,3])
});
assert.equal(oldHeightfieldDispose(), false, 'stale heightfield disposer must not delete a replacement');
assert.equal(terrain.sample(.5,.5,{minHeight:2,maxHeight:4}).height,3);
const oldMeshDispose = terrain.addTriangleMesh('replace-mesh', {
  positions: new Float32Array([0,1,0, 2,1,0, 0,1,2]),
  surface: 'old'
});
terrain.addTriangleMesh('replace-mesh', {
  positions: new Float32Array([0,4,0, 2,4,0, 0,4,2]),
  surface: 'new'
});
assert.equal(oldMeshDispose(), false, 'stale triangle-mesh disposer must not delete a replacement');
assert.equal(terrain.sample(.25,.25,{minHeight:3,maxHeight:5}).surface,'new');
terrain.clear();
assert.equal(terrain.diagnostics().heightfieldSamples,0,'clear must reset query counters');
assert.equal(terrain.diagnostics().triangleTests,0,'clear must reset triangle counters');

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

const nullSampleChassis = new THREE.Group();
nullSampleChassis.position.y = 3;
const nullSampleWheels = physicsWheels.map((source, i) => {
  const wheel = new THREE.Group();
  wheel.position.copy(source.position);
  nullSampleChassis.add(wheel);
  return wheel;
});
const nullSamplePhysics = createVehiclePhysics(THREE, {
  chassis: nullSampleChassis, wheels: nullSampleWheels,
  sampleSurface: () => null
});
const nullSampleFrame = nullSamplePhysics.step(1 / 60);
assert.equal(nullSampleFrame.groundedWheels, 0,
  'a terrain sampler returning null must mean no contact, not a fallback ground plane');
const emptyPhysics = createVehiclePhysics(THREE, { chassis: new THREE.Group(), wheels: [] });
const emptyPhysicsFrame = emptyPhysics.step(1 / 60);
assert.equal(emptyPhysicsFrame.wheelCount, 0);
assert.equal(emptyPhysics.diagnostics().allWheelsGrounded, false, 'a zero-wheel setup must never report all wheels grounded');
assert.ok(nullSampleWheels.every(w => w.userData.suspension.normalLoad === 0),
  'null terrain samples must not generate phantom tire load');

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
const malformedTire=createTireDynamics({peakFriction:Infinity,longitudinalStiffness:NaN,corneringStiffness:-5,rollingResistance:Infinity});
const malformedState=malformedTire.solveWheel('malformed',{longitudinalVelocity:12,lateralVelocity:NaN,angularVelocity:Infinity,radius:Infinity,normalLoad:Infinity,surfaceGrip:NaN,steerAngle:Infinity,brake:NaN,driveTorque:Infinity});
assert.ok([malformedState.slipRatio,malformedState.slipAngle,malformedState.frictionCoefficient,malformedState.longitudinalForce,malformedState.lateralForce,malformedState.normalLoad].every(Number.isFinite),
  'malformed tire inputs and configuration must never propagate NaN or Infinity into forces');
assert.equal(malformedTire.diagnostics().saturatedWheels,0);
const nullDefaults=createTireDynamics().solveWheel('null-defaults',{surfaceGrip:null,radius:null,normalLoad:null});
assert.equal(nullDefaults.radius,.34,'null wheel radius must use the default tire radius');
assert.equal(nullDefaults.surfaceGrip,1,'null surface grip must use normal road grip');
assert.equal(nullDefaults.normalLoad,0);

 
// Stress the full tire input envelope: grip must remain positive, forces finite,
// and the combined longitudinal/lateral result must never exceed the friction circle.
let seed = 0x5eed1234;
const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0x100000000; };
const stressTires = createTireDynamics({ peakFriction: 1.8, loadSensitivity: .5 });
for (let i = 0; i < 2500; i++) {
  const load = random() * 9000;
  const state = stressTires.solveWheel('stress-' + (i % 4), {
    longitudinalVelocity: (random() - .5) * 90,
    lateralVelocity: (random() - .5) * 35,
    angularVelocity: (random() - .5) * 260,
    radius: .2 + random() * .35,
    normalLoad: load,
    surfaceGrip: .05 + random() * 1.45,
    steerAngle: (random() - .5) * 1.16,
    brake: random(),
    driveTorque: (random() - .5) * 4200
  });
  assert.ok(Number.isFinite(state.longitudinalForce) && Number.isFinite(state.lateralForce),
    'stress tire forces must remain finite');
  assert.ok(state.frictionCoefficient > 0, 'load-sensitive friction must stay physically positive');
  assert.ok(Math.hypot(state.longitudinalForce, state.lateralForce) <= state.frictionCoefficient * state.normalLoad + 1e-5,
    'stress tire forces must remain within the combined-grip limit');
}
const zeroLoad = stressTires.solveWheel('zero-load', {
  longitudinalVelocity: 20, angularVelocity: 80, normalLoad: 0, driveTorque: 5000, brake: 1
});
assert.ok(Math.abs(zeroLoad.longitudinalForce) < 1e-9, 'an airborne tire must not generate drive or brake force');
assert.ok(Math.abs(zeroLoad.lateralForce) < 1e-9, 'an airborne tire must not generate cornering force');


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

// Streamed assets must inherit their owning chunk transform when the chunk recycles.
const parentScene = new THREE.Scene();
const chunkParent = new THREE.Group();
chunkParent.position.z = -200;
parentScene.add(chunkParent);
const parentStreamer = createDistrictAssetStreamer(THREE, parentScene, {
  loader: mockLoader, maxConcurrent: 1, maxResidentBytes: 1024 * 1024
});
parentStreamer.registerDistrict('rail', { assets: [
  { id: 'station', url: '/districts/rail/station.glb', parent: chunkParent, position: { x: 0, y: 0, z: 0 }, estimatedBytes: 64 * 1024 }
] });
parentStreamer.update({ x: 0, z: -200 }, ['rail']);
await new Promise(resolve => setTimeout(resolve, 10));
const attachedAssetRoot = chunkParent.children.find(child => child.name === 'DistrictAsset:rail:station');
assert.ok(attachedAssetRoot, 'streamed asset root must be attached to its district chunk');
const worldBeforeRecycle = new THREE.Vector3();
attachedAssetRoot.getWorldPosition(worldBeforeRecycle);
assert.equal(worldBeforeRecycle.z, -200);
chunkParent.position.z = -400;
chunkParent.updateMatrixWorld(true);
const worldAfterRecycle = new THREE.Vector3();
attachedAssetRoot.getWorldPosition(worldAfterRecycle);
assert.equal(worldAfterRecycle.z, -400, 'streamed district asset must move with its recycled chunk');
parentStreamer.dispose();
// Explicit loadDistrict must make a preloaded hidden asset visible.
const explicitScene = new THREE.Scene();
const explicitStreamer = createDistrictAssetStreamer(THREE, explicitScene, {
  loader: mockLoader, maxConcurrent: 1, maxResidentBytes: 1024 * 1024
});
explicitStreamer.registerDistrict('yokohama', { assets: [
  { id: 'harbor', url: '/districts/yokohama/harbor.glb', estimatedBytes: 64 * 1024 }
] });
explicitStreamer.update({ x: 0, z: 0 }, [], ['yokohama']);
await new Promise(resolve => setTimeout(resolve, 10));
assert.equal(explicitStreamer.diagnostics().loadedAssets, 1);
const explicitRoot = explicitScene.children.find(child => child.name === 'DistrictAsset:yokohama:harbor');
assert.ok(explicitRoot && !explicitRoot.visible, 'preloaded assets should remain hidden');
explicitStreamer.loadDistrict('yokohama');
assert.equal(explicitRoot.visible, true, 'explicit loadDistrict should reveal a preloaded district');
explicitStreamer.dispose();

// A synchronous loader exception must release its concurrency slot and report failure.
const throwingStreamer = createDistrictAssetStreamer(THREE, new THREE.Scene(), {
  loader: { load() { throw new Error('synchronous loader failure'); } },
  maxConcurrent: 1,
  onError: () => { throw new Error('consumer callback failure'); }
});
throwingStreamer.registerDistrict('failure', { assets: [
  { id: 'broken', url: '/broken.glb', estimatedBytes: 64 * 1024 }
] });
throwingStreamer.update({ x: 0, z: 0 }, ['failure']);
assert.equal(throwingStreamer.diagnostics().activeLoads, 0,
  'synchronous loader failures must not leak an active-load slot');
assert.equal(throwingStreamer.diagnostics().failedCount, 1);
throwingStreamer.dispose();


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
