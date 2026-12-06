package com.tokyonightrun.game.performance

import android.os.Build
import android.os.PowerManager
import com.getcapacitor.*
import org.json.JSONArray

@CapacitorPlugin(name = "TNRDevicePerformance")
class TNRDevicePerformancePlugin : Plugin() {
    @PluginMethod
    fun getDeviceProfile(call: PluginCall) {
        val power = context.getSystemService(android.content.Context.POWER_SERVICE) as PowerManager
        val thermal = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            when (power.currentThermalStatus) {
                PowerManager.THERMAL_STATUS_NONE -> "nominal"
                PowerManager.THERMAL_STATUS_LIGHT -> "light"
                PowerManager.THERMAL_STATUS_MODERATE -> "moderate"
                PowerManager.THERMAL_STATUS_SEVERE -> "severe"
                PowerManager.THERMAL_STATUS_CRITICAL -> "critical"
                PowerManager.THERMAL_STATUS_EMERGENCY -> "emergency"
                PowerManager.THERMAL_STATUS_SHUTDOWN -> "shutdown"
                else -> "unknown"
            }
        } else "unsupported"
        val result = JSObject()
        result.put("platform", "android")
        result.put("manufacturer", Build.MANUFACTURER ?: "unknown")
        result.put("model", Build.MODEL ?: "unknown")
        result.put("socModel", if (Build.VERSION.SDK_INT >= 31) Build.SOC_MODEL else "unknown")
        result.put("hardware", Build.HARDWARE ?: "unknown")
        val abis = JSONArray()
        Build.SUPPORTED_ABIS.forEach { abis.put(it) }
        result.put("supportedAbis", abis)
        result.put("apiLevel", Build.VERSION.SDK_INT)
        result.put("thermalStatus", thermal)
        result.put("powerSaveMode", power.isPowerSaveMode)
        call.resolve(result)
    }
}
