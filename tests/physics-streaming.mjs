import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrainCollision } from '../src/terrain-collision.js';
import { sweptCircleIntersectsAabb } from '../src/swept-collision.js';
import { createTireDynamics } from '../src/tire-dynamics.js';
import { createVehiclePhysics } from '../src/vehicle-physics.js';
import { createAirSuspension } from '../src/air-suspension.js';
import { createDistrictAssetStreamer } from '../src/district-asset-streamer.js';
import { segmentRibbonIntervals } from '../src/ribbon-segmentation.js';


// Junction ribbon regression: perpendicular sidewalk/curb runs must meet at
// their edges without overlapping coplanar depth-buffer footprints.
const streetAxes=Array.from({length:21},(_,i)=>-700+i*70);
const sidewalkCrossings=streetAxes.flatMap(x=>[-1,1].map(side=>x+side*14.5));
const sidewalkSegments=segmentRibbonIntervals(-750,750,sidewalkCrossings,1.9);
assert.ok(sidewalkSegments.length>streetAxes.length*2,'sidewalk crossing cuts should split the long east-west ribbons');
for(let i=0;i<sidewalkSegments.length;i++){
  const [start,end]=sidewalkSegments[i];
  assert.ok(end>start,'ribbon segments must have positive length');
  if(i)assert.ok(start>=sidewalkSegments[i-1][1],'ribbon segments must be ordered and non-overlapping');
  for(const center of sidewalkCrossings){
    assert.ok(end<=center-1.9+1e-9||start>=center+1.9-1e-9,
      'an east-west sidewalk segment must not intrude into a north-south sidewalk footprint');
  }
}
const sidewalkRemoved=sidewalkCrossings.length*3.8;
assert.ok(Math.abs(sidewalkSegments.reduce((sum,[a,b])=>sum+b-a,0)-(1500-sidewalkRemoved))<1e-7,
  'sidewalk segmentation must preserve all uncovered walkway area');
const curbCrossings=streetAxes.flatMap(x=>[-1,1].map(side=>x+side*12.9));
const curbSegments=segmentRibbonIntervals(-750,750,curbCrossings,.14);
for(const [start,end] of curbSegments)for(const center of curbCrossings){
  assert.ok(end<=center-.14+1e-9||start>=center+.14-1e-9,
    'curb segments must not overlap perpendicular curb footprints');
}
assert.deepEqual(segmentRibbonIntervals(-10,10,[0,3],2),[[-10,-2],[5,10]],
  'overlapping crossing cutouts must merge without creating inverted segments');
assert.deepEqual(segmentRibbonIntervals(-10,10,[],2),[[-10,10]],
  'a ribbon without crossings must remain continuous');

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

// A stale heightfield disposer must not delete a newer registration with the same ID.
const staleHeightfieldDisposer = terrain.addHeightfield('replaceable-field', {
  width: 2, height: 2, heights: new Float32Array([1, 1, 1, 1]), surface: 'old-field'
});
const currentHeightfieldDisposer = terrain.addHeightfield('replaceable-field', {
  width: 2, height: 2, heights: new Float32Array([5, 5, 5, 5]), surface: 'current-field'
});
assert.equal(staleHeightfieldDisposer(), false, 'stale heightfield disposer must not remove a replacement');
assert.equal(terrain.sample(.5, .5).surface, 'current-field', 'replacement heightfield must remain registered');
assert.equal(currentHeightfieldDisposer(), true, 'current heightfield disposer should remove its own registration');

const staleRampDisposer = terrain.addTriangleMesh('ramp', {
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
const currentRampDisposer = terrain.addTriangleMesh('ramp', {
  positions: new Float32Array([20,5,0, 30,15,0, 20,5,10]),
  indices: new Uint16Array([0,1,2]),
  surface: 'replacement-ramp', grip: .9
});
assert.equal(staleRampDisposer(), false, 'stale mesh disposer must not remove a replacement');
const replacementHit = terrain.sample(22, 2, { minHeight: 4, maxHeight: 9 });
assert.ok(replacementHit && Math.abs(replacementHit.height - 7) < 1e-5, 'replacing a mesh id should rebuild its world-cell references');
assert.equal(replacementHit.surface, 'replacement-ramp');
assert.equal(currentRampDisposer(), true, 'current mesh disposer should remove its own registration');
assert.equal(terrain.removeTriangleMesh('ramp'), false);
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


// Longitudinal and lateral load transfer must move load to the physically correct axle/side
// while conserving the normalized four-wheel static load and avoiding negative tire loads.
function makeLoadTransferRig() {
  const chassis = new THREE.Group();
  chassis.position.y = 1;
  const wheels = [];
  for (const front of [true, false]) for (const side of [-1, 1]) {
    const wheel = new THREE.Group();
    wheel.position.set(side, .5, front ? -1.2 : 1.2);
    wheel.userData.suspension = { front, side };
    chassis.add(wheel);
    wheels.push(wheel);
  }
  const solver = createVehiclePhysics(THREE, {
    chassis, wheels,
    sampleSurface: () => ({ height: 0, normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'load-test', contact: true })
  });
  return { wheels, solver };
}
function axleLoads(acceleration) {
  const rig = makeLoadTransferRig();
  rig.solver.step(1 / 60, { longitudinalAcceleration: acceleration });
  const front = rig.wheels.filter(w => w.userData.suspension.front).reduce((sum, w) => sum + w.userData.suspension.normalLoad, 0);
  const rear = rig.wheels.filter(w => !w.userData.suspension.front).reduce((sum, w) => sum + w.userData.suspension.normalLoad, 0);
  assert.ok(rig.wheels.every(w => w.userData.suspension.normalLoad >= .08), 'every contacting tire must retain a non-negative supported load');
  assert.ok(Math.abs(front + rear - 4) < 1e-9, 'longitudinal load transfer must conserve normalized total axle load');
  return { front, rear };
}
const accelerationLoads = axleLoads(5);
assert.ok(accelerationLoads.rear > accelerationLoads.front, 'acceleration must transfer load rearward');
const brakingLoads = axleLoads(-5);
assert.ok(brakingLoads.front > brakingLoads.rear, 'braking must transfer load forward');
const cornerRig = makeLoadTransferRig();
cornerRig.solver.step(1 / 60, { lateralAcceleration: 8 });
const leftLoad = cornerRig.wheels.filter(w => w.userData.suspension.side < 0).reduce((sum, w) => sum + w.userData.suspension.normalLoad, 0);
const rightLoad = cornerRig.wheels.filter(w => w.userData.suspension.side > 0).reduce((sum, w) => sum + w.userData.suspension.normalLoad, 0);
assert.ok(rightLoad > leftLoad, 'positive lateral acceleration must transfer load to the positive-side tires');
assert.ok(Math.abs(leftLoad + rightLoad - 4) < 1e-9, 'lateral load transfer must conserve normalized total tire load');
const combinedLoadRig = makeLoadTransferRig();
combinedLoadRig.solver.step(1 / 60, { longitudinalAcceleration: 20, lateralAcceleration: 20 });
const combinedLoads = combinedLoadRig.wheels.map(w => w.userData.suspension.normalLoad);
assert.ok(combinedLoads.every(load => load >= .15 && load <= 1.85), 'combined high-g transfer must keep every contacting tire inside its bounded load envelope');
assert.ok(Math.abs(combinedLoads.reduce((sum, load) => sum + load, 0) - 4) < 1e-9, 'combined high-g braking/cornering must not manufacture or destroy total tire load');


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

// A loader that throws before invoking either callback must release its slot
// and leave the asset eligible for a controlled retry instead of wedging the queue.
const throwingStreamer = createDistrictAssetStreamer(THREE, new THREE.Scene(), {
  loader: { load() { throw new Error('synchronous loader failure'); } },
  maxConcurrent: 1, maxResidentBytes: 1024 * 1024,
  onError() {}
});
throwingStreamer.registerDistrict('ueno', { assets: [
  { id: 'station', url: '/districts/ueno/station.glb', estimatedBytes: 64 * 1024 }
] });
throwingStreamer.update({ x: 0, z: 0 }, ['ueno']);
const throwingDiagnostics = throwingStreamer.diagnostics();
assert.equal(throwingDiagnostics.activeLoads, 0,
  'synchronous loader failure must release the active concurrency slot');
assert.equal(throwingDiagnostics.failedCount, 1,
  'synchronous loader failure must be counted once');
assert.equal(throwingDiagnostics.queuedAssets, 0,
  'failed request must not remain stuck in the pending queue');
throwingStreamer.dispose();

// A nonconforming loader may invoke its success callback and then throw.
// The request must still settle exactly once and remain a successful load.
const callbackThenThrowStreamer = createDistrictAssetStreamer(THREE, new THREE.Scene(), {
  loader: { load(url, onLoad) { onLoad({ scene: new THREE.Group() }); throw new Error('post-callback loader failure'); } },
  maxConcurrent: 1, maxResidentBytes: 1024 * 1024,
  onError() {}
});
callbackThenThrowStreamer.registerDistrict('shibuya', { assets: [
  { id: 'crossing', url: '/districts/shibuya/crossing.glb', estimatedBytes: 64 * 1024 }
] });
callbackThenThrowStreamer.update({ x: 0, z: 0 }, ['shibuya']);
const callbackThenThrowDiagnostics = callbackThenThrowStreamer.diagnostics();
assert.equal(callbackThenThrowDiagnostics.activeLoads, 0,
  'success callback followed by throw must not decrement the active slot twice');
assert.equal(callbackThenThrowDiagnostics.loadedAssets, 1,
  'success callback followed by throw must preserve the completed asset');
assert.equal(callbackThenThrowDiagnostics.failedCount, 0,
  'post-callback throw must not convert a completed load into a failure');
assert.equal(callbackThenThrowDiagnostics.cacheEntries, 1,
  'post-callback throw must not discard the successful cache entry');
callbackThenThrowStreamer.dispose();

// Resident geometry accounting must include interleaved vertex storage and
// per-instance matrices, without counting shared interleaved data per attribute.
const memoryScene = new THREE.Scene();
const interleavedGeometry = new THREE.BufferGeometry();
const interleavedData = new THREE.InterleavedBuffer(new Float32Array([0,0,0, 0,1,0]), 6);
interleavedGeometry.setAttribute('position', new THREE.InterleavedBufferAttribute(interleavedData, 3, 0));
interleavedGeometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(interleavedData, 3, 3));
const instancedMesh = new THREE.InstancedMesh(
  interleavedGeometry,
  new THREE.MeshBasicMaterial(),
  2
);
const memoryAssetScene = new THREE.Group();
memoryAssetScene.add(instancedMesh);
const memoryStreamer = createDistrictAssetStreamer(THREE, memoryScene, {
  loader: { load(url, onLoad) { onLoad({ scene: memoryAssetScene }); } },
  maxConcurrent: 1,
  maxResidentBytes: 1024 * 1024
});
memoryStreamer.registerDistrict('memory-check', { assets: [
  { id: 'instanced', url: '/districts/memory-check/instanced.glb' }
] });
memoryStreamer.update({ x: 0, z: 0 }, ['memory-check']);
assert.equal(memoryStreamer.diagnostics().residentGeometryBytes, 24 + 2 * 16 * 4,
  'memory estimate must count interleaved vertex data once plus per-instance matrices');
memoryStreamer.dispose();

// Skinned GLTF instances need independent skeletons and must release their
// per-instance bone textures when a district streams out.
const sourceCharacter = new THREE.Group();
const sourceBone = new THREE.Bone();
sourceCharacter.add(sourceBone);
const sourceSkinnedMesh = new THREE.SkinnedMesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial()
);
sourceCharacter.add(sourceSkinnedMesh);
sourceSkinnedMesh.bind(new THREE.Skeleton([sourceBone]));
// The source GLTF skeleton can already own a texture before it is cached;
// verify that shared cache accounting/disposal covers it separately.
const sourceBoneTexture = sourceSkinnedMesh.skeleton.computeBoneTexture().boneTexture;
let sourceBoneTextureDisposed = false;
sourceBoneTexture.addEventListener('dispose', () => { sourceBoneTextureDisposed = true; });
const instanceSkeletons = [];
const instanceBoneTextures = [];
let disposedInstanceBoneTextures = 0;
const skeletonStreamer = createDistrictAssetStreamer(THREE, new THREE.Scene(), {
  loader: { load(url, onLoad) { onLoad({ scene: sourceCharacter }); } },
  onAssetLoaded(instance) {
    instance.traverse(object => {
      if (!object.isSkinnedMesh) return;
      instanceSkeletons.push(object.skeleton);
      const texture = object.skeleton.computeBoneTexture().boneTexture;
      instanceBoneTextures.push(texture);
      texture.addEventListener('dispose', () => { disposedInstanceBoneTextures++; });
    });
  },
  maxConcurrent: 1,
  maxResidentBytes: 1024 * 1024
});
skeletonStreamer.registerDistrict('skeleton-check', { assets: [
  { id: 'character-a', url: '/districts/skeleton-check/character.glb' },
  { id: 'character-b', url: '/districts/skeleton-check/character.glb' }
] });
skeletonStreamer.update({ x: 0, z: 0 }, ['skeleton-check']);
assert.equal(instanceSkeletons.length, 2, 'both streamed character instances should attach');
assert.notEqual(instanceSkeletons[0], instanceSkeletons[1],
  'each streamed character must own an independent skeleton');
assert.notEqual(instanceSkeletons[0].bones[0], instanceSkeletons[1].bones[0],
  'character bone hierarchies must not be shared between streamed instances');
assert.notEqual(instanceBoneTextures[0], instanceBoneTextures[1],
  'each character must own a separate GPU bone texture');
assert.ok(skeletonStreamer.diagnostics().residentTextureBytes > 0,
  'source skeleton bone textures must be included in resident GPU texture accounting');
skeletonStreamer.unloadDistrict('skeleton-check');
assert.equal(disposedInstanceBoneTextures, 2,
  'unloading streamed characters must release each per-instance bone texture');
skeletonStreamer.dispose();
assert.equal(sourceBoneTextureDisposed, true,
  'disposing the shared cached GLTF must release its source skeleton bone texture');

// GLTF point-cloud and line renderables also own disposable geometry/material
// resources; they must not leak simply because they are not THREE.Mesh.
const pointTexture = new THREE.DataTexture(new Uint8Array(16), 2, 2, THREE.RGBAFormat);
let pointTextureDisposed = false;
pointTexture.addEventListener('dispose', () => { pointTextureDisposed = true; });
const pointScene = new THREE.Group();
pointScene.add(new THREE.Points(
  new THREE.BufferGeometry(),
  new THREE.PointsMaterial({ map: pointTexture })
));
const pointStreamer = createDistrictAssetStreamer(THREE, new THREE.Scene(), {
  loader: { load(url, onLoad) { onLoad({ scene: pointScene }); } },
  maxConcurrent: 1,
  maxResidentBytes: 1024 * 1024
});
pointStreamer.registerDistrict('point-check', { assets: [
  { id: 'point-cloud', url: '/districts/point-check/point-cloud.glb' }
] });
pointStreamer.update({ x: 0, z: 0 }, ['point-check']);
pointStreamer.dispose();
assert.equal(pointTextureDisposed, true,
  'disposing streamed Points must release its material textures');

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

