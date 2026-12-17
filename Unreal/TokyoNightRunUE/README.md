# Tokyo Night Run UE 5.9 foundation

This is the native Unreal Engine 5.9 C++ game project. UE 5.9 is the current engine baseline for this migration (released December 10, 2026). The installed UE 5.7 toolchain is no longer sufficient for compiling this branch; install UE 5.9 and its matching components before attempting the local build.

**Native-only product rule:** do not enable, package, publish or advertise the Unreal Web/WASM target. Windows, Android, iOS/iPadOS and approved consoles receive platform-native packages only. The old Three.js/Vite app is archival reference and is not a release fallback.

UE 5.9 adds useful candidates for this project, including improved Nanite culling and retained polygon topology for skeletal-mesh import. Keep experimental features out of Shipping configurations until they pass target-hardware testing. See [Epic's UE 5.9 release overview](https://www.unrealengine.com/news/unreal-engine-5-9-is-now-available) and [release notes](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-5-9-release-notes).

## Included

- UE 5.9 project descriptor and Game/Editor targets.
- PCG and Chaos Vehicles plugins enabled.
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

The renderer configuration enables project-level Hardware Ray Tracing and Compute Skin Cache support. `Config/Windows/WindowsEngine.ini` selects DX12 + SM6 and enables runtime ray tracing for supported Windows GPUs. Lumen GI/reflections and Virtual Shadow Maps remain enabled in `DefaultEngine.ini`. Android/iOS retain separate mobile profiles and do not inherit the Windows hardware-ray-tracing switch. See [`RENDERING_QUALITY.md`](RENDERING_QUALITY.md) for editor verification, material/shadow/lighting standards, mobile fallbacks and profiling requirements. These are configuration changes, not proof of a completed UE 5.9 render or measured performance.

## Environment production plan

The detailed first-district production specification is in [`ENVIRONMENT_BUILD_SPEC.md`](ENVIRONMENT_BUILD_SPEC.md), with machine-readable district and quality targets in [`Config/TNRWorldDesign.json`](Config/TNRWorldDesign.json). Follow the free-only asset intake rules in [`FREE_ASSET_MANIFEST.md`](FREE_ASSET_MANIFEST.md). These documents define the intended build and validation gates; they do not mean the World Partition map or imported art assets already exist.

## First editor setup

1. Open `TokyoNightRunUE.uproject` in Unreal Engine 5.9 and allow C++ modules to compile.
2. Create a World Partition map (File > New Level > Open World) and save it as `/Game/Maps/TNR_Tokyo_WP`. World Partition is a per-world setting; the project descriptor alone cannot convert an existing map.
3. In World Settings, verify World Partition streaming is enabled. Set an appropriate Runtime Hash (start with Runtime Spatial Hash) and tune grid size/Loading Range for the district scale.
4. Create Data Layers for district content (for example Shibuya, Shinjuku, Akihabara, docks and outskirts). Keep road collision and essential navigation in always-loaded or appropriately prioritized layers.
5. Create PCG graphs for building parcels, storefronts, lamps, signs, foliage and street clutter. Use partitioned PCG generation and assign generated actors to the matching Data Layer and HLOD layer. Enable collision generation for buildings and other drivable blockers.
6. Create a vehicle Blueprint derived from `TNRVehiclePawn`. Assign a skeletal vehicle mesh, physics asset, four wheel classes, axle positions, torque curve and wheel animation blueprint. Configure the legacy input mappings in Project Settings or replace them with Enhanced Input assets.
7. Set the new World Partition map as the editor startup map and test streaming with the World Partition window before importing the complete city.

## Game identity and loading-screen direction

The browser prototype now carries the creator credit **MADE BY DAVE RAMBLEZ** on its cinematic loading screen and first-run registration screen. Preserve that exact credit when building the Unreal UMG version. The intended UE presentation is a restrained black/crimson Tokyo-night scene, a high-resolution hero-car render, a readable loading-progress indicator, and the creator credit in a persistent footer. Keep the credit visible without blocking loading status or accessibility narration. Do not claim the final Unreal loading screen is implemented until its UMG widget, artwork, and in-editor transition have been created and tested.

## Asset migration contract

- Keep render meshes and collision meshes separate; use simplified convex collision for buildings and authored road/terrain collision.
- Use Nanite for suitable static architecture, not as a substitute for collision.
- Use HLOD for distant building groups and data layers for district lifecycle.
- Keep high-detail hero cars and near-field traffic out of broad PCG scatter graphs.
- Profile GPU memory, texture streaming pool, actor count, physics bodies and Chaos vehicle traces per district.

## Validation status

The scaffold is committed as source only. It has not been compiled in Unreal Editor in this environment. PCG graphs, World Partition map assets, vehicle skeletal meshes, physics assets, wheel Blueprints and torque curves must be authored/imported in the UE 5.9 editor; they are not fabricated as text files.


## Local Unreal 5.9 compile and package gate

The GitHub workflow validates and archives the source scaffold, but it cannot honestly claim an Unreal Editor compile because the hosted runner does not have your licensed UE 5.9 installation or project content. On the Windows PC with UE 5.9 installed:

1. Set `UE_ROOT` to the engine installation directory if it is not `C:\Program Files\Epic Games\UE_5.9`.
2. Run `Build-TokyoNightRunUE.bat` from this project folder to compile the Editor target.
3. In Unreal Editor, create and save the World Partition map at `Content/Maps/TNR_Tokyo_WP.umap`, then author/import the vehicle mesh, wheel classes, physics assets, PCG graphs and district Data Layers described above.
4. Only after that map and its required assets exist, run `Build-TokyoNightRunUE.bat package` to cook and archive a Windows development build under `Builds/Win64`.

The script deliberately refuses to package a blank project when the required playable map is missing. A successful source-contract CI check is not a substitute for the local Unreal compile or in-editor gameplay test.


## Console target preparation

Provisional hardware budgets for Switch 2 handheld/docked, PS5, Xbox Series S and Xbox Series X are defined in `Config/TNRConsoleProfiles.json`. Read `CONSOLE_PORTING.md` before importing assets or changing renderer settings. The budgets are not hardware benchmarks and must be tuned on approved development kits.

After the appropriate platform approval, SDK and UE 5.9 platform extensions are installed, and after the playable World Partition map exists, use `Build-ConsoleTarget.bat Switch2`, `Build-ConsoleTarget.bat PS5` or `Build-ConsoleTarget.bat Xbox`. The Xbox target uses the shared XSX platform package for Series S and Series X; device-profile settings must select the appropriate performance budget on each model. The script intentionally stops when the required SDK/platform extension is absent. It does not bypass platform approval or produce a retail-certification build.

## Cross-platform input, persistence and lifecycle foundation

- `TNRVehiclePawn` maps shared actions (`Throttle`, `Brake`, `Steering`, `Handbrake`) from keyboard and gamepad. Touch UI and accessibility remapping should call the same action layer in the eventual UMG/Enhanced Input implementation; do not add device-specific handling to vehicle physics.
- `UTNRSaveGame` defines a versioned save payload for coins, selected/owned vehicles, last district and graphics preference.
- `UTNRPlatformSubsystem` owns save/load and listens for application background/foreground delegates. It saves on background and deinitialization and broadcasts suspend/resume events for gameplay systems to pause timers, audio, network work and streaming safely.
- `DefaultDeviceProfiles.ini` supplies conservative Windows, Android and iOS starting profiles. `DefaultScalability.ini` defines quality tiers for view distance, shadows, textures and effects. These are configuration baselines only; device matching and quality budgets must be profiled on physical devices.
- Mobile profiles intentionally avoid desktop Lumen and use a mobile renderer path. The desktop renderer settings must not be forced onto iOS/Android.

The save schema is currently a foundation: connect actual garage/economy/settings UI to `GetCurrentSave()` and call `SaveProgress()` after meaningful progression checkpoints. Add migration logic before changing the schema version in a released build. Cloud save, platform account services and console-specific save APIs remain platform integration tasks.

The native mobile performance bridge files in `native/` are currently for the Capacitor prototype. They are not automatically registered in the Unreal app and must not be mistaken for Unreal device profiling. Unreal builds should use platform device profiles plus Unreal Insights, Android GPU Inspector/Perfetto, Xcode Instruments/Metal tools and physical-device captures.

## Garage, mobile driving controls and adaptive platform integration

- `UTNRPlatformSubsystem` exposes `AddCoins`, `GetVehiclePrice`, `BuyVehicle` and `SelectVehicle`. Vehicle purchases use a fixed native catalog (unknown IDs are rejected), debit currency, update ownership/selection and roll back in-memory state if the save fails. Connect the garage UI to these APIs rather than editing save fields directly.
- Player progress is stored in alternating `TNR_PlayerProgress_A` / `TNR_PlayerProgress_B` slots with a monotonically increasing generation. Startup selects the newest valid slot and falls back to the older slot if the newest cannot be loaded. The previous single-slot save name is checked for migration.
- `UTNRMobileControlsWidget` is a native UMG widget with a steering slider and press/hold accelerator, brake and handbrake buttons. The vehicle pawn exposes matching touch actions; the widget is created on mobile when the pawn's mobile controls class is configured. The current native class is the default. Validate simultaneous multi-touch, safe areas, aspect ratios and thumb reach on physical iOS/Android devices before release.
- `SetSteeringAccessibility` persists steering sensitivity, dead zone and inversion. `RemapAxisKey` / `RemapActionKey` update Unreal input mappings and save the key map. A production settings menu still needs to expose these calls and provide reset-to-default and conflict detection.
- The platform subsystem identifies device make/model and OS, polls the generic Unreal thermal-state API on mobile, and steps overall scalability down under severe/critical thermal conditions. Thermal telemetry is platform-dependent; unsupported devices use the generic temperature-level fallback and do not receive a fabricated thermal reading.
- The vehicle disables its World Partition streaming source and Chaos movement tick when the app backgrounds, clears held touch input, then restores the streaming source and movement tick on resume. District checkpoints are persisted through the platform subsystem.

Automated source-contract checks are in `tests/unreal-platform-integration.mjs` and run in CI. They verify wiring and expected source behavior, not C++ compilation or live save corruption recovery. A real UE 5.9 editor build and device test are still required. The mobile HUD needs visual tuning and simultaneous-touch verification; the current steering slider is a first functional control surface, not a final polished virtual steering wheel.

## Native garage and accessibility menus

- `UTNRGarageWidget` builds a runtime UMG garage list from the current native vehicle catalog. It displays the player credit balance, owned/equipped state, and invokes `BuyVehicle` / `SelectVehicle` through `UTNRPlatformSubsystem`.
- `UTNRSettingsWidget` exposes steering sensitivity, dead zone, inversion and reset-to-defaults. It persists the values and applies them to the currently possessed `ATNRVehiclePawn`.
- In the current playable pawn, F1 opens/closes the garage, F2 opens/closes controls/accessibility, and the gamepad special-right button opens the garage.
- The native vehicle IDs and prices are currently a code catalog: starter, s13, supra, rx7, evo and silvia_s15. This menu does not yet display imported vehicle meshes or spawn/swap a corresponding vehicle asset. No Unreal Content vehicle assets are currently present in this source scaffold. The next asset integration requires importing the actual skeletal meshes, physics assets, wheel classes and assigning each catalog entry a vehicle Blueprint/mesh asset in the editor.
- The menu widgets are functional source-level UMG constructs but still need visual styling, focus/navigation polish, responsive safe-area verification and in-editor interaction testing.

## Verification boundaries

The current GitHub workflow runs UE source-contract checks, the Blender geometry generator, clean-scene FBX re-import validation and security checks. It does not build Capacitor Android/iOS wrappers; those legacy wrapper workflows have been removed from the native release path. This repository does not contain the UE 5.9 editor/engine or physical iOS/Android devices. Do not report UE compilation, vehicle mesh integration, simultaneous multi-touch, thermal behavior on Samsung/Xiaomi/iPhone, or save corruption/interrupted-write recovery as passed until tested with the UE 5.9 editor and target devices. The alternating save slots are implemented, but deterministic fault-injection tests against Unreal's actual save subsystem remain to be authored and run.

## Native-first CI and asset-source validation

The Unreal source workflow now spends its CI budget on the UE 5.9 project contracts and source-geometry pipeline. It no longer builds Capacitor Android APKs or iOS Simulator apps from the legacy web bundle; those artifacts were browser wrappers, not native Unreal releases, and are not valid platform deliverables for this project.

Run the static validator from the repository root:

```bash
python3 Unreal/TokyoNightRunUE/Tools/Validation/validate_native_project.py
```

It checks the project descriptor, runtime/editor targets, required module dependencies, platform profile sections, configuration files and Blender generator syntax/content. It warns when the authored World Partition map is missing. To make that missing map a hard failure before attempting a package:

```bash
python3 Unreal/TokyoNightRunUE/Tools/Validation/validate_native_project.py --require-playable-map
```

The Blender geometry generator now includes folded polygon storefront awnings and ribbed cylindrical rooftop water tanks, in addition to the modular building facades, rooftop plant, road details and utility infrastructure. The script's output path is resolved from the working directory so a headless run does not depend on a previously saved .blend file.

**Validation boundary:** CI syntax-checks the Blender script; it does not execute Blender, generate the FBX, import assets, compile Unreal C++, create a playable map, or package/launch a game. The missing World Partition map remains a hard packaging blocker. Do not treat a source-scaffold archive as a playable download.

## Windows package configurations

After the World Partition map and its gameplay dependencies exist, the Windows helper supports:

- `Build-TokyoNightRunUE.bat` — compile the Unreal Editor target for local authoring.
- `Build-TokyoNightRunUE.bat package` — cook and archive a Win64 Development build.
- `Build-TokyoNightRunUE.bat shipping` — cook and archive a Win64 Shipping build.

Packages are separated under `Builds/Win64/Development` and `Builds/Win64/Shipping`. The helper requires a packaged Windows executable and writes a `manifest.json` containing each packaged file's size and SHA-256 digest. This is a versioned, verifiable package folder—not an installer. Create an installer only after clean-machine installation and update/repair testing have been added.

The helper intentionally checks for `Content/Maps/TNR_Tokyo_WP.umap` before cooking. That map is not currently present in the source scaffold, so both package commands are expected to stop at that gate until the real map and required assets are authored in Unreal Editor. The script itself has not been run against a licensed UE 5.9 installation in this environment.

The old GitHub Pages workflow is now explicitly named as a **legacy web prototype** and no longer runs its Chromium build/smoke test on every pull request. It remains available on main-branch updates/manual dispatch as a temporary reference until the native Unreal replacement passes the packaged-playable gate. Its output is not a native release.

## Native-only distribution policy

The GitHub Pages browser-game workflow has been retired in this migration branch. It is a manual no-op and does not build or deploy the HTML/Three.js prototype. The HTML source remains temporarily in the repository as archival reference only; it is not part of the Unreal project or the native packaging commands. After this PR is merged, disable GitHub Pages hosting in repository Settings to remove the already-published static site. Do not delete the archival source until the Unreal replacement is playable and its migration/backup gates are satisfied.


## Current modular streetscape geometry pass

The Blender source generator now builds projecting splayed bay-window shells with separate front and angled side glazing, perimeter frames, side/center mullions and transoms. The high-rise rooftops also include a 24-sided faceted satellite reflector, vertical rim, mast, yoke and feed receiver. These features join into the building's multi-material static mesh before UV0 unwrap and FBX export; they do not create a large number of separate runtime actors.

The generator's earlier details remain in the same batch: balcony balusters and top rails, AC condensers with grilles/louvers, PV panels with segmented cells and mounting rails, fire escapes, water tanks, octagonal vents, road markings, tactile paving, drains, manholes and sagging overhead utility cables.

Use Nanite and HLOD for desktop architecture only after checking the imported static mesh, collision, material slots, UVs and district streaming in the UE editor. Mobile must use separately profiled LODs and simplified collision/material variants; do not assume the desktop Nanite path carries over to mobile. The CI geometry test validates Blender generation and FBX re-import, not final UE material appearance or performance.


### Faceted roof-monitor geometry

The current streetscape generator adds a six-facet glazed roof monitor to mid-rise and taller buildings. Its extruded polygon glazing is reinforced by perimeter steel, longitudinal ribs and two intermediate cross-ribs. These details are joined into the building's multi-material mesh before UV generation/export, preserving facade silhouette detail without turning each mullion into a runtime actor. CI checks the source contract and the generated FBX re-import; visual clearance against rooftop equipment and final UE material response still require editor inspection.

## Native release boundary and current art-source status

- The Windows packaging script calls Unreal's BuildCookRun against this .uproject; it does not invoke the legacy Vite/Three.js/HTML build. Only Unreal-cooked project content is staged into the native Windows package. Keep the archived browser prototype outside the Unreal Content tree and outside all release workflows.
- The GitHub Pages workflow is retired and intentionally performs no deployment. If Pages was previously configured to publish directly from a branch, disable the site separately in repository Settings → Pages; changing a workflow cannot turn off branch-based Pages hosting.
- The last completed clean FBX re-import validated 9 mesh objects and 48,787 polygons, including the detailed traffic-signal assembly. A new pole-mounted distribution transformer has since been added to the Blender generator, source-contract tests and FBX polygon floor; its geometry count awaits the next complete CI run.
- These Blender/FBX results are source-art validation only. The authored World Partition map, in-editor asset/material setup, runtime collision, native executable, clean-machine launch and target-hardware profiling remain release gates. Do not advertise a playable downloadable build until those gates pass.
- UE 5.9 is the current project baseline. Its December 10, 2026 release includes improved Nanite culling; experimental web/WASM support is deliberately not part of Tokyo Night Run's platform matrix. See [Epic's UE 5.9 release overview](https://www.unrealengine.com/news/unreal-engine-5-9-is-now-available).
