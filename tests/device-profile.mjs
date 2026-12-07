import assert from 'node:assert/strict';
import { resolveDeviceProfile } from '../src/device-profile.js';

const GiB = 1024 ** 3;
const iphoneFlagship = resolveDeviceProfile({
  metalFamilies: [7, 8, 9], machine: 'iPhone18,1',
  processorCount: 6, physicalMemoryBytes: 8 * GiB,
  thermalState: 'nominal', lowPowerMode: false
}, 'ios');
assert.equal(iphoneFlagship.family, 'apple-gpu-9+');
assert.equal(iphoneFlagship.tier, 'mobile-ultra');
assert.ok(iphoneFlagship.maxPixelRatio <= 1.28, '8 GiB iPhone profile must respect memory budget');
assert.ok(iphoneFlagship.shadows, 'cool flagship iPhone may use the selective shadow budget');

const hotIphone = resolveDeviceProfile({
  metalFamilies: [9], processorCount: 6, physicalMemoryBytes: 8 * GiB,
  thermalState: 'serious', lowPowerMode: false
}, 'ios');
assert.equal(hotIphone.shadows, false);
assert.ok(hotIphone.maxPixelRatio <= .8);
assert.ok(hotIphone.maxParticles <= 180);

const lowPowerIphone = resolveDeviceProfile({
  metalFamilies: [9], processorCount: 6, physicalMemoryBytes: 8 * GiB,
  thermalState: 'nominal', lowPowerMode: true
}, 'ios');
assert.equal(lowPowerIphone.shadows, false);
assert.ok(lowPowerIphone.maxPixelRatio <= .85);

const snapdragonFlagship = resolveDeviceProfile({
  socModel: 'SM8650', hardware: 'qcom', manufacturer: 'OnePlus',
  processorCount: 8, totalMemoryBytes: 12 * GiB,
  thermalStatus: 'nominal', powerSaveMode: false
}, 'android');
assert.equal(snapdragonFlagship.family, 'android-snapdragon-flagship');
assert.equal(snapdragonFlagship.tier, 'mobile-ultra');

const snapdragonEntry = resolveDeviceProfile({
  socModel: 'SM4450', hardware: 'qcom', manufacturer: 'Qualcomm',
  processorCount: 8, totalMemoryBytes: 4 * GiB,
  thermalStatus: 'nominal'
}, 'android');
assert.equal(snapdragonEntry.tier, 'mobile-efficient');
assert.ok(snapdragonEntry.maxPixelRatio <= .9);

const lowAvailableMemoryAndroid = resolveDeviceProfile({
  socModel: 'SM8650', hardware: 'qcom', manufacturer: 'Qualcomm',
  processorCount: 8, totalMemoryBytes: 12 * GiB,
  availableMemoryBytes: 280 * 1024 ** 2, lowMemory: false,
  thermalStatus: 'nominal'
}, 'android');
assert.ok(lowAvailableMemoryAndroid.maxPixelRatio <= .72);
assert.ok(lowAvailableMemoryAndroid.maxParticles <= 80);
assert.ok(lowAvailableMemoryAndroid.maxTraffic <= 6);
assert.equal(lowAvailableMemoryAndroid.shadows, false);

const memoryPressureAndroid = resolveDeviceProfile({
  socModel: 'SM8650', hardware: 'qcom', manufacturer: 'Qualcomm',
  processorCount: 8, totalMemoryBytes: 12 * GiB,
  availableMemoryBytes: 300 * 1024 ** 2, lowMemory: true,
  thermalStatus: 'nominal'
}, 'android');
assert.equal(memoryPressureAndroid.shadows, false);
assert.ok(memoryPressureAndroid.maxPixelRatio <= .8);
assert.ok(memoryPressureAndroid.maxParticles <= 100);
assert.ok(memoryPressureAndroid.maxTraffic <= 8);

const genericAndroid = resolveDeviceProfile({
  socModel: 'unknown', hardware: 'unknown', processorCount: 4,
  totalMemoryBytes: 3 * GiB, thermalStatus: 'moderate'
}, 'android');
assert.equal(genericAndroid.tier, 'mobile-efficient');
assert.equal(genericAndroid.shadows, false);
assert.ok(genericAndroid.maxTraffic <= 9);

const unknownPlatform = resolveDeviceProfile({}, 'web');
assert.equal(unknownPlatform.native, false);
assert.equal(unknownPlatform.maxPixelRatio, 1.15);

console.log('DEVICE PROFILE TESTS PASSED: Apple GPU families, Snapdragon SoC tiers, memory, CPU, thermal and Low Power Mode budgets');
