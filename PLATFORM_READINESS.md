# Tokyo Night Run platform readiness matrix

This document is the release contract for the single Unreal Engine 5.7 game. The HTML/browser entry point, Vite build, Electron shell and Capacitor wrappers have been removed. Remaining JavaScript modules and GLB bundles are offline migration/test references only; they are not a playable prototype or release target.

## Target matrix and evidence required

| Platform | Current evidence | UE 5.7 target | Required before release |
|---|---|---|---|
| Windows PC | No native Unreal package yet; former browser runtime retired; RTX 5080 user PC not yet profiled | Native Win64 Development/Shipping build, DX12/SM6 where supported | UE editor compile, packaged build, keyboard/controller, save, graphics settings, GPU/VRAM and 30-minute stress capture |
| Android phones/tablets | No native Unreal APK/AAB yet; former WebView wrapper retired | UE Android arm64 package with Vulkan baseline and GLES fallback only if required by support policy | UE 5.7 Android toolchain/SDK build, install/launch, touch/controller, pause/resume, thermal and memory tests on representative Samsung, Xiaomi/Redmi and SoC tiers |
| iPhone/iPad | No native Unreal iOS package yet; final signing requires macOS/Xcode and Apple developer credentials | UE iOS package using Metal | Xcode compile/sign, simulator smoke, physical iPhone/iPad install, touch/safe-area/orientation, background/resume, thermal and memory tests |
| Nintendo Switch 2 | Static target-budget/source contract only; no SDK/devkit build | UE 5.7 platform extension and approved SDK target | Platform-holder access, SDK/devkit, platform-specific renderer profile, controller/suspend/resume, performance and certification |
| PlayStation 5 | Static target-budget/source contract only; no SDK/devkit build | UE 5.7 platform extension and approved SDK target | PlayStation partner access, SDK/devkit, platform-specific renderer profile, TRC and performance validation |
| Xbox Series S/X | Static target-budget/source contract only; no GDK/devkit build | UE 5.7 platform extension and approved GDK target | Xbox developer access, GDK/devkit, separate Series S/X budgets, XR and certification checks |

A successful source-contract or source-archive job is evidence only for that job. It does not compile the Unreal project, certify a retail device, prove 60 FPS, or establish platform-holder approval.

## Architecture rules

- Keep gameplay rules, vehicle handling, progression, saves, UI state and content identifiers shared in the Unreal project.
- Isolate platform code behind Unreal platform abstractions and capability interfaces. Do not branch core gameplay on device model strings.
- Use fixed-step vehicle physics with render interpolation. Rendering cadence must never change tire grip, braking, collision or steering response.
- Treat input as action mappings: keyboard/mouse, touch, Xbox/PlayStation/Nintendo controllers, and accessibility remapping must feed the same gameplay actions.
- Use platform save APIs and safe checkpointing; handle suspend, resume, process termination and interrupted writes.
- Keep network services, telemetry and commerce optional and resilient to offline operation. Never block driving on analytics or store availability.
- Use World Partition/Data Layers, HLOD, async loading, pooled effects and bounded asset budgets on every target.
- Maintain a common content source with platform-specific texture/mesh/audio quality variants. Do not fork game logic per platform.

## Renderer strategy after the UE 5.7 migration

- Windows high-end: evaluate Nanite, Lumen and hardware ray tracing/DXR as opt-in quality features after profiling.
- PS5/Series X: profile Lumen and hardware RT independently; retain a 60 FPS performance mode and a 30 FPS quality fallback only if measured stable.
- Series S: constrained renderer profile; prefer reduced-cost GI/reflection paths, aggressive HLOD and dynamic resolution.
- Android/iOS: mobile renderer path; baked/static lighting, reflection captures and carefully budgeted screen-space effects. Do not assume desktop Lumen or desktop hardware RT is available in the mobile renderer.
- Switch 2: conservative mobile/console profile with baked lighting and reflection captures as the baseline. Enable advanced features only when UE 5.7 platform support and devkit captures prove them viable.
- All targets: scalable geometry LOD, texture streaming, memory budgets, shader permutations, quality presets and a deterministic low-cost fallback.

## Release gates

1. **Source gate:** static contracts, unit tests, asset validation, dependency/security review and clean build.
2. **Engine gate:** compile the UE 5.7 Editor and every available target configuration from a clean checkout.
3. **Package gate:** produce signed or development packages with correct platform identifiers, entitlements, icons, store metadata and crash reporting.
4. **Functional gate:** install and launch on physical hardware; verify menus, all input paths, save/load, pause/resume, audio, display modes and accessibility.
5. **Performance gate:** repeatable city route under dense traffic, rain, snow, collisions, district transitions and car meets. Capture CPU/GPU frame times, memory, thermal state and battery/power behavior.
6. **Soak gate:** at least 30 minutes per mobile target class and 60 minutes on PC/console targets; no crash, runaway memory growth, thermal runaway or unbounded frame-time spikes. A 60 FPS target requires sustained 16.67 ms frame pacing, not a short average.
7. **Certification gate:** complete each platform holder's current technical requirements and store review. No platform is launch-ready before this gate.

## Known prerequisites and honest status

- The repository currently contains a UE 5.7 C++ source scaffold and renderer baseline, not the complete playable Unreal city. The World Partition map, authored vehicle assets, PCG graphs, district Data Layers, UI and production content still need to be created/imported in the UE editor.
- GitHub Actions currently validates source contracts and archives the Unreal source scaffold; it does not compile Unreal Engine or create Android/iOS wrapper projects. It cannot replace a licensed UE 5.7 installation, platform extensions, private console SDKs or physical-device testing.
- iOS signing and final distribution require macOS/Xcode and an Apple developer signing setup.
- Console SDKs, devkits, platform-holder approvals and NDA material must be obtained through their official programs.
- Do not call a platform supported or launch-ready based only on a source scaffold, static profile, simulator, emulator or successful artifact upload.
