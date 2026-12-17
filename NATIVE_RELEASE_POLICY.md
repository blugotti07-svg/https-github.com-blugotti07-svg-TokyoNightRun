# Tokyo Night Run — Native Release Policy

**Product decision:** Tokyo Night Run is a downloadable native game. Browser, HTML, JavaScript, WebGL, WebAssembly, WebGPU and Capacitor builds are not release targets.

## Authoritative runtime

- Unreal Engine 5.9 C++ project: `Unreal/TokyoNightRunUE/TokyoNightRunUE.uproject`.
- Windows: Win64 packaged Unreal executable.
- Android: Unreal Android package (APK/AAB) built with the supported Android toolchain.
- iOS/iPadOS: Unreal iOS package, signed with Xcode on macOS.
- Nintendo Switch 2, PlayStation 5 and Xbox Series X|S: platform-specific Unreal packages only after the relevant platform-holder approval, SDK, devkit and engine platform support are available.

Do not use a browser wrapper to represent a native build. Do not upload a Capacitor APK/AAB or WebView app as a Tokyo Night Run mobile release.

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
