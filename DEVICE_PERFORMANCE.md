# Tokyo Night Run — mobile hardware strategy

## Separate platform deliverables
- iOS: Capacitor iOS app with Metal-capability probe and iOS thermal / Low Power Mode policy.
- Android: Capacitor Android app with SoC identification, thermal policy and planned ADPF / Game Mode integration.
- PC/Web: existing browser build remains independent.

The game content is shared, but runtime selects different platform-specific budgets and native telemetry. This is not a single generic mobile preset.

## Apple iPhone hardware (2019–2026)
Use native Metal feature detection (MTLDevice.supportsFamily) and available memory rather than brittle model-name tables. The iOS native bridge also reports device identifier, processor counts, physical memory, ProcessInfo.thermalState, and Low Power Mode. Capability tiers determine resolution, shadows, traffic, particles and reflection budgets. This accommodates A-series generations and future iPhones without guessing unsupported features.

## Android hardware
Record manufacturer, model, Build.SOC_MODEL, hardware, ABI and thermal status. Snapdragon/Adreno, Google Tensor and other Android devices must be benchmarked separately, but runtime quality selection is based on measured GPU/API capabilities and thermal behavior rather than brand assumptions. The native Android adapter is the starting point for Android Dynamic Performance Framework (ADPF), Performance Hint and Game Mode integration. Android native plugin registration and ADPF are not complete yet, so the browser/WebView benchmark remains the active fallback.

## First-launch hardware benchmark
The app runs a local WebGL shader benchmark and short JavaScript CPU throughput test on first launch. It also reads browser-exposed logical-core, memory-class, display and pixel-ratio hints. It uses the native thermal/low-power profile when a Capacitor bridge is registered. The result is cached locally; no hardware data is uploaded. See HARDWARE_SCAN.md for score policy and the important limits of browser hardware access.

## CPU/GPU headroom
A 60 FPS frame cadence is 16.67 ms. Reserve approximately 15% of measured CPU/GPU execution capacity, aiming for no more than 14.17 ms of actual workload when platform profiling exposes that measurement. The OS always owns scheduling and thermal policy; the game cannot reserve a literal percentage of hardware or prevent notifications. When the device warms up, reduce expensive effects proactively.

## Validation matrix
- iOS: oldest supported iPhone in intended 2019–2026 range, a mid-generation device, and current flagship; test Low Power Mode and all thermal states.
- Android: Google Tensor Pixel, Snapdragon flagship, Snapdragon mid-range, and a lower-tier device; test Vulkan/GLES paths, thermal headroom and Game Mode.
- Run 15-minute free-roam and traffic-heavy sessions; capture average FPS, 1% lows, CPU frame time, GPU frame time, memory, power and thermal state.
- The 60 FPS goal is a target, not a verified guarantee until physical-device runs pass.


## Mobile frame-pacing and memory safeguards (December 2026)
- The 16 streamed district chunks use 512×1024 facade textures on mobile rather than 1024×2048 desktop textures; mobile sidewalk maps are 512×512. This reduces the resident facade texture payload by about 75% before mipmaps.
- Mobile district props/buildings do not cast into the main shadow map; the player car and a sparse landmark subset retain the shadow budget. Expressway point lights are thinned while emissive lamp heads and pavement pools remain.
- Dynamic six-face cubemap capture is disabled on mobile. The car and wet surfaces use the procedural sky environment map for stable image-based reflections without recurring extra scene renders.
- Mobile traffic is capped at 18 active vehicles, with 64 instanced free-roam pedestrians. Actual traffic count and particle budgets reduce further on lower-memory, lower-core-count, low-power or thermally constrained devices.
- Vehicle HUD DOM updates are throttled to a readable 13–20 Hz rather than writing styles/text every rendered frame. Adaptive resolution only reallocates the drawing buffer when the pixel ratio actually changes.
- Off-road building collision checks use a 20×20 spatial broadphase instead of scanning every building bound each frame.
- The player and traffic body shells use denser lofted cross-sections for smoother aerodynamic silhouettes. These are procedural geometry, not authored production-car meshes.
- Mobile performance remains a target until physical iPhone/Android profiling is complete. Native iOS Metal-family/thermal reporting only becomes active after the Swift plugin is added to and registered in the generated Capacitor iOS project.

- Repeated ornamental geometry is batched: all koi ponds/fish use nine instanced draws (formerly up to 104), neon bar frontage uses six instanced draws, expressway puddles use one, and all 18 gravel-truck wheels use two. Animated instance buffers use dynamic GPU usage hints.
