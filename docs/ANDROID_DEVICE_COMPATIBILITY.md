# Android device compatibility and physical test matrix

## Supported test families

Tokyo Night Run targets Android 10+ devices with WebGL 2 where available and a WebGL 1 fallback where required. The test families are:

- Samsung Galaxy S20 and every later Galaxy S generation.
- Xiaomi Redmi devices, including Redmi Note and numbered Redmi families.
- Xiaomi flagship and T-series devices.

A family name is not a performance guarantee. Regional SKUs can ship with different SoCs and GPUs. The runtime therefore identifies the actual WebGL renderer when the driver exposes it and uses conservative settings when identification is unavailable.

## Representative hardware buckets

| Bucket | Example GPU identification | Initial policy |
|---|---|---|
| Older / entry Redmi | Adreno 6xx below 630, older Mali | Efficient |
| Galaxy S20 Snapdragon | Adreno 650 | Balanced |
| Galaxy S20 Exynos | Mali-G77 | Balanced |
| Galaxy S21 Snapdragon | Adreno 660 | High |
| Galaxy S22 Snapdragon | Adreno 730 | High |
| Redmi midrange | Adreno 710 / Mali-G68 | Balanced |
| New Xiaomi flagship | Adreno 740/750 or Immortalis | High |
| Unknown / masked GPU | Renderer unavailable or generic | Efficient |

These are initial workload tiers, not measured FPS claims. Actual sustained frame rate depends on the exact handset, Android version, browser/WebView, driver, display resolution, thermal state, memory pressure and background activity.

## Runtime safety policy

- Unknown renderer strings never imply flagship capability.
- GPU generation is considered ahead of manufacturer branding.
- Low memory and limited CPU availability can lower the tier.
- Android thermal severity and power-save mode override visual settings.
- Renderer identity is passed from the actual WebGL context into the device policy.
- Hardware-scan scores may reduce a conservative cap, but cannot override the native GPU tier's ceiling.
- Target cadence is 60 FPS (16.67 ms/frame); a 60 FPS average alone is not acceptance.

## Physical-device acceptance protocol

For each exact handset SKU:

1. Record manufacturer, model, SoC, GPU renderer, Android version, display resolution and refresh rate.
2. Capture 5 minutes at LOW, MEDIUM and HIGH; test higher presets only if the device maintains headroom.
3. Run a 15-minute sustained session at the recommended preset with traffic, pedestrians, reflections and weather active.
4. Repeat while district streaming and weather transitions occur.
5. Capture frame-time P50/P95/P99, long frames, GPU query P50/P95/P99 where supported, CPU phase times, memory and thermal state.
6. Repeat the run three times from a comparable starting thermal state.
7. Record driver/browser limitations explicitly. Missing timer-query support is unavailable data, not zero GPU time.

Acceptance goal: sustained 60 FPS where the device can support it, no collision/physics divergence, no unbounded memory growth, no missing streamed assets, and controlled degradation when thermal or memory pressure rises.

## Automated versus physical validation

GitHub Actions, headless Chromium and SwiftShader validate code paths and regressions. They do not certify performance on a Samsung, Redmi or Xiaomi handset. A physical device run is required for every performance claim.
