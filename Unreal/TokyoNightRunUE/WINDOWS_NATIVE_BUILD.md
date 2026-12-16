# Native Windows Shipping build

This workflow creates a native Unreal Engine 5.7 Win64 Shipping package. It does not use HTML, WebGL, a browser, Electron, Capacitor or a WebView.

## Why this uses a self-hosted runner

GitHub-hosted Windows runners do not include the licensed Unreal Engine 5.7 installation or this project's authored map/assets. The workflow therefore targets an owner-managed Windows PC with UE 5.7 installed. It is intentionally manual (workflow_dispatch) and does not execute automatically for pull requests.

## One-time runner setup

1. On the Windows PC, install the GitHub Actions self-hosted runner for this repository using Settings → Actions → Runners → New self-hosted runner.
2. Configure the runner with the labels windows, x64 and ue-5.7. Keep it online while a build is requested.
3. Set a machine-level environment variable UE_ROOT to the Unreal Engine 5.7 installation directory. The default path is C:\Program Files\Epic Games\UE_5.7.
4. Keep the runner restricted to this trusted repository. Do not enable execution of untrusted fork pull requests on a machine that contains engine credentials, signing keys or personal files.

## Required project content

Before the workflow can produce a playable package, the Unreal project must contain:

- Unreal/TokyoNightRunUE/Content/Maps/TNR_Tokyo_WP.umap, authored and saved as a World Partition map.
- The playable district's roads, collision, Data Layers/PCG content, game mode, player start and vehicle assets.
- The vehicle skeletal mesh, physics asset, wheel classes and tuning required by the native vehicle pawn.

The current repository source scaffold does not yet contain that World Partition map or production vehicle/environment assets. The workflow checks for the map and fails clearly if it is missing; it will not upload a source archive under the name of a game.

## Build and download

1. Open the repository's Actions tab.
2. Select Native Windows Shipping Package and choose Run workflow.
3. The runner compiles the UE 5.7 project, cooks/stages the Win64 Shipping target, checks that a packaged executable exists and performs a 20-second -nullrhi startup smoke.
4. When all steps pass, download the artifact named tokyo-night-run-win64-shipping.

The null-RHI startup check is only a packaged-process smoke test. It does not prove rendered visual quality, RTX 5080 performance, controller behavior or full driving gameplay. Those still require a real interactive test on the PC.

## Other platforms

Android and iOS remain native Unreal targets with separate mobile renderer/device profiles. Android packaging can run on a configured Android toolchain; iOS requires macOS/Xcode, signing and a physical-device test. Switch 2, PS5 and Xbox builds require the relevant platform-holder approval, SDKs, Unreal platform extensions and development hardware. No workflow can manufacture those permissions or SDKs.
