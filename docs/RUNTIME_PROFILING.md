# Runtime profiling protocol

This profiler measures browser-side frame pacing and selected CPU phases. It is instrumentation, not a claim that the game meets 60 FPS.

## What is measured

- **Frame interval:** rolling P50/P95/P99 and mean over the most recent 300 animation-frame intervals. Worst frame and count above 50 ms are lifetime values for the current page session.
- **Traffic:** time spent in the traffic simulation update when its adaptive update step runs. It includes vehicle movement and traffic collision broad-phase/narrow-phase work.
- **Collision:** player swept-footprint road/building queries and the damage-processing path when a traffic collision actually occurs. A low sample count means few collision events were exercised; do not treat it as a representative collision benchmark.
- **Streaming:** time spent in `openWorld.update()`, which updates the 16-chunk expressway/district world. District visibility refreshes record transition count, last/max refresh duration, and asset queue/load state. The GLB streamer reports estimated resident texture and geometry bytes, peak estimates, cache bytes, and recent load-latency P50/P95/max. The 15x15 free-roam street grid is a bounded static grid with LOD/crowd updates, not the same district-streaming path.
- **Render:** CPU time spent submitting the Three.js renderer or post-processing composer call. GPU completion time is not measured by this CPU timer.

The snapshot also includes traffic vehicles updated, traffic collision tests/hits, player sweep queries, district stream updates and free-roam grid frames. Frame windows are split by runtime platform (`web`, `android`, `ios`) so samples from one target do not contaminate another. Pedestrian/crowd and street-effect update phases are timed separately.

## Actual GPU timing on a Windows desktop

The game now attempts non-blocking WebGL2 GPU elapsed-time queries through
`EXT_disjoint_timer_query_webgl2`. The query wraps the primary scene render
(or the active post-processing composer), not JavaScript simulation, reflection
probe captures, browser compositing, or display scan-out. Results are collected
asynchronously; the game never calls `gl.finish()` to force the GPU to wait.
Disjoint samples are discarded. If the browser/driver does not expose the
extension, `gpuTiming.supported` is false and the GPU time is unavailable.

For a real desktop sample, use the normal Windows Edge installation with hardware
acceleration enabled (do not use a remote desktop session or a software-rendered
CI runner). Open the game, wait until the city and textures finish loading, then
warm up for 60 seconds. Press **F10** in-game to open the performance overlay. It now
shows the actual WebGL adapter name, measured GPU P50/P95 (when the driver exposes
the timer-query extension), frame percentiles, CPU phases, draw calls, and resolution.
You can also inspect the structured report in Edge DevTools Console:

```js
({
  gpu: window.__tnrDiagnostics().gpuTiming,
  device: window.__tnrDiagnostics().performanceSystems,
  frame: window.__tnrDiagnostics().runtimeProfile.frames,
  phases: window.__tnrDiagnostics().runtimeProfile.phases,
  scene: window.__tnrDiagnostics().gpuResources
})
```

Capture one run at 1920x1080 and one at 2560x1440 if the display supports it.
Keep the same quality preset and repeat the same route for three 60-second
captures: normal dry traffic, dense traffic with rain, and free-roam district
streaming. Record the GPU renderer string, resolution, quality preset, GPU P50/P95,
frame P50/P95/P99, CPU phase times, draw calls and triangles. A GPU P95 below
16.67 ms is a useful 60 Hz rendering target, but the full frame P95 must also
remain below 16.67 ms to sustain 60 FPS. Share the captured object for analysis;
do not treat one short startup run as a benchmark.

## Browser capture

1. Run `npm install` and `npm run dev`, then open the game in a desktop Chromium browser.
2. Open DevTools Console and enter `window.__tnrDiagnostics().runtimeProfile`.
3. Warm the game for at least 60 seconds before collecting a baseline.
4. Capture a free-roam baseline, then drive in dense traffic with rain/snow, collisions, and a car meet active. Record the broad-phase candidate count, narrow-phase test count and actual hit count; a low hit count is not a failure, but it means damage/debris was not exercised.
5. Press **M** to switch to the expressway/district-chunk world. Drive through several district transitions and capture another snapshot. Compare transition refresh max/P95 behavior, asset load latency, estimated resident texture bytes, geometry bytes, and cache budget.
6. Repeat each scenario three times. On Android and iOS, collect snapshots from the actual native app separately; include device model, OS version, GPU, resolution, quality preset, battery/low-power state and thermal state. Do not infer mobile performance from desktop emulation or CI.

The profile is session-local. Reloading the page resets its rolling samples and counters.

## Reading results

- 60 FPS requires a frame interval of 16.67 ms; 30 FPS requires 33.33 ms.
- Use P95 and P99 as well as the mean. A good average can hide severe hitches.
- Compare traffic, collision, streaming, pedestrian, effects and render phase EMA/max values across the same device and settings.
- Platform windows are separate rolling 300-frame samples. A zero-sample platform means that platform has not been run in this page session; web samples do not stand in for Android or iOS.
- Texture residency is an estimate from unique GLTF geometry buffers and image dimensions (RGBA bytes with a mip overhead approximation). It is not a driver-reported GPU allocation measurement; browser tooling or platform GPU profilers are required for exact residency.
- If render CPU time is low but frame intervals are high, investigate GPU-bound work with browser GPU tooling or Unreal Insights after migration.
- If traffic time rises with active vehicles, inspect update cadence, candidate counts and geometry/animation work before reducing world population. The current cadence optimization retains the full authored traffic population; its CPU budget comes from fewer AI/collision updates, not hidden cars.
- If streaming time spikes at district boundaries, inspect asset load queue depth, resident bytes, chunk visibility refreshes and recycled chunk counts.

## CI limitation

GitHub Actions browser smoke tests use Chromium with SwiftShader software rendering. The recorded frame intervals from that environment are useful for startup/regression coverage only; they are **not** a GPU performance benchmark and must not be compared with the desktop RTX 5080 target. CI also does not provide an accurate GPU timestamp query for Three.js render completion.

## Latest CI-only sample

The successful browser smoke profile on commit `a37da7a` collected 54 frame samples in Chromium Headless Shell using SwiftShader:

| Metric | CI sample |
|---|---:|
| Frame P50 | 62.9 ms |
| Frame P95 | 7,546.8 ms |
| Frame P99 / worst | 19,884.2 ms |
| Frame mean | 1,562.67 ms |
| Traffic phase EMA | 0.017 ms |
| Collision phase EMA | 0.035 ms |
| District streaming phase EMA | 0.162 ms |
| Render submission phase EMA | 689.143 ms |
| Traffic collision tests / hits | 281 / 0 |
| Player swept-collision queries | 52 |
| District stream updates | 3 |

No traffic impact occurred in this smoke sample, so the collision phase represents player swept-footprint queries rather than traffic damage/debris processing. The traffic, collision and streaming samples are tiny relative to the software-rendered frame stalls in this CI run. This is a diagnostic of the CI software-rendering environment, **not** an estimate of performance on the RTX 5080 or any target console. The sample count is also too small for a stable percentile baseline, and the smoke scenario mixes startup, driving, menu interactions and scripted controls rather than a steady-state lap. Use the desktop capture procedure above before deciding whether to optimize rendering, simulation or content density on the actual PC.

## Unreal Engine 5.7 follow-up

After the native UE project is built and running on the target PC, capture Unreal Insights traces with Game, Draw and GPU tracks enabled. Profile the same route and scenarios, then compare median/P95/P99 frame times, Game Thread, Render Thread, GPU time, draw calls, triangles, streaming I/O, resident texture memory and hitch count. Keep the 16.67 ms frame budget as a target, not a reported result, until a repeatable hardware capture proves it.
