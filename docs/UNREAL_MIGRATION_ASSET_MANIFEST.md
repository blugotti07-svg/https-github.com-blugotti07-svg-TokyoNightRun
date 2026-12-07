# Unreal Engine 5.7 migration asset manifest

**Status:** inventory and conversion plan for the existing browser prototype.  
**Policy:** finish and stabilize the current Three.js build first. Do not create a parallel Unreal remake or replace assets during this phase.

This document records where the current game's content is generated, what must be preserved, and how it should be converted when the dedicated UE 5.7 migration begins. It is not an export bundle and does not claim that Three.js runtime meshes, canvas textures, or materials are already Unreal `.uasset` files.

## Migration rules

1. Treat the browser prototype as the source of truth until the migration is explicitly started.
2. Preserve procedural source recipes, dimensions, material parameters, deterministic seeds, animation logic, gameplay dependencies, and quality-tier behavior—not just screenshots.
3. Prefer exporting reusable geometry and texture atlases to interchange formats (glTF 2.0/GLB for meshes and material inputs; PNG/TGA/EXR for texture maps; JSON/CSV for metadata and placement data). Rebuild engine-specific shaders, physics, Niagara, and gameplay systems natively in UE.
4. Keep original fictional vehicle designs. The procedural JDM-inspired silhouettes are not exact replicas of production vehicles and must not acquire copied badges or trademarks during conversion.
5. Every export needs a stable asset ID, source file/function, dimensions, coordinate convention, material slots, dependencies, license/provenance, and a validation screenshot or test.
6. Do not call the migration complete until imported assets are opened in UE 5.7, material/scale/orientation checks pass, and a playable test map runs.

## Current source inventory

| Content family | Current source of truth | Current form | UE 5.7 destination / conversion |
| --- | --- | --- | --- |
| Player drift coupe | `src/main.js` (player body stations, shell, hood, fenders, aero, cabin, lights, glass, wheels) | Runtime Three.js procedural geometry and materials | `Content/Vehicles/Player/`; export body and detachable parts as separate GLB meshes; rebuild vehicle materials as Material Instances; rig suspension/wheels in a Chaos Vehicle |
| Traffic vehicles | `src/main.js` (`spawnTraffic`, traffic geometry cache) | 24 procedural sedan/SUV/drift-coupe/hatchback vehicles; shared static geometry plus unique deformable shells/panels | `Content/Vehicles/Traffic/`; export one source mesh set per body family; preserve per-vehicle paint IDs and independent damage panels |
| Parked vehicles | `src/main.js` (parked-car creation and wheel/support components) | Runtime meshes sharing static templates; damageable shells isolated per vehicle | `Content/Vehicles/Parked/`; reuse traffic base assets where appropriate, keep damage instances independent |
| Wheels, brakes and suspension | `src/main.js` (player wheel profile, traffic wheel groups, spokes, rotors, tread, struts) | Procedural tire profiles, torus/cylinder/box geometry, transform-driven suspension | `Content/Vehicles/Shared/Wheels/`; export tire/rim/brake assets separately; convert suspension to Chaos constraints/components |
| Vehicle damage and debris | `src/main.js`, `VEHICLE_DAMAGE.md` | Localized vertex deformation, abrasion, detachable bumpers/lights/wheels, glass crack and shard effects | `Content/Vehicles/Damage/`; retain panel boundaries and pivot metadata; implement runtime deformation and fracture with UE geometry/deformation systems and Niagara |
| Free-roam Tokyo grid | `src/free-roam-network.js` | 1,400 m × 1,400 m grid, 441 intersections, instanced road/sidewalk/curb/lane meshes, 1,600 instanced buildings | `Content/World/TokyoGrid/`; export road/curb/sidewalk modules and deterministic building placement data; rebuild large-scale placement with PCG and World Partition |
| Building architecture | `src/free-roam-network.js`, `src/open-world.js` | 1,600 instanced grid buildings with three shared facade families (curtain-wall glazing, weathered concrete and brick), deterministic weather streaks, concrete/brick color atlases and concrete normal detail; procedural extruded shells, cached storefront sign/facade materials, awnings, vending machines, street lights, crosswalks and district landmarks | `Content/World/Architecture/` and `Content/World/StreetProps/`; export representative modular meshes and atlas textures; use PCG for repeated placement |
| Streamed districts | `src/open-world.js` | 16 district definitions and 16 recycling chunks (Shinjuku, Akihabara, Asakusa, rail, bay, Roppongi, Ikebukuro, Odaiba, Ueno, Yokohama, Hakone, Fuji, Kyoto, Osaka, Hokkaido, Okinawa) | `Content/World/Districts/`; preserve district IDs, palette, signage colors, landmark metadata and chunk dimensions; rebuild streaming with World Partition/data layers |
| PBR surface library | `src/surface-library.js` | Deterministic generated asphalt, concrete, brick, brushed-metal and rubber color/normal/roughness atlases | `Content/Materials/Textures/`; export each map at recorded resolution and color space; rebuild master materials and instances |
| Sky and reflections | `src/main.js` | Procedural sky/environment canvas, day/night sun/moon, city skyline reflection map and incremental cube probes | `Content/Environment/`; preserve sky palette and day-cycle parameters; rebuild with Sky Atmosphere, Skylight, reflection captures and UE rendering features |
| Weather and seasons | `src/climate-system.js`, `src/main.js` | Japan-calendar-driven spring/summer/autumn/winter, wind/gusts, humidity, wetness, mist, frost and windshield fog | `Content/Environment/Weather/`; convert to time/season subsystem, Niagara systems, material parameter collections and windshield effects |
| Street atmosphere | `src/street-effects.js`, `WORLD_EFFECTS.md` | Neon frontage, 7 cloth flags, 3 pooled fireworks, puddle splashes, 18-wheel gravel truck and bounded spill trail | `Content/Environment/StreetEffects/`; export static meshes/textures; rebuild cloth, fireworks, droplets and gravel with Chaos/Niagara |
| Seasonal wildlife | `src/seasonal-wildlife.js` | Pigeons, wing animation, pooled windshield droplets, leaves and sparkle particles | `Content/Environment/Wildlife/`; export bird mesh/rig and material; rebuild animation and particle pools |
| Koi ponds | `src/koi-ponds.js` | Procedural stone basins, reflective water, lily pads, ripple rings and animated koi | `Content/World/WaterFeatures/`; export basin/rock/lily/koi meshes; rebuild water and fish animation in UE |
| Dirtbike mode | `src/dirtbike.js` | Procedural bike and rider geometry, wheelie/handling and camera state | `Content/Vehicles/Dirtbike/`; export bike/rider mesh set; rebuild handling and animation with Chaos and animation blueprint |
| Player and NPC crowd | `src/free-roam-network.js`, `src/main.js` | 64–112 instanced sidewalk figures plus a separate expressway pedestrian population; spatial hash for collision queries | `Content/Characters/Crowd/`; export body/outfit variants; use UE instancing/Mass Entity or crowd actors with distance-tiered simulation |
| UI and driver setup | `index.html`, `src/main.js` | Driver creator, loading screen, graphics presets, HUD, taxi/race/garage/weather controls, minimap and diagnostics | `Content/UI/`; rebuild with UMG/Common UI; preserve input action names and settings persistence |
| Platform performance | `src/device-performance.js`, `src/hardware-scan.js`, `native/android/`, `native/ios/` | Browser benchmark, adaptive rendering, platform telemetry adapters and Capacitor bridges | `Source/TNR/Platform/`; replace browser heuristics with UE device profiles, scalability settings, platform APIs and thermal-aware budgets |

## Prototype stabilization notes

- Free-roam collision sweeps the car footprint between physics samples against spatially bucketed building bounds and pedestrian capsules. Building collision is no longer skipped merely because the vehicle center is classified as being on a road; wall sliding resolves along the free axis.
- Player wheel steering/suspension pivots are separated from the rotating tire/rim/rotor assembly. The knuckle steers around local Y while the wheel/rim/rotor assembly rolls around local X; spoke and lug-nut details are instanced per wheel. Preserve separate steering, rolling, suspension and brake components in Chaos Vehicles during migration.
- The 1,600-building free-roam grid keeps four compact footprints per city block, clear of the 28m road corridors and sidewalk edges; swept collision uses a conservative 2.8m vehicle radius.
- The 24-car traffic fleet and full pedestrian actor population remain present at every graphics tier. Lower tiers reduce simulation cadence, reflection capture cadence, particle counts and fine-detail visibility instead of deleting population.
- Repeated storefront signs and facade materials are shared through deterministic caches. District chunks use visibility hysteresis to reduce rapid pop-in/pop-out at streaming boundaries.
- The free-roam building atlas includes deterministic grime, rain streaks, slab seams and concrete normal detail. Export the atlas and its source seed/generator, not just the rendered mesh.

## Coordinate system and scale

The source comments identify free-roam world coordinates as metres; the player body length is approximately 5.15 scene units, also consistent with metre-scale world dimensions.

- Source: Three.js is Y-up and right-handed; the project uses metres for world placement.
- Target: Unreal Engine is Z-up, uses centimetres, and its conventional vehicle-forward axis is +X.
- Proposed basis conversion for positions: **UE X = -Three Z × 100; UE Y = Three X × 100; UE Z = Three Y × 100.**
- This maps the Three.js vehicle's forward -Z to Unreal +X and its +Y up to Unreal +Z. It changes handedness; verify triangle winding, normals, tangent basis, wheel rotation direction, camera orbit and physics signs during import.
- Do not simply scale the entire gameplay root and assume physics values are converted. Convert dimensions, velocities, accelerations, suspension travel, collision radii, camera offsets, and time-step constants deliberately.
- Texture UVs should normally remain unchanged. Validate normal-map green-channel convention and tangent generation per imported material.

## Material and texture preservation

For each exported texture, record: stable asset ID, source generator and seed, pixel dimensions, intended map role (Base Color, Normal, Roughness, Metallic, AO, Emissive, Opacity), color space, tiling/repeat, filtering/anisotropy target, and mobile/desktop resolution variant.

The current maps are procedurally drawn to canvases at runtime. Exporting them requires a deterministic offline capture step; do not assume a runtime canvas texture is already a source PNG. Preserve the seed and generator so the atlas can be regenerated exactly. Normal, roughness and other data maps must be imported as linear data, not sRGB.

## Gameplay and system dependencies to preserve

- Player driving, steering, gears/torque, nitro, tire slip, burnout, grip changes from wetness, suspension and camera orbit.
- Traffic route axes, route direction/speed, collision cooldowns, independent damageable panels and vehicle type metadata.
- Taxi side-job payouts, races, local meets/drift scoring, collectibles, police stops/fines, garage upgrades and wheel-removal interaction.
- Four-season calendar behavior, manual weather override, rain/snow, wind, wet-road response, wipers, windshield droplets/fog/frost, tire tracks and particles.
- Input remapping, keyboard/gamepad/touch bindings, graphics presets, hardware scan and quality preference persistence.
- Minimap, district/street labels, game clock and loading/driver-creation flow.

## Required export package layout

When export tooling is implemented, generate a versioned folder such as `exports/ue5-migration/v1/`:

- `Meshes/` — GLB files grouped by vehicle, building, prop, wildlife and water-feature family.
- `Textures/Color/`, `Textures/Normal/`, `Textures/Roughness/`, `Textures/Metallic/`, `Textures/Emissive/` — lossless source maps with explicit color-space metadata.
- `Data/` — JSON manifests for dimensions, pivots, placement transforms, district definitions, material slots, deterministic seeds and gameplay tags.
- `Previews/` — reference renders of representative assets and material checks.
- `README.md` — exporter version, source commit SHA, export timestamp, conversion basis, unit scale and known omissions.

Each exported item must carry a stable ID so later revisions can be diffed rather than silently replacing unrelated assets.

## Migration acceptance checklist

- [ ] Source inventory reviewed against the exact final browser-prototype commit.
- [ ] Deterministic geometry/texture export scripts added and tested.
- [ ] Representative player car, traffic car, building, street prop and PBR atlas round-trip through GLB/PNG.
- [ ] UE import scale, axes, winding, normals, tangents, UVs, pivots and material slots verified.
- [ ] Vehicle damage panels remain independently addressable after import.
- [ ] PCG/World Partition district placement reproduces the source layout and streaming boundaries.
- [ ] Weather, seasonal, crowd, traffic and effects systems have explicit UE equivalents and dependencies.
- [ ] Keyboard, controller and touch input mappings pass the same gameplay scenarios.
- [ ] UE 5.7 playable test map launches and survives a traffic-heavy drive without missing assets or fatal errors.
- [ ] PC, Android and iOS device profiles are separately validated; 60 FPS remains a measured target, not an assumed guarantee.

**Important boundary:** this manifest preserves the migration plan and identifies export work. It does not mean the existing procedural runtime assets have already been converted to GLB or imported into Unreal.
