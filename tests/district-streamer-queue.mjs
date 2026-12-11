import assert from 'node:assert/strict';
import { createDistrictAssetStreamer } from '../src/district-asset-streamer.js';

class FakeGroup {
  constructor() {
    this.userData = {};
    this.position = { set() {} };
    this.children = [];
    this.visible = true;
  }
  add(child) { this.children.push(child); }
  clear() { this.children.length = 0; }
  updateMatrixWorld() {}
  traverse(callback) { callback(this); for (const child of this.children) child.traverse?.(callback); }
  clone() { return new FakeGroup(); }
}
class FakeVector3 {}
const scene = { add() {}, remove() {} };
const pending = [];
const loader = {
  load(url, onLoad) { pending.push({ url, onLoad }); }
};
const streamer = createDistrictAssetStreamer(
  { Group: FakeGroup, Vector3: FakeVector3 },
  scene,
  { maxConcurrent: 1, maxResidentBytes: 1024 * 1024, loader }
);
const records = Array.from({ length: 130 }, (_, index) => ({
  id: String(index),
  url: 'asset-' + index + '.glb',
  position: { x: 0, z: index },
  estimatedBytes: 1
})).reverse();
streamer.registerDistrict('test', records);
streamer.update({ x: 0, z: 0 }, ['test']);
assert.equal(pending.length, 1);
assert.equal(pending[0].url, 'asset-0.glb', 'initial request must select the nearest asset');
assert.equal(streamer.diagnostics().queuedAssets, 129);

// Move far enough to trigger one priority refresh while the first request is active.
streamer.update({ x: 0, z: 129 }, ['test']);
pending[0].onLoad({ scene: new FakeGroup() });
assert.equal(pending[1].url, 'asset-129.glb', 'queued requests must be re-ranked after meaningful travel');

for (let i = 1; i < pending.length; i++) {
  pending[i].onLoad({ scene: new FakeGroup() });
}
const stats = streamer.diagnostics();
assert.equal(stats.loadedAssets, 130, 'all district assets must load exactly once');
assert.equal(stats.queuedAssets, 0, 'consumed queue entries must drain cleanly');
assert.equal(stats.activeLoads, 0);
assert.equal(stats.boundedConcurrency, 1);
assert.ok(stats.boundedMemory);
streamer.dispose();
console.log('DISTRICT STREAMER PRIORITY, FIFO DRAIN AND COMPACTION TESTS PASSED');
