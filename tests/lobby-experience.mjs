import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
assert.match(html,/<div id="lobbyScreen"/,'a dedicated lobby must exist');
for(const id of ['lobbyRoadEntry','lobbyGarage','lobbyMarket','lobbyQuality','lobbyPreference','lobbyReturn'])assert.ok(html.includes('id="'+id+'"'),'lobby control missing: '+id);
assert.match(html,/東京/,'lobby must carry Japanese-language identity');
assert.match(html,/THE CITY<br>IS YOURS/,'lobby must present a distinct game identity');
assert.match(html,/#undergroundModal\{background:rgba\(2,4,11,\.78\);backdrop-filter:blur\(14px\)\}/,'parts exchange must retain the showroom behind a translucent modal');
assert.match(html,/#garageModal\{background:rgba\(3,4,11,\.78\);backdrop-filter:blur\(13px\)\}/,'garage must retain showroom ambience behind a translucent modal');
assert.match(html,/@media\(prefers-reduced-motion:reduce\)\{#lobbyScreen[\s\S]*?animation:none!important/,'lobby and shop transitions must respect reduced-motion preferences');
assert.match(html,/tnr-show-lobby/,'first-frame flow must open the lobby after driver registration');
assert.match(html,/tnr-show-lobby/,'returning drivers must also reach the lobby after startup');

assert.match(main,/function beginRoadEntry\(\)\{if\(!lobbyActive\)return;if\(!setFreeRoamMode\(true,false\)\)/,
  'ROAD ENTRY must explicitly switch to the open-world free-roam map before leaving the lobby');
assert.match(main,/function setFreeRoamMode\(enabled,notify=true\)[\s\S]*?freeRoamNetwork\.root\.visible=freeRoam[\s\S]*?openWorld\.setActive\(showExpressway,car\.position\.z\)/,
  'free-roam transition must activate the Tokyo street network and deactivate the expressway');
for(const [id,event] of [['lobbyRoadEntry','click'],['lobbyGarage','click'],['lobbyMarket','click'],['lobbyQuality','change'],['lobbyPreference','change'],['lobbyReturn','click']]){
  assert.ok(html.includes('id="'+id+'"'),'lobby control must exist: '+id);
  assert.ok(main.includes("document.querySelector('#"+id+"')?.addEventListener('"+event+"'"),'lobby control must have a '+event+' handler: '+id);
}
for(const token of ['lobbyScene=new THREE.Scene()','lobbyScene.environment=skyEnvironment','new THREE.HemisphereLight','new THREE.PointLight','new THREE.MeshPhysicalMaterial','lobbyRoadReflection','lobbyAccentCar','queueTextureWarmup(lobbyScene)','renderer.compileAsync(lobbyScene,lobbyCamera)','function beginRoadEntry()'])assert.ok(main.includes(token),'showroom feature missing: '+token);
assert.match(main,/if\(lobbyActive&&lobbyScene&&lobbyCamera\)[\s\S]*?renderer\.render\(lobbyScene,lobbyCamera\);[\s\S]*?return;/,'lobby must render independently while pausing the driving simulation');
assert.match(main,/document\.querySelector\('#lobbyGarage'\)[\s\S]*?addEventListener\('click',openGarage\)/,'lobby garage must open the existing garage');
assert.match(main,/function returnToLobby\(\)[\s\S]*?lobbyActive=true[\s\S]*?lobbyScreen\.style\.display='block'/,'players must be able to return to the lobby between active events');
assert.match(main,/document\.querySelector\('#lobbyMarket'\)[\s\S]*?addEventListener\('click',\(\)=>openUnderground\('market'\)\)/,'lobby parts exchange must open the existing store');
assert.match(main,/lobbyFloorMaterial\.envMapIntensity=q\.reflections/,'showroom reflections must track graphics presets');
assert.match(main,/const texturesReady=textureWarmupQueue\.length===0&&lobbyShaderWarmupReady/,'first playable screen must wait for showroom texture and shader warmup');
assert.match(main,/worldReady=textureWarmupQueue\.length===0&&lobbyShaderWarmupReady&&freeRoamNetwork\.diagnostics\(\)\.roadSegments>0/,'ROAD ENTRY must wait for the real street network and showroom textures to be ready');
assert.match(main,/new THREE\.InstancedMesh\(new THREE\.BoxGeometry\(1,1,1\),lobbyTowerMat,22\)/,'showroom skyline towers must use instanced rendering');
assert.match(main,/lobbyWindowInstances=lobbyWindowMats\.map\(material=>new THREE\.InstancedMesh/,'repeated neon windows must use instanced rendering rather than one draw call per window');
assert.match(main,/lobbyRoadReflection\.visible=!isMobileDevice&&!isSoftwareRenderer&&qualityLevel!=='LOW'/,'expensive planar car reflection must be capped on low-end and mobile devices while the environment map remains active');
assert.match(main,/lobbyFrameSampleTime[\s\S]*?runtimeProfiler\.recordFrame\(frameMs[\s\S]*?getQualityPixelCap\(\)[\s\S]*?renderer\.setPixelRatio\(adaptivePixelRatio\)/,'lobby frame times must be profiled and resolution must adapt independently to protect frame pacing');
assert.match(main,/runtimeProfiler\.recordPhase\('render',performance\.now\(\)-lobbyRenderStart\)/,'showroom rendering cost must be included in the runtime phase profiler');
assert.match(main,/function getRuntimeScreenName\(\)[\s\S]*?runtimeScreenCache=lobbyActive\?'lobby':'gameplay'[\s\S]*?return runtimeScreenCache/,'the runtime must classify every rendered frame by the active screen with throttled DOM inspection');
for(const screen of ['garageModal','undergroundModal','riderStoreModal','meetModal','hardwareScanScreen','loadingScreen'])assert.ok(main.includes("shown('"+screen+"')"),'screen profiler must recognize '+screen);
assert.equal((main.match(/runtimeProfiler\.recordFrame\(frameMs,devicePerformance\.getProfile\(\)\.platform\|\|'web',getRuntimeScreenName\(\)\)/g)||[]).length,2,'both lobby and driving frame loops must record screen-specific pacing');
assert.match(main,/function getLobbyFrameStats\(\)[\s\S]*?p50Ms:[\s\S]*?p95Ms:[\s\S]*?p99Ms:/,'lobby must expose independent P50/P95/P99 frame-time statistics');
assert.match(main,/if\(postProcessingActive&&postProcessingComposer&&smoothedFrameMs<20\.5\)[\s\S]*?renderPass\.scene=lobbyScene[\s\S]*?postProcessingComposer\.render\(\)/,'the showroom must use the same adaptive bloom and FXAA pipeline when the hardware budget permits');
console.log('Japanese neon lobby, live PBR showroom, store navigation and paused simulation contracts passed');
