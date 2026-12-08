# Unreal Engine 5.7 profiling and optimization handoff

This document defines the native implementation counterpart to the shared browser/Capacitor optimizations. The current Unreal project is a source scaffold with a Chaos vehicle pawn and World Partition streaming source; it is not yet a complete port of the browser gameplay systems. Do not describe browser-side JavaScript changes as changes to Unreal's native runtime.

## Required UE equivalents

| Shared runtime behavior | Unreal 5.7 implementation |
|---|---|
| Reused suspension contact records and normals | Keep fixed-size per-wheel contact/suspension state on the vehicle movement component; reuse TArray capacity or fixed-size TStaticArray storage in Tick. Avoid per-wheel heap allocations, temporary filtered arrays and normal-object construction. |
| Traffic collision broad phase | Use Chaos/scene query filters and simple bounds before detailed overlap/impact response. Avoid ticking distant traffic actors; use lane-agent data for mid/far traffic. |
| Native mobile traffic caps | Translate platform budgets into UE Device Profiles and scalability settings; use actor relevance/activation and World Partition HLOD rather than merely hiding all distant actors. |
| Bounded district streaming | Use World Partition streaming sources, HLOD and async asset loading; keep road collision and navigation ready before optional façade/signage assets. |
| Runtime frame/subsystem profile | Capture Game Thread, Render Thread, RHI/GPU, Chaos, World Partition/streaming and memory with Unreal Insights. |

## Repeatable capture route

1. Use a Development or Test build on the actual target device, not the editor viewport alone.
2. Warm up for 60 seconds, then capture at least three 3-minute passes through the same route.
3. Repeat with dense traffic, a traffic impact/debris event, rain, snow, a car meet and multiple district transitions.
4. Record resolution, scalability preset, dynamic-resolution range, driver/OS, device temperature and power mode.
5. Capture Unreal Insights CPU/GPU/frame/load-time traces. Use stat unit, stat game, stat gpu, stat chaos and stat streaming during focused investigations where the platform supports them.
6. Report median/P95/P99 frame time, Game Thread, Render Thread, GPU time, Chaos time, draw calls, triangles, resident texture memory, streaming I/O, hitch count and thermal state.

## Budgets and interpretation

- 60 FPS requires a sustained 16.67 ms frame budget; 30 FPS requires 33.33 ms.
- Do not add Game Thread, Render Thread and GPU times together; they overlap in a pipelined renderer. Identify the limiting stage.
- Treat shader compilation, first-use asset loads and editor-only work separately from warmed gameplay, but keep their hitch impact visible in a separate startup/transition report.
- Use the constrained platform profile (including Series S and handheld/mobile modes) as a separate validation target. Do not infer console performance from the PC editor.
- Do not claim a platform target is met until repeated hardware traces and a thermal soak support it.

## Current integration boundary

The JavaScript suspension allocation reduction and traffic broad phase are shared by browser, Android and iOS builds because those targets package the same Vite runtime. Unreal uses Chaos and native C++; the equivalent optimization work must be implemented in the native movement/traffic systems and validated with Unreal Insights. Console SDK access, devkits, certification and native performance captures remain separate requirements.
