import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root=join(process.cwd(),'Unreal/TokyoNightRunUE');
const profiles=JSON.parse(await readFile(join(root,'Config/TNRConsoleProfiles.json'),'utf8'));
assert.equal(profiles.engine,'Unreal Engine 5.7');
for(const platform of ['switch2','ps5','xboxSeriesS','xboxSeriesX']){
  const p=profiles.platforms[platform];
  assert.ok(p, 'missing console profile '+platform);
  assert.ok(p.displayModes && Object.keys(p.displayModes).length>=1);
  assert.ok(p.activeTrafficVehicles>0 && p.visibleTrafficAgents>=p.activeTrafficVehicles);
  assert.ok(p.activePedestrians>0 && p.weatherParticles>0 && p.maxActiveDebrisPieces>0);
  assert.ok(p.textureStreamingPoolMiB>0 && p.maxHeroTextureDimension>=1024);
  for(const mode of Object.values(p.displayModes)){
    assert.ok([30,60].includes(mode.targetFps),'unsupported frame-rate target '+mode.targetFps);
    assert.ok(mode.output && mode.dynamicResolution);
  }
}
assert.ok(profiles.platforms.switch2.displayModes.handheld);
assert.ok(profiles.platforms.switch2.displayModes.docked);
assert.ok(profiles.platforms.xboxSeriesS.displayModes.performance);
assert.ok(profiles.platforms.ps5.displayModes.quality);
const guide=await readFile(join(root,'CONSOLE_PORTING.md'),'utf8');
for(const phrase of ['Nintendo Switch 2','PlayStation 5','Xbox Series S','Xbox Series X','approved','thermal','frame-time'])
  assert.ok(guide.toLowerCase().includes(phrase.toLowerCase()),'missing console guide section '+phrase);
console.log('CONSOLE PLATFORM PROFILE CONTRACT PASSED (static budget/schema check; no SDK build or hardware benchmark implied)');

const buildScript=await readFile(join(root,'Build-ConsoleTarget.bat'),'utf8');
for(const token of ['Switch2','PS5','XSX','Engine\\Platforms\\GDK\\GDK_SDK.json','TNR_Tokyo_WP.umap'])
  assert.ok(buildScript.includes(token),'missing console build gate '+token);
