# Native application migration and release gates

## Product decision

Tokyo Night Run ships as a native Unreal Engine 5.7 application. A hosted browser game, Electron-hosted WebGL runtime, and Capacitor WebView are not final release targets. The legacy Three.js/Vite code is retained only as a temporary reference/regression source while equivalent gameplay and content are rebuilt in Unreal; it must not be used as the shipped game runtime.

## Platform matrix

| Platform | Native deliverable | Required release proof |
|---|---|---|
| Windows PC | Unreal packaged x64 application / installer | UE 5.7 cook + package, launch, save/load, controller, GPU profiling, crash-free route soak |
| Android | Native Unreal APK for QA; signed AAB for store | Android toolchain build, install/launch on physical devices, touch/controller, suspend/resume, thermal and memory soak |
| iOS | Native Unreal iOS app | macOS + Xcode, signing/provisioning, physical-device install, controller/touch, suspend/resume, thermal and memory soak |
| Nintendo Switch 2 | Approved native Unreal console package | Nintendo approval, SDK/platform extension, devkit build and certification |
| PlayStation 5 | Approved native Unreal console package | PlayStation partner approval, SDK/platform extension, devkit build and certification |
| Xbox Series S / X | Approved native Unreal console packages | Microsoft partner approval, GDK/UE platform extension, devkit build and certification |

Console SDKs, platform extensions, signing assets and NDA material must never be placed in this public repository. A generic GitHub runner cannot create retail-ready console packages. Nintendo's developer access status must be checked directly with Nintendo before a Switch 2 milestone is scheduled.

## Current repository truth

- Unreal Engine 5.7 C++ module and project configuration exist.
- Native vehicle, garage/settings, mobile-input, save/lifecycle, wet-road, headlight and sakura source scaffolding exists.
- A new `ATNRArchitecturalDetail` actor generates a three-tier chamfered octagonal rooftop housing with a true hollow octagonal crown through `UProceduralMeshComponent`. It builds only on construction, uses one mesh section, clamps editor dimensions, validates contour winding/convexity/nesting in source tests and disables collision on decorative geometry.
- Source-contract tests can check project wiring and geometry-generation contracts.
- **The authored playable World Partition map `Content/Maps/TNR_Tokyo_WP.umap` is not present in the repository yet.**
- The Unreal source-contract workflow is not an Unreal Editor compile, cook, package, launch, or visual inspection.
- Windows Electron and Android/iOS Capacitor packages are transition artifacts only and do not satisfy the native-app release requirement.

## Native game milestones

### 1. Native PC vertical slice

1. Create and commit the UE 5.7 playable map `/Game/Maps/TNR_Tokyo_WP` with a verified GameMode, vehicle pawn, PlayerController, Enhanced Input mappings, collision and World Partition settings.
2. Build one fully drivable Tokyo block: arterial road, side street, four-way intersection, sidewalks, crosswalks, curbs, drains, signs, utility poles/wires, storefronts, rooftop equipment and parked/traffic vehicles.
3. Replace placeholder vehicle meshes with original high-quality vehicle assets and authored collision; implement and tune Chaos Vehicles suspension, tire forces, differential behavior, wet grip, tire heat/wear, damage and controller handling.
4. Add the native garage, loading, pause, settings, save/load and accessibility UI; no web runtime dependency.
5. Package and launch a native Windows build. Verify the packaged build on the user's RTX 5080 and Microsoft Edge is not a runtime dependency.
6. Capture real frame-time, GPU, VRAM, CPU, streaming and crash telemetry on repeatable wet/night/dense-traffic routes.

### 2. High-fidelity environment and geometry

- Use modular, authored meshes for buildings, balconies, parapets, shopfronts, awnings, HVAC housings, tanks, cable trays, utility hardware, drains and street furniture.
- Prefer bevelled/chamfered and stepped polygon silhouettes with correct normals, UVs, collision and LODs. Hollow rings and concave outlines must use a triangulation method that correctly preserves holes; never use a naïve triangle fan for concave polygons.
- Use shared materials, mesh instancing, Nanite only where appropriate, HLOD, authored collision proxies and distance-based detail. Do not allocate a unique procedural mesh per repeated building if an instanced/shared mesh will do.
- Build PBR asphalt with roughness/normal variation, patching, cracks, drains, tire polish and puddle masks. Wet reflections must be roughness-controlled, not mirror-like.
- Use restrained physically based exposure, local emissive lighting, reflection captures/Lumen according to platform, rain/snow particles, wipers and seasonal ground states. Snow accumulation must not be simulated as a white fog overlay.
- Validate geometry for non-manifold edges, self-intersections, inverted winding, UV seams, collision leaks, z-fighting and LOD popping.

### 3. Mobile native builds

- Android and iOS use the same native Unreal gameplay and authored assets, with platform-specific device profiles, scalability, memory budgets, input and thermal behavior.
- Keep 60 FPS as a measured target where hardware allows, not a guarantee. Add a stable lower-frame-rate mode rather than allowing thermal throttling to cause erratic frame pacing.
- Android QA covers Samsung S20+, newer Samsung devices and representative Redmi/Xiaomi devices.
- iOS builds require a Mac with Xcode and Apple signing. Windows can prepare source but cannot complete iOS packaging/signing.

### 4. Console ports

Port only after the native PC vertical slice is playable and content is built with scalable geometry/material budgets. Switch 2 handheld/docked, PS5, Xbox Series S and Xbox Series X receive separate device profiles and measured content budgets. Controller, suspend/resume, storage, certification and worst-case frame pacing must pass on each development kit.

## Quality gates

A platform is not marked supported until all of the following pass:

- Native Unreal compile, cook and package using the correct platform toolchain.
- Install and cold launch on target hardware; no dependency on a browser, hosted URL, WebView or Electron.
- Playable start-to-driving loop, menus, controls, garage, save/load, suspend/resume and recovery from interrupted sessions.
- Geometry, material, lighting and streaming visual review at speed and at district boundaries.
- Long-session memory, thermal, frame-time and crash testing under dry, rain, heavy rain, snow and dense traffic.
- Platform-specific signing, store or certification requirements.

Static source tests are useful regression gates but cannot substitute for Unreal Editor compilation, a packaged native launch, or visual/hardware testing.
