import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const readiness=await readFile(new URL('../PLATFORM_READINESS.md',import.meta.url),'utf8');
const buildPlan=await readFile(new URL('../PLATFORM_BUILDS.md',import.meta.url),'utf8');
const nativeGuide=await readFile(new URL('../native/README.md',import.meta.url),'utf8');
const unrealReadme=await readFile(new URL('../Unreal/TokyoNightRunUE/README.md',import.meta.url),'utf8');
const profiles=JSON.parse(await readFile(new URL('../Unreal/TokyoNightRunUE/Config/TNRConsoleProfiles.json',import.meta.url),'utf8'));

for(const platform of ['Windows PC','Android phones/tablets','iPhone/iPad','Nintendo Switch 2','PlayStation 5','Xbox Series S/X'])
  assert.ok(readiness.includes(platform),'missing readiness target: '+platform);
for(const gate of ['Source gate','Engine gate','Package gate','Functional gate','Performance gate','Soak gate','Certification gate'])
  assert.ok(readiness.includes(gate),'missing release gate: '+gate);
for(const term of ['World Partition','fixed-step vehicle physics','suspend','resume','thermal','memory budgets','low-cost fallback'])
  assert.ok(readiness.toLowerCase().includes(term.toLowerCase()),'missing cross-platform architecture rule: '+term);
assert.ok(nativeGuide.includes('does not itself contain a generated Xcode or Android Studio project'));
const rootReadme=await readFile(new URL('../README.md',import.meta.url),'utf8');
assert.ok(rootReadme.includes('Native downloadable game in development'));
assert.ok(rootReadme.includes('not release targets'));
assert.ok(rootReadme.includes('Do not use the legacy Node/Vite/Capacitor setup below'));
assert.ok(nativeGuide.includes('bridge becomes active only after it is added to and registered'));
assert.ok(unrealReadme.includes('Mobile must use a separate renderer/quality path'));
assert.equal(profiles.engine,'Unreal Engine 5.9');
for(const target of ['switch2','ps5','xboxSeriesS','xboxSeriesX'])assert.ok(profiles.platforms[target]);
assert.ok(buildPlan.includes('Xcode on macOS is required'));
assert.ok(buildPlan.includes('physical iPhones and iPads'));
console.log('PLATFORM READINESS CONTRACT PASSED (static architecture/release-gate validation; no device certification implied)');
