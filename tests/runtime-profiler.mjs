import assert from 'node:assert/strict';
import { createRuntimeProfiler } from '../src/runtime-profiler.js';

const profiler = createRuntimeProfiler(30);
assert.equal(profiler.snapshot().counters.trafficCollisionHits, 0, 'untriggered collision hits must be explicit');
assert.equal(profiler.snapshot().counters.trafficCollisionCandidates, 0, 'untriggered broadphase candidates must be explicit');
for (const value of [10, 20, 30, 40]) profiler.recordFrame(value);
profiler.recordPhase('traffic', 1.25);
profiler.recordPhase('traffic', 2.25);
profiler.recordPhase('collision', .5);
profiler.recordPhase('streaming', 3);
profiler.recordPhase('render', 4);
profiler.increment('trafficVehiclesUpdated', 12);
profiler.increment('trafficCollisionTests', 12);
profiler.increment('trafficCollisionHits', 1);

let snapshot = profiler.snapshot();
assert.equal(snapshot.frames.samples, 4);
assert.equal(snapshot.frames.p50Ms, 20);
assert.equal(snapshot.frames.p95Ms, 40);
assert.equal(snapshot.frames.meanMs, 25);
assert.equal(snapshot.frames.worstMs, 40);
assert.equal(snapshot.phases.traffic.samples, 2);
assert.equal(snapshot.phases.traffic.lastMs, 2.25);
assert.ok(snapshot.phases.traffic.emaMs > 1.25 && snapshot.phases.traffic.emaMs < 2.25);
assert.equal(snapshot.phases.collision.samples, 1);
assert.equal(snapshot.phases.streaming.samples, 1);
assert.equal(snapshot.phases.render.samples, 1);
assert.equal(snapshot.counters.trafficVehiclesUpdated, 12);
assert.equal(snapshot.counters.trafficCollisionHits, 1);
profiler.recordFrame(9, 'android');
profiler.recordFrame(13, 'ios');
snapshot = profiler.snapshot();
assert.equal(snapshot.platforms.web.samples, 4, 'web frame window must be separate');
assert.equal(snapshot.platforms.android.p50Ms, 9, 'Android frame window must retain its own samples');
assert.equal(snapshot.platforms.ios.p50Ms, 13, 'iOS frame window must retain its own samples');
assert.equal(snapshot.phases.pedestrian.samples, 0);
assert.equal(snapshot.phases.effects.samples, 0);

for (let i = 0; i < 40; i++) profiler.recordFrame(16);
snapshot = profiler.snapshot();
assert.equal(snapshot.frames.samples, 30, 'frame history must stay bounded');
assert.equal(snapshot.frames.meanMs, 16, 'rolling mean must only include the retained window');
assert.equal(snapshot.frames.p95Ms, 16);
assert.equal(snapshot.frames.worstMs, 40, 'worst frame is retained as a lifetime maximum');

console.log('RUNTIME PROFILER RING BUFFER, PHASE TIMING AND PERCENTILE TESTS PASSED');
