import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createDistrictAssetStreamer } from '../src/district-asset-streamer.js';

class FakeGroup {
  constructor() {
    this.userData = {};
    this.position = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.children = [];
    this.visible = true;
  }
  add(child) { this.children.push(child); }
  clear() { this.children.length = 0; }
  updateMatrixWorld() { this.matrixWorldUpdates = (this.matrixWorldUpdates || 0) + 1; }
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

// Cancelling and re-requesting while a fetch is in flight must invalidate stale
// queue entries and must not let an obsolete request consume the new queue slot.
const stalePending = [];
const staleStreamer = createDistrictAssetStreamer(
  { Group: FakeGroup, Vector3: FakeVector3 },
  scene,
  { maxConcurrent: 1, maxResidentBytes: 1024 * 1024, loader: { load(url, onLoad) { stalePending.push({ url, onLoad }); } } }
);
staleStreamer.registerDistrict('retry', [
  { id: 'far', url: 'far.glb', position: { x: 0, z: 100 }, estimatedBytes: 1 },
  { id: 'near', url: 'near.glb', position: { x: 0, z: 1 }, estimatedBytes: 1 }
]);
staleStreamer.update({ x: 0, z: 0 }, ['retry']);
assert.equal(stalePending[0].url, 'near.glb');
staleStreamer.update({ x: 0, z: 0 }, []);
assert.equal(staleStreamer.diagnostics().queuedAssets, 0);
staleStreamer.update({ x: 0, z: 0 }, ['retry']);
stalePending[0].onLoad({ scene: new FakeGroup() }); // stale generation is discarded
assert.equal(stalePending.length, 2, 'stale queue entries must not start duplicate or out-of-date requests');
assert.equal(stalePending[1].url, 'near.glb', 'the fresh nearest request must retain priority');
stalePending[1].onLoad({ scene: new FakeGroup() });
assert.equal(stalePending[2].url, 'far.glb');
stalePending[2].onLoad({ scene: new FakeGroup() });
assert.equal(staleStreamer.diagnostics().loadedAssets, 2);
assert.equal(staleStreamer.diagnostics().queuedAssets, 0);
staleStreamer.dispose();

// Failed network requests must back off instead of being re-enqueued every frame.
// An explicit district reload is allowed to reset the retry state immediately.
const failedPending = [];
const failedStreamer = createDistrictAssetStreamer(
  { Group: FakeGroup, Vector3: FakeVector3 },
  scene,
  { maxConcurrent: 1, maxResidentBytes: 1024 * 1024,
    loader: { load(url, onLoad, _progress, onError) { failedPending.push({ url, onLoad, onError }); } },
    onError() {} }
);
failedStreamer.registerDistrict('failure', [
  { id: 'retryable', url: 'retryable.glb', position: { x: 0, z: 0 }, estimatedBytes: 1 }
]);
failedStreamer.update({ x: 0, z: 0 }, ['failure']);
assert.equal(failedPending.length, 1);
failedPending[0].onError(new Error('temporary network failure'));
failedStreamer.update({ x: 0, z: 0 }, ['failure']);
failedStreamer.update({ x: 0, z: 0 }, ['failure']);
assert.equal(failedPending.length, 1, 'a failed asset must not retry every render frame');
failedStreamer.loadDistrict('failure');
assert.equal(failedPending.length, 2, 'manual district reload must reset retry backoff');
failedPending[1].onLoad({ scene: new FakeGroup() });
assert.equal(failedStreamer.diagnostics().loadedAssets, 1);
failedStreamer.dispose();


// Disposing the world while a GLB request is in flight must invalidate the
// callback, release the late response's GPU resources, and never attach it.
const disposePending=[];
const disposeScene={added:0,add(){this.added++},remove(){}};
const disposeStreamer=createDistrictAssetStreamer(
  {Group:FakeGroup,Vector3:FakeVector3},
  disposeScene,
  {maxConcurrent:1,maxResidentBytes:1024*1024,loader:{load(url,onLoad){disposePending.push({url,onLoad})}}}
);
disposeStreamer.registerDistrict('dispose',[{id:'late',url:'late.glb',position:{x:0,z:0},estimatedBytes:1}]);
disposeStreamer.update({x:0,z:0},['dispose']);
assert.equal(disposePending.length,1);
disposeStreamer.dispose();
let geometryDisposed=0,materialDisposed=0;
const lateGeometry={dispose(){geometryDisposed++}};
const lateMaterial={dispose(){materialDisposed++}};
const lateScene={geometry:lateGeometry,material:lateMaterial,traverse(callback){callback(this)}};
disposePending[0].onLoad({scene:lateScene});
assert.equal(disposeScene.added,0,'a response arriving after dispose must never attach to the world');
assert.equal(geometryDisposed,1,'late geometry must be released');
assert.equal(materialDisposed,1,'late material must be released');
assert.equal(disposeStreamer.diagnostics().activeLoads,0,'late completion must release its concurrency slot');
assert.equal(disposeStreamer.diagnostics().cacheEntries,0,'late response must not repopulate a disposed cache');


// The open-world driver must keep separate GLB roots synchronized both on
// per-frame chunk travel and on visibility refreshes, without offsetting chunks
// whose procedural geometry has not finished building yet.
const openWorldSource = await readFile(new URL('../src/open-world.js', import.meta.url), 'utf8');
const streamerSource = await readFile(new URL('../src/district-asset-streamer.js', import.meta.url), 'utf8');
const zeroTravelUpdateStart = openWorldSource.indexOf('function update(travel');
const zeroTravelUpdateEnd = openWorldSource.indexOf('function getDistrictName', zeroTravelUpdateStart);
const zeroTravelRefresh = openWorldSource.slice(zeroTravelUpdateStart, zeroTravelUpdateEnd);
assert.match(zeroTravelRefresh, /playerPositionChanged[\s\S]*if \(playerPositionChanged\) updateChunkVisibility\(\)/,
  'a player Z reposition without world travel must refresh district visibility and asset priorities');
const updateImplementation = streamerSource.slice(streamerSource.indexOf('function update(position'), streamerSource.indexOf('function unloadAsset'));
assert.match(streamerSource, /const activeAssetKeys = new Set\(\)/,
  'the streamer must track only queued, loading, resident, or retryable assets in its hot set');
assert.match(streamerSource, /const candidateAssetKeys = new Set\(\)/,
  'the streamer must reuse its frame candidate set rather than allocate a new Set on every update');
assert.match(updateImplementation, /candidateAssetKeys\.clear\(\)[\s\S]*for \(const key of candidateAssetKeys\)/,
  'frame updates must rebuild candidates in a reusable set');
assert.doesNotMatch(updateImplementation, /new Set\(/,
  'frame updates must not allocate candidate sets each frame');
assert.match(updateImplementation, /candidateAssetKeys\.add\(key\)/,
  'visible and preload district members must be inserted into the reusable candidate set');
assert.doesNotMatch(updateImplementation, /candidates\.add\(/,
  'the frame update must not reference an undeclared candidate set');
assert.doesNotMatch(updateImplementation, /assets\.values\(\)/,
  'frame updates must not scan every registered manifest asset');
const pumpImplementation = streamerSource.slice(streamerSource.indexOf('function pump()'), streamerSource.indexOf('function registerDistrict'));
assert.match(pumpImplementation, /if \\(queueHead > 0\\)[\\s\\S]*queue\\.splice\\(0, queueHead\\)[\\s\\S]*queue\\.sort\\(/,
  'priority refreshes must compact consumed queue entries and sort the pending queue in place');
assert.doesNotMatch(pumpImplementation, /queue\\.slice\\(queueHead\\)/,
  'priority refreshes must not allocate a second pending-queue array');
assert.match(pumpImplementation, /priorityAnchor\\.x = player\\.x;[\\s\\S]*priorityAnchor\\.z = player\\.z;/,
  'priority anchor updates must reuse the existing object');
const loadDistrictImplementation = streamerSource.slice(streamerSource.indexOf('function loadDistrict'), streamerSource.indexOf('function setConcurrency'));
assert.match(loadDistrictImplementation, /districtAssets\.get\(id\)/,
  'manual district reloads must use the district membership index');
assert.doesNotMatch(loadDistrictImplementation, /assets\.values\(\)/,
  'manual district reloads must not scan every registered asset');
assert.match(updateImplementation, /for \(const id of visibleDistrictSet\)[\s\S]*for \(const id of preloadDistrictSet\)/,
  'only visible and preload district membership should be added to the frame candidate set');
assert.match(streamerSource, /activeAssetKeys\.delete\(asset\.id\)/,
  'unloaded assets must leave the active hot set');
const offsetImplementation = streamerSource.slice(streamerSource.indexOf('function setDistrictOffset'), streamerSource.indexOf('function loadDistrict'));
assert.match(offsetImplementation, /districtAssets\.get\(id\)/,
  'district offset updates must iterate district-local asset membership');
assert.doesNotMatch(offsetImplementation, /assets\.values\(\)|updateMatrixWorld/,
  'district offset updates must not scan all assets or force redundant matrix propagation');
assert.equal((openWorldSource.match(/setDistrictOffset\(chunk\.district\.id, chunk\.loaded \? chunk\.root\.position\.z \+ index \* CHUNK_LENGTH : 0\)/g) || []).length, 2,
  'both streaming refresh and per-frame chunk travel must synchronize loaded district GLB roots');

// Queue priority must use the translated position of a recycled district,
// not its original manifest coordinate, or distant loads can starve nearby ones.
const priorityPending = [];
const priorityStreamer = createDistrictAssetStreamer(
  { Group: FakeGroup, Vector3: FakeVector3 }, scene,
  { maxConcurrent: 1, maxResidentBytes: 1024 * 1024, loader: { load(url, onLoad) { priorityPending.push({ url, onLoad }); } } }
);
priorityStreamer.registerDistrict('static', [{ id: 'far', url: 'static-far.glb', position: { x: 0, z: -200 }, estimatedBytes: 1 }]);
priorityStreamer.registerDistrict('recycled', [{ id: 'near', url: 'recycled-near.glb', position: { x: 0, z: -200 }, estimatedBytes: 1 }]);
priorityStreamer.setDistrictOffset('recycled', -3200);
priorityStreamer.update({ x: 0, z: -3400 }, ['static', 'recycled']);
assert.equal(priorityPending[0].url, 'recycled-near.glb', 'queue priority must rank using the district offset');
priorityPending[0].onLoad({ scene: new FakeGroup() });
priorityPending[1].onLoad({ scene: new FakeGroup() });
priorityStreamer.dispose();

// Streamed GLB roots live outside the procedural chunk hierarchy. Their
// district offset must move already-loaded roots and also apply to late loads.
const offsetPending = [];
const offsetScene = { roots: [], add(root) { this.roots.push(root); }, remove(root) { this.roots = this.roots.filter(item => item !== root); } };
const offsetStreamer = createDistrictAssetStreamer(
  { Group: FakeGroup, Vector3: FakeVector3 },
  offsetScene,
  { maxConcurrent: 1, maxResidentBytes: 1024 * 1024, loader: { load(url, onLoad) { offsetPending.push({ url, onLoad }); } } }
);
offsetStreamer.registerDistrict('recycled', [
  { id: 'loaded', url: 'loaded.glb', position: { x: 3, y: 0, z: -200 }, estimatedBytes: 1 },
  { id: 'late', url: 'late.glb', position: { x: -5, y: 0, z: -200 }, estimatedBytes: 1 }
]);
offsetStreamer.update({ x: 0, z: -200 }, ['recycled']);
assert.equal(offsetPending[0].url, 'loaded.glb');
offsetPending[0].onLoad({ scene: new FakeGroup() });
const loadedRoot = offsetScene.roots[0];
assert.equal(loadedRoot.position.z, -200);
const matrixUpdatesBeforeOffset = loadedRoot.matrixWorldUpdates;
offsetStreamer.setDistrictOffset('recycled', -3200);
assert.equal(loadedRoot.position.z, -3400, 'loaded GLB roots must follow a district chunk after it wraps');
assert.equal(loadedRoot.matrixWorldUpdates, matrixUpdatesBeforeOffset,
  'district offset updates must defer matrix propagation to the normal Three.js scene traversal');
assert.equal(loadedRoot.position.x, 3, 'district translation must preserve asset X');
offsetStreamer.update({ x: 0, z: -3400 }, ['recycled']);
assert.equal(offsetPending[1].url, 'late.glb');
offsetPending[1].onLoad({ scene: new FakeGroup() });
const lateRoot = offsetScene.roots.find(root => root.name === 'DistrictAsset:recycled:late');
assert.equal(lateRoot.position.z, -3400, 'late GLB responses must attach at the current recycled district offset');
assert.equal(offsetStreamer.diagnostics().districtOffsets.recycled, -3200);
offsetStreamer.dispose();

console.log('DISTRICT STREAMER PRIORITY, CANCELLATION, RETRY BACKOFF, DISPOSAL, DISTRICT RECYCLE OFFSETS AND COMPACTION TESTS PASSED');
