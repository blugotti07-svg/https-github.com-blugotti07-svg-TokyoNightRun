# Native Unreal runtime profiling protocol

Tokyo Night Run is a native Unreal Engine 5.7 application. This protocol covers packaged Windows, Android and iOS builds and approved console development builds. Browser, WebGL, DevTools, Vite and HTML profiling are not game-runtime workflows.

## Performance targets

Treat these as budgets to validate, not achieved results:

- Desktop PC: 60 FPS target (16.67 ms frame); capture at 1920x1080 and 2560x1440 on the RTX 5080-class target.
- Mobile: establish per-device 30/60 FPS tiers, preserve thermal and battery headroom, and avoid forcing desktop Lumen settings onto mobile.
- Consoles: profile each approved devkit and device profile independently; do not infer Switch 2, PS5 or Xbox performance from PC results.

## Unreal Insights capture

1. Build and launch the native Development package from the UE 5.7 project. Use a Shipping build only for final performance confirmation after Development profiling.
2. Enable Unreal Insights tracing with CPU, frame, GPU, render-thread, task-graph, load-time and bookmark channels. A typical launch uses `-trace=default,cpu,gpu,frame,bookmark,loadtime`.
3. Warm the same district and route for at least 60 seconds. Record device model, OS, GPU/driver, resolution, quality tier, VSync/frame cap, thermal state and build commit.
4. Capture three repeatable 60-second scenarios: dry traffic; dense traffic with rain and puddles; district-boundary traversal with streaming and crowds.
5. Repeat each scenario three times. Report median/P95/P99 frame time, Game Thread, Render Thread and GPU time, hitch count, draw calls, triangles, Nanite clusters, visible actors, physics bodies, streaming I/O, texture pool pressure and peak memory.
6. Keep traces and packaged build identifiers together. A startup screenshot or one short run is not a performance benchmark.

## Visual and geometry validation

- Inspect ground and road surfaces at shallow camera angles and during vehicle motion. Confirm no z-fighting, depth-buffer instability, shadow acne or streaming gaps.
- Inspect the sky at horizon, zenith, dawn/night transitions and in rain/snow. Verify exposure, fog density and color grading do not wash out the scene.
- Inspect wet asphalt at grazing angles. Reflections should be roughness-aware and broken by cracks, patches, drains and puddles rather than mirror-like.
- Inspect building facades and roofs from street level and elevated camera angles. Check polygon winding, roof closure, window apertures, collision hulls, LOD/HLOD transitions and Nanite fallback.
- Drive across district boundaries at speed while recording. No building, road collision or essential navigation actor may disappear before its replacement is ready.
- Validate each graphics tier on the actual target GPU/device. A source-contract test cannot establish visual fidelity or frame rate.

## Platform-specific tools

- Windows: Unreal Insights, RenderDoc where appropriate, PIX for supported GPU captures, and vendor GPU tools. Record DX12/SM6 and ray-tracing state.
- Android: Unreal Insights plus Android GPU Inspector and Perfetto; capture thermal throttling, memory pressure and frame pacing on Samsung and Xiaomi/Redmi devices.
- iOS/iPadOS: Xcode Instruments and Metal GPU capture on physical devices. Signing and packaging require the Apple toolchain and developer provisioning.
- Switch 2, PS5 and Xbox Series: use only approved platform SDKs, profiling tools and development kits. Keep each platform's memory, GPU and streaming budgets separate.

## Interpreting results

- A 60 Hz frame budget is 16.67 ms; a 30 Hz budget is 33.33 ms. Judge P95/P99 and hitch counts, not only averages.
- Separate Game Thread, Render Thread and GPU bottlenecks before changing quality settings.
- If GPU time is high, inspect overdraw, translucent glass/fog, shadow cost, reflection method, material complexity, Nanite cluster density and resolution.
- If Game Thread time is high, inspect actor/component counts, Blueprint work, traffic AI cadence, collision queries and procedural generation. Procedural architecture must be generated at construction/cook time, not rebuilt every frame.
- If streaming hitches occur, inspect World Partition cell sizes, HLOD coverage, async asset loads, IO throughput, texture pool over-budget events and collision readiness.
- Track VRAM and system memory across a full district loop. Do not increase texture pools based only on a nominal GPU capacity.

## Evidence boundary

The GitHub CI source-contract suite does not contain Unreal Engine 5.7, licensed console SDKs or target hardware. It can validate source structure and deterministic geometry math, but it cannot compile the Unreal project, render the city, measure GPU time, prove 60 FPS or produce a playable package. Report those items as unverified until a real editor build, packaged-app launch and repeatable hardware capture have passed.
