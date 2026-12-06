# Native mobile performance bridge

The Capacitor iOS and Android projects are generated locally. These source adapters live outside generated projects so regenerating a platform does not overwrite them.

## iOS
1. On macOS, run npm install, npm run build, then npx cap add ios.
2. Add native/ios/TNRDevicePerformancePlugin.swift to the Xcode app target.
3. Register the plugin with the Capacitor bridge during app startup. The exact AppDelegate/BridgeViewController hook depends on the installed Capacitor iOS template version.
4. Build and test on physical iPhones from the 2019–2026 range.
5. The plugin probes Metal GPU families, processor counts, memory, Low Power Mode and ProcessInfo thermal state. Capability tiers are used instead of hard-coded iPhone model names.

## Android
1. Run npm install, npm run build, then npx cap add android.
2. Add native/android/TNRDevicePerformancePlugin.kt to the Android app source set and register it in MainActivity using the custom-plugin registration hook for the installed Capacitor version.
3. Add Android Performance Hint / ADPF NDK integration in the native layer for production. Use Thermal API and Game Mode API where available; do not force CPU/GPU clocks or pin threads to cores.
4. Test physical Google Tensor and Qualcomm Snapdragon devices across low, middle and flagship tiers.

## Performance policy
- Target 60 FPS (16.67 ms frame cadence) with a 15% workload reserve. The corresponding CPU/GPU work budget is approximately 14.17 ms, measured with platform profilers/GPU timing where supported; JavaScript requestAnimationFrame cadence alone is not a GPU utilization meter.
- Never attempt to seize 85% of CPU/GPU or override OS scheduling. Submit work efficiently and let iOS/Android schedule it.
- When thermal state rises or Low Power Mode is enabled, lower resolution, shadows, traffic density, particles and reflection quality before the OS throttles the device.
- Keep an efficient fallback for older iPhones and Android devices.
- Do not claim a device sustains 60 FPS until a physical-device 15-minute thermal test and frame-time capture pass.
