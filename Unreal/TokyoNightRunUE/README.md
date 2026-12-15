# Tokyo Night Run UE 5.7 foundation

This is the source-controlled Unreal Engine 5.7 foundation and the only shipping game runtime. The retired Three.js/Vite browser game, HTML entry point, Electron shell and Capacitor wrappers have been removed from the release path; they are not supported game targets.

## Included

- UE 5.7 project descriptor and Game/Editor targets.
- PCG and Chaos Vehicles plugins enabled.
- Construction-time `ATNRProceduralBuilding` generator for 6–24-sided chamfered footprints, elliptical aspect ratios, per-building rotation, split facade panels with inset glazing, mullioned/transomed paired-window bays with shallow projecting structural fins, balcony decks with open seven-post polygonal balustrades, continuous upper/lower rails and side returns, plus trim sections, a closed roof cap, a continuous open-channel polygon roof gutter with inward-facing outer wall and channel-facing inner wall, raised polygon terrace with annular deck, service core, four two-tier octagonal rooftop HVAC housings scaled to the narrowest footprint axis, independently rotated polygon rooftop lantern nested inside the service core and convex collision. Facade fins are bounded and generated into the existing trim mesh between windows, adding grazing-light depth without extra actors or a runtime tick. Rooftop HVAC units are eight-sided, two-tier mesh sections with bounded dimensions and automated containment checks across supported building aspect ratios and rotations.
- C++ game mode and an asset-agnostic `AWheeledVehiclePawn` base with throttle, steering, brake and handbrake bindings.
- Physics sub-stepping, async loading, Lumen GI/reflections and Virtual Shadow Maps defaults.

## High-fidelity renderer baseline

The UE project config now enables Lumen GI/reflections, Virtual Shadow Maps, Nanite project support, virtual textures, texture streaming and a provisional 3072 MB texture-streaming pool. Treat the pool size as a starting budget, not a measured final value: verify it against actual texture residency, VRAM, system RAM and district-transition captures on the target PC before increasing it.

For the RTX-class Windows PC target, evaluate DX12 + SM6 and Lumen Hardware Ray Tracing in the editor, then compare it against Lumen Software Ray Tracing using the same repeatable driving route. Hardware tracing can improve geometry/material fidelity but has meaningful scene-update costs in very large worlds; do not enable hit-lighting reflections globally until instance counts and frame times are profiled. Keep a software-tracing fallback for supported desktop hardware that cannot use DXR.

Mobile must use a separate renderer/quality path. Lumen is not supported by Unreal's Mobile Renderer, so iOS/Android need mobile-compatible lighting, reflection captures, reduced material complexity, smaller texture pools and platform-specific effects rather than inheriting the desktop Lumen profile.

References:
- [Epic: Rendering Settings](https://dev.epicgames.com/documentation/en-us/unreal-engine/rendering-settings-in-the-unreal-engine-project-settings)
- [Epic: Lumen Technical Details](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-technical-details-in-unreal-engine)
- [Epic: Lumen Performance Guide](https://dev.epicgames.com/documentation/en-us/unreal-engine/lumen-performance-guide-for-unreal-engine)

## Desktop ray tracing and rendering quality

The renderer configuration enables project-level Hardware Ray Tracing and Compute Skin Cache support. `Config/Windows/WindowsEngine.ini` selects DX12 + SM6 and enables runtime ray tracing for supported Windows GPUs. Lumen GI/reflections and Virtual Shadow Maps remain enabled in `DefaultEngine.ini`. Android/iOS retain separate mobile profiles and do not inherit the Windows hardware-ray-tracing switch. See [`RENDERING_QUALITY.md`](RENDERING_QUALITY.md) for editor verification, material/shadow/lighting standards, mobile fallbacks and profiling requirements. These are configuration changes, not proof of a completed UE 5.7 render or measured performance.

## Environment production plan

The detailed first-district production specification is in [`ENVIRONMENT_BUILD_SPEC.md`](ENVIRONMENT_BUILD_SPEC.md), with machine-readable district and quality targets in [`Config/TNRWorldDesign.json`](Config/TNRWorldDesign.json). Follow the free-only asset intake rules in [`FREE_ASSET_MANIFEST.md`](FREE_ASSET_MANIFEST.md). These documents define the intended build and validation gates; they do not mean the World Partition map or imported art assets already exist.

## First editor setup

1. Open `TokyoNightRunUE.uproject` in Unreal Engine 5.7 and allow C++ modules to compile.
2. Create a World Partition map (File > New Level > Open World) and save it as `/Game/Maps/TNR_Tokyo_WP`. World Partition is a per-world setting; the project descriptor alone cannot convert an existing map.
3. In World Settings, verify World Partition streaming is enabled. Set an appropriate Runtime Hash (start with Runtime Spatial Hash) and tune grid size/Loading Range for the district scale.
4. Create Data Layers for district content (for example Shibuya, Shinjuku, Akihabara, docks and outskirts). Keep road collision and essential navigation in always-loaded or appropriately prioritized layers.
5. Create PCG graphs for building parcels, storefronts, lamps, signs, foliage and street clutter. Use partitioned PCG generation and assign generated actors to the matching Data Layer and HLOD layer. Enable collision generation for buildings and other drivable blockers.
6. Create a vehicle Blueprint derived from `TNRVehiclePawn`. Assign a skeletal vehicle mesh, physics asset, four wheel classes, axle positions, torque curve and wheel animation blueprint. Configure the legacy input mappings in Project Settings or replace them with Enhanced Input assets.
7. Set the new World Partition map as the editor startup map and test streaming with the World Partition window before importing the complete city.

## Game identity and loading-screen direction

The native Unreal UMG loading screen should carry the creator credit **MADE BY DAVE RAMBLEZ**. The intended presentation is a restrained black/crimson Tokyo-night scene, a high-resolution hero-car render, a readable loading-progress indicator, and the creator credit in a persistent footer. Keep the credit visible without blocking loading status or accessibility narration. Do not claim the final Unreal loading screen is implemented until its UMG widget, artwork, and in-editor transition have been created and tested.

## Asset migration contract

- Keep render meshes and collision meshes separate; use simplified convex collision for buildings and authored road/terrain collision.
- Use Nanite for suitable static architecture, not as a substitute for collision.
- Use HLOD for distant building groups and data layers for district lifecycle.
- Keep high-detail hero cars and near-field traffic out of broad PCG scatter graphs.
- Profile GPU memory, texture streaming pool, actor count, physics bodies and Chaos vehicle traces per district.

## Validation status

The scaffold is committed as source only. It has not been compiled in Unreal Editor in this environment. PCG graphs, World Partition map assets, vehicle skeletal meshes, physics assets, wheel Blueprints and torque curves must be authored/imported in the UE 5.7 editor; they are not fabricated as text files.


## Native Windows Shipping artifact workflow

See [WINDOWS_NATIVE_BUILD.md](WINDOWS_NATIVE_BUILD.md) for the owner-managed Windows runner workflow. It compiles, cooks and archives a real Win64 Shipping package only when the Unreal Engine 5.7 installation and playable World Partition map/assets are present. The workflow is manual and does not run untrusted pull-request code. It is prepared but has not produced a game artifact yet.

## Local Unreal 5.7 compile and package gate

The GitHub workflow validates and archives the source scaffold, but it cannot honestly claim an Unreal Editor compile because the hosted runner does not have your licensed UE 5.7 installation or project content. On the Windows PC with UE 5.7 installed:

1. Set `UE_ROOT` to the engine installation directory if it is not `C:\Program Files\Epic Games\UE_5.7`.
2. Run `Build-TokyoNightRunUE.bat` from this project folder to compile the Editor target.
3. In Unreal Editor, create and save the World Partition map at `Content/Maps/TNR_Tokyo_WP.umap`, then author/import the vehicle mesh, wheel classes, physics assets, PCG graphs and district Data Layers described above.
4. Only after that map and its required assets exist, run `Build-TokyoNightRunUE.bat package` to cook and archive a Windows development build under `Builds/Win64`.

The script deliberately refuses to package a blank project when the required playable map is missing. A successful source-contract CI check is not a substitute for the local Unreal compile or in-editor gameplay test.


## Console target preparation

Provisional hardware budgets for Switch 2 handheld/docked, PS5, Xbox Series S and Xbox Series X are defined in `Config/TNRConsoleProfiles.json`. Read `CONSOLE_PORTING.md` before importing assets or changing renderer settings. The budgets are not hardware benchmarks and must be tuned on approved development kits.

After the appropriate platform approval, SDK and UE 5.7 platform extensions are installed, and after the playable World Partition map exists, use `Build-ConsoleTarget.bat Switch2`, `Build-ConsoleTarget.bat PS5` or `Build-ConsoleTarget.bat Xbox`. The Xbox target uses the shared XSX platform package for Series S and Series X; device-profile settings must select the appropriate performance budget on each model. The script intentionally stops when the required SDK/platform extension is absent. It does not bypass platform approval or produce a retail-certification build.

## Cross-platform input, persistence and lifecycle foundation

- `TNRVehiclePawn` maps shared actions (`Throttle`, `Brake`, `Steering`, `Handbrake`) from keyboard and gamepad. Touch UI and accessibility remapping should call the same action layer in the eventual UMG/Enhanced Input implementation; do not add device-specific handling to vehicle physics.
- `UTNRSaveGame` defines a versioned save payload for coins, selected/owned vehicles, last district and graphics preference.
- `UTNRPlatformSubsystem` owns save/load and listens for application background/foreground delegates. It saves on background and deinitialization and broadcasts suspend/resume events for gameplay systems to pause timers, audio, network work and streaming safely.
- `DefaultDeviceProfiles.ini` supplies conservative Windows, Android and iOS starting profiles. `DefaultScalability.ini` defines quality tiers for view distance, shadows, textures and effects. These are configuration baselines only; device matching and quality budgets must be profiled on physical devices.
- Mobile profiles intentionally avoid desktop Lumen and use a mobile renderer path. The desktop renderer settings must not be forced onto iOS/Android.

The save schema is currently a foundation: connect actual garage/economy/settings UI to `GetCurrentSave()` and call `SaveProgress()` after meaningful progression checkpoints. Add migration logic before changing the schema version in a released build. Cloud save, platform account services and console-specific save APIs remain platform integration tasks.

No Capacitor or WebView performance bridge remains in this repository. Native Unreal builds must use platform device profiles plus Unreal Insights, Android GPU Inspector/Perfetto, Xcode Instruments/Metal tools and physical-device captures.

## Garage, mobile driving controls and adaptive platform integration

- `UTNRPlatformSubsystem` exposes `AddCoins`, `GetVehiclePrice`, `BuyVehicle` and `SelectVehicle`. Vehicle purchases use a fixed native catalog (unknown IDs are rejected), debit currency, update ownership/selection and roll back in-memory state if the save fails. Connect the garage UI to these APIs rather than editing save fields directly.
- Player progress is stored in alternating `TNR_PlayerProgress_A` / `TNR_PlayerProgress_B` slots with a monotonically increasing generation. Startup selects the newest valid slot and falls back to the older slot if the newest cannot be loaded. The previous single-slot save name is checked for migration.
- `UTNRMobileControlsWidget` is a native UMG widget with a steering slider and press/hold accelerator, brake and handbrake buttons. The vehicle pawn exposes matching touch actions; the widget is created on mobile when the pawn's mobile controls class is configured. The current native class is the default. Validate simultaneous multi-touch, safe areas, aspect ratios and thumb reach on physical iOS/Android devices before release.
- `SetSteeringAccessibility` persists steering sensitivity, dead zone and inversion. `RemapAxisKey` / `RemapActionKey` update Unreal input mappings and save the key map. A production settings menu still needs to expose these calls and provide reset-to-default and conflict detection.
- The platform subsystem identifies device make/model and OS, polls the generic Unreal thermal-state API on mobile, and steps overall scalability down under severe/critical thermal conditions. Thermal telemetry is platform-dependent; unsupported devices use the generic temperature-level fallback and do not receive a fabricated thermal reading.
- The vehicle disables its World Partition streaming source and Chaos movement tick when the app backgrounds, clears held touch input, then restores the streaming source and movement tick on resume. District checkpoints are persisted through the platform subsystem.

Automated source-contract checks are in `tests/unreal-platform-integration.mjs` and run in CI. They verify wiring and expected source behavior, not C++ compilation or live save corruption recovery. A real UE 5.7 editor build and device test are still required. The mobile HUD needs visual tuning and simultaneous-touch verification; the current steering slider is a first functional control surface, not a final polished virtual steering wheel.

## Native garage and accessibility menus

- `UTNRGarageWidget` builds a runtime UMG garage list from the current native vehicle catalog. It displays the player credit balance, owned/equipped state, and invokes `BuyVehicle` / `SelectVehicle` through `UTNRPlatformSubsystem`.
- `UTNRSettingsWidget` exposes steering sensitivity, dead zone, inversion and reset-to-defaults. It persists the values and applies them to the currently possessed `ATNRVehiclePawn`.
- In the native pawn source, F1 is mapped to the garage, F2 to controls/accessibility, and the gamepad special-right button to the garage. These bindings still require in-editor compilation and interaction testing.
- The native vehicle IDs and prices are currently a code catalog: starter, s13, supra, rx7, evo and silvia_s15. This menu does not yet display imported vehicle meshes or spawn/swap a corresponding vehicle asset. No Unreal Content vehicle assets are currently present in this source scaffold. The next asset integration requires importing the actual skeletal meshes, physics assets, wheel classes and assigning each catalog entry a vehicle Blueprint/mesh asset in the editor.
- The menu widgets are functional source-level UMG constructs but still need visual styling, focus/navigation polish, responsive safe-area verification and in-editor interaction testing.

## Verification boundaries

The current GitHub workflow runs headless source-contract, geometry, physics and asset-migration tests and archives the Unreal source scaffold. It does not compile Unreal Engine or create Android/iOS packages. This repository does not contain the UE 5.7 editor/engine or physical iOS/Android devices. Do not report UE compilation, vehicle mesh integration, simultaneous multi-touch, thermal behavior on Samsung/Xiaomi/iPhone, or save corruption/interrupted-write recovery as passed until tested with the UE 5.7 editor and target devices. The alternating save slots are implemented, but deterministic fault-injection tests against Unreal's actual save subsystem remain to be authored and run.


Procedural buildings also receive faceted octagonal rainwater downspouts along the chamfered corners. These are construction-time mesh sections, not separate actors, and do not add per-frame work.
