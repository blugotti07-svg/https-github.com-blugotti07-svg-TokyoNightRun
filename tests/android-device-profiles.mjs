import assert from 'node:assert/strict';
import { profileFromNative, androidGpuTier } from '../src/device-profile-policy.js';
const make=(overrides={})=>profileFromNative({native:true,manufacturer:'Samsung',model:'Galaxy S20',processorCount:8,totalMemoryBytes:8*1024**3,...overrides},'android');
// Samsung Galaxy S20 Snapdragon variant: Adreno 650 is balanced, not incorrectly promoted to flagship-ultra.
let p=make({socModel:'Qualcomm Snapdragon 865',gpuRenderer:'Adreno (TM) 650'});
assert.equal(p.family,'android-adreno');assert.equal(p.tier,'mobile-balanced');assert.equal(p.maxPixelRatio,1.1);
// Samsung Galaxy S20 Exynos variant: Mali-G77 should land in the balanced tier.
p=make({socModel:'Exynos 990',gpuRenderer:'Mali-G77'});
assert.equal(p.tier,'mobile-balanced');
// Galaxy S21/S22-class Adreno 660/730 hardware should qualify for a high tier.
p=make({model:'Galaxy S21',socModel:'Snapdragon 888',gpuRenderer:'Adreno (TM) 660'});
assert.equal(p.tier,'mobile-high');
p=make({model:'Galaxy S22',socModel:'Snapdragon 8 Gen 1',gpuRenderer:'Adreno (TM) 730'});
assert.equal(p.tier,'mobile-high');
// Redmi midrange Adreno 710 is not treated like the 730/740 flagship GPU.
p=make({manufacturer:'Xiaomi',model:'Redmi Note 12 Turbo',socModel:'Snapdragon 7+ Gen 2',gpuRenderer:'Adreno (TM) 710'});
assert.equal(p.tier,'mobile-balanced');
// Older Redmi hardware must not be classified as high solely because it is Qualcomm.
p=make({manufacturer:'Xiaomi',model:'Redmi Note 10',socModel:'Snapdragon 678',gpuRenderer:'Adreno (TM) 612'});
assert.equal(p.tier,'mobile-efficient');assert.equal(p.maxTraffic,10);
// Redmi midrange with Mali-G68 gets a measured middle tier.
p=make({manufacturer:'Xiaomi',model:'Redmi Note 12 Pro',socModel:'Dimensity 1080',gpuRenderer:'Mali-G68 MC4'});
assert.equal(p.tier,'mobile-balanced');
p=make({manufacturer:'Xiaomi',model:'Redmi Note 10S',socModel:'Helio G95',gpuRenderer:'Mali-G76 MC4'});
assert.equal(p.tier,'mobile-balanced','Mali-G76 midrange configurations must not be promoted to flagship-high');
// Recent Xiaomi flagship GPU receives a higher, but still bounded, tier.
p=make({manufacturer:'Xiaomi',model:'Xiaomi 14',socModel:'Snapdragon 8 Gen 3',gpuRenderer:'Adreno (TM) 750'});
assert.equal(p.tier,'mobile-high');assert.equal(p.shadows,true);
p=make({manufacturer:'Xiaomi',model:'Xiaomi 14 Ultra',socModel:'Snapdragon 8 Gen 3',gpuRenderer:'Immortalis-G720'});
assert.equal(p.tier,'mobile-high');
p=make({manufacturer:'Samsung',model:'Legacy Galaxy',socModel:'Exynos legacy',gpuRenderer:'Mali-T880'});
assert.equal(p.tier,'mobile-efficient');
// Unknown renderer must be conservative even when manufacturer is Xiaomi.
p=make({manufacturer:'Xiaomi',model:'Redmi unknown',socModel:'unknown',gpuRenderer:''});
assert.equal(p.tier,'mobile-efficient');assert.equal(p.shadows,false);
// Small RAM and core counts cap the tier instead of trusting GPU name alone.
p=make({gpuRenderer:'Adreno (TM) 750',totalMemoryBytes:3*1024**3,processorCount:4});
assert.equal(p.tier,'mobile-efficient');
// Thermal and battery policy always wins over a flagship GPU.
p=make({gpuRenderer:'Adreno (TM) 750',thermalStatus:'serious'});
assert.equal(p.tier,'mobile-high');assert.equal(p.maxPixelRatio,.8);assert.equal(p.shadows,false);assert.equal(p.assetLoadConcurrency,1);
p=make({gpuRenderer:'Adreno (TM) 750',powerSaveMode:true});
assert.equal(p.lowPowerMode,true);assert.equal(p.maxPixelRatio,.85);assert.equal(p.shadows,false);
p=make({gpuRenderer:'Adreno (TM) 750',lowMemory:true});
assert.equal(p.lowMemory,true);assert.equal(p.maxPixelRatio,.8);assert.equal(p.maxParticles,210,'low-memory Adreno 750 high-tier profile halves its 420-particle budget');assert.equal(p.shadows,false);assert.equal(p.assetLoadConcurrency,1,'Android low-memory state must reduce streaming concurrency');
p=make({gpuRenderer:'Adreno (TM) 750',availableMemoryBytes:256*1024**2});
assert.equal(p.lowMemory,true,'critical available-memory pressure must activate the low-memory profile');assert.equal(p.maxPixelRatio,.8);
p=profileFromNative({native:true,metalFamilies:[9],thermalState:'serious',lowPowerMode:true,processorCount:6,activeProcessorCount:4},'ios');
assert.equal(p.maxPixelRatio,.8);assert.equal(p.shadows,false);assert.equal(p.assetLoadConcurrency,1);
// Web/unknown profiles stay non-native and do not infer Android capability.
p=profileFromNative({},'android');
assert.equal(p.native,false);assert.equal(p.tier,'mobile-efficient');
assert.equal(androidGpuTier({gpuRenderer:'Adreno 610'}).tier,'mobile-efficient');
console.log('ANDROID DEVICE PROFILE MATRIX: SAMSUNG S20, REDMI/XIAOMI, UNKNOWN, RAM AND THERMAL TESTS PASSED');
