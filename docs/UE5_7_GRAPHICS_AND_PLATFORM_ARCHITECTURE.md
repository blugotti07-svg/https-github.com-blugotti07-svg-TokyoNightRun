# Tokyo Night Run — Unreal Engine 5.7 Graphics and Platform Architecture

**Target project:** `TokyoNightRunUE`  
**Engine target:** Unreal Engine 5.7  
**Current project:** Three.js / Capacitor prototype. This document defines the intended UE migration; it does not claim the UE project or native platform builds have already been generated.

## Visual target

The UE desktop build should be a substantial visual-generation change, not a direct port of the browser renderer. The PC target is a dense, believable Tokyo street-racing world with authored vehicle assets, physically based materials, real scene lighting, detailed road surfaces, weather response, and long-distance district streaming.

### Desktop / RTX-class profile

Use the desktop renderer as the reference-quality path:

- **Nanite** for suitable static architecture, street furniture, rocks, retaining walls and high-detail static environment meshes. Keep conventional LODs for moving vehicles, skeletal meshes, deformable assets and platform fallbacks.
- **Lumen GI and reflections** for dynamic bounced light, neon spill, wet-street response and changing time of day. Use hardware ray tracing as an optional high-end path where it provides a measurable improvement; do not make the game depend on it.
- **Substrate** layered materials for automotive paint (base coat, metallic flake, clear coat, dirt/water layers), glass, rubber, brushed metal, wet asphalt and concrete.
- **MegaLights** as a desktop quality option after profiling. Keep light counts and shadow cost controlled in dense streets; not every sign or window needs a shadow-casting light.
- **PCG + World Partition + Data Layers + HLOD** for district-scale generation, streaming and distance management. Use authored landmark buildings and road junctions alongside procedural variation.
- High-quality temporal anti-aliasing/upscaling, carefully budgeted volumetrics, contact shadows, decals, reflection quality and cinematic post-processing.

The RTX 5080 development PC should be used as the visual reference machine, but it should not define minimum requirements or dictate mobile content.

## iOS / Apple A-series profile

Use Unreal's **Metal RHI** and native iOS device profiles. Read the actual device capabilities at runtime and select quality from GPU family, memory headroom, active CPU cores, thermal state, Low Power Mode, display resolution and sustained frame-time history.

- Use mobile forward or mobile deferred rendering based on the feature set and device support. Validate the selected path on physical devices; do not assume every A-series generation has the same feature set.
- Use baked/static indirect lighting where practical, reflection captures, compact image-based lighting, selective dynamic lights, restrained dynamic shadows and inexpensive wet-road response.
- Use Nanite-free mesh LODs/HLODs, impostors and aggressively culled street clutter on the standard mobile renderer.
- Keep material variants: mobile Substrate/simple material permutations, fewer texture samples, compressed textures, packed ORM maps, reduced translucency and fewer shader permutations.
- Use GPU instancing, hierarchical instanced static meshes, merged static props, Niagara scalability and pooled effects.
- Use dynamic resolution and a 60 FPS target on capable devices, with a stable 30 FPS fallback for thermally constrained or older devices. Do not promise a sustained frame rate until a 15-minute physical-device thermal test passes.

Do **not** assume desktop Nanite, hardware ray tracing, Virtual Shadow Maps, TSR or Lumen are available in the standard iOS mobile renderer. The optional desktop renderer on iOS is a separate experimental/beta path in the relevant UE documentation and must be evaluated as an opt-in high-end experiment, not the shipping baseline. Lumen mobile support documented by Epic is not a general iOS solution.

## Android profile

- Prefer Vulkan on supported devices, with a broad-compatibility fallback profile.
- Detect GPU family/renderer, SoC, memory, thermal status, power-save mode and supported graphics features.
- Keep the same mobile asset/material budgets as iOS, but tune separately for Adreno, Mali/Immortalis and other GPU families.
- Evaluate the desktop renderer only for a curated high-end Vulkan device allowlist after device testing. Never enable it solely from a marketing name or CPU model.
- Integrate Android Dynamic Performance Framework / Performance Hint Manager and thermal APIs in native code when the Unreal project is created. Give the render/game workload threads truthful timing hints; do not pin threads or force CPU/GPU clocks.

## Shared world and asset strategy

1. Build the Tokyo map as real street networks and districts, not a scrolling road illusion. Use World Partition cells with district Data Layers for Shinjuku, Shibuya, Akihabara, Asakusa, Odaiba, Tokyo Bay and future expansion districts.
2. Author primary roads, intersections, tunnels, ramps and elevated expressways as spline/road assets with explicit collision and navigation data.
3. Use PCG for repeatable building blocks, alley dressing, signs, vending machines, poles, cables, road markings, parked cars and vegetation. Keep hand-authored landmarks and hero storefronts.
4. Create a common high-quality source asset plus platform variants: PC Nanite/high-detail, mobile LOD chain, collision proxy, texture mip policy and simplified material.
5. Keep vehicle meshes authored and recognizable: aerodynamic body surfacing, panel gaps, glass thickness, wheel arches, brake hardware, realistic tire sidewalls/tread, separate damage panels and material IDs for paint, glass, rubber, metal and lights.
6. Use a data-driven weather system with shared state (rain, wetness, wind, temperature, snow/frost and season) feeding road grip, vehicle materials, particles, foliage, puddles and lighting. Use pooled Niagara systems and deterministic quality budgets.
7. Keep gameplay systems independent from rendering quality. Traffic density, crowd density, particle counts, reflection quality, shadow quality and draw distance should scale without changing driving rules or mission outcomes.

## Native hardware adaptation already prototyped

The browser prototype now has a separately unit-tested device-profile policy:

- iOS reads Metal GPU family support, processor counts, physical memory, thermal state and Low Power Mode from the native Swift bridge.
- Android uses SoC/hardware identifiers, available processor count, total memory, power-save mode and thermal status. Qualcomm SM-series and MediaTek Dimensity identifiers receive differentiated, conservative budgets; unknown hardware stays on an efficient fallback.
- Memory, CPU count, thermal state and Low Power Mode clamp the GPU-family tier rather than letting a flagship GPU label override a constrained device.
- iPadOS desktop-class Safari user agents are detected as iOS/tablet hardware rather than accidentally entering the desktop renderer budget.
- Native profile polling is single-flight to avoid overlapping capability requests.

These are capability-based starting budgets, not a promise of sustained frame rate. The final Unreal project must use Unreal Device Profiles and platform profilers as the source of truth; the browser bridge is not carried over as a replacement for the Metal RHI or Unreal's native device-profile system.

## Performance budgets and profiling gates

- Desktop target: 60 FPS baseline with frame-time headroom; higher refresh rates are optional, not a substitute for stable 16.67 ms frame pacing.
- Mobile target: 60 FPS on supported high-end devices, with a thermally stable 30 FPS fallback. Preserve at least 15% workload headroom.
- Track CPU game thread, render thread, RHI thread and GPU time separately. JavaScript/CPU frame cadence is not a GPU timer.
- Profile real builds, not only editor Play-in-Editor. Use Unreal Insights, `stat unit`, `stat gpu`, memory reports, platform profilers, Xcode Instruments/Metal System Trace and Android GPU/thermal tooling.
- Run repeatable tests in a dense night district, rain, traffic, crowds, drift smoke, collisions and a long expressway view.
- Require a 15-minute sustained thermal test on each representative iPhone/iPad and Android device tier. Record 1% lows, frame-time spikes, temperature/thermal state, battery drain, memory, shader compilation stutter and streaming hitches.
- Do not raise quality just because a device reports a powerful GPU. Raise it only when sustained CPU/GPU frame-time and thermal headroom support it.

## Migration mapping from the browser prototype

| Browser prototype | Unreal Engine 5.7 destination |
|---|---|
| `open-world.js` district chunks | World Partition cells, Data Layers, HLOD |
| `free-roam-network.js` street grid | Road spline actors, intersection assets, collision/nav data |
| `surface-library.js` procedural maps | Authored PBR/Substrate material instances and texture sets |
| `climate-system.js` | World subsystem + Niagara weather + material parameter collections |
| `street-effects.js` | Niagara effects, Chaos cloth or controlled lightweight flag simulation |
| `dirtbike.js` and car controller | Chaos Vehicles / custom vehicle movement and tire model |
| browser device profiles | Unreal Device Profiles + native iOS/Android capability and thermal adaptation |
| browser smoke tests | Automation tests, functional tests, performance captures and device lab runs |

## References

- [Unreal Engine 5.7 release overview](https://www.unrealengine.com/news/unreal-engine-5-7-is-now-available)
- [Mobile rendering features reference](https://dev.epicgames.com/documentation/unreal-engine/rendering-features-reference)
- [Mobile rendering and shading modes](https://dev.epicgames.com/documentation/unreal-engine/mobile-rendering-and-shading-modes-for-unreal-engine)
- [Lumen on mobile compatibility](https://dev.epicgames.com/documentation/unreal-engine/using-lumen-global-illumination-on-mobile-in-unreal-engine)
- [Performance guidelines for mobile devices](https://dev.epicgames.com/documentation/unreal-engine/performance-guidelines-for-mobile-devices-in-unreal-engine)

**Important:** feature availability changes by engine version, renderer, platform SDK, and device. Re-check the UE 5.7 documentation and validate in a packaged build before enabling a feature for a shipping tier.
