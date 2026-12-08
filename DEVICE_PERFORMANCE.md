# Tokyo Night Run — mobile hardware strategy

## Separate platform deliverables
- iOS: Capacitor iOS app with Metal-capability probe and iOS thermal / Low Power Mode policy.
- Android: Capacitor Android app with SoC identification, thermal policy and planned ADPF / Game Mode integration.
- PC/Web: existing browser build remains independent.

The game content is shared, but runtime selects different platform-specific budgets and native telemetry. This is not a single generic mobile preset.

## Apple iPhone hardware (2019–2026)
Use native Metal feature detection (MTLDevice.supportsFamily) and available memory rather than brittle model-name tables. The iOS native bridge reports device identifier, total and active processor counts, physical memory, ProcessInfo.thermalState, Metal feature families and Low Power Mode. Active CPU cores select a bounded 2–4 lane background asset/texture preparation budget; thermal pressure or Low Power Mode drops this to one lane. Capability tiers determine resolution, shadows, traffic simulation cadence, particles and reflection budgets while preserving the authored traffic population. This accommodates A-series generations and future iPhones without guessing unsupported features.

## Android hardware
Record manufacturer, model, Build.SOC_MODEL, hardware, ABI and thermal status. Snapdragon/Adreno, Google Tensor and other Android devices must be benchmarked separately, but runtime quality selection is based on measured GPU/API capabilities and thermal behavior rather than brand assumptions. The native Android `TNRDevicePerformance` plugin is registered automatically by the Capacitor integration script and reports SoC, memory, processor and thermal data; the Android debug build has compiled this integration in CI. ADPF, Performance Hint and Game Mode integration remain future work. Current Android asset preparation uses a conservative 1–3 lane concurrency cap based on available processors and GPU tier. Browser/WebView benchmark data remains a fallback when native telemetry is unavailable.

## First-launch hardware benchmark
The app runs a local WebGL shader benchmark and short JavaScript CPU throughput test on first launch. It also reads browser-exposed logical-core, memory-class, display and pixel-ratio hints. It uses the native thermal/low-power profile when a Capacitor bridge is registered. The result is cached locally; no hardware data is uploaded. See HARDWARE_SCAN.md for score policy and the important limits of browser hardware access.

## CPU/GPU headroom
A 60 FPS frame cadence is 16.67 ms. Reserve approximately 15% of measured CPU/GPU execution capacity, aiming for no more than 14.17 ms of actual workload when platform profiling exposes that measurement. The OS always owns scheduling and thermal policy; the game cannot reserve a literal percentage of hardware or prevent notifications. When the device warms up, reduce expensive effects proactively.

## Validation matrix
- iOS: oldest supported iPhone in intended 2019–2026 range, a mid-generation device, and current flagship; test Low Power Mode and all thermal states.
- Android: Samsung Galaxy S20 baseline (test Snapdragon 865/Adreno 650 and Exynos 990/Mali-G77 variants separately where available), at least one newer Galaxy S-series device, a Redmi Note mid-range model, a Redmi performance model, a Xiaomi flagship, and a lower-memory Android device. Record exact model/SKU, SoC, GPU renderer, OS version and graphics API; test Vulkan/GLES paths, thermal headroom and Game Mode.
- Run 15-minute free-roam and traffic-heavy sessions on each physical device; capture average FPS, 1% lows, CPU frame time, GPU frame time, memory, power and thermal state. Automated CI profiles and device-tier unit tests do not count as physical-device validation.
- The 60 FPS goal is a target, not a verified guarantee until physical-device runs pass.
