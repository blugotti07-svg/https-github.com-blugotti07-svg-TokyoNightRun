# Adaptive Rendering and Vehicle Detail

Tokyo Night Run now has a first-pass adaptive renderer for its procedural browser build. The goal is a stable 60 FPS target with a 15% workload reserve (about 14.17 ms of game work inside a 16.67 ms frame). This is a profiling target, not a guarantee or an OS-enforced CPU/GPU reservation.

## Rendering systems

| System | Adaptive behavior |
| --- | --- |
| City rendering | Procedural building facade detail is distance-culled while the main building silhouettes remain visible. |
| Building detail | Window meshes are hidden at longer distances and restored as the player approaches. Shared facade geometry uses a desktop-only hero tier inside 88 m, with high/medium/low tiers farther out; mobile uses a tighter 52 m hero radius and shorter high/medium ranges. |
| Cars | Player body uses a bevelled extruded mesh; metallic clearcoat and the environment map create image-based reflections. |
| Dynamic vehicle LOD | Wheel tread and spoke detail, plus traffic-car secondary meshes, are hidden at distance and restored nearby. |
| Reflections | The procedural environment map now includes a neon Tokyo skyline, window bands and horizon glow. Paint and glass environment intensity scale with the hardware budget. This is image-based environment reflection, not ray tracing or screen-space reflections. |
| First-run hardware scan | A local WebGL shader benchmark, CPU throughput sample, browser memory/core/display hints and optional registered native telemetry recommend the first preset. The result is cached locally and never uploaded. |
| Hardware-specific quality | The benchmark sets a measured render-pixel cap, shadow budget, traffic/particle limits and adaptive tier. Native thermal/low-power telemetry is used only when the Capacitor plugin is registered. |
| Traffic | Full authored traffic remains active within the camera-visible range; AI cadence adapts to CPU headroom rather than reducing visible population. |
| Adaptive AI density | Traffic updates can run every other frame under pressure; pedestrian simulation is reduced to a lower update cadence on lower budgets. |
| Weather | Rain and snow particle draw ranges are reduced based on hardware tier and sustained frame time. |
| Adaptive particle counts | Sakura petals, rain and snow use active draw/update counts instead of always processing their full particle sets. |
| Shadows | Shadow maps are disabled on mobile profiles that do not advertise support and when the adaptive budget is under pressure. |
| GPU-dependent resolution | Five presets make large changes to render scale, shadows, anisotropy, reflections, lighting, weather and detail distance. Adaptive pixel-ratio scaling steps down under sustained load and recovers cautiously. Visual preference tolerates lower FPS longer; smooth preference reduces resolution sooner. |
| Textures | Procedural PBR atlases use 1024² desktop and 512² mobile maps, mipmaps and hardware-capped anisotropy. Asphalt includes multi-scale aggregate, irregular tar repairs, crack detail and tire-polished rubber streaks in addition to normal/roughness maps. The renderer prewarms textures in small per-frame batches. Newly generated facade maps and streamed district maps are queued before their next visible draw, and adjacent districts are prefetched before the visibility boundary. |
| Memory-aware streaming | The current build uses procedural textures and mipmapped textures with tier-based filtering. It does not yet stream a real high-resolution asset pack or unload texture pages by memory telemetry; the 5.2 GB Super Ultra Resolution pack is still not included. |
| Physics | Pedestrian/roadside simulation is stepped at 20, 30 or 60 Hz according to the current hardware budget, while player vehicle controls and rendering remain frame-driven. |

## Vehicle geometry and materials

- Player body is an extruded, bevelled shell with a curved roof shoulder and tapered side profile rather than a subdivided rectangular box.
- Wheels include rounded tyre geometry, 32 tread blocks, alloy spokes, brake discs and calipers.
- Traffic cars use clearcoated metallic paint, rounded tyres and alloy wheel detail.
- The environment map includes procedural city lights to create recognizable colored reflections on paint and glass.
- Collision deformation and detached-part effects remain simplified procedural game effects. The current cars are procedural meshes, not final artist-authored production vehicle assets.

## Five-tier graphics quality

- LOW: reduced render scale, no rain particles, minimal reflections and 512 shadow-map budget.
- MEDIUM: balanced render scale, weather, moderate reflections and 1024 shadow-map budget.
- HIGH: higher render scale, 1536 shadow-map budget, 4× anisotropy target, stronger clearcoat reflections and longer detail distance.
- VERY HIGH: 2048 shadow-map budget, up to 8× anisotropy, richer reflections, longer detail visibility and increased world/effect density.
- ULTIMATE: up to 2.1 device-pixel render scale, 3072 shadow-map budget, up to 16× anisotropy, strongest reflections and longest detail distance. Native 4K is possible only when display and browser dimensions support it; it is not guaranteed on phones.

Players can choose smoother driving, balanced behavior or visual quality. Visual mode accepts lower FPS for longer and raises detail/traffic/shadow budgets, while critical thermal or low-power conditions remain safety limits.

## Limits and next validation

- The reflection path is environment-map based. Real-time planar, screen-space or hardware ray-traced reflections are not enabled. The current assets are procedural prototypes; the high presets improve rendering quality but do not replace them with photorealistic authored PBR content.
- Android's native bridge currently uses SoC/hardware heuristics; full GPU renderer/Vulkan feature probing and Android ADPF integration remain follow-up work.
- Texture memory management currently adjusts filtering and detail budgets; true texture streaming/unloading needs authored external asset bundles and memory-pressure telemetry.
- The browser/WebView scan cannot read exact GPU clocks or full physical memory. Native thermal and low-power readings require the native plugin to be registered in generated iOS/Android projects. iOS active processor counts select a bounded 2–4 lane asset-preparation budget and simulation ceiling; low-power or serious thermal states force serial preparation. Android uses a conservative 1–3 lane concurrency range based on available processors and GPU tier.
- Run the browser smoke test and verify the GitHub Actions result before treating this commit as validated.
- Test on physical iPhones and Android devices for at least 15 minutes, recording average FPS, 1% lows, CPU/GPU frame time, memory use and thermal state.
