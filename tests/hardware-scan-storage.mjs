import assert from 'node:assert/strict';
import { getSavedHardwareScan } from '../src/hardware-scan.js';

const original=globalThis.localStorage;
let raw='null';
globalThis.localStorage={getItem(){return raw}};
assert.equal(getSavedHardwareScan(),null);
for(const value of [null,[],{version:1},{version:1,profile:null,metrics:{}},{version:1,profile:{},metrics:null},{version:1,profile:[],metrics:{}}]){
 raw=JSON.stringify(value);
 assert.equal(getSavedHardwareScan(),null);
}
raw=JSON.stringify({version:1,profile:{platform:'android',tier:'mobile-high'},metrics:{cpuOpsPerSecond:123},score:62,recommendedPreset:'HIGH'});
assert.equal(getSavedHardwareScan().recommendedPreset,'HIGH');
raw=JSON.stringify({version:1,profile:{platform:'android',tier:'mobile-high'},metrics:{cpuOpsPerSecond:123},score:62,recommendedPreset:'UNSAFE'});
assert.equal(getSavedHardwareScan().recommendedPreset,'VERY HIGH','invalid cached presets must be recomputed from the finite score');
raw=JSON.stringify({version:1,profile:{platform:'android',tier:'mobile-high'},metrics:{gpuMs:'not-a-number',memoryGb:{},logicalCores:'many',screen:[]},score:62,recommendedPreset:'HIGH'});
const sanitized=getSavedHardwareScan();
assert.equal(sanitized.metrics.gpuMs,null);
assert.equal(sanitized.metrics.memoryGb,null);
assert.equal(sanitized.metrics.logicalCores,null);
assert.equal(sanitized.metrics.screen,'unknown');
globalThis.localStorage={getItem(){throw new Error('blocked')}};
assert.equal(getSavedHardwareScan(),null);
if(original===undefined)delete globalThis.localStorage;else globalThis.localStorage=original;
console.log('HARDWARE SCAN STORAGE VALIDATION TESTS PASSED');
