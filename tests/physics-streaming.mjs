import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createTerrainCollision } from '../src/terrain-collision.js';
import { createTireDynamics } from '../src/tire-dynamics.js';
import { createDistrictAssetStreamer } from '../src/district-asset-streamer.js';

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

const tires = createTireDynamics();
const tire = tires.solveWheel('front-left', {
  longitudinalVelocity: 18, lateralVelocity: 4, angularVelocity: 70,
  radius: .34, normalLoad: 3500, surfaceGrip: .72, steerAngle: .18, brake: .25
});
assert.ok(Number.isFinite(tire.slipRatio) && Number.isFinite(tire.slipAngle));
assert.ok(Math.hypot(tire.longitudinalForce, tire.lateralForce) <= tire.frictionCoefficient * tire.normalLoad + 1e-4,
  'combined tire force must remain inside the friction circle');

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

console.log('Terrain heightfield/mesh, tire friction-circle and bounded district-streaming tests passed.');
