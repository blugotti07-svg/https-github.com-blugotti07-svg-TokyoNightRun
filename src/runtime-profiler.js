const PHASES = Object.freeze(['traffic', 'collision', 'streaming', 'render']);

export function createRuntimeProfiler(capacity = 300) {
  const frameSamples = new Float32Array(Math.max(30, Math.floor(capacity)));
  const phases = Object.fromEntries(PHASES.map(name => [name, { lastMs: 0, emaMs: 0, maxMs: 0, samples: 0 }]));
  const counters = Object.assign(Object.create(null), {
    trafficVehiclesUpdated: 0,
    trafficCollisionCandidates: 0,
    trafficCollisionTests: 0,
    trafficCollisionHits: 0,
    playerSweepQueries: 0,
    districtStreamUpdates: 0,
    freeRoamGridFrames: 0
  });
  let frameIndex = 0;
  let frameSampleCount = 0;
  let frameTotalMs = 0;
  let frameMaxMs = 0;
  let framesOver50Ms = 0;

  function recordFrame(value) {
    const ms = Number.isFinite(value) ? Math.max(0, value) : 0;
    if (frameSampleCount === frameSamples.length) frameTotalMs -= frameSamples[frameIndex];
    else frameSampleCount++;
    frameSamples[frameIndex] = ms;
    frameIndex = (frameIndex + 1) % frameSamples.length;
    frameTotalMs += ms;
    frameMaxMs = Math.max(frameMaxMs, ms);
    if (ms > 50) framesOver50Ms++;
  }

  function recordPhase(name, value) {
    const phase = phases[name];
    if (!phase) return;
    const ms = Number.isFinite(value) ? Math.max(0, value) : 0;
    phase.lastMs = ms;
    phase.emaMs = phase.samples ? phase.emaMs * .9 + ms * .1 : ms;
    phase.maxMs = Math.max(phase.maxMs, ms);
    phase.samples++;
  }

  function increment(name, amount = 1) {
    if (!name) return;
    counters[name] = (counters[name] || 0) + (Number.isFinite(amount) ? amount : 0);
  }

  function percentile(sorted, fraction) {
    if (!sorted.length) return 0;
    return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * fraction) - 1))];
  }

  function snapshot() {
    const ordered = Array.from(frameSamples.subarray(0, frameSampleCount)).sort((a, b) => a - b);
    const phaseSnapshot = {};
    for (const name of PHASES) {
      const phase = phases[name];
      phaseSnapshot[name] = {
        lastMs: Number(phase.lastMs.toFixed(3)),
        emaMs: Number(phase.emaMs.toFixed(3)),
        maxMs: Number(phase.maxMs.toFixed(3)),
        samples: phase.samples
      };
    }
    return {
      windowCapacity: frameSamples.length,
      frames: {
        samples: frameSampleCount,
        p50Ms: Number(percentile(ordered, .50).toFixed(2)),
        p95Ms: Number(percentile(ordered, .95).toFixed(2)),
        p99Ms: Number(percentile(ordered, .99).toFixed(2)),
        meanMs: Number((frameSampleCount ? frameTotalMs / frameSampleCount : 0).toFixed(2)),
        worstMs: Number(frameMaxMs.toFixed(2)),
        over50Ms: framesOver50Ms
      },
      phases: phaseSnapshot,
      counters: { ...counters }
    };
  }

  return Object.freeze({ recordFrame, recordPhase, increment, snapshot });
}
