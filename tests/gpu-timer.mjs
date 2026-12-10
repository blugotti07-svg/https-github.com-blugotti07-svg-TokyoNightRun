import assert from 'node:assert/strict';
import { createGpuTimer } from '../src/gpu-timer.js';

function mockGl({ disjoint = false } = {}) {
  let active = null;
  let nextId = 0;
  const results = new Map();
  const gl = {
    QUERY_RESULT_AVAILABLE: 0x8867,
    QUERY_RESULT: 0x8866,
    createQuery() { const query = { id: ++nextId }; results.set(query, { available: false, value: 0 }); return query; },
    deleteQuery(query) { results.delete(query); },
    beginQuery(_target, query) { active = query; },
    endQuery() { active = null; },
    getQueryParameter(query, parameter) {
      const record = results.get(query);
      return parameter === gl.QUERY_RESULT_AVAILABLE ? record.available : record.value;
    },
    getParameter() { return disjoint; },
    getExtension(name) {
      return name === 'EXT_disjoint_timer_query_webgl2'
        ? { TIME_ELAPSED_EXT: 0x88BF, GPU_DISJOINT_EXT: 0x8FBB } : null;
    },
    completeAll(milliseconds) {
      for (const record of results.values()) { record.available = true; record.value = milliseconds * 1e6; }
    },
    get pendingCount() { return results.size; }
  };
  return gl;
}

const gl = mockGl();
const timer = createGpuTimer(gl);
assert.equal(timer.snapshot().supported, true);
assert.equal(timer.begin(), true);
timer.end();
assert.equal(timer.snapshot().samples, 0, 'GPU queries must not block waiting for results');
gl.completeAll(12.5);
timer.poll();
const measured = timer.snapshot();
assert.equal(measured.samples, 1);
assert.equal(measured.p50Ms, 12.5);
assert.equal(measured.p95Ms, 12.5);
assert.equal(measured.pending, 0);

const unsupported = createGpuTimer({ getExtension: () => null });
assert.equal(unsupported.begin(), false);
assert.equal(unsupported.snapshot().supported, false);

const disjointGl = mockGl();
const disjointTimer = createGpuTimer(disjointGl);
disjointTimer.begin();
disjointTimer.end();
disjointGl.getParameter = () => true;
disjointTimer.poll();
assert.equal(disjointTimer.snapshot().pending, 0, 'disjoint GPU timing queries must be discarded');

console.log('GPU timer asynchronous sampling tests passed');
