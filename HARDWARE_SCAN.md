# First-launch hardware scan and graphics recommendations

## What the first-run scan measures
The first time a player opens the app, the game runs a short local capability check before entering the city:
- WebGL/WebGL2 availability and a small synchronized shader/render benchmark.
- JavaScript CPU throughput sample.
- Logical processor count, browser-reported memory class when exposed, display dimensions and device pixel ratio.
- Native iOS/Android thermal, low-power and platform capability information when the corresponding Capacitor bridge is installed and registered.

The score is a practical game-quality heuristic, not a complete hardware inventory, a benchmark certification or a prediction of guaranteed FPS. Browser APIs intentionally hide some hardware details. GPU clocks, exact physical RAM on iOS, battery health and exact GPU utilization are not exposed by a normal web page.

## Privacy and caching
- The scan runs locally. It does not upload the device profile, GPU model or benchmark results.
- The game caches only the score, recommended preset and coarse capability values in local storage (tnr-hardware-scan-v1) so the scan is not repeated every launch.
- The player can choose a different preset and can re-run the scan from the first-run panel if they wish.
- Clearing site/app storage resets the first-run scan.

## Preset policy

| Preset | Visual and performance behavior |
| --- | --- |
| LOW | Lower render scale, no rain particles, minimal reflections, 512 shadow map budget, reduced city detail and fewer active effects. |
| MEDIUM | Native-ish render scale, 1024 shadow budget when supported, moderate reflections, weather and medium detail distance. |
| HIGH | Larger render scale, 1536 shadow budget, 4× anisotropic filtering target, stronger clearcoat/environment reflections, longer detail visibility and higher crowd/traffic/effect budget. |
| VERY HIGH | Higher render scale, 2048 shadow budget, up to 8× anisotropy, richer reflections, longer detail distance, more weather particles and world density. |
| ULTIMATE | Up to 2.1 device-pixel render scale (subject to display/GPU caps), 3072 shadow budget, up to 16× anisotropy, strongest available reflections, longest detail distance and highest crowd/traffic/effect budget. |

The ULTIMATE preset is **4K-ready, not a promise of 4K**. It renders at the display's native pixel dimensions when the screen, OS scaling, browser and hardware allow it. On a phone, it uses the phone's available display resolution and benchmark-derived render cap; it does not invent a 4K panel.

## Player preference
- Balanced starts at the measured recommendation.
- Smoother driving selects one tier below the recommendation and allows the adaptive renderer to reduce resolution sooner.
- Visual quality selects one tier above the recommendation where available, retains richer world detail longer and can enable shadows on a device that did not qualify for them in automatic mode. Low Power Mode and critical/serious thermal conditions remain hard safety limits.
- Both the in-game graphics preset and graphics-priority selectors remain available after setup. Preset and preference are saved locally and restored on later launches.

## Adaptive runtime behavior
The renderer continues to sample frame cadence and adjusts render resolution and world update budgets over time. Balanced and smooth preferences prioritize the 60 FPS target. Visual preference accepts lower FPS for longer, but critical thermal/low-power conditions still reduce the load. The OS retains final control over CPU/GPU clocks and scheduling.

## Important current-project limitation
The scene is still an early procedural browser prototype. Higher presets now make substantial measurable changes to resolution, shadows, reflections, anisotropic filtering, detail distance, lighting, weather and active world density. They do not magically turn procedural placeholder geometry into final photorealistic art. Photorealistic 4K needs authored high-poly vehicle/city assets, PBR albedo/normal/roughness/metalness maps, higher-resolution environment captures, advanced reflection/post-processing and a real texture-streaming pipeline. Those assets and the previously proposed 5.2 GB optional texture pack are not yet included.

## Native bridge status
The WebGL/CPU benchmark works in the browser and Capacitor WebView. The native iOS Swift bridge source is in native/ios and the Android Kotlin bridge source is in native/android; both still need registration in their generated platform projects as described in native/README.md. Android ADPF/Game Mode integration is not yet complete. Until those native bridges are added and registered in the generated platform projects, native thermal and low-power telemetry is unavailable and the app falls back to browser benchmark/device hints.
