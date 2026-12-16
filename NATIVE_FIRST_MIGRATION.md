# Native-first migration and content production plan

**Decision:** Tokyo Night Run's release product is a downloadable native game. Unreal Engine 5.9 is the authoritative runtime and content pipeline. The existing Three.js/Vite/HTML application is a legacy prototype and temporary reference harness only; it is not a release target.

This plan is deliberately additive. The browser game is no longer a release target: its Pages build/deployment workflow is retired, and HTML/Three.js is retained only as archival reference until the native replacement is playable. Removing `index.html` before a playable Unreal replacement exists would destroy the only currently runnable prototype without producing a native game.

## Product targets

| Platform | Intended deliverable | Current honest state |
|---|---|---|
| Windows PC | Downloadable Win64 installer/archive; high/ultimate graphics on capable GPUs | Unreal 5.9 source scaffold; native packaged playable build not yet evidenced |
| Android | Installable arm64 APK/AAB | Prior Capacitor APK is a web wrapper; native Unreal package not yet evidenced |
| iOS/iPadOS | Signed native iOS package | Requires macOS/Xcode, signing and device validation; Unreal package not yet evidenced |
| Nintendo Switch 2 | Native console package | Requires Nintendo approval, SDK/devkit and UE platform extension |
| PlayStation 5 | Native console package | Requires PlayStation partner approval, SDK/devkit and UE platform extension |
| Xbox Series X|S | Native console package | Requires Xbox developer approval, GDK/devkit and UE platform extension |

A platform is not "supported" because a source check, browser test, simulator, emulator or placeholder workflow passes. Only target-engine packaging, installation on appropriate hardware, functional QA, performance captures and platform-holder release requirements can establish support.

## UE 5.9 toolchain snapshot (December 16, 2026)

These are the published UE 5.9 release-note baselines, not proof that the project has been packaged for these platforms. Re-check the relevant platform-holder portal before each release because SDK revisions and access requirements can change.

| Target | UE 5.9 toolchain baseline | Project gate |
|---|---|---|
| Windows PC | Visual Studio 2026 recommended; VS 2022 17.14+ minimum; MSVC 14.38 minimum / 14.50 recommended; Windows SDK 10.0.22621.0 minimum / 10.0.26100.0 default; .NET 10 for VS 2026 | Compile Editor + Win64 Development/Shipping on a Windows runner, then launch and profile on the RTX 5080 PC |
| Android | Android Studio Koala 2024.1.2 Patch 1; NDK r27c; SDK 34 minimum / 36 recommended; shipping target SDK 34; install SDK 26 minimum; Build Tools 36.0.0; CMake 3.22.1; OpenJDK 21.0.3 | Package arm64 APK/AAB, install on Samsung and Xiaomi targets, validate thermals, memory, touch and controller |
| iOS/iPadOS | macOS Sonoma 14 minimum (Sequoia 15 recommended); Xcode 26.0 minimum / 26.1.1 recommended; iOS/iPadOS SDK 17+; Metal 2.4–3.1 | Requires a Mac/Xcode environment, signing assets and physical-device testing; no Mac is currently available in the user's setup |
| Nintendo Switch 2 | SDK 22.2.5 default; 20.5.6 minimum; 23.99.99 maximum; firmware 23.5.0-1.0 default; Nintendo Package Manager 1.9.2; Visual Studio 2022 | Requires Nintendo developer approval, private SDK/devkit and the UE platform extension; do not place NDA SDK material in this repository |
| PlayStation 5 | Prospero SDK 13.00.00.35 minimum/default; 14.00.99.99 maximum; system software 14.40.00.05; Visual Studio 2022 | Requires PlayStation partner approval, private SDK/devkit and platform extension |
| Xbox Series X\|S | GDK April 2026 Update 3; maximum October 2026 (261099); Windows SDK 10.0.22621.0 minimum; Visual Studio 2022/2026 | Requires Xbox developer approval, private GDK/devkit and platform extension; validate Series S and Series X separately |

The engine release notes also state that Nintendo targets use Visual Studio 2022. Keep the shared project code common, but use platform-specific build agents and profiles where the SDKs require them. Android's UE 5.9 release notes set SDK 34 as the default shipping target even though SDK 36 is recommended; revisit the target API before each Play Store submission. The iOS release notes list iOS 17 as the minimum deployment target and Xcode 26.0 as the minimum supported version. These values are a dated engine baseline; storefront policy may require a higher target SDK at submission time. Console SDK version strings above are public UE 5.9 documentation snapshots only; they do not grant access or imply certification.

**Browser exclusion:** UE 5.9 adds an experimental WebAssembly/WebGPU platform target, but Tokyo Night Run must not enable, package, test for release, or publish that target. The release matrix contains only native downloadable packages. Keep the Pages workflow retired and do not reintroduce browser wrappers as mobile deliverables.

## Repository transition policy

1. Keep this existing repository and preserve its history.
2. Treat `Unreal/TokyoNightRunUE` as the primary product project from this point forward.
3. Keep the old browser app isolated as `legacy-prototype` in product planning. Do not add new gameplay features to the HTML/Three.js runtime except security fixes or reference-only fixes required to keep tests understandable.
4. Retire browser builds and Pages deployment immediately; the Pages workflow in this branch is a manual no-op and does not build or publish a website. After this change is merged, disable GitHub Pages hosting in repository Settings to remove the already-published static site.
5. Keep `index.html`, `src/`, `public/`, Capacitor configuration and browser tests as archival source until the native replacement meets the decommission gates. They are not included in Unreal packages and must not be used to ship a web wrapper as a native app.
6. When the native replacement is demonstrably playable and repeatably packaged, remove the active legacy HTML runtime in a separate reviewed change if desired. Retain historical source in Git history.
7. Preserve useful cross-platform documentation, art references, gameplay specifications, test cases and legal/IP clearance records. Port behavior and assets, not browser implementation details.
8. Keep all signing keys, console SDKs, certificates, platform secrets and NDA material outside the public repository.

## Unreal project completion gates

### Gate A — real engine project

- Open `TokyoNightRunUE.uproject` in Unreal Engine 5.9 from a clean checkout.
- Compile the Editor and Win64 Development target with the installed UE toolchain.
- Add a committed, loadable startup map and project game mode; verify the map is not an empty source-only scaffold.
- Add source-controlled project settings, input mappings, collision channels, scalability defaults and packaging configuration.
- Run clean-checkout automation and asset validation. Source-contract tests are necessary but do not substitute for an Editor compile or visual inspection.

### Gate B — playable native Windows vertical slice

- Produce a packaged Win64 Development build, then a Shipping candidate.
- Implement the player vehicle with Chaos Vehicles, fixed-step/stable physics, wheel suspension, differential behavior, tire grip transitions and wet/dry/snow surface response.
- Implement a continuous driveable test district with road collision, junctions, sidewalks, buildings, lighting, traffic, a garage/start flow, pause/settings and save/load.
- Verify keyboard/mouse and Xbox/PlayStation controller action mappings. Test the 360-degree camera, reverse, handbrake, nitro and every menu control.
- Capture real RTX 5080 hardware data; CI software rendering is not representative. Target 60 FPS with 16.67 ms frame pacing, but publish only measured results.
- Inspect ground contact, z-fighting, streaming transitions, sky exposure/haze, wet reflections, shadows and building visibility in a real packaged run.

### Gate C — authored geometry and visual quality

Use a scalable, authored asset pipeline rather than merely increasing polygon counts everywhere.

**Hero vehicles**
- High-density source meshes with clean quad topology, bevelled hard-surface edges, separate body panels, doors, hood, trunk, glass, lamps, mirrors, underbody, interior, wheels, brake discs, calipers and detailed tire tread.
- Create Nanite/static presentation meshes only where supported and beneficial; use conventional optimized meshes and explicit LODs for deformable/dynamic vehicle parts and constrained platforms.
- Keep collision meshes deliberately simple and stable. Never use the render mesh as a high-cost collision hull by default.
- Add damage-ready panel segmentation and material masks for dents, scratches, paint chips, dirt, snow and water.

**City and infrastructure**
- Modular, grid-aligned road kits with accurate curbs, sidewalks, crosswalks, drains, manholes, lane markings, barriers and collision.
- Buildings with varied silhouettes, roof equipment, balconies, storefront recesses, window frames, signage, utility poles and sagging cables.
- Distinct district landmarks, elevated rail/bridges, tunnels, waterfront structures, parking structures and Japanese streetscape props.
- Nanite where it improves static architecture; HLOD, instancing, mesh LOD and occlusion/visibility controls for district-scale density.
- World Partition cells must prioritize road, collision and navigation availability ahead of decorative content to prevent missing-ground and disappearing-building defects.

**Surface and weather**
- PBR material sets with albedo, normal, roughness, ambient-occlusion and optional height/detail maps.
- Layered asphalt: aggregate, cracks, patches, painted markings, tire rubber, puddle masks and wetness response.
- Rain, snow, slush, frost, seasonal foliage, tire tracks, windshield wipers and pooled water with bounded particle and simulation budgets.
- Avoid global white fog/overexposure. Validate exposure, fog density, sky atmosphere and tone mapping in day, night, rain, snow and tunnel transitions.

### Gate D — cross-platform native runtime

- Keep gameplay, vehicle handling, progression, save schema, world content identifiers and UI state common in Unreal.
- Isolate platform services behind interfaces for input, storage, achievements, commerce, lifecycle, haptics and networking.
- Use per-platform renderer/device profiles and quality tiers. Do not force PC Nanite/Lumen settings onto mobile or Switch.
- Android: UE Android arm64/Vulkan baseline, touch/controller support, pause/resume, thermal and memory validation.
- iOS: UE Metal, safe areas, touch/controller, background/resume, physical-device validation and signed distribution.
- Consoles: use official platform extensions and approved SDKs/devkits; keep all NDA material private.
- Maintain common gameplay behavior while varying geometry LODs, texture residency, crowds, traffic, weather and reflection quality by platform.

## Performance and quality rules

- Vehicle physics must be fixed-step and independent of render FPS.
- Stream asynchronously; do not unload roads, collision or navigation underneath the player.
- Pool debris, particles, skid marks and transient actors.
- Use near/mid/far simulation tiers for traffic and pedestrians.
- Profile CPU and GPU separately, including shader compilation, draw submission, memory, streaming and thermal behavior.
- Test worst-case repeatable routes: dense traffic, heavy rain, snow, collisions, district transitions and car meets.
- Require 60-minute PC/console and 30-minute mobile soak tests with no crashes, runaway memory growth or unbounded frame-time spikes.
- Keep the RTX 5080 Ultimate tier visually ambitious, but do not make it the only quality path.

## Build and release pipeline

1. Keep source-contract tests as quick CI checks.
2. Add a real Unreal Editor compile and Win64 package job on a self-hosted Windows runner with licensed UE 5.9 installed, subject to Epic licensing and runner setup.
3. Add automated packaged-build launch/smoke tests where the runner supports GPU rendering; label software-rendered jobs accurately.
4. Produce versioned Windows artifacts with manifests, checksums and symbols retained for crash diagnosis.
5. Add Android/iOS native Unreal packaging only when the corresponding UE toolchains and signing setup are configured.
6. Add console packaging only on approved private runners with official SDKs.
7. Keep browser Pages deployment retired permanently; only native Unreal packages may be published as game releases.

## Legacy HTML source removal gates

Browser game deployment is retired independently of source removal. Do not delete the archival HTML source until all are true:

- A native Unreal Win64 build launches and is playable from a clean machine install.
- The core gameplay loop, city traversal, vehicle handling, menus, controls, save/load and settings work in the packaged build.
- Windows build artifacts are versioned, downloadable and checksum-verified.
- The agreed mobile and console roadmaps have honest build prerequisites and no browser-wrapper deliverable is mislabeled as native.
- The user has a recoverable repository backup and the migration branch is reviewed.
- A separate PR removes the active legacy HTML runtime, if desired, without deleting useful design documentation or history.

## Immediate next engineering sequence

1. Inspect and complete the Unreal C++ modules, target rules, input and platform lifecycle integration.
2. Create/validate a real UE 5.9 startup map and a minimal drivable Chaos vehicle test track.
3. Add the first authored road/building/vehicle asset set with collision, LODs and material validation.
4. Package and launch Win64 on real Windows hardware; record frame-time, VRAM, crash and visual inspection evidence.
5. Expand the test district into streamed Tokyo neighborhoods only after the vertical slice is stable.
6. Port gameplay systems in priority order: driving/physics, world streaming, garage and UI, traffic/pedestrians, weather/damage, progression and multiplayer only after the single-player baseline is reliable.

## Evidence discipline

Every status report must distinguish: source checks, Editor compilation, packaged build, successful launch, gameplay QA, visual inspection, hardware profiling, soak testing and certification. Never collapse these into a single "build passed" claim.
