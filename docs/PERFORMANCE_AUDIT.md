# Tokyo Night Run — performance and startup audit

This document records source-level improvements and the repeatable validation method. It deliberately separates code checks from measured runtime performance.

## Changes in this pass

- Cached high-frequency HUD nodes and throttled speed, gear, nitro and hype presentation updates to 20 Hz. Vehicle simulation and rendering remain on their normal frame cadence.
- Cached district and minimap label nodes; refresh road/district text at 6–7 Hz rather than querying the DOM and rebuilding strings on every rendered frame.
- Preallocated four tire-solver input records and update them in place each frame.
- Reused tire state objects by wheel ID and update the solver summary in place; count saturated wheels during the existing wheel loop rather than spreading/filtering the state map every step.
- Replaced per-frame randomized exhaust scale/color with a deterministic time-based pulse.
- Wrapped reflection capture visibility/environment changes in `try/finally`, so an exception cannot leave the player vehicle hidden or the scene environment changed.
- Kept the completed world reflection texture active after a successful six-face capture; restore the previous environment when a capture fails or is incomplete.
- Synchronized the key directional light's cast-shadow flag with the adaptive shadow budget.
- Reworked startup progress: it is explicitly a staged startup indicator, stops at 92%, and reaches 100% only after the first successful rendered frame. A 60-second watchdog shows a useful error and dismisses the overlay rather than trapping the player indefinitely.
- Added an accessible progressbar value and source-level regression tests.
- The parts market remains a lightweight DOM/SVG showcase; its item cards do not create extra WebGL renderers or Three.js draw calls. The market only rebuilds its six weekly cards when the market is rendered, not in the game loop.

## Frame-time budgets

Use frame time as the primary measure, not just FPS:

| Target | Frame-time budget |
|---|---:|
| 60 FPS | 16.67 ms |
| 30 FPS | 33.33 ms |

The browser prototype's F10 overlay reports smoothed FPS, P95/P99 frame intervals, worst frame, long-frame count, EMA CPU time for traffic/collision/streaming/pedestrian/effects/render, broad-phase candidate/narrow-phase test/hit counts, per-platform P95 windows, district transition timing, estimated district texture/geometry residency, asset load latency, draw calls, triangles, geometry count, texture count and quality tier. The profiler's full 300-frame snapshot is also available from `window.__tnrDiagnostics().runtimeProfile`.

## Repeatable profiling route

Capture the same route and conditions after each change:

1. Start at the Shinjuku expressway spawn and record a stationary baseline.
2. Drive the same high-speed loop through dense traffic.
3. Repeat during heavy rain and during snow.
4. Trigger a car meet, drift smoke, collisions and debris.
5. Cross district boundaries repeatedly to exercise asset streaming.
6. Open the parts market, switch tabs, inspect crate odds, buy a part and open a crate.
7. Repeat after a 15-minute thermal/soak run on target hardware.

Record median, 95th percentile and worst frame time; CPU and GPU frame time where available; draw calls; triangles; texture and geometry counts; JS heap where exposed; district resident bytes; and hitch count. Do not compare a software-rendered CI run as if it were a real GPU benchmark.

## Native mobile traffic budgets

The full authored traffic population remains active and visible across desktop, Android and iOS; native device profiles no longer hide vehicles to meet a `maxTraffic` cap. Traffic AI/collision updates instead follow an elapsed-time cadence with a 30 Hz floor and the adaptive simulation target above it, while accumulated time and travel are applied on each update. Pedestrian/crowd updates use an adaptive 15–20 Hz cadence without reducing the authored pedestrian count. A preallocated distance buffer remains available for budget refresh and LOD selection.

## Traffic collision broad phase

Traffic collision handling now rejects candidates outside a 2.55 m axis-aligned envelope before running the squared-distance narrow-phase check. It also avoids the radial square-root work when a vehicle is on cooldown or player speed is below the collision threshold. The F10 overlay and runtime snapshot distinguish broad-phase candidates, narrow-phase checks and actual impacts so profiling can show whether the filter is effective in a dense traffic scene. The browser smoke test uses a deterministic single-impact probe to verify the counter path; that sanity check is not a representative dense-traffic performance benchmark.

## Cross-platform physics allocation reduction

The shared `src/vehicle-physics.js` suspension solver now preallocates one contact record and normal vector per wheel, reuses each wheel's surface-normal object, tracks support height and surface selection in the existing wheel loop, and mutates a stable step-summary object. This removes the per-step contact array, contact records, cloned normal vectors, filter/reduce/map/sort passes, and summary allocation from the four-wheel suspension hot path.

Because browser, Capacitor Android and Capacitor iOS load the same Vite-built JavaScript runtime, this source change is shared by those targets. It is not a patch to Unreal Engine's native Chaos implementation; the Unreal port must implement and profile equivalent scratch-state reuse in its own native vehicle/suspension code. No frame-rate improvement is claimed until measured on target hardware.

## Runtime instrumentation

The browser runtime now exposes `window.__tnrDiagnostics().runtimeProfile` with a bounded 300-frame sample window, P50/P95/P99/mean/worst frame intervals, separate web/Android/iOS frame windows, traffic/collision/streaming/pedestrian/effects/render phase timings, and traffic/collision counters. Traffic and pedestrian cadence follows the adaptive simulation rate using elapsed-time accumulators; the pedestrian population is not culled by this cadence change. Collision scuffs reuse a fixed 180-mesh pool, while glass crack overlays and shard debris reuse shared geometry, materials and pooled shard records. The browser smoke test asserts that the phase samplers and platform attribution are present and prints a profile snapshot to the Actions log.

The district asset streamer reports estimated GLTF texture and geometry residency, peak estimates, cache bytes and recent load-latency P50/P95/max. District visibility refreshes record transition count and last/max refresh duration. Texture estimates are based on decoded image dimensions and buffer sizes, not driver-reported GPU allocation. Use [docs/RUNTIME_PROFILING.md](RUNTIME_PROFILING.md) for the exact capture procedure and interpretation limits. The CI profile uses SwiftShader and must not be used as a desktop GPU benchmark. The render phase is CPU submission time, not GPU completion time. The streaming phase measures the expressway district-chunk updater; free-roam uses a bounded static city grid with LOD and is reported separately.

## Unreal Engine 5.7 profiling

The Unreal project is a separate native foundation; the browser optimizations do not automatically optimize its renderer or content. Use a repeatable packaged Development build and Unreal Insights on each approved target device. Start with `stat unit`, `stat gpu`, `stat streaming` and `stat memory`, then capture Unreal Insights traces to identify whether the Game Thread, Draw/Render Thread, GPU, streaming or memory is limiting the frame. Test packaged builds rather than relying only on Play-In-Editor.

At 60 FPS, the total frame budget is 16.67 ms; at 30 FPS it is 33.33 ms. Measure CPU and GPU separately and leave headroom for worst-case traffic, weather, collisions and district transitions.

## Current verification boundary

The new Node regression checks validate source contracts and deterministic logic. The browser smoke test validates first-frame startup and game diagnostics in Chromium/SwiftShader. SwiftShader is a software renderer and is not evidence of RTX 5080, console or handheld frame rates.

No measured FPS improvement, console build, Unreal Editor compile, retail-console certification, or thermal qualification is claimed until those tests are run on the actual target hardware.
