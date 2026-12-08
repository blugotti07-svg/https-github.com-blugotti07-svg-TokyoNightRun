# Native mobile performance bridge

The Capacitor iOS and Android projects are generated locally. The Android bridge is copied into the generated app and registered automatically by `npm run build:android` and the Android CI build. The iOS adapter remains a source file that must be added to the generated Xcode target and registered manually; it is not yet wired into the iOS build script.

## iOS — Apple A-series / Metal capability profile

1. On macOS, run `npm install`, `npm run build`, then `npx cap add ios`.
2. Add `native/ios/TNRDevicePerformancePlugin.swift` to the Xcode app target and ensure target membership is enabled.
3. Register it from a custom Capacitor bridge view controller. For the standard Capacitor iOS template, create or update `BridgeViewController.swift`:

```swift
import Capacitor
import UIKit

class BridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(TNRDevicePerformancePlugin())
    }
}
```

4. Set the app storyboard's bridge view controller class to `BridgeViewController` if the template does not already instantiate it.
5. Run `npx cap sync ios`, build in Xcode, and test on physical iPhones across the intended support range.

The plugin probes Metal GPU families through `MTLDevice.supportsFamily`, processor counts, physical memory, `ProcessInfo.thermalState` and Low Power Mode. The JavaScript renderer uses this profile to choose resolution, reflection, shadow, particle, traffic and simulation budgets. It deliberately does not pin CPU cores, force GPU clocks, bypass iOS scheduling or prevent thermal throttling.

**Important:** the plugin reports capabilities; it does not make the browser build a native Metal renderer. WKWebView's WebGL path is GPU accelerated by iOS, with the OS managing the underlying graphics translation and scheduling. For a native Unreal Engine 5 build, use Unreal's Metal RHI and profile A-series GPU/CPU workloads on real devices.

## Android — SoC and thermal profile

1. Run `npm install`, then `npx cap add android` once for a new project.
2. Run `npm run build:android`. The build syncs Capacitor, copies `native/android/TNRDevicePerformancePlugin.java` into the generated app source set, and registers it in `MainActivity.java` (or `MainActivity.kt`) automatically.
3. For an existing generated project, run `node scripts/integrate-native-performance.mjs android` after `npx cap sync android`. The integration script is idempotent.

The Android plugin is Java so the generated Capacitor project does not need an additional Kotlin Gradle plugin.

4. Open the generated `android` project in Android Studio, build it, and test on physical Samsung, Redmi and Xiaomi devices.

The adapter reports manufacturer, model, SoC, ABI, available memory, power-save mode and thermal status. Android Performance Hint / ADPF integration is a future native step: it must target the actual render workload thread, not assume the Capacitor bridge/UI thread is the renderer. Use Thermal API and Game Mode where available; do not force CPU/GPU clocks or pin threads to cores.

## Performance policy

- Target 60 FPS (16.67 ms frame cadence) with a 15% workload reserve. The corresponding CPU/GPU work budget is approximately 14.17 ms, measured with platform profilers/GPU timing where supported; JavaScript requestAnimationFrame cadence alone is not a GPU utilization meter.
- Never attempt to seize 85% of CPU/GPU or override OS scheduling. Submit work efficiently and let iOS/Android schedule it.
- When thermal state rises or Low Power Mode is enabled, lower resolution, shadows, traffic density, particles and reflection quality before the OS throttles the device.
- Keep an efficient fallback for older iPhones and Android devices.
- Do not claim a device sustains 60 FPS until a physical-device 15-minute thermal test and frame-time capture pass.
