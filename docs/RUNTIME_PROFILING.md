# Runtime profiling protocol

This profiler measures browser-side frame pacing, selected CPU phases, and (when supported by a real WebGL2 GPU driver) asynchronous GPU execution time. It is instrumentation, not a claim that the game meets 60 FPS.

## What is measured

- **Frame interval:** rolling P50/P95/P99 and mean over the most recent 300 animation-frame intervals. Worst frame and count above 50 ms are lifetime values for the current page session.
- **Traffic:** time spent in the traffic simulation update when its adaptive update step runs. It includes vehicle movement and traffic collision broad-phase/narrow-phase work.
- **Collision:** player swept-footprint road/building queries and the damage-processing path when a traffic collision actually occurs. A low sample count means few collision events were exercised; do not treat it as a representative collision benchmark.
- **Streaming:** time spent in `openWorld.update()`, which updates the 16-chunk expressway/district world. District visibility refreshes record transition count, last/max refresh duration, and asset queue/load state. The GLB streamer reports estimated resident texture and geometry bytes, peak estimates, cache bytes, and recent load-latency P50/P95/max. The 15x15 free-roam street grid is a bounded static grid with LOD/crowd updates, not the same district-streaming path.
- **Render CPU:** CPU time spent submitting the Three.js renderer or post-processing composer call. The Japanese neon lobby uses the same render phase profiler, a dedicated showroom scene, its own frame-time sampler and adaptive pixel-ratio governor. World simulation is paused while the lobby is active; showroom texture/shader warmup is included in the initial loading gate.
- **Screen frame pacing:** each rendered frame is also assigned to a screen window (`gameplay`, `lobby`, `garage`, `shop`, `rider-store`, `car-meet`, `loading`, or `hardware-scan`). `runtimeProfile.screens` exposes independent rolling P50/P95/P99/mean/worst frame intervals, so overlays and non-driving screens can be compared without mixing their samples into a single screen bucket. The overall and platform frame windows remain available.
- **GPU frame workload:** asynchronous `EXT_disjoint_timer_query_webgl2` time spanning the frame's GPU commands, including shadow refreshes, reflection-probe faces, texture uploads, the scene render and post-processing composer. Samples are discarded when the driver reports a disjoint event. Unsupported drivers and software-rendered CI report `supported: false`; they are never replaced with a CPU-time estimate.
- **Reflection probes:** the lobby/shop cubemaps capture one face at a time and share a per-frame capture gate. Lobby intervals are 24 frames on desktop and 36 on mobile; shop intervals are 18 and 30 frames. Both yield when the smoothed frame time exceeds 16 ms. `reflectionCaptureMetrics.memoryEstimateBytes` estimates RGBA8 color storage for six faces plus a full mip chain: about 11 MiB across the four desktop probes (128/128/256/512) and 224 KiB on mobile (32/32/32/64). This excludes depth buffers, render-target overhead and driver allocations. Per-probe `lastCpuSubmitMs` measures JavaScript/driver submission time only; use `gpuTiming` for actual GPU frame time when the timer-query extension is supported.

The snapshot also includes traffic vehicles updated, traffic collision tests/hits, player sweep queries, district stream updates and free-roam grid frames. GPU data is exposed separately as `window.__tnrDiagnostics().gpuTiming`, including support status, pending queries and P50/P95/P99/mean/worst GPU milliseconds. Frame windows are split by runtime platform (`web`, `android`, `ios`) so samples from one target do not contaminate another. Pedestrian/crowd and street-effect update phases are timed separately.

## Browser capture

1. Run `npm install` and `npm run dev`, then open the game in a desktop Chromium browser.
2. Open DevTools Console and enter `window.__tnrDiagnostics().runtimeProfile`.
3. Capture a lobby baseline first, including the showroom idle state, garage, parts-exchange shop, rider store and car-meet overlays. Inspect `runtimeProfile.screens` after each screen has rendered for at least 300 frames. Then warm the driving world for at least 60 seconds before collecting a gameplay baseline.
4. Capture a free-roam baseline, then drive in dense traffic with rain/snow, collisions, and a car meet active. Record the broad-phase candidate count, narrow-phase test count and actual hit count; a low hit count is not a failure, but it means damage/debris was not exercised.
5. Press **M** to switch to the expressway/district-chunk world. Drive through several district transitions and capture another snapshot. Compare transition refresh max/P95 behavior, asset load latency, estimated resident texture bytes, geometry bytes, and cache budget.
6. Repeat each scenario three times. On Android and iOS, collect snapshots from the actual native app separately; include device model, OS version, GPU, resolution, quality preset, battery/low-power state and thermal state. Do not infer mobile performance from desktop emulation or CI.

CI also captures the shop stage with the shared WebGL canvas visible and hidden, decodes both screenshots, and requires a meaningful pixel difference plus neon-colored changed pixels. This proves that the live 3D preview is contributing visible pixels rather than only existing as a DOM/canvas element. Screenshot artifacts are uploaded as `reflection-browser-captures`.\n\nThe profile is session-local. Reloading the page resets its rolling samples and counters.

## Reading results

- 60 FPS requires a frame interval of 16.67 ms; 30 FPS requires 33.33 ms.
- Use P95 and P99 as well as the mean. A good average can hide severe hitches.
- Compare traffic, collision, streaming, pedestrian, effects and render phase EMA/max values across the same device and settings. Record the lobby's own P50/P95/P99 frame intervals and adaptive pixel ratio separately from driving-world samples; the showroom has fewer simulation workloads and should not be treated as a road-scene benchmark.
- Platform windows are separate rolling 300-frame samples. A zero-sample platform means that platform has not been run in this page session; web samples do not stand in for Android or iOS.
- Texture residency is an estimate from unique GLTF geometry buffers and image dimensions (RGBA bytes with a mip overhead approximation). It is not a driver-reported GPU allocation measurement; browser tooling or platform GPU profilers are required for exact residency.
- If render CPU time is low but GPU query time is high, investigate fill rate, shader cost, shadows, reflections, overdraw and resolution. If GPU queries are unavailable, use browser GPU tooling or Unreal Insights; do not infer GPU time from CPU submission.
- If traffic time rises with active vehicles, inspect update cadence, candidate counts and geometry/animation work before reducing world population. The current cadence optimization retains the full authored traffic population; its CPU budget comes from fewer AI/collision updates, not hidden cars.
- If streaming time spikes at district boundaries, inspect asset load queue depth, resident bytes, chunk visibility refreshes and recycled chunk counts.

## CI limitation

GitHub Actions browser smoke tests use Chromium with SwiftShader software rendering. The recorded frame intervals from that environment are useful for startup/regression coverage only; they are **not** a GPU performance benchmark and must not be compared with the desktop RTX 5080 target. CI also does not provide an accurate GPU timestamp query for Three.js render completion. One successful SwiftShader run showed a 2.8 s CPU submission for the first lobby cubemap face, likely dominated by software-renderer initialization; this is not GPU time and must not be extrapolated to physical devices.

## Historical CI-only sample (commit a37da7a)

A prior browser smoke profile on commit `a37da7a` collected 54 frame samples in Chromium Headless Shell using SwiftShader. This is a historical diagnostic, not the current audit baseline:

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
