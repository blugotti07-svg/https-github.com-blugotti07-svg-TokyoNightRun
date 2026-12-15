import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const readiness=await readFile(new URL('../PLATFORM_READINESS.md',import.meta.url),'utf8');
const buildPlan=await readFile(new URL('../PLATFORM_BUILDS.md',import.meta.url),'utf8');
const nativeGuide=await readFile(new URL('../native/README.md',import.meta.url),'utf8');
const unrealReadme=await readFile(new URL('../Unreal/TokyoNightRunUE/README.md',import.meta.url),'utf8');
const profiles=JSON.parse(await readFile(new URL('../Unreal/TokyoNightRunUE/Config/TNRConsoleProfiles.json',import.meta.url),'utf8'));
const capacitor=JSON.parse(await readFile(new URL('../capacitor.config.json',import.meta.url),'utf8'));

for(const platform of ['Windows PC','Android phones/tablets','iPhone/iPad','Nintendo Switch 2','PlayStation 5','Xbox Series S/X'])
  assert.ok(readiness.includes(platform),'missing readiness target: '+platform);
for(const gate of ['Source gate','Engine gate','Package gate','Functional gate','Performance gate','Soak gate','Certification gate'])
  assert.ok(readiness.includes(gate),'missing release gate: '+gate);
for(const term of ['World Partition','fixed-step vehicle physics','suspend','resume','thermal','memory budgets','low-cost fallback'])
  assert.ok(readiness.toLowerCase().includes(term.toLowerCase()),'missing cross-platform architecture rule: '+term);
assert.equal(capacitor.appId,'com.tokyonightrun.game');
assert.equal(capacitor.webDir,'dist');
assert.ok(nativeGuide.includes('does not itself contain a generated Xcode or Android Studio project'));
assert.ok(nativeGuide.includes('bridge becomes active only after it is added to and registered'));
assert.ok(unrealReadme.includes('Mobile must use a separate renderer/quality path'));
assert.equal(profiles.engine,'Unreal Engine 5.7');
for(const target of ['switch2','ps5','xboxSeriesS','xboxSeriesX'])assert.ok(profiles.platforms[target]);
assert.ok(buildPlan.includes('macOS/Xcode') && buildPlan.includes('native Unreal'));
assert.ok(buildPlan.includes('There is no browser-game or hosted-web-game release target'));
assert.ok(buildPlan.includes('No browser, WebGL, Capacitor or Electron artifact qualifies as the final native release.'));
assert.ok(buildPlan.includes('physical iPhone/iPad hardware'));
console.log('PLATFORM READINESS CONTRACT PASSED (static architecture/release-gate validation; no device certification implied)');
