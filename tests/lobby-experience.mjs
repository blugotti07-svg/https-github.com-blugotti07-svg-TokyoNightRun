import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
assert.match(html,/<div id="lobbyScreen"/,'a dedicated lobby must exist');
for(const id of ['lobbyRoadEntry','lobbyGarage','lobbyMarket','lobbyQuality','lobbyPreference','lobbyReturn'])assert.ok(html.includes('id="'+id+'"'),'lobby control missing: '+id);
assert.match(html,/東京/,'lobby must carry Japanese-language identity');
assert.match(html,/THE CITY<br>IS YOURS/,'lobby must present a distinct game identity');
assert.match(html,/#undergroundModal\{background:rgba\(2,4,11,\.38\);backdrop-filter:blur\(2px\)\}/,'parts exchange must reveal the live showroom preview through its translucent modal');
assert.match(html,/#garageModal\{background:rgba\(3,4,11,\.78\);backdrop-filter:blur\(13px\)\}/,'garage must retain showroom ambience behind a translucent modal');
assert.match(html,/@media\(prefers-reduced-motion:reduce\)\{#lobbyScreen[\s\S]*?animation:none!important/,'lobby and shop transitions must respect reduced-motion preferences');
assert.match(html,/tnr-show-lobby/,'first-frame flow must open the lobby after driver registration');
assert.match(html,/tnr-show-lobby/,'returning drivers must also reach the lobby after startup');

const roadEntryStart=main.indexOf('function beginRoadEntry()');
const roadEntrySource=main.slice(roadEntryStart,main.indexOf("document.querySelector('#lobbyRoadEntry')",roadEntryStart));
assert.ok(roadEntrySource.indexOf("const tip=lobbyLoadingScreen?.querySelector('#loadingTip')") < roadEntrySource.indexOf('if(lobbyLoadingScreen){'),'ROAD ENTRY loading tip must be declared in the callback enclosing scope');
assert.match(main,/function beginRoadEntry\(\)\{if\(!lobbyActive\)return;if\(!setFreeRoamMode\(true,false\)\)/,
  'ROAD ENTRY must explicitly switch to the open-world free-roam map before leaving the lobby');
assert.match(main,/function setFreeRoamMode\(enabled,notify=true\)[\s\S]*?freeRoamNetwork\.root\.visible=freeRoam[\s\S]*?openWorld\.setActive\(showExpressway,car\.position\.z\)/,
  'free-roam transition must activate the Tokyo street network and deactivate the expressway');
for(const [id,event] of [['lobbyRoadEntry','click'],['lobbyGarage','click'],['lobbyMarket','click'],['lobbyQuality','change'],['lobbyPreference','change'],['lobbyReturn','click']]){
  assert.ok(html.includes('id="'+id+'"'),'lobby control must exist: '+id);
  assert.ok(main.includes("document.querySelector('#"+id+"')?.addEventListener('"+event+"'"),'lobby control must have a '+event+' handler: '+id);
}
for(const token of ['lobbyScene=new THREE.Scene()','lobbyScene.environment=skyEnvironment','new THREE.HemisphereLight','new THREE.PointLight','new THREE.MeshPhysicalMaterial','lobbyReflectionTarget','updateLobbyReflectionProbe','lobbyAccentCar','queueTextureWarmup(lobbyScene)','renderer.compileAsync(lobbyScene,lobbyCamera)','function beginRoadEntry()'])assert.ok(main.includes(token),'showroom feature missing: '+token);
assert.match(main,/if\(lobbyActive&&lobbyScene&&lobbyCamera\)[\s\S]*?renderer\.render\(lobbyScene,lobbyCamera\);[\s\S]*?return;/,'lobby must render independently while pausing the driving simulation');
assert.match(main,/if\(lobbyActive&&lobbyScene&&lobbyCamera\)[\s\S]*?processTextureWarmup\(\);[\s\S]*?updateLobbyReflectionProbe\(\)/,'lobby must continue bounded texture prewarming for streamed districts so ROAD ENTRY cannot deadlock');
assert.match(main,/document\.querySelector\('#lobbyGarage'\)[\s\S]*?addEventListener\('click',openGarage\)/,'lobby garage must open the existing garage');
assert.match(main,/function returnToLobby\(\)[\s\S]*?lobbyActive=true[\s\S]*?lobbyScreen\.style\.display='block'/,'players must be able to return to the lobby between active events');
assert.match(main,/document\.querySelector\('#lobbyMarket'\)[\s\S]*?addEventListener\('click',\(\)=>openUnderground\('market'\)\)/,'lobby parts exchange must open the existing store');
assert.match(main,/lobbyFloorMaterial\.envMapIntensity=q\.reflections/,'showroom reflections must track graphics presets');
assert.match(main,/function renderShopPreviewOverlay\(\)[\s\S]*?renderer\.setScissorTest\(true\)[\s\S]*?renderer\.render\(shopPreviewScene,shopPreviewCamera\)/,'the item shop must render a real 3D reflective product stage through the existing renderer');
assert.match(main,/shopReflectionTarget\.texture\.mapping=THREE\.CubeReflectionMapping/,'the item shop must use a cube reflection map rather than a flat illustrated preview alone');
assert.match(main,/function updateShopReflectionProbe\(\)[\s\S]*?renderReflectionFaceWithSkyEnvironment\(shopReflectionCamera,shopReflectionTarget,shopReflectionFace,shopPreviewScene\)[\s\S]*?shopPreviewScene\.environment=shopReflectionTarget\.texture/,'the item shop must capture its own live neon environment for metallic parts without blanking the previous completed probe');
assert.ok(html.includes('id="marketReflectionStage"'),'the underground exchange must include a dedicated 3D reflection viewport');
assert.match(main,/const texturesReady=textureWarmupQueue\.length===0&&lobbyShaderWarmupReady/,'first playable screen must wait for showroom texture and shader warmup');
assert.match(main,/worldReady=textureWarmupQueue\.length===0&&lobbyShaderWarmupReady&&freeRoamNetwork\.diagnostics\(\)\.roadSegments>0/,'ROAD ENTRY must wait for the real street network and showroom textures to be ready');
assert.match(main,/new THREE\.InstancedMesh\(new THREE\.BoxGeometry\(1,1,1\),lobbyTowerMat,22\)/,'showroom skyline towers must use instanced rendering');
assert.match(main,/lobbyWindowInstances=lobbyWindowMats\.map\(material=>new THREE\.InstancedMesh/,'repeated neon windows must use instanced rendering rather than one draw call per window');
assert.match(main,/new THREE\.WebGLCubeRenderTarget\(isAutomatedBrowser\|\|isMobileDevice\|\|isSoftwareRenderer\?32:128/,'showroom reflections must use a real-time cube-map capture sized for the device');
assert.match(main,/function updateLobbyReflectionProbe\(\)[\s\S]*?lobbyCar\.visible=false[\s\S]*?renderReflectionFaceWithSkyEnvironment\(lobbyReflectionCamera,lobbyReflectionTarget,lobbyReflectionFace,lobbyScene\)[\s\S]*?lobbyFloorMaterial\.envMap=lobbyReflectionTarget\.texture[\s\S]*?lobbyCar\.visible=carVisible/,'the lobby floor and car materials must receive live reflections while the car is excluded from capture to prevent recursive self-reflection');
assert.doesNotMatch(main,/lobbyRoadReflection=lobbyCar\.clone\(true\)/,'the lobby must not fake a reflection with a vertically mirrored duplicate car');
assert.match(main,/lobbyFrameSampleTime[\s\S]*?runtimeProfiler\.recordFrame\(frameMs[\s\S]*?getQualityPixelCap\(\)[\s\S]*?renderer\.setPixelRatio\(adaptivePixelRatio\)/,'lobby frame times must be profiled and resolution must adapt independently to protect frame pacing');
assert.match(main,/runtimeProfiler\.recordPhase\('render',performance\.now\(\)-lobbyRenderStart\)/,'showroom rendering cost must be included in the runtime phase profiler');
assert.match(main,/function animate\(\)[\s\S]*?let gpuQueryStarted=false;[\s\S]*?gpuQueryStarted=gpuTimer\.beginFrame\(\);[\s\S]*?if\(lobbyActive&&lobbyScene&&lobbyCamera\)/,'GPU timer must include the lobby reflection and shop preview render workload');
assert.match(main,/finally\{if\(gpuQueryStarted\)gpuTimer\.endFrame\(\)\}/,'GPU timer query must be closed on every lobby or gameplay frame exit');
assert.match(main,/const gpuTimerConfig=\{enabled:[\s\S]*?let gpuTimer=createGpuTimer\(glContext,gpuTimerConfig\)/,'GPU timer must be recreated from a stable configuration after graphics context restoration');
assert.match(main,/webglcontextlost[\s\S]*?gpuTimer\.dispose\(\)/,'GPU timer queries must be disposed when the WebGL context is lost');
assert.match(main,/webglcontextrestored[\s\S]*?gpuTimer=createGpuTimer\(renderer\.getContext\(\),gpuTimerConfig\)/,'GPU timer queries must bind to the restored WebGL context');
assert.match(main,/lobbyReflectionFaceInterval=isAutomatedBrowser\?4:isMobileDevice\?36:24/,'lobby reflection captures must be throttled on physical mobile and desktop devices');
assert.match(main,/shopReflectionFaceInterval=isAutomatedBrowser\?4:isMobileDevice\?30:18/,'shop reflection captures must be throttled on physical mobile and desktop devices');
assert.match(main,/smoothedFrameMs>16/,'showroom and shop reflection captures must yield when the frame budget approaches 60 FPS');
assert.match(main,/memoryEstimateModel:'RGBA8 cubemap color storage with six faces and full mip chain/,'runtime reflection diagnostics must expose an explicit cubemap GPU-memory estimate');
assert.match(main,/function updateShopReflectionProbe\(\)[\s\S]*?smoothedFrameMs>16/,'the shop reflection probe must use the same strict 60 FPS headroom threshold as the lobby');
assert.match(main,/shopWheel\.scale\.setScalar\(1\.35\)/,'the reflective wheel preview must be large enough to read clearly in its stage');
assert.match(main,/lobbyCar\.position\.set\(-2\.55,0,\.35\)/,'the showroom car must remain visible beside the lobby control panel');
assert.match(main,/function getRuntimeScreenName\(\)[\s\S]*?runtimeScreenCache=lobbyActive\?'lobby':'gameplay'[\s\S]*?return runtimeScreenCache/,'the runtime must classify every rendered frame by the active screen with throttled DOM inspection');
for(const screen of ['garageModal','undergroundModal','riderStoreModal','meetModal','hardwareScanScreen','loadingScreen'])assert.ok(main.includes("shown('"+screen+"')"),'screen profiler must recognize '+screen);
assert.equal((main.match(/runtimeProfiler\.recordFrame\(frameMs,devicePerformance\.getProfile\(\)\.platform\|\|'web',getRuntimeScreenName\(\)\)/g)||[]).length,2,'both lobby and driving frame loops must record screen-specific pacing');
assert.match(main,/function getLobbyFrameStats\(\)[\s\S]*?p50Ms:[\s\S]*?p95Ms:[\s\S]*?p99Ms:/,'lobby must expose independent P50/P95/P99 frame-time statistics');
assert.match(main,/if\(postProcessingActive&&postProcessingComposer&&smoothedFrameMs<20\.5\)[\s\S]*?renderPass\.scene=lobbyScene[\s\S]*?postProcessingComposer\.render\(\)/,'the showroom must use the same adaptive bloom and FXAA pipeline when the hardware budget permits');
console.log('Japanese neon lobby, live PBR showroom, store navigation and paused simulation contracts passed');
