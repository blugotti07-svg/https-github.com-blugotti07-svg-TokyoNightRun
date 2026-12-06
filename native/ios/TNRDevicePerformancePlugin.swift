import Foundation
import Capacitor
import Metal
import UIKit
import Darwin

@objc(TNRDevicePerformancePlugin)
public class TNRDevicePerformancePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TNRDevicePerformancePlugin"
    public let jsName = "TNRDevicePerformance"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getDeviceProfile", returnType: CAPPluginReturnPromise)
    ]

    @objc func getDeviceProfile(_ call: CAPPluginCall) {
        var system = utsname()
        uname(&system)
        let machine = withUnsafePointer(to: &system.machine) {
            $0.withMemoryRebound(to: CChar.self, capacity: 1) { String(cString: $0) }
        }
        let gpu = MTLCreateSystemDefaultDevice()
        var families: [Int] = []
        if let gpu = gpu {
            let candidates: [(Int, MTLGPUFamily)] = [
                (9, .apple9), (8, .apple8), (7, .apple7),
                (6, .apple6), (5, .apple5), (4, .apple4)
            ]
            families = candidates.filter { gpu.supportsFamily($0.1) }.map { $0.0 }
        }
        let thermal: String
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: thermal = "nominal"
        case .fair: thermal = "fair"
        case .serious: thermal = "serious"
        case .critical: thermal = "critical"
        @unknown default: thermal = "unknown"
        }
        call.resolve([
            "platform": "ios", "machine": machine,
            "processorCount": ProcessInfo.processInfo.processorCount,
            "activeProcessorCount": ProcessInfo.processInfo.activeProcessorCount,
            "physicalMemoryBytes": ProcessInfo.processInfo.physicalMemory,
            "thermalState": thermal,
            "lowPowerMode": ProcessInfo.processInfo.isLowPowerModeEnabled,
            "metalFamilies": families
        ])
    }
}
