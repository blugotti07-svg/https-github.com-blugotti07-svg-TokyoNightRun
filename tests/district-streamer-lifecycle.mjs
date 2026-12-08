import assert from 'node:assert/strict';
import { createDistrictAssetStreamer } from '../src/district-asset-streamer.js';

function makeHarness(maxResidentBytes, assetIds) {
  const disposed = { geometries: 0, materials: 0 };
  const errors = [];
  const makeScene = () => {
    const geometry = {
      attributes: { position: { array: new Float32Array([0,0,0, 1,0,0, 0,1,0]) } },
      dispose() { disposed.geometries++; }
    };
    const material = { dispose() { disposed.materials++; } };
    const lineGeometry = {
      attributes: { position: { array: new Float32Array([0,0,0, 1,0,0, 0,1,0]) } },
      dispose() { disposed.geometries++; }
    };
    const lineMaterial = { dispose() { disposed.materials++; } };
    const mesh = { isMesh: true, geometry, material };
    const line = { isLine: true, geometry:lineGeometry, material:lineMaterial };
    return {
      traverse(callback) { callback(mesh); callback(line); },
      clone() { return makeScene(); }
    };
  };
  class Group {
    constructor() {
      this.position = { set(x,y,z) { this.x=x; this.y=y; this.z=z; } };
      this.userData = {};
      this.children = [];
      this.visible = true;
    }
    add(child) { this.children.push(child); child.parent=this; }
    updateMatrixWorld() {}
    clear() { this.children.length=0; }
  }
  const scene = { add() {}, remove() {} };
  let requestIndex = 0;
  const loader = { load(_url, onLoad) { requestIndex++; onLoad({ scene: makeScene() }); } };
  const streamer = createDistrictAssetStreamer({ Group }, scene, {
    maxResidentBytes, loader, onError: (error, asset) => errors.push({ message:error.message, id:asset.id })
  });
  streamer.registerDistrict('district', assetIds.map(id => ({
    id, url:'/'+id+'.glb', estimatedBytes:1, position:{x:0,z:0}
  })));
  streamer.update({x:0,z:0}, ['district'], ['district']);
  return { streamer, disposed, errors, requests:() => requestIndex };
}

// A single asset larger than the entire budget must be disposed immediately.
{
  const h=makeHarness(1, ['oversized']);
  const d=h.streamer.diagnostics();
  assert.equal(h.requests(),1);
  assert.equal(d.failedCount,1);
  assert.equal(d.residentBytes,0);
  assert.equal(d.cacheEntries,0);
  assert.equal(h.disposed.geometries,2,'over-budget GLB mesh and line geometry must be disposed');
  assert.equal(h.disposed.materials,2,'over-budget GLB mesh and line materials must be disposed');
  assert.match(h.errors[0].message,/resident-memory budget/);
  h.streamer.dispose();
}

// A second asset that cannot fit beside a still-referenced first asset must
// also be disposed; the streamer must not evict geometry still in use.
{
  const h=makeHarness(100, ['resident','rejected']);
  const d=h.streamer.diagnostics();
  assert.equal(h.requests(),2);
  assert.equal(d.loadedAssets,1);
  assert.equal(d.failedCount,1);
  assert.equal(d.cacheEntries,1);
  assert.ok(d.residentBytes<=100);
  assert.equal(h.disposed.geometries,2,'only the rejected second GLB mesh and line geometries should be disposed');
  assert.equal(h.disposed.materials,2,'only the rejected second GLB mesh and line materials should be disposed');
  h.streamer.dispose();
}
console.log('DISTRICT STREAMER OVERSIZE AND MEMORY-PRESSURE DISPOSAL TESTS PASSED');
