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
assert.equal(sweptCircleIntersectsAabb(-5, -1, 15, -1, 0, 0, 10, 10, 0.9), false,
  'parallel sweep outside the rounded edge must not collide');
assert.equal(sweptCircleIntersectsAabb(-5, -1, 15, -1, 0, 0, 10, 10, 1), true,
  'parallel sweep within the rounded edge radius must collide');
assert.equal(sweptCircleIntersectsAabb(NaN, 0, 1, 1, 0, 0, 2, 2, 1), false,
  'invalid coordinates should fail closed');

assert.throws(() => createTerrainCollision({cellSize:0}), /cellSize/);
assert.throws(() => createVehiclePhysics(THREE, {wheelRadius:NaN}), /finite/);
assert.throws(() => createVehiclePhysics(THREE, {travel:0}), /stable ranges/);
assert.throws(() => createTerrainCollision({maxTrianglesPerCell:0}), /triangle budget/);
const invalidTerrain=createTerrainCollision({cellSize:4});
assert.throws(()=>invalidTerrain.addTriangleMesh('nan',{positions:new Float32Array([0,0,0,NaN,1,0,0,0,1])}),/finite/);
assert.throws(()=>invalidTerrain.addTriangleMesh('huge',{positions:new Float32Array([-10000,0,-10000,10000,0,-10000,0,0,10000])}),/too many collision cells/);
assert.throws(()=>invalidTerrain.addHeightfield('bad',{width:2,height:2,spacing:1,heights:new Float32Array([0,0,NaN,0])}),/finite/);
invalidTerrain.clear();
assert.equal(invalidTerrain.diagnostics().triangleTests,0,'clear should reset terrain query counters');

const terrain = createTerrainCollision({ cellSize: 4 });
const staleHeightfieldRemove=terrain.addHeightfield('replace-safe',{width:2,height:2,spacing:1,heights:new Float32Array([0,0,0,0])});
terrain.addHeightfield('replace-safe',{width:2,height:2,spacing:1,originX:100,heights:new Float32Array([2,2,2,2])});
assert.equal(staleHeightfieldRemove(),false,'old heightfield disposer must not remove a replacement registered under the same ID');
terrain.addHeightfield('slope', {
  originX: 0, originZ: 0, spacing: 1, width: 3, height: 3,
  heights: new Float32Array([0, 0, 0, 0, 1, 2, 0, 2, 4]),
  surface: 'heightfield-asphalt'
});
const heightHit = terrain.sample(.5, .5);
assert.ok(heightHit && Number.isFinite(heightHit.height), 'heightfield should return an interpolated contact');
assert.ok(heightHit.normal.y > .5, 'heightfield should return a normalized upward normal');
assert.equal(heightHit.source, 'heightfield');
const zeroGripTerrain = createTerrainCollision({ cellSize: 4 });
zeroGripTerrain.addHeightfield('ice-field', {
  originX: 0, originZ: 0, spacing: 1, width: 2, height: 2,
  heights: new Float32Array([0, 0, 0, 0]),
  grips: new Float32Array([0, 0, 0, 0]), surface: 'black-ice'
});
assert.equal(zeroGripTerrain.sample(.5, .5).grip, 0,
  'heightfield sampling must preserve explicit zero friction instead of converting ice into full grip');

const staleMeshRemove=terrain.addTriangleMesh('replace-safe-mesh',{positions:new Float32Array([0,0,0,1,0,0,0,0,1])});
terrain.addTriangleMesh('replace-safe-mesh',{positions:new Float32Array([10,0,10,11,0,10,10,0,11])});
assert.equal(staleMeshRemove(),false,'old triangle-mesh disposer must not remove a replacement registered under the same ID');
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
let transformedVertexCount=0;
terrain.addTriangleMesh('shared-vertex-cache',{
  positions:new Float32Array([0,0,0,1,0,0,1,0,1,0,0,1]),
  indices:new Uint16Array([0,1,2,0,2,3]),
  transform:vertex=>{transformedVertexCount++;return vertex;}
});
assert.equal(transformedVertexCount,4,'indexed terrain vertices should be transformed once and shared across adjacent triangles');
terrain.removeTriangleMesh('shared-vertex-cache');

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
const fallingChassis = new THREE.Group();
fallingChassis.position.y = -2;
const fallingWheels = physicsWheels.map((wheel) => {
  const copy = new THREE.Group();
  copy.position.copy(wheel.position);
  fallingChassis.add(copy);
  return copy;
});
const fallingPhysics = createVehiclePhysics(THREE, {
  chassis: fallingChassis, wheels: fallingWheels,
  sampleSurface: () => ({ height: 0, normal: { x: 0, y: 1, z: 0 }, grip: 1, surface: 'void', contact: false })
});
fallingPhysics.step(1 / 60);
assert.ok(fallingChassis.position.y < 0,
  'when every wheel is unsupported, the nominal road height must not become an invisible collision floor');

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

const malformedPhysics = createVehiclePhysics(THREE, {
  chassis: physicsChassis, wheels: physicsWheels,
  sampleSurface: () => ({height:NaN,normal:{x:NaN,y:Infinity,z:-Infinity},grip:NaN,surface:'malformed'})
});
const malformedFrame = malformedPhysics.step(1/60,{longitudinalAcceleration:NaN,lateralAcceleration:Infinity,steer:NaN});
assert.equal(malformedFrame.groundedWheels,4);
assert.ok(physicsWheels.every(w => Number.isFinite(w.rotation.y) && Number.isFinite(w.rotation.z) &&
  Number.isFinite(w.userData.suspension.normalLoad) && Number.isFinite(w.userData.suspension.surfaceGrip) &&
  [w.userData.suspension.surfaceNormal.x,w.userData.suspension.surfaceNormal.y,w.userData.suspension.surfaceNormal.z].every(Number.isFinite)),
  'non-finite terrain normals and vehicle accelerations must not poison suspension state');
const zeroGripPhysics = createVehiclePhysics(THREE, {
  chassis: physicsChassis, wheels: physicsWheels,
  sampleSurface: () => ({height:0,normal:{x:0,y:1,z:0},grip:0,surface:'ice'})
});
zeroGripPhysics.step(1/60);
assert.ok(physicsWheels.every(w => w.userData.suspension.surfaceGrip === 0),
  'explicit zero-grip surfaces must remain zero instead of receiving a minimum grip floor');
assert.ok(zeroGripPhysics.diagnostics().perWheelSurfaceGrip.every(grip => grip === 0),
  'diagnostics must preserve zero grip instead of displaying it as full grip');


const tires = createTireDynamics();
const tire = tires.solveWheel('front-left', {
  longitudinalVelocity: 18, lateralVelocity: 4, angularVelocity: 70,
  radius: .34, normalLoad: 3500, surfaceGrip: .72, steerAngle: .18, brake: .25
});
assert.ok(Number.isFinite(tire.slipRatio) && Number.isFinite(tire.slipAngle));
assert.ok(Math.hypot(tire.longitudinalForce, tire.lateralForce) <= tire.frictionCoefficient * tire.normalLoad + 1e-4,
  'combined tire force must remain inside the friction circle');

const zeroLoadTire=tires.solveWheel('zero-load',{longitudinalVelocity:20,angularVelocity:60,radius:.34,normalLoad:0});
assert.equal(zeroLoadTire.longitudinalForce,0);
assert.equal(zeroLoadTire.lateralForce,0);
assert.equal(zeroLoadTire.saturated,false,'unsupported wheels with zero normal load must not be marked saturated');
const zeroGripTire=tires.solveWheel('zero-grip',{longitudinalVelocity:20,lateralVelocity:5,angularVelocity:60,radius:.34,normalLoad:3500,surfaceGrip:0,driveTorque:900,brake:1});
assert.equal(zeroGripTire.frictionCoefficient,0);
assert.equal(zeroGripTire.longitudinalForce,0);
assert.equal(zeroGripTire.lateralForce,0,'zero-grip ice must not produce lateral tire force');
const sanitizedTire=tires.solveWheel('invalid-inputs',{
 longitudinalVelocity:Infinity,lateralVelocity:NaN,angularVelocity:Infinity,
 radius:Infinity,normalLoad:Infinity,surfaceGrip:NaN,driveTorque:Infinity,brake:NaN
});
assert.ok(['slipRatio','slipAngle','frictionCoefficient','longitudinalForce','lateralForce','normalLoad'].every(key=>Number.isFinite(sanitizedTire[key])),
 'non-finite tire inputs must never propagate NaN or Infinity into vehicle forces');
assert.throws(()=>createTireDynamics({peakFriction:NaN}),/finite/);
// Tire solver hot-path state is reused rather than allocating a new record per wheel per frame.
const stableTireState=tires.solveWheel('reuse-check',{longitudinalVelocity:12,lateralVelocity:1,angularVelocity:28,radius:.34,normalLoad:3200,surfaceGrip:.9});
const reusedTireState=tires.solveWheel('reuse-check',{longitudinalVelocity:13,lateralVelocity:1.2,angularVelocity:30,radius:.34,normalLoad:3200,surfaceGrip:.9});
assert.equal(stableTireState,reusedTireState,'tire state record should be reused for each wheel ID');
const firstTireSummary=tires.step([{id:'reuse-check',longitudinalVelocity:12,angularVelocity:28,normalLoad:3200}]);
const secondTireSummary=tires.step([{id:'reuse-check',longitudinalVelocity:13,angularVelocity:30,normalLoad:3200}]);
assert.equal(firstTireSummary,secondTireSummary,'tire step summary should be reused rather than reallocated');
assert.equal(secondTireSummary.wheels,1);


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
const invalidBudgetStreamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
 loader:mockLoader,maxConcurrent:NaN,maxResidentBytes:NaN
});
assert.equal(invalidBudgetStreamer.diagnostics().boundedConcurrency,2,
 'non-finite configured concurrency must fall back to a safe bounded worker count');
assert.equal(invalidBudgetStreamer.diagnostics().boundedMemory,true,
 'non-finite configured memory budgets must fall back to a finite resident cache limit');
invalidBudgetStreamer.dispose();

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
assert.equal(pendingLoads.length, 1, 're-entering the same URL should reuse the in-flight request instead of duplicating network work');
assert.equal(staleStreamer.diagnostics().queuedAssets, 1, 're-entered asset should wait behind its stale in-flight URL');
const staleRoot = new THREE.Group();
pendingLoads[0].onLoad({ scene: staleRoot });
assert.equal(staleStreamer.diagnostics().residentBytes, 0, 'stale completion must not enter the resident cache');
assert.equal(staleRoot.children.length, 0);
assert.equal(pendingLoads.length, 2, 'stale completion should release the URL and start the new generation');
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

// A synchronous loader exception must release its concurrency slot even if the error callback itself throws.
let synchronousLoadErrors=0;
const synchronousFailureStreamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
 loader:{load(){throw new Error('synchronous loader failure')}},
 maxConcurrent:1,
 onError(){synchronousLoadErrors++;throw new Error('test callback failure')}
});
synchronousFailureStreamer.registerDistrict('failure',{assets:[{id:'bad',url:'/bad.glb'}]});
synchronousFailureStreamer.update({x:0,z:0},['failure']);
assert.equal(synchronousLoadErrors,1);
assert.equal(synchronousFailureStreamer.diagnostics().activeLoads,0,'synchronous loader exceptions must not leak an active-load slot');
assert.equal(synchronousFailureStreamer.diagnostics().failedCount,1);
synchronousFailureStreamer.dispose();

// Two assets sharing a URL must share one in-flight network request and one cache entry.
const sharedCallbacks=[];
const sharedStreamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
 loader:{load(url,onLoad){sharedCallbacks.push(onLoad)}},
 maxConcurrent:2,maxResidentBytes:1024*1024
});
sharedStreamer.registerDistrict('shared-url',{assets:[
 {id:'one',url:'/shared/one.glb'},
 {id:'two',url:'/shared/one.glb'}
]});
sharedStreamer.update({x:0,z:0},['shared-url']);
assert.equal(sharedCallbacks.length,1,'duplicate GLB URLs must not start parallel downloads');
assert.equal(sharedStreamer.diagnostics().activeLoads,1);
sharedCallbacks[0]({scene:new THREE.Group()});
assert.equal(sharedStreamer.diagnostics().loadedAssets,2,'both assets should attach from the same cached GLB');
assert.equal(sharedStreamer.diagnostics().requestCount,1,'shared URL should count exactly one request');
sharedStreamer.unloadDistrict('shared-url');
sharedStreamer.dispose();

// A collision-registration failure while reattaching a cached GLB must not abort later district loads.
const cachedCollisionRoot=new THREE.Group();
const cachedSharedGeometry=new THREE.BufferGeometry().setFromPoints([
 new THREE.Vector3(0,0,0),new THREE.Vector3(1,0,0),new THREE.Vector3(0,0,1)
]);
let cachedSharedGeometryDisposed=false;
cachedSharedGeometry.addEventListener('dispose',()=>{cachedSharedGeometryDisposed=true});
cachedCollisionRoot.add(new THREE.Mesh(cachedSharedGeometry,new THREE.MeshBasicMaterial()));
const cachedLoadErrors=[];
let cachedLoaderRequests=0;
const cachedAttachStreamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
 loader:{load(url,onLoad){cachedLoaderRequests++;onLoad({scene:url==='/shared.glb'?cachedCollisionRoot:new THREE.Group()})}},
 maxConcurrent:1,maxResidentBytes:1024*1024,
 terrainCollision:{addTriangleMesh(){throw new Error('collision budget exceeded')},removeTriangleMesh(){}},
 onError(error,asset){cachedLoadErrors.push(asset.id)}
});
cachedAttachStreamer.registerDistrict('cached-attach',{assets:[
 {id:'first',url:'/shared.glb'},
 {id:'collision-failure',url:'/shared.glb',collision:true},
 {id:'after-failure',url:'/after.glb'}
]});
cachedAttachStreamer.update({x:0,z:0},['cached-attach']);
assert.deepEqual(cachedLoadErrors,['cached-attach:collision-failure']);
assert.equal(cachedAttachStreamer.diagnostics().loadedAssets,2,'cached attachment failure must not prevent following assets from loading');
assert.equal(cachedAttachStreamer.diagnostics().failedCount,1);
assert.equal(cachedSharedGeometryDisposed,false,'failed attachment must not dispose geometry still referenced by another district asset');
assert.equal(cachedAttachStreamer.diagnostics().cacheEntries,2,'shared cached geometry must remain resident while its first attachment is loaded');
cachedAttachStreamer.update({x:0,z:0},['cached-attach']);
assert.equal(cachedLoaderRequests,2,'deterministic attachment failures must not trigger a new download every frame');
assert.equal(cachedSharedGeometryDisposed,false,'repeated visibility updates must preserve shared resident geometry');
cachedAttachStreamer.dispose();
assert.equal(cachedSharedGeometryDisposed,true,'shared geometry should be disposed after its final reference is released');

// An asset larger than the whole cache budget must be rejected without evicting reusable entries.
const oversizedErrors=[];
const oversizedKeepScene=new THREE.Group();
const oversizedKeepTexture=new THREE.DataTexture(new Uint8Array(4*4*4),4,4);
oversizedKeepScene.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({map:oversizedKeepTexture})));
const oversizedStreamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
 loader:{load(url,onLoad){onLoad({scene:url==='/keep.glb'?oversizedKeepScene:new THREE.Group()})}},
 maxConcurrent:1,maxResidentBytes:1500,onError(error,asset){oversizedErrors.push(asset.id)}
});
oversizedStreamer.registerDistrict('keep',{assets:[{id:'keep-texture',url:'/keep.glb'}]});
oversizedStreamer.update({x:0,z:0},['keep']);
assert.equal(oversizedStreamer.diagnostics().loadedTextureCount,1);
oversizedStreamer.unloadDistrict('keep');
oversizedStreamer.registerDistrict('too-large',{assets:[{id:'too-large',url:'/too-large.glb',estimatedBytes:2000}]});
oversizedStreamer.update({x:0,z:0},['too-large']);
assert.deepEqual(oversizedErrors,['too-large:too-large']);
assert.equal(oversizedStreamer.diagnostics().evictedCount,0,'oversized assets must not flush useful cache entries');
assert.equal(oversizedStreamer.diagnostics().loadedTextureCount,1,'resident textures must remain available after an oversized asset is rejected');
oversizedStreamer.dispose();

// Texture-ready diagnostics must describe currently resident cache entries, not cumulative lifetime loads.
const textureSceneA=new THREE.Group();
const textureData=new THREE.DataTexture(new Uint8Array(4*4*4),4,4);
const textureMaterial=new THREE.MeshBasicMaterial({map:textureData});
textureSceneA.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),textureMaterial));
const textureSceneB=new THREE.Group();
textureSceneB.add(new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial()));
const scenesByUrl={'/cache/a.glb':textureSceneA,'/cache/b.glb':textureSceneB};
const cacheStreamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
 loader:{load(url,onLoad){onLoad({scene:scenesByUrl[url]})}},
 maxConcurrent:1,maxResidentBytes:1500
});
cacheStreamer.registerDistrict('cache-a',{assets:[{id:'a',url:'/cache/a.glb'}]});
cacheStreamer.update({x:0,z:0},['cache-a']);
assert.equal(cacheStreamer.diagnostics().loadedTextureCount,1,'resident textured asset should count its texture');
cacheStreamer.unloadDistrict('cache-a');
cacheStreamer.registerDistrict('cache-b',{assets:[{id:'b',url:'/cache/b.glb'}]});
cacheStreamer.update({x:0,z:0},['cache-b']);
assert.equal(cacheStreamer.diagnostics().evictedCount,1,'LRU should evict the unreferenced texture asset to fit the next asset');
assert.equal(cacheStreamer.diagnostics().loadedTextureCount,0,'evicted textures must be removed from resident-ready diagnostics');
cacheStreamer.dispose();

console.log('Terrain heightfield/mesh, tire friction-circle and bounded district-streaming tests passed.');
