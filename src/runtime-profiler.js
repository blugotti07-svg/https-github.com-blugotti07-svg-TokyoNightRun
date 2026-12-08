const PHASES = Object.freeze(['traffic', 'collision', 'streaming', 'pedestrian', 'effects', 'render']);
const PLATFORM_NAMES = Object.freeze(['web', 'android', 'ios']);
const SCREEN_NAMES = Object.freeze(['gameplay', 'lobby', 'garage', 'shop', 'rider-store', 'car-meet', 'loading', 'hardware-scan']);

export function createRuntimeProfiler(capacity = 300) {
  const requestedCapacity=Number(capacity);
  const size=Math.max(30,Math.min(3600,Math.floor(Number.isFinite(requestedCapacity)&&requestedCapacity>0?requestedCapacity:300)));
  const frameSamples = new Float32Array(size);
  const platformSamples = Object.fromEntries(PLATFORM_NAMES.map(name => [name, new Float32Array(size)]));
  const platformCounts = Object.fromEntries(PLATFORM_NAMES.map(name => [name, 0]));
  const screenSamples = Object.fromEntries(SCREEN_NAMES.map(name => [name, new Float32Array(size)]));
  const screenCounts = Object.fromEntries(SCREEN_NAMES.map(name => [name, 0]));
  const phases = Object.fromEntries(PHASES.map(name => [name, { lastMs: 0, emaMs: 0, maxMs: 0, samples: 0 }]));
  const counters = Object.assign(Object.create(null), {
    trafficVehiclesUpdated: 0, trafficCollisionCandidates: 0, trafficCollisionTests: 0,
    trafficCollisionHits: 0, playerSweepQueries: 0, districtStreamUpdates: 0,
    districtTransitionCount: 0, freeRoamGridFrames: 0
  });
  let frameIndex = 0, frameSampleCount = 0, frameTotalMs = 0, frameMaxMs = 0, framesOver50Ms = 0;

  function recordFrame(value, platform = 'web', screen = 'gameplay') {
    const ms = Number.isFinite(value) ? Math.max(0, value) : 0;
    if (frameSampleCount === size) frameTotalMs -= frameSamples[frameIndex];
    else frameSampleCount++;
    frameSamples[frameIndex] = ms;
    frameIndex = (frameIndex + 1) % size;
    frameTotalMs += ms;
    frameMaxMs = Math.max(frameMaxMs, ms);
    if (ms > 50) framesOver50Ms++;
    const key = PLATFORM_NAMES.includes(platform) ? platform : 'web';
    platformSamples[key][(platformCounts[key]++) % size] = ms;
    const screenKey = SCREEN_NAMES.includes(screen) ? screen : 'gameplay';
    screenSamples[screenKey][(screenCounts[screenKey]++) % size] = ms;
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

  function summarize(samples, count) {
    const length = Math.min(size, count);
    const ordered = Array.from(samples.subarray(0, length)).sort((a, b) => a - b);
    const percentile = fraction => ordered.length
      ? ordered[Math.min(ordered.length - 1, Math.max(0, Math.ceil(ordered.length * fraction) - 1))]
      : 0;
    const mean = ordered.length ? ordered.reduce((sum, sample) => sum + sample, 0) / ordered.length : 0;
    return { samples: ordered.length, p50Ms: Number(percentile(.5).toFixed(2)),
      p95Ms: Number(percentile(.95).toFixed(2)), p99Ms: Number(percentile(.99).toFixed(2)),
      meanMs: Number(mean.toFixed(2)), worstMs: Number((ordered.at(-1) || 0).toFixed(2)) };
  }

  function snapshot() {
    const ordered = Array.from(frameSamples.subarray(0, frameSampleCount)).sort((a, b) => a - b);
    const phaseSnapshot = {};
    for (const name of PHASES) {
      const phase = phases[name];
      phaseSnapshot[name] = { lastMs: Number(phase.lastMs.toFixed(3)),
        emaMs: Number(phase.emaMs.toFixed(3)), maxMs: Number(phase.maxMs.toFixed(3)), samples: phase.samples };
    }
    const platforms = {};
    for (const name of PLATFORM_NAMES) platforms[name] = summarize(platformSamples[name], platformCounts[name]);
    const screens = {};
    for (const name of SCREEN_NAMES) screens[name] = summarize(screenSamples[name], screenCounts[name]);
    return {
      windowCapacity: size,
      frames: { ...summarize(frameSamples, frameSampleCount), worstMs: Number((frameMaxMs || ordered.at(-1) || 0).toFixed(2)), over50Ms: framesOver50Ms },
      platforms, screens, phases: phaseSnapshot, counters: { ...counters }
    };
  }

  return Object.freeze({ recordFrame, recordPhase, increment, snapshot });
}
