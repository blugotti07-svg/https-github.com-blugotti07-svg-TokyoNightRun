# Native platform build plan

## Release architecture

Tokyo Night Run's shipping game is the **native Unreal Engine 5.7 application**. There is no browser-game or hosted-web-game release target.

- The HTML entry point, Vite browser build, Electron shell and Capacitor wrappers have been removed. There is no browser game to launch or package.
- A small set of JavaScript modules and GLB assets remains only as offline migration/test data. Three.js is a development-only dependency for selected headless regression tests; none of these files are included in the native Unreal runtime or packages.
- All shipping platforms share the Unreal gameplay/content foundation, with platform-specific renderer profiles, input, memory budgets, packaging and lifecycle behavior.
- See [PLATFORM_READINESS.md](PLATFORM_READINESS.md) for the platform matrix and release gates.

## Current native project status

The repository contains a UE 5.7 C++ source foundation, platform configuration, build scripts and static source-contract validation. It is **not yet a complete playable Unreal game**: the authored World Partition map, production vehicle Blueprint/assets, district art, UI assets and final content still need to be created/imported and tested in the UE 5.7 Editor.

The Windows packaging script deliberately refuses to package until `Content/Maps/TNR_Tokyo_WP.umap` exists. A source-scaffold CI artifact is not a playable game installer.

## Windows PC — native Win64

Requirements:
- Unreal Engine 5.7 installed locally.
- RTX-class high-quality renderer profile, plus tested scalable fallbacks.
- Authored World Partition map and required assets.

From the repository root, run `Unreal/TokyoNightRunUE/Build-TokyoNightRunUE.bat` to compile the Editor target. After the playable map and content exist:

- `Unreal/TokyoNightRunUE/Build-TokyoNightRunUE.bat package` produces a Development test package.
- `Unreal/TokyoNightRunUE/Build-TokyoNightRunUE.bat shipping` produces the optimized Shipping package intended for release-candidate validation.

Outputs are separated under `Unreal/TokyoNightRunUE/Builds/Win64/Development` and `Unreal/TokyoNightRunUE/Builds/Win64/Shipping`. The script refuses to package until `Content/Maps/TNR_Tokyo_WP.umap` exists. Install/launch, controller, save/load, graphics settings, crash recovery and sustained RTX 5080 hardware profiling remain mandatory before calling it a release build.

## Android — native Unreal package

Run `Unreal/TokyoNightRunUE/Build-Android.bat` for a Development ARM64/ASTC package, or append `shipping` for a Shipping package. Outputs are separated under `Builds/Android/Development` and `Builds/Android/Shipping`. Configure the UE 5.7 Android SDK/NDK and signing settings first; verify the resulting APK/AAB format and install it on physical devices.

Use the UE 5.7 Android toolchain and Android SDK/NDK configured for that engine version. Package the Unreal project for Android arm64 as APK/AAB using the UE platform tools. Validate install/launch, touch and controller input, pause/resume, Vulkan support, memory use and thermal behavior on representative Samsung, Xiaomi and Redmi devices.

No Android package is currently available. The first Android deliverable must be packaged directly from the Unreal Engine 5.7 project; do not reuse a WebView wrapper or label a source archive as an installable game.

## iOS / iPadOS — native Unreal package

Use Unreal Engine 5.7's iOS target on macOS with Xcode, valid Apple signing/provisioning and the required device support. Package for Metal, install on physical iPhone/iPad hardware, and validate touch safe areas, orientation, suspend/resume, memory and thermals.

A simulator build or unsigned source artifact is not a signed distributable iOS app. Final packaging and signing require macOS/Xcode.

## PlayStation 5, Xbox Series X/S and Nintendo Switch 2

Console packages require platform-holder developer access, approved SDK/devkit hardware and the matching UE 5.7 platform extensions.

- PS5: approved PlayStation access and PS5 platform extension.
- Xbox Series X/S: approved Xbox/GDK access; maintain separate Series S and Series X performance budgets.
- Switch 2: approved Nintendo access and Switch 2 platform extension.

The repository's console build script checks for the relevant local platform files and the authored World Partition map. A source-contract pass does not mean a console package exists or that certification has been completed.

## Performance and release acceptance

- Complete the 30-minute mobile / 60-minute PC-console thermal soak in [PLATFORM_READINESS.md](PLATFORM_READINESS.md).
- Measure CPU/GPU frame times, memory, power and thermal behavior on real target hardware.
- Require sustained 16.67 ms frame pacing before claiming 60 FPS.
- Verify dynamic resolution, scalable geometry/LODs, texture streaming and bounded district loading.
- Test input, safe areas, orientation, save/load, pause/resume, offline operation and crash recovery.
- Complete each platform's packaging, signing, store and certification gates.

No browser, WebGL, Capacitor or Electron artifact qualifies as the final native release.
