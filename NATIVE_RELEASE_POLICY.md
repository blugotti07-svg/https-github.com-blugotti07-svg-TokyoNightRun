# Tokyo Night Run — Native Release Policy

**Product decision:** Tokyo Night Run is a downloadable native game. Browser, HTML, JavaScript, WebGL, WebAssembly, WebGPU and Capacitor builds are not release targets.

## Authoritative runtime

- Unreal Engine 5.9 C++ project: `Unreal/TokyoNightRunUE/TokyoNightRunUE.uproject`.
- Windows: Win64 packaged Unreal executable.
- Android: Unreal Android package (APK/AAB) built with the supported Android toolchain.
- iOS/iPadOS: Unreal iOS package, signed with Xcode on macOS.
- Nintendo Switch 2, PlayStation 5 and Xbox Series X|S: platform-specific Unreal packages only after the relevant platform-holder approval, SDK, devkit and engine platform support are available.

Do not use a browser wrapper to represent a native build. Do not upload a Capacitor APK/AAB or WebView app as a Tokyo Night Run mobile release.

## UE 5.9 toolchain baseline (reviewed 2026-12-17)

Use Epic's UE 5.9 release notes as the authoritative SDK matrix and re-check it before each release candidate:

- **Windows PC:** Visual Studio 2026 is recommended; Visual Studio 2022 17.14 or newer is the minimum listed IDE. Use the Windows SDK version required by the installed UE 5.9 toolchain and build configuration.
- **Android:** Android NDK r27c, SDK 36 recommended (SDK 34 minimum for compiling UE 5.9), Build Tools 36.0.0, CMake 3.22.1 and OpenJDK 21.0.3. Validate APK/AAB install and sustained thermals on the supported Samsung and Xiaomi/Redmi device matrix.
- **iOS/iPadOS:** macOS Sequoia 15 and Xcode 26.1.1 are recommended; UE 5.9 lists Xcode 26.0 as minimum and iOS/iPadOS 17 as minimum target. Signing and final device/store validation must happen on the Apple toolchain.
- **PS5 / Switch 2 / Xbox:** use only the SDK, engine integration and certification requirements supplied through each platform-holder's developer program. Public UE release notes are not a substitute for platform authorization or private SDK access.

Keep separate desktop and mobile scalability profiles. Do not enable desktop-only Nanite/Lumen/VSM/ray-tracing assumptions on mobile. UE 5.9's browser/Wasm target is experimental and is explicitly excluded from this product's release targets.

## Legacy prototype handling

The former HTML/Three.js/Vite prototype and Capacitor setup are retained temporarily as **migration reference only**. They are not loaded by the Unreal runtime and must never be copied into a native package. Removing source files does not increase the Unreal executable's CPU, GPU or RAM budget. Keep the legacy tree intact until the Unreal vertical slice has passed its playable-build acceptance gates; then archive or remove it in a separate reviewed change.

GitHub Pages deployment is not part of the release pipeline. The Pages workflow is intentionally manual/no-op. If Pages is still enabled in repository settings, disable it there after reviewing existing links; a repository commit cannot change that hosting setting.

## Quality and release gates

A source-only CI pass is not a playable build. A platform is releasable only after all applicable gates pass:

1. **Source:** clean Unreal project validation and compiler success for the target.
2. **Content:** imported geometry, materials, UVs, LODs/HLODs, collision and streaming cells verified in Unreal Editor.
3. **Gameplay:** authored World Partition map, drivable vehicle, road collision, controls, save/load, pause/resume and functional UI.
4. **Package:** platform-native cook/package/signing; no HTML/JS/WebView runtime in staged files.
5. **Launch:** clean-machine/device install and launch, no missing assets or fatal logs.
6. **Performance:** repeatable route captures, frame-time percentiles, memory/VRAM, streaming hitches and thermal soak on actual target hardware.
7. **Platform approval:** required store, platform-holder and certification requirements satisfied.

## Geometry and rendering policy

Prefer useful silhouette, material breakup and close-range detail over raw polygon inflation. Keep high-detail render meshes separate from simplified collision. Use Nanite selectively for supported static architecture; author LODs/HLODs and mobile variants for memory, bandwidth and GPU budgets. Validate UV0, normals, tangents, material slots, bounds, collision and imported polygon counts after a clean FBX re-import and again inside Unreal Editor.

For the RTX-class Windows target, profile DX12/SM6, Lumen, Virtual Shadow Maps and hardware ray tracing on the same fixed driving route. Mobile uses a separate renderer and lighting/reflection path; do not assume desktop Lumen or ray tracing is available there. Keep experimental engine features out of Shipping until tested.

## Current status

The project contains a UE 5.9 native source scaffold and Blender-generated modular geometry. It does **not** yet have a verified playable World Partition city map, a completed Unreal Editor import, a packaged Win64 executable, physical-device packages or console-certified builds. The Windows package helper intentionally refuses to package until the required playable map exists. No download should be advertised until package, launch, gameplay and performance gates pass.

## Verified geometry pipeline milestone — 2026-12-17

The exact native-first branch head `d30fddcfe04632bd06c76703ac77cda5d4db3d94` passed the Unreal 5.9 source-contract workflow (Actions run [50126927785](https://github.com/blugotti07-svg/https-github.com-blugotti07-svg-TokyoNightRun/actions/runs/50126927785)). Blender generation and clean-scene FBX re-import completed with **19 imported mesh objects and 69,217 mesh polygons**. The source-contract, garage/mobile-control/save/lifecycle, platform-readiness and security workflows passed. CI also emitted source-scaffold and generated-geometry artifacts.

This is a verified Blender/FBX pipeline result, not proof that the assets have been imported into Unreal Editor or that the game runs. The workflow explicitly reported that the playable World Partition map is absent, so native packaging remains blocked. No playable PC download, mobile package, console build or hardware performance result is claimed.
