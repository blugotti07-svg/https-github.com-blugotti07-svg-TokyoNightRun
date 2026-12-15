# Tokyo Night Run

Tokyo Night Run is being converted into a fully native Unreal Engine 5.7 game with installable builds as the only final product. The legacy Three.js runtime and its Electron/Capacitor packaging are transition-era prototypes only; they are not the target game, are not a browser release, and must not be treated as the final Windows, Android, or iOS deliverables. The Unreal project is the native source of truth for gameplay, rendering, physics, geometry, saves and platform input. It is still an early source scaffold: the authored playable map, production art, complete vehicle/world gameplay and native device validation remain required before a real release.

## Repository

The active development line is committed directly to `main`. The connected GitHub repository is currently public. Do not commit credentials, private keys, signing certificates, personal data, licensed third-party assets, or unreleased material that must remain confidential. Repository visibility is not a substitute for an IP clearance review.

## First boot: driver creation

- The first screen asks the player for a username and age, then lets them choose skin tone, hairstyle, hair color and outfit color.
- The prototype stores this profile in local device storage only. It does not create an online account or transmit age/profile data. After the first setup, the saved driver is loaded automatically on later boots.
- The customized avatar appears beside a parked vehicle only during a wheel-removal action. The player cannot freely exit the car or walk around the world.

## Loading screen

- Original in-game-inspired car artwork, beginner driving tips, a white tip text treatment, black/red theme and a thin bright-red progress line with a 0–100% indicator.

## Graphics settings

Five selectable presets are available: LOW, MEDIUM, HIGH, VERY HIGH and ULTIMATE. The first launch performs a local GPU shader and CPU throughput scan, then recommends a preset using benchmark results and available device memory/display hints. Players can prioritize smoother driving, balanced performance or visual quality. The presets make substantial changes to render scale, shadow-map size, anisotropic filtering, environment reflections, lighting, weather, detail distance and world density. ULTIMATE targets native 4K where the display and hardware support it; it is not a 4K guarantee on phones. No preset guarantees 60 FPS. See HARDWARE_SCAN.md.

The HUD now shows MPH in a glossy white speed readout that gradually shifts red above 100 MPH. Hold Shift (or the mobile NITRO button) while accelerating to use the boost meter. Nitro drains under boost and regenerates when released.

The car body uses a procedural sky/cloud/sun environment map and clearcoat material for image-based reflections. This is not hardware ray tracing. Real ray tracing would require a different rendering path and compatible desktop/mobile hardware.

## Current gameplay

- Drive through a procedural neon Tokyo night environment with rain, traffic and a chase camera.
- Park nearby and hold E to remove a wheel; each wheel earns 100 points and exposes concrete support blocks.
- Wheel theft can trigger a police pursuit. A pull-over deducts 1,000 points; the police-stop visuals and terminology are original project content.
- Start a taxi fare with T for 400 points or a street race with G for 750 points.
- Character customization is visual; the driver appears beside the target car during tyre theft only.

## Tire behavior and surface effects

- The player car uses rounded tire geometry, sidewall/rim detail and tread blocks.
- Sustained handbrake use and high slip generate separate rear-tire skid decals. Tire abrasion/heat are approximated and gradually affect available grip; this is an arcade model, not a calibrated tire solver.
- Nitro is a temporary acceleration boost with a regenerating meter.

## Super Ultra Resolution texture pack

The in-game Texture Pack panel includes the requested 5.2 GB storage confirmation and platform-specific heat/battery warnings (Android, iPhone, or desktop), followed by an Install Textures step. The installer is wired to look for `assets/super-ultra-resolution/manifest.json`, cache each listed asset, and restart only after successful installation.

**The actual 5.2 GB texture payload and manifest are not included or published yet.** Until those assets are authored, packaged, hosted and tested on Android/iOS, installation will report that the package is unavailable and will not falsely mark it as installed. The Super Ultra Resolution city density, high-resolution materials, advanced rain and sun-ray assets are therefore planned pack content, not currently delivered content.

## World interactions and damage

- Pedestrians have simple walking and stumble/knockback states when struck. This is a non-graphic arcade response, not a full human biomechanics simulation.
- Roadside lamps can tip/fall after impacts. Fire hydrants can be knocked loose and move under a basic gravity/impulse model.
- Player, traffic and parked-car body meshes use subdivided geometry so impacts can deform different surface areas into visible dents. Each impact creates a different deformation pattern.
- Collision response, pedestrian motion, suspension, tire behavior and prop destruction are still simplified game physics. They need tuning and testing.

## Native downloadable-app direction

The release target is a native Unreal Engine 5.7 application on every supported platform. There will be no hosted browser-game release and no WebView/Electron/Capacitor wrapper as the final game runtime. The old Three.js/Vite project is retained temporarily as a reference and regression source while gameplay systems and art are rebuilt natively; it is not the shipping architecture.

- **Windows PC:** native Unreal packaged x64 application, with high/ultimate geometry and rendering tiers for capable GPUs.
- **Android:** native Unreal Android package (APK for direct testing; signed AAB for store distribution), with device-tier scalability and thermal-aware budgets.
- **iOS:** native Unreal iOS package, built and signed with Xcode on macOS and distributed through Apple's approved channels.
- **Nintendo Switch 2, PlayStation 5, Xbox Series S and Xbox Series X:** native Unreal platform targets after platform-holder approval, SDK access, UE platform extensions and development-kit validation.

The Unreal project currently has C++ gameplay/platform scaffolding and source-contract checks, but no authored playable `Content/Maps/TNR_Tokyo_WP.umap` is present yet. Therefore it is not accurate to call any native platform build complete or downloadable today. The first release gate is a playable native PC vertical slice, followed by Android/iOS validation and then approved console ports. See [NATIVE_APP_MIGRATION.md](NATIVE_APP_MIGRATION.md) and [the console porting guide](Unreal/TokyoNightRunUE/CONSOLE_PORTING.md).

Legacy browser-runtime sections later in this README document prototype behavior only. They are not requirements to preserve a browser game in the final product.

## Native Windows / PC app

The final PC release is a native Unreal Engine 5.7 x64 application, not the Electron/Three.js prototype. The native Unreal project is not yet ready to package: the playable World Partition map and complete native game content still need to be authored and validated. The legacy Electron packaging command is not a release path and its CI artifact publishing has been removed.

Once the native PC map and content are complete, package from Unreal Editor or the project's validated Unreal build script using the installed UE 5.7 toolchain. The release gate requires a cold launch and repeatable gameplay test on Windows hardware, including the RTX 5080 target. No native PC download is published until that gate passes.

## Native Android app

Android will be packaged directly from the Unreal Engine 5.7 project as a native APK for QA and signed AAB for store distribution. It will not use Capacitor or a WebView. The Android native target is not release-ready yet; device-profile tuning, a playable map, physical-device testing, signing and store checks remain outstanding.

## Native iOS app

iOS will be packaged from Unreal Engine 5.7 as a native application. Building and signing require macOS, Xcode, Apple provisioning and signing credentials. The legacy Capacitor simulator workflow is not a native release build and has been removed from platform release validation.

## Native console apps

Switch 2, PS5, Xbox Series S and Xbox Series X require their approved native Unreal platform extensions, SDK/GDK access and development hardware. Console artifacts cannot be produced by the public generic CI workflow. See [the console porting guide](Unreal/TokyoNightRunUE/CONSOLE_PORTING.md).

## Performance and status

60 FPS is a target, not a guarantee. Device profiling, thermal testing and tuning on actual phones/PCs are still required. The current cars and city are procedural placeholders. Detailed authored vehicle assets, advanced tire/suspension simulation, audio, persistent online services, save-data management, QA and store packaging remain future work.


## Procedural open-world districts

The current browser build now includes a modular nine-district Tokyo city belt: Shinjuku neon core, Akihabara electric city, Asakusa old-town/shrine quarter, Yamanote elevated-rail district, Tokyo Bay waterfront, Roppongi skyline, Ikebukuro crossroads, Odaiba bay promenade and Ueno park district. Each 200 m district chunk contains a side-street grid, sidewalks, cross streets, procedural buildings, lit facade windows and district landmarks. Chunks recycle in a bounded 1.8 km loop to control memory and draw-call growth on mobile devices; this is an expanding open-world foundation, not yet a seamless unrestricted driving map.

The district generator lives in `src/open-world.js` and exposes district metadata, update hooks and diagnostics. Its data-driven chunk structure is intended to map to Unreal Engine 5.7 World Partition cells, PCG building placement, spline roads and landmark Blueprints during migration. The present driving controller still uses a forward-scrolling road model; true free-roam street navigation, intersections, route selection and world persistence remain subsequent milestones.


## Free-roam Tokyo street grid

The default driving mode is now a bounded free-roam street grid: 9 by 9 street axes create 81 connected intersections across an 800 m × 800 m district, with crosswalks, sidewalks and two-way street corridors. The car uses world-space heading and position, so steering changes direction through the road network instead of moving the scenery toward the player. Press **M** or use the HUD mode button to switch between the connected street grid and the original expressway run.

The grid uses 256 instanced building blocks, a 24/48-person instanced pedestrian crowd, shared facade textures, instanced road markings and instanced street furniture to reduce draw calls. It is a procedural starter district, not a full-scale map of Tokyo. Collision against individual buildings, traffic AI that navigates the junction graph, traffic-light phases, GPS routing and persistent streamed districts are follow-on tasks.

## Mobile performance strategy

- Touch controls remain available on Android/iOS; first-run hardware benchmarking recommends a quality tier rather than assuming all phones are equivalent.
- Render pixel ratio, shadow maps, reflections, anisotropy, particles, traffic and detail distance are capped by measured capability and adaptive frame-time pressure. Capable iPhones and Android flagships can use higher settings; older or thermally constrained devices receive conservative limits.
- Runtime diagnostics expose the rolling frame-time estimate, estimated FPS, pixel ratio, device class and street-grid counts.
- **60 FPS is the target, not a guarantee.** Actual performance depends on device GPU, browser/WebView, thermal state, battery mode and screen resolution. Device profiling and real iPhone/Android testing are still required before claiming a stable 60 FPS.


## Separate mobile hardware profiles

The iOS and Android Capacitor deliverables use a platform performance manager rather than one generic mobile preset. The first-run WebGL/CPU scan works in the browser and WebView. The iOS native bridge source can probe Metal GPU families, processor count, memory, Low Power Mode and thermal state once registered. The Android native bridge and ADPF integration are still incomplete; see HARDWARE_SCAN.md and native/README.md. See `DEVICE_PERFORMANCE.md` and `native/README.md` for the platform setup and physical-device validation matrix. The runtime targets 60 FPS and a 15% workload reserve, but operating systems retain CPU/GPU scheduling and the reserve must be verified with native profilers. Native bridge source must be added/registered in the generated Xcode and Android projects before native telemetry is active.


## Realistic cars and adaptive rendering

The player car now uses a bevelled procedural body shell, detailed tyre tread, alloy spokes, brake discs and calipers. Traffic cars use metallic clearcoat materials and rounded wheel assemblies. A procedural neon Tokyo skyline is included in the environment reflection map so the body paint and glass pick up colored city-light reflections. These are image-based environment reflections, not ray tracing.

The adaptive renderer adjusts building window detail, vehicle LOD, traffic count/update cadence, rain/snow/petal counts, pedestrian simulation cadence, shadow availability, anisotropic filtering and bump-map use according to device profile and sustained frame time. GPU resolution continues to scale dynamically. The current texture strategy is tier-based filtering and detail reduction; true memory-budgeted streaming/unloading of a large asset pack is not implemented yet.

See [RENDERING_SYSTEM.md](./RENDERING_SYSTEM.md) for the subsystem matrix, implementation details and remaining validation requirements.


## Separate dirtbike mode

An original motocross-inspired dirtbike is available alongside the street cars, with glossy clearcoated plastic bodywork, dynamic mirror reflections, shadow-casting mirror housings, detailed wheels and frame, and a helmeted rider wearing a jersey and gloves. Dirtbikes can enter street races or a dedicated 1,100 m dirtbike sprint for points. Hold **Q** / **WHEELIE** to lift the front wheel; use **E** / **EMOTE** during a wheelie for a rider gesture and combo reward. **C** / **1P VIEW** switches to the cockpit with a digital mph display, handlebars, gloves and mirrors. The digital speed display turns red above 120 mph.

See [DIRTBIKE_MODE.md](./DIRTBIKE_MODE.md) for controls, physics and rendering details.


## Neon nightlife, fireworks and road events

The world now has blue neon bar frontage and lighting, distant neon fireworks (more prominent from the dirtbike cockpit), wind-deformed flags, wet-road puddles and ballistic water splash droplets. Wet burnouts throw water spray. An original 18-wheel gravel truck opens its rear hatch, spills instanced gravel into a persistent trail, and passing vehicles kick the pieces into the air. See [WORLD_EFFECTS.md](./WORLD_EFFECTS.md) for implementation and performance details.


## Expanded Tokyo world, koi ponds and population

- The free-roam district is now an 800 m × 800 m, 9 × 9 street grid with 81 intersections, expanded road markings, 256 procedural building instances and a 24/48-person instanced sidewalk crowd depending on device class.
- The scrolling city belt now contains nine 200 m districts (1.8 km before recycling), with denser building placement and three additional neighbourhood identities: Ikebukuro, Odaiba and Ueno.
- Eight ornamental koi ponds are distributed between the free-roam map and expressway districts. Each pond has a landscaped stone rim, clear-coated water, lily pads, ripples and swimming koi with tail motion.
- NPC traffic now includes original procedural sedan, SUV, hatchback and drift-coupe body styles. Selected drift coupes receive restrained cyan, magenta or violet underglow. Traffic routes through the free-roam street grid as well as the expressway.
- Vehicle silhouettes remain fictional procedural designs. The garage now assigns eight provisional original Japanese-named fictional marques to the eight player cars, each with a distinct in-game emblem design. Names, Japanese readings/translations, logos and vehicle trade dress are candidates only and are not trademark-cleared; see [the IP and release-clearance checklist](./docs/LEGAL_AND_IP_CLEARANCE.md).

## Underground exchange, imported parts and regional crowns

- The underground exchange rotates four limited-time cosmetic parts each UTC week, with fictional makers and origin labels spanning Japan, Germany, Italy, Sweden, the United Kingdom, the United States, France, Australia, South Korea and India.
- The hood-style crate has an animated opening lid, item-by-item published probabilities totalling 100%, cosmetic-only rewards and a fixed 150-coin duplicate refund. The crate costs 900 gameplay-earned coins. No real-money billing or purchasable premium currency is connected.
- Eight player cars are assigned to eight distinct fictional Japanese-named automotive houses with original emblem drawings. Their names, kanji, readings and English glosses remain provisional until native-language and trademark review.
- Eight regional crown boards cover Hokkaidō, Tōhoku, Kantō, Chūbu, Kansai, Chūgoku, Shikoku and Kyūshū/Okinawa. Race, meet and taxi rewards contribute to local reputation and a five-step Street Rookie → Crew Ace → District King → Regional King → National Night Sovereign hierarchy.
- Important limitation: shop rotation, inventory, crates, reputation and rankings are currently client-side/local-storage prototype systems. Weekly timing uses the device UTC clock; the leaderboard uses sample ghost crews. They are not server-synchronized, secure, globally competitive or suitable for real-money rewards.
- Legal and rights work is tracked in [docs/LEGAL_AND_IP_CLEARANCE.md](./docs/LEGAL_AND_IP_CLEARANCE.md). No trademark, copyright, design, trade-dress or loot-box clearance is claimed.

## Vehicle abrasion, deformation and glass damage

- Each car has independently tracked collision count and abrasion level, with impact-specific body/hood/trunk/door dents, paint scratches and exposed-metal chips.
- Front and rear bumpers, headlights and taillights can detach independently. Detached components use gravity, spin, bounce and drag.
- Player and NPC cars have separate front windshield and rear-window panes. High-energy impacts first create a visible spiderweb crack, then break the pane into individually simulated triangular glass fragments.
- The procedural body panels are subdivided to provide enough vertices for localized deformation. Damage is an arcade soft-body approximation, not a finite-element vehicle crash solver; it still needs tuning against a wider range of impact speeds and angles.

## Content size and asset streaming

The map, traffic fleet, pedestrians, fish, ponds, vehicle damage and environmental decoration add actual playable content rather than padding the download with dummy data. Repeated buildings and crowds use instancing, shared materials and distance-based visibility so the larger world does not require every object to be rendered at once.

The optional Super Ultra Resolution pack remains a separate high-storage install target. Its existing 5.2 GB confirmation screen is not proof that a 5.2 GB payload is already present: the authored high-resolution asset bundle and hosted manifest still need to be produced and tested. The current expanded world is primarily procedural, so its source/build increase is much smaller than a fully authored multi-gigabyte texture and audio library.


Implementation notes: [city density and koi ponds](./CITY_DENSITY.md), [vehicle abrasion and glass damage](./VEHICLE_DAMAGE.md), and [environment effects](./WORLD_EFFECTS.md).


## First-run hardware scan and graphics choice

The first launch performs a short local WebGL GPU benchmark and JavaScript CPU throughput test, reads available memory/core/display hints, and recommends a preset. Results are cached on-device and not uploaded. The player can choose smoothness, balance or higher visual quality. ULTIMATE is 4K-ready only when display resolution and device capability permit; the current procedural assets are not yet photorealistic authored content. See [HARDWARE_SCAN.md](./HARDWARE_SCAN.md).


## Camera, regional map and vehicle pass

The driving camera now includes a front-facing 360° orbit view (B or the FRONT / 360 CAM control), persistent free-look orbit, and recovery when the follow target teleports or drifts outside its safe radius. Key remapping now rejects duplicate bindings by unassigning the previous action, and the in-game scan-again action runs a fresh benchmark without depending on a cached first-launch panel. The free-roam street grid expands to a 1.4 km square with 225 intersections and 784 instanced buildings; the connected regional route chunks cover Tokyo, Yokohama, Hakone, Fuji, Kyoto, Osaka, Hokkaido and Okinawa. Traffic and car-meet vehicles now use tapered cabin profiles, richer alloy wheel assemblies and more aerodynamic silhouettes. These are procedural browser-game models, not photogrammetry or a complete real-scale Japan map.


## Console expansion: Switch 2, PS5 and Xbox Series

The Unreal Engine 5.7 project now has a provisional hardware-budget matrix for Nintendo Switch 2 (handheld/docked), PlayStation 5, Xbox Series S and Xbox Series X. See [the console porting guide](Unreal/TokyoNightRunUE/CONSOLE_PORTING.md) and the machine-readable [console profiles](Unreal/TokyoNightRunUE/Config/TNRConsoleProfiles.json). The profiles define starting targets for dynamic resolution, traffic/crowd simulation, weather particles, debris, shadows, lighting/reflections, texture streaming and hero texture dimensions.

These are design budgets, not measured performance or completed native ports. Console builds require approval from each platform holder, access to the relevant SDK/GDK and Unreal platform extensions, and testing on development hardware. The current browser/Three.js build remains a PC prototype; console release work belongs in the Unreal project. The Switch 2 public developer portal currently says development-environment access requests are not being accepted.


## Performance audit

Recent browser-runtime improvements and the repeatable profiling plan are documented in [docs/PERFORMANCE_AUDIT.md](docs/PERFORMANCE_AUDIT.md). The live frame/subsystem profiler and capture protocol are documented in [docs/RUNTIME_PROFILING.md](docs/RUNTIME_PROFILING.md). The audit distinguishes source-level regression checks from real GPU/console benchmarks; no platform FPS claim is made without target-hardware captures.
