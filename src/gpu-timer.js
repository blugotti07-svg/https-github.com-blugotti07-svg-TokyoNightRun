const MAX_PENDING_QUERIES = 6;
const SAMPLE_CAPACITY = 300;

export function createGpuTimer(gl) {
  const extension = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2') || null;
  const samples = new Float32Array(SAMPLE_CAPACITY);
  const pending = [];
  let cursor = 0;
  let count = 0;
  let activeQuery = null;
  let invalidatedActiveQuery = false;
  let supported = !!(extension && typeof gl.createQuery === 'function'
    && typeof gl.getQueryParameter === 'function' && typeof gl.getParameter === 'function');

  function safeDelete(query) {
    if (!query) return;
    try { gl.deleteQuery(query); } catch { /* Context may already be lost. */ }
  }

  function clearPending() {
    for (const query of pending) safeDelete(query);
    pending.length = 0;
  }

  function disableAfterContextError() {
    supported = false;
    clearPending();
    if (activeQuery) invalidatedActiveQuery = true;
  }

  function poll() {
    if (!supported) return;
    try {
      if (gl.getParameter(extension.GPU_DISJOINT_EXT)) {
        clearPending();
        if (activeQuery) invalidatedActiveQuery = true;
        return;
      }
      for (let i = pending.length - 1; i >= 0; i--) {
        const query = pending[i];
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) continue;
        const nanoseconds = gl.getQueryParameter(query, gl.QUERY_RESULT);
        safeDelete(query);
        pending.splice(i, 1);
        if (Number.isFinite(nanoseconds) && nanoseconds >= 0) {
          samples[cursor] = nanoseconds / 1e6;
          cursor = (cursor + 1) % SAMPLE_CAPACITY;
          count = Math.min(SAMPLE_CAPACITY, count + 1);
        }
      }
    } catch {
      // Timer diagnostics must never take down the render loop during WebGL context loss.
      disableAfterContextError();
    }
  }

  function begin() {
    if (!supported || activeQuery || pending.length >= MAX_PENDING_QUERIES) return false;
    try {
      activeQuery = gl.createQuery();
      if (!activeQuery) return false;
      invalidatedActiveQuery = false;
      gl.beginQuery(extension.TIME_ELAPSED_EXT, activeQuery);
      return true;
    } catch {
      safeDelete(activeQuery);
      activeQuery = null;
      supported = false;
      return false;
    }
  }

  function end() {
    if (!activeQuery) return;
    const query = activeQuery;
    activeQuery = null;
    try {
      gl.endQuery(extension.TIME_ELAPSED_EXT);
      if (supported && !invalidatedActiveQuery) pending.push(query);
      else safeDelete(query);
    } catch {
      safeDelete(query);
      supported = false;
    } finally {
      invalidatedActiveQuery = false;
    }
  }

  function snapshot() {
    const ordered = Array.from(samples.subarray(0, count)).sort((a, b) => a - b);
    const percentile = fraction => ordered.length
      ? ordered[Math.min(ordered.length - 1, Math.ceil(ordered.length * fraction) - 1)] : 0;
    const mean = ordered.length ? ordered.reduce((sum, value) => sum + value, 0) / ordered.length : 0;
    return {
      supported,
      extension: supported ? 'EXT_disjoint_timer_query_webgl2' : null,
      samples: ordered.length,
      p50Ms: Number(percentile(.5).toFixed(3)),
      p95Ms: Number(percentile(.95).toFixed(3)),
      p99Ms: Number(percentile(.99).toFixed(3)),
      meanMs: Number(mean.toFixed(3)),
      pending: pending.length,
      note: supported ? 'Asynchronous GPU elapsed time for the main scene render; excludes CPU simulation and display/compositor time.' : 'GPU timer query extension unavailable; use a native GPU profiler.'
    };
  }

  return Object.freeze({ poll, begin, end, snapshot });
}
