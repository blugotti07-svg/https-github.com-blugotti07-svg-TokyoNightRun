package com.tokyonightrun.game.performance;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.os.PowerManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "TNRDevicePerformance")
public final class TNRDevicePerformancePlugin extends Plugin {
    @PluginMethod
    public void getDeviceProfile(PluginCall call) {
        try {
            Context context = getContext();
            PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            ActivityManager activity = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
            activity.getMemoryInfo(memory);

            String thermal = "unknown";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && power != null) {
                switch (power.getCurrentThermalStatus()) {
                    case PowerManager.THERMAL_STATUS_NONE: thermal = "nominal"; break;
                    case PowerManager.THERMAL_STATUS_LIGHT: thermal = "light"; break;
                    case PowerManager.THERMAL_STATUS_MODERATE: thermal = "moderate"; break;
                    case PowerManager.THERMAL_STATUS_SEVERE: thermal = "serious"; break;
                    case PowerManager.THERMAL_STATUS_CRITICAL: thermal = "critical"; break;
                    case PowerManager.THERMAL_STATUS_EMERGENCY: thermal = "emergency"; break;
                    case PowerManager.THERMAL_STATUS_SHUTDOWN: thermal = "shutdown"; break;
                    default: thermal = "unknown"; break;
                }
            }

            String socModel = Build.HARDWARE == null ? "unknown" : Build.HARDWARE;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    Object value = Build.class.getField("SOC_MODEL").get(null);
                    if (value instanceof String && !((String) value).isEmpty()) socModel = (String) value;
                } catch (ReflectiveOperationException ignored) { }
            }

            JSObject result = new JSObject();
            result.put("platform", "android");
            result.put("manufacturer", Build.MANUFACTURER == null ? "unknown" : Build.MANUFACTURER);
            result.put("model", Build.MODEL == null ? "unknown" : Build.MODEL);
            result.put("socModel", socModel);
            result.put("hardware", Build.HARDWARE == null ? "unknown" : Build.HARDWARE);
            result.put("abi", Build.SUPPORTED_ABIS.length == 0 ? "unknown" : Build.SUPPORTED_ABIS[0]);
            result.put("processorCount", Runtime.getRuntime().availableProcessors());
            result.put("availableMemoryBytes", memory.availMem);
            result.put("totalMemoryBytes", memory.totalMem);
            result.put("lowMemory", memory.lowMemory);
            result.put("powerSaveMode", power != null && power.isPowerSaveMode());
            result.put("thermalStatus", thermal);
            call.resolve(result);
        } catch (Exception error) {
            call.reject("Unable to read Android device performance profile", error);
        }
    }
}
