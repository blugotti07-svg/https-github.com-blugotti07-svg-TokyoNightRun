# Console porting and hardware budgets

Tokyo Night Run is moving toward a single Unreal Engine 5.7 game with platform-specific configurations. The HTML/Vite browser game has been removed. Unreal Engine 5.7 is the sole intended game runtime; legacy JavaScript/GLB material is retained only as offline migration input.

## Target platforms

- Nintendo Switch 2
- PlayStation 5
- Xbox Series S
- Xbox Series X
- Windows PC

The machine-readable starting budgets live in `Config/TNRConsoleProfiles.json`. They are project targets, not claims about measured performance or the consoles' full hardware resources. Tune every value with the appropriate development kit, profiling tools and platform technical requirements.

> **Integration status:** `TNRConsoleProfiles.json` is currently a planning and validation contract, not a runtime-loaded Unreal Device Profile. The platform values must be translated into approved UE 5.7 Device Profile/Scalability configuration using the exact platform identifiers supplied by each SDK, then verified on development kits. The existing `DefaultEngine.ini` is a high-fidelity starting renderer baseline and must not be assumed safe for every console without those overrides.

## Performance strategy

### Nintendo Switch 2
- Separate handheld and docked display modes; dynamic internal resolution.
- Use baked lighting, reflection captures and inexpensive screen-space effects as the baseline. Do not assume desktop Lumen, hardware ray tracing or virtual shadow maps are viable.
- Use HLOD, aggressive mesh LOD, instancing, compact materials and small texture residency.
- Scale weather, crowds, traffic simulation and debris before reducing vehicle simulation quality.
- Add a 30 FPS fallback if the 60 FPS target cannot be held consistently under thermal and worst-case city loads.

Nintendo lists a 1920x1080 handheld screen, a custom NVIDIA processor, and docked output up to 4K/60. Those are output capabilities, not a guarantee that the game should render every frame at native 4K. See [Nintendo Switch 2 technical specifications](https://www.nintendo.com/us/gaming-systems/switch-2/tech-specs/).

### Xbox Series S
- Treat this as the constrained baseline for the Xbox family.
- Target 1080p/60 performance mode with dynamic resolution and a 1440p/30 quality fallback.
- Reduce active Chaos vehicles, pedestrian simulation radius, shadow distance, weather particles, debris and unique material variants.
- Prefer baked/reduced-cost lighting and reflection captures; hardware ray tracing stays off in the baseline.

### PlayStation 5 and Xbox Series X
- Default to a 1440p/60 performance target with dynamic resolution.
- Offer a 4K/30 quality target only after profiling confirms stable frame pacing.
- Use HLOD and World Partition for the city; reserve the most expensive geometry, reflections and effects for nearby gameplay.
- Evaluate Lumen and ray tracing independently. Do not enable expensive ray-traced effects globally without a measured GPU and memory budget.

Published console specifications describe capabilities, not guaranteed game performance. See [Sony PS5 specifications](https://www.playstation.com/content/dam/global_pdc/en-gb/corporate/support/manuals/ps5-docs/2100ab/CFI-21XX_PS5_Instruction_Manual_Web%24en-gb.pdf) and [Xbox Series X technical specifications](https://www.xbox.com/en-us/consoles/xbox-series-x/).

## Shared systems that protect frame time

1. Keep vehicle physics on a fixed timestep and interpolate visuals; never tie steering, grip or collision response to render FPS.
2. Simulate full traffic only near the player. Convert mid-distance traffic to lightweight lane agents and far traffic to instanced visuals.
3. Use object pools for collision debris, skid marks, rain splashes and temporary effects.
4. Stream World Partition cells asynchronously. Keep roads, collision and navigation available before decorative district content.
5. Use HLOD, instancing, shared materials and texture atlases to control draw calls and memory churn.
6. Set per-platform limits for active physics bodies, particles, shadow distance, texture pool and maximum texture dimensions.
7. Profile repeatable worst-case routes: dense traffic, rain, snow, collisions, district boundaries and car meets.
8. Require sustained frame-time captures and thermal soak tests before raising a platform's quality settings.

## Native profiling handoff

The Unreal-specific capture procedure and native equivalents for suspension reuse, traffic broad phase and streaming budgets are documented in [PROFILING_AND_OPTIMIZATION.md](PROFILING_AND_OPTIMIZATION.md). These steps apply to the native Unreal runtime on every platform.

## Build entry point

Once the required approvals, SDKs, UE 5.7 platform extensions and playable map are present, use `Build-ConsoleTarget.bat Switch2`, `Build-ConsoleTarget.bat PS5` or `Build-ConsoleTarget.bat Xbox`. The Xbox target cooks the shared XSX platform; Series S and Series X require separate runtime device-profile budgets. The script checks for the corresponding platform extension and stops rather than pretending to package when it is missing. These are development packages only.

## Access and build prerequisites

Console builds cannot be produced from this public repository alone. The developer account must be approved by each platform holder, the appropriate console SDK/GDK and development hardware must be provisioned, and Epic's console platform extensions/source access must be available for the project's Unreal version. Keep SDKs, NDA materials, certificates and platform secrets out of this repository.

- [Nintendo Switch 2 developer access](https://developer.nintendo.com/home/developing-for-switch2)
- [Epic's Unreal Engine console development overview](https://dev.epicgames.com/documentation/unreal-engine/consoles-development-in-unreal-engine)
- [Epic's Switch 2 UE 5.7 release notes](https://dev.epicgames.com/documentation/unreal-engine/nintendo-switch-2-release-notes-ue-5-7)

Nintendo's public portal currently states that it is not accepting requests for Switch 2 development-environment access. That status must be checked again before scheduling a Switch 2 devkit milestone.

## Release gate

A platform is not marked supported until its native target compiles with the approved SDK, launches on retail-equivalent hardware, passes controller/save/suspend/resume/network and certification checks, and completes worst-case performance and thermal testing. GitHub source checks are not console certification.
