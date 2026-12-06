# Adaptive Rendering and Vehicle Detail

Tokyo Night Run now has a first-pass adaptive renderer for its procedural browser build. The goal is a stable 60 FPS target with a 15% workload reserve (about 14.17 ms of game work inside a 16.67 ms frame). This is a profiling target, not a guarantee or an OS-enforced CPU/GPU reservation.

## Rendering systems

| System | Adaptive behavior |
| --- | --- |
| City rendering | Procedural building facade detail is distance-culled while the main building silhouettes remain visible. |
| Building detail | Window meshes are hidden at longer distances and restored as the player approaches. |
| Cars | Player body uses a bevelled extruded mesh; metallic clearcoat and the environment map create image-based reflections. |
| Dynamic vehicle LOD | Wheel tread and spoke detail, plus traffic-car secondary meshes, are hidden at distance and restored nearby. |
| Reflections | The procedural environment map now includes a neon Tokyo skyline, window bands and horizon glow. Paint and glass environment intensity scale with the hardware budget. This is image-based environment reflection, not ray tracing or screen-space reflections. |
| Hardware-specific quality | Native iOS Metal-family and Android SoC/thermal profile data feed a tier budget. Browser builds use a desktop web budget. |
| Traffic | The number of active/visible traffic vehicles is capped by the platform profile and current frame-time pressure. |
| Adaptive AI density | Traffic updates can run every other frame under pressure; pedestrian simulation is reduced to a lower update cadence on lower budgets. |
| Weather | Rain and snow particle draw ranges are reduced based on hardware tier and sustained frame time. |
| Adaptive particle counts | Sakura petals, rain and snow use active draw/update counts instead of always processing their full particle sets. |
| Shadows | Shadow maps are disabled on mobile profiles that do not advertise support and when the adaptive budget is under pressure. |
| GPU-dependent resolution | Existing adaptive pixel-ratio scaling remains active; it steps down on slow frame times and recovers cautiously after sustained headroom. |
| Textures | Anisotropic filtering is capped by tier. Bump maps are temporarily disabled at the lowest budget and restored when headroom returns. |
| Memory-aware streaming | The current build uses procedural textures and mipmapped textures with tier-based filtering. It does not yet stream a real high-resolution asset pack or unload texture pages by memory telemetry; the 5.2 GB Super Ultra Resolution pack is still not included. |
| Physics | Pedestrian/roadside simulation is stepped at 20, 30 or 60 Hz according to the current hardware budget, while player vehicle controls and rendering remain frame-driven. |

## Vehicle geometry and materials

- Player body is an extruded, bevelled shell with a curved roof shoulder and tapered side profile rather than a subdivided rectangular box.
- Wheels include rounded tyre geometry, 32 tread blocks, alloy spokes, brake discs and calipers.
- Traffic cars use clearcoated metallic paint, rounded tyres and alloy wheel detail.
- The environment map includes procedural city lights to create recognizable colored reflections on paint and glass.
- Collision deformation and detached-part effects remain simplified procedural game effects. The current cars are procedural meshes, not final artist-authored production vehicle assets.

## Limits and next validation

- The reflection path is environment-map based. Real-time planar, screen-space or hardware ray-traced reflections are not enabled.
- Android's native bridge currently uses SoC/hardware heuristics; full GPU renderer/Vulkan feature probing and Android ADPF integration remain follow-up work.
- Texture memory management currently adjusts filtering and detail budgets; true texture streaming/unloading needs authored external asset bundles and memory-pressure telemetry.
- Run the browser smoke test and verify the GitHub Actions result before treating this commit as validated.
- Test on physical iPhones and Android devices for at least 15 minutes, recording average FPS, 1% lows, CPU/GPU frame time, memory use and thermal state.
