import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const android = await readFile(new URL('../native/android/TNRDevicePerformancePlugin.java', import.meta.url), 'utf8');
const integration = await readFile(new URL('../scripts/integrate-native-performance.mjs', import.meta.url), 'utf8');
const config = JSON.parse(await readFile(new URL('../capacitor.config.json', import.meta.url), 'utf8'));
assert.equal(config.appId, 'com.tokyonightrun.game');
assert.ok(android.includes('@CapacitorPlugin(name = "TNRDevicePerformance")'));
assert.ok(android.includes('Build.SOC_MODEL') && android.includes('getCurrentThermalStatus()'));
assert.ok(android.includes('availableProcessors()') && android.includes('memory.totalMem'));
assert.ok(integration.includes("findFile(javaRoot, 'MainActivity.java')") && integration.includes("findFile(javaRoot, 'MainActivity.kt')"));
assert.ok(integration.includes('registerPlugin(TNRDevicePerformancePlugin.class)'));
assert.ok(integration.includes('BridgeActivity') && integration.includes('TNRDevicePerformancePlugin::class.java'), 'Kotlin MainActivity registration path must be supported');
assert.ok(integration.includes("copyFile(resolve('native/android/TNRDevicePerformancePlugin.java')"));
assert.ok(integration.includes("source.replace(superCall, registration + '\\n' + superCall)"), 'Existing onCreate methods must be patched rather than duplicated');
console.log('NATIVE ANDROID PERFORMANCE BRIDGE INTEGRATION CONTRACT PASSED');
