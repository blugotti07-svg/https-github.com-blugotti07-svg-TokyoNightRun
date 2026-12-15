# Tokyo Night Run

**Tokyo Night Run is a native Unreal Engine 5.7 game project.** The shipping game is a fully downloadable, installable application. It is not a website, browser game, WebView game, Electron wrapper, or Capacitor wrapper.

The Unreal project is the only shipping source of truth for gameplay, rendering, vehicle physics, geometry, save data, UI, input and platform packaging. The HTML entry point, Vite browser build, Electron desktop shell, Capacitor wrappers and browser gameplay smoke test have been retired from the repository's release path. No web build or web deploy workflow is maintained.

## Target platforms

- **Windows 10/11 x64:** native Unreal packaged application.
- **Android:** native Unreal APK for device testing and signed AAB for store distribution.
- **iOS/iPadOS:** native Unreal Metal build, packaged and signed with Xcode on macOS.
- **Nintendo Switch 2, PlayStation 5, Xbox Series S and Xbox Series X:** native Unreal platform targets after platform-holder approval, SDK access, UE platform extensions and devkit validation.

All platforms share the Unreal gameplay/content foundation but use distinct renderer, input, memory, thermal, lifecycle and performance profiles. Console access and iOS signing are external platform requirements; source configuration is not a completed package.

## Current state — read before calling anything playable

The repository currently contains Unreal Engine 5.7 C++ gameplay/platform scaffolding, configuration, editor automation, a configurable 6–24-sided chamfered rooftop generator, and a polygonal mid-rise facade generator with true window apertures, inset glazing, balconies, roof parapets, a convex collision hull, elliptical footprint proportions and per-building rotation. Source-contract tests cover these systems. It does **not** yet contain the authored playable World Partition map, complete production vehicle assets, imported city art, final UI assets or a tested packaged native game.

The Unreal packaging script intentionally refuses to package without `Content/Maps/TNR_Tokyo_WP.umap`. A source archive is not a playable game installer.

## Geometry and environment production

See [Unreal/TokyoNightRunUE/ENVIRONMENT_BUILD_SPEC.md](Unreal/TokyoNightRunUE/ENVIRONMENT_BUILD_SPEC.md) for the first drivable district specification and [Unreal/TokyoNightRunUE/RENDERING_QUALITY.md](Unreal/TokyoNightRunUE/RENDERING_QUALITY.md) for rendering standards. The next production milestone is a contiguous drivable Tokyo block with variable-footprint buildings, detailed rooflines, intersections, collision, road markings, shopfronts, utility infrastructure and weather variants.

The existing district GLB bundles are retained as source art for migration into Unreal. They are not served by a website or used by a web runtime. Their manifest and asset validation are retained so geometry is not discarded during the native migration.

## Development and validation

Run the source-level regression suite with Node.js 24:

```sh
npm install
npm test
```

These are headless source/logic checks. They do not replace compiling the project in Unreal Engine 5.7, loading the authored map, testing actual gameplay or profiling on physical hardware.

For a local Windows Editor build, install Unreal Engine 5.7 and run:

```bat
Unreal\TokyoNightRunUE\Build-TokyoNightRunUE.bat
```

After the World Partition map and required content exist, create a Windows Development package with `Build-TokyoNightRunUE.bat package` or a Shipping package with `Build-TokyoNightRunUE.bat shipping`. Android has a separate `Build-Android.bat [shipping]` script; iOS packaging uses `bash Build-iOS.command [Development|Shipping]` on macOS with Xcode. Both mobile scripts enforce the authored-map prerequisite and require their native SDK/toolchain setup.

See [PLATFORM_BUILDS.md](PLATFORM_BUILDS.md) and [PLATFORM_READINESS.md](PLATFORM_READINESS.md) for platform-specific package and release gates.

## Backups and release integrity

The repository backup workflow retains a full-history Git bundle, source snapshot and SHA-256 checksums. Keep a separate offline copy on the external SSD before major engine migrations or content imports. Never commit credentials, signing keys, private certificates or licensed assets that cannot be redistributed.
