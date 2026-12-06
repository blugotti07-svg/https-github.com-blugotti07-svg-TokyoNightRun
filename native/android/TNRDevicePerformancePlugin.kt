package com.tokyonightrun.game.performance

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import android.os.PowerManager
import com.getcapacitor.*

@CapacitorPlugin(name = "TNRDevicePerformance")
class TNRDevicePerformancePlugin : Plugin() {
    @PluginMethod
    fun getDeviceProfile(call: PluginCall) {
        try {
            val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
            val activity = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val memory = ActivityManager.MemoryInfo()
            activity.getMemoryInfo(memory)

            val thermal = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                when (power.currentThermalStatus) {
                    PowerManager.THERMAL_STATUS_NONE -> "nominal"
                    PowerManager.THERMAL_STATUS_LIGHT -> "light"
                    PowerManager.THERMAL_STATUS_MODERATE -> "moderate"
                    PowerManager.THERMAL_STATUS_SEVERE -> "serious"
                    PowerManager.THERMAL_STATUS_CRITICAL -> "critical"
                    PowerManager.THERMAL_STATUS_EMERGENCY -> "emergency"
                    PowerManager.THERMAL_STATUS_SHUTDOWN -> "shutdown"
                    else -> "unknown"
                }
            } else {
                "unknown"
            }

            val result = JSObject()
            result.put("platform", "android")
            result.put("manufacturer", Build.MANUFACTURER ?: "unknown")
            result.put("model", Build.MODEL ?: "unknown")
            result.put("socModel", if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) Build.SOC_MODEL else Build.HARDWARE)
            result.put("hardware", Build.HARDWARE ?: "unknown")
            result.put("abi", Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown")
            result.put("processorCount", Runtime.getRuntime().availableProcessors())
            result.put("availableMemoryBytes", memory.availMem)
            result.put("totalMemoryBytes", memory.totalMem)
            result.put("lowMemory", memory.lowMemory)
            result.put("powerSaveMode", power.isPowerSaveMode)
            result.put("thermalStatus", thermal)
            call.resolve(result)
        } catch (error: Exception) {
            call.reject("Unable to read Android device performance profile", error)
        }
    }
}
