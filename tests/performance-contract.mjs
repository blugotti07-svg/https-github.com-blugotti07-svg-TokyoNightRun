import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const profiler=await readFile(new URL('../src/runtime-profiler.js',import.meta.url),'utf8');
const textureQueue=await readFile(new URL('../src/texture-warmup-queue.js',import.meta.url),'utf8');
const vehiclePhysics=await readFile(new URL('../src/vehicle-physics.js',import.meta.url),'utf8');
const vehicleContact=await readFile(new URL('../src/vehicle-contact.js',import.meta.url),'utf8');
const districtStreamer=await readFile(new URL('../src/district-asset-streamer.js',import.meta.url),'utf8');
const openWorld=await readFile(new URL('../src/open-world.js',import.meta.url),'utf8');
const freeRoam=await readFile(new URL('../src/free-roam-network.js',import.meta.url),'utf8');
assert.ok(freeRoam.includes('const roadHeight = onRoad ? .012 : -.14;'),
  'tire and suspension contact height must match the rendered asphalt plane at junctions');

// Free-roam road polygons are segmented so perpendicular ribbons do not overlap.
const roadBatchStart=freeRoam.indexOf('// One asphalt batch owns the grid, but perpendicular road polygons never overlap:');
const roadBatchEnd=freeRoam.indexOf('//  // Continuous edge guides',roadBatchStart);
const roadBatch=freeRoam.slice(roadBatchStart,roadBatchEnd);
assert.ok(roadBatchStart>=0&&roadBatchEnd>roadBatchStart,'free-roam roads should use the non-overlapping asphalt batch');
assert.ok(roadBatch.includes('new T.InstancedMesh(roadGeometry,roadMat,axes.length+verticalRoadSegments.length)'));
assert.ok(roadBatch.includes('verticalRoadSegments.push({x,start:cursor,end:segmentEnd})'));
assert.ok(roadBatch.includes('const segmentEnd=z-roadWidth*.5')&&roadBatch.includes('cursor=z+roadWidth*.5'),'vertical road segments must stop at both edges of each cross street');
assert.ok(roadBatch.includes('roadDummy.scale.set(length/1500,1,1)'),'vertical road geometry must scale to the exact non-overlapping segment length');
assert.ok(roadBatch.includes('roadSurface.setMatrixAt(i,roadDummy.matrix)')&&roadBatch.includes('roadSurface.setMatrixAt(axes.length+i,roadDummy.matrix)'));
assert.ok(!roadBatch.includes('roadAcross=')&&!roadBatch.includes('roadAlong='),'separate coplanar road meshes must not return');

const profilingDocs=await readFile(new URL('../docs/RUNTIME_PROFILING.md',import.meta.url),'utf8');

// Sky clarity: reject the former dense white cloud veil and keep distance fog subtle.
assert.ok(main.includes("sky.addColorStop(0,'#06162f')")&&main.includes("sky.addColorStop(.56,'#285b80')"),
  'procedural sky must use a saturated blue gradient with a defined horizon');
assert.ok(main.includes("rgba(205,222,239,.065)")&&main.includes('for(let i=0;i<76;i++)'),
  'cloud detail must use sparse, low-opacity cirrus rather than a broad white haze');
assert.ok(!main.includes('for(let i=0;i<190;i++)')&&!main.includes("rgba(238,241,250,.30)"),
  'legacy dense pale radial cloud haze must stay removed');
assert.ok(main.includes('scene.fog=new THREE.FogExp2(0x07162a,0.00032)'),
  'startup fog must not begin with the former heavy haze density');
assert.ok(main.includes('scene.fog.density=Math.min(.0007,qualityPresets[qualityLevel].fog*(.88+wetness*.12)*(1-daylight*.08))'),
  'runtime fog must remain bounded and must not bloom into a white veil');
assert.ok(!main.includes('scene.fog.density=Math.min(.0013'),
  'graphics-preset and per-frame weather updates must not restore the old heavy fog cap');
assert.ok(main.includes('scene.fog.density=Math.min(.0007,q.fog*(.88+wetness*.12)*(1-daylightFactor*.08))'),
  'graphics-preset changes must preserve the reduced runtime fog ceiling');
assert.ok(main.includes('scene.fog.density=Math.min(.0007,qualityPresets[qualityLevel].fog*(.88+wetness*.12)*(1-daylightFactor*.08))'),
  'per-frame weather updates must preserve the reduced runtime fog ceiling');
assert.ok(main.includes('ULTIMATE:{pixel:2.1,shadow:3072,fog:.000188,'),
  'higher graphics presets must retain a clean long-distance horizon');
assert.ok(main.includes('const visualCap=score<30?.9:score<43?1:score<59?1.2:score<76?1.4:2.1;') && main.includes('return Math.min(q.pixel,cap,isMobileDevice?mobileCap:(visualOverride?2.1:1.25));'),
  'benchmark-qualified desktop visual mode must be able to reach the Ultimate 2.1 render scale while balanced mode remains capped');

// Prevent high graphics presets from overexposing the sky and flattening cloud contrast.
assert.ok(main.includes('renderer.toneMappingExposure=1.12;'),'startup exposure should avoid an initially washed-out sky');
assert.ok(main.includes('renderer.toneMappingExposure=Math.min(1.18,qualityPresets[qualityLevel].lights*(.94+daylight*.2))'),'day/night exposure must be capped at 1.18 across all graphics presets');
assert.ok(main.includes('renderer.toneMappingExposure=Math.min(1.18,1.08*q.lights)'),'graphics-preset changes must preserve the exposure ceiling');
assert.ok(main.includes('scene.backgroundIntensity=.42+daylight*.48'),'sky background intensity must remain below 0.9 at full daylight');
assert.ok(!main.includes('scene.backgroundIntensity=.52+daylight*.58'),'legacy over-bright background intensity must not return');

// Reflection captures must restore visibility and environment state even if WebGL throws.
assert.ok(main.includes('let captureComplete=false;'),'world reflection capture must track completion');
assert.match(main,/\}finally\s*\{\s*scene\.environment=captureComplete&&worldReflectionFace===0\?worldReflectionTarget\.texture:oldEnvironment;\s*car\.visible=wasCarVisible;\s*dirtbike\.root\.visible=wasBikeVisible;\s*\}/,'world reflection state and visibility must always be restored');
assert.ok(main.includes('}finally{car.visible=wasVisible}'),'player visibility must be restored after reflection capture errors');

// Identify Windows' Microsoft Basic Render Driver and WARP as software fallbacks.
assert.ok(main.includes('/swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver|microsoft basic render driver|warp/i.test(rendererName)'),
  'software renderer detection must include Windows Basic Render Driver and WARP');
assert.ok(main.includes("fpsBenchmarkNote:isSoftwareRenderer?'Software renderer ('+rendererName+'); not representative of desktop GPU performance'"),
  'software-renderer diagnostics must name the actual fallback adapter');

// Keep browser-reserved function keys out of gameplay handlers. The test-track
// remains reachable through its explicit in-game button, avoiding accidental mode
// switches when Edge or its developer tools consume F9.
assert.ok(!main.includes("if(code==='F9'"), 'F9 must not trigger a gameplay mode transition');
assert.ok(main.includes("document.querySelector('#testTrackToggle').addEventListener('click'"),
  'vehicle test track must remain accessible through its on-screen control');
assert.ok(main.includes("if(code==='F10'&&!e.repeat)"), 'F10 diagnostics shortcut must remain available');

// GPU elapsed time must be sampled asynchronously and never block the render loop.
const gpuTimer=await readFile(new URL('../src/gpu-timer.js',import.meta.url),'utf8');
assert.ok(main.includes("import { createGpuTimer } from './gpu-timer.js'"));
assert.ok(main.includes('const gpuTimer=createGpuTimer(glContext)'));
assert.ok(main.includes('gpuTimer.poll();')&&main.includes('gpuTimer.begin();')&&main.includes('finally{gpuTimer.end()}'));
assert.ok(main.includes('gpuTiming:gpuTimer.snapshot()'));
assert.ok(main.includes("'GPU MAIN P50/P95 '")&&main.includes("'GPU ADAPTER '"),'in-game F10 performance overlay must expose GPU timing and actual adapter identity');
assert.ok(gpuTimer.includes('EXT_disjoint_timer_query_webgl2')&&gpuTimer.includes('QUERY_RESULT_AVAILABLE'));
assert.ok(gpuTimer.includes('GPU_DISJOINT_EXT')&&gpuTimer.includes('nanoseconds / 1e6'));
assert.ok(!gpuTimer.includes('gl.finish('),'GPU profiling must not force a pipeline stall');

// Per-frame exhaust animation must be deterministic and avoid repeated random-number work.
assert.ok(main.includes('const flame=exhaustFlames[flameIndex],pulse=Math.sin(clock.elapsedTime*17+flameIndex*1.7)'),'exhaust animation should use a stable time-based pulse');
assert.ok(!main.includes('flame.mesh.scale.set(1,.7+Math.random()*.75,1)'),'remove per-frame random exhaust scaling');

// Adaptive shadow changes must update both the renderer and the actual key light.
assert.ok(main.includes('renderer.shadowMap.enabled=allowShadows;sunLight.castShadow=allowShadows;moon.castShadow=false;'),
  'adaptive shadow budget must synchronize the key light cast-shadow flag');

// Cache UI nodes and update the non-critical HUD at 20 Hz instead of querying/writing DOM every render frame.
assert.ok(main.includes("const hudSpeedEl=document.querySelector('#speed')"));
assert.ok(main.includes('hudRefreshAccumulator>=.05'),'HUD updates should be throttled to 20 Hz');
assert.ok(main.includes('const hudDistrictEl=document.querySelector(\'#districtName\')'));
assert.ok(main.includes('districtHudRefreshAccumulator>=.15'),'district labels should update at a lower cadence');
assert.ok(main.includes('const tireFrameInputs=carWheels.map((wheel,index)=>({id:index,radius:.448}))'),
  'tire solver inputs should be allocated once');
assert.ok(main.includes('const tireFrame=tireDynamics.step(tireFrameInputs)'),
  'hot loop should pass preallocated tire samples');

// Suspension hot path reuses per-wheel contacts and mutable summary state.
assert.ok(vehiclePhysics.includes('const contacts = (wheels || []).map(wheel => ({'));
assert.ok(vehiclePhysics.includes('const lastStepSummary = {'));
assert.ok(vehiclePhysics.includes('contact.normal.copy(normal)'));
assert.ok(vehiclePhysics.includes('surfaceNormal.x = normal.x'));
assert.ok(!vehiclePhysics.includes('contacts.filter('));
assert.ok(!vehiclePhysics.includes('contacts.push('));
assert.ok(!vehiclePhysics.includes('normal.clone()'));
assert.ok(!vehiclePhysics.includes('contacts.map(c => c.state.surface).sort()'));

// Keep the inventory presentation out of the render loop and preserve purchase guards.
const marketStart=main.indexOf('function renderMarket(){');
const marketEnd=main.indexOf('function renderCrateOdds(){',marketStart);
const animateStart=main.indexOf('function animate(){');
assert.ok(marketStart>=0&&marketEnd>marketStart&&animateStart>marketEnd,'market renderer should be a separate UI path');
assert.ok(!main.slice(animateStart).includes('renderMarket();'),'shop cards must not rebuild from the per-frame loop');
assert.ok(main.includes('ownedPartIds.has(part.id)||wallet<part.price'),'purchase handler must reject owned items and insufficient funds');
const frameLoop=main.slice(animateStart,main.indexOf("document.addEventListener('visibilitychange'",animateStart));
assert.ok(!frameLoop.includes("document.querySelector('#speed')"),'speed HUD should use cached nodes inside the frame loop');



// Loading is not complete until the first actual rendered frame, with a watchdog escape hatch.
assert.ok(html.includes('paintProgress(Math.min(92,progress+1))'),'startup indicator must stop short of completion');
assert.ok(html.includes('if(loading)finishLoading();'),'first-frame event must finish loading');
assert.ok(html.includes('},60000);'),'startup watchdog must prevent an infinite loading lock');
assert.ok(html.includes('aria-valuenow'),'startup progress must expose accessible progress state');
assert.ok(html.includes('% STARTUP'),'startup indicator must not claim a measured asset-load percentage');
// Texture prewarming uses a head-index queue, not repeated Array.shift() copies.
assert.ok(main.includes("import { createTextureWarmupQueue } from './texture-warmup-queue.js'"));
assert.ok(main.includes('const textureWarmupQueue=createTextureWarmupQueue()'));
assert.ok(main.includes('textureWarmupQueue.dequeue()')&&!main.includes('textureWarmupQueue.shift()'));
assert.ok(main.includes('textureWarmupQueue.size===0'),'startup must wait until all texture uploads are prepared');
assert.ok(textureQueue.includes('entries.splice(0, head)')&&textureQueue.includes('get size()'),'texture queue must compact occasionally while keeping O(1) ordinary dequeue');

// District request scheduling avoids a full sort and Array.shift() on every frame.
assert.ok(districtStreamer.includes('let queueHead = 0, queueNeedsSort = false'));
assert.ok(districtStreamer.includes('Math.hypot(player.x - priorityAnchor.x, player.z - priorityAnchor.z) >= 24'));
assert.ok(districtStreamer.includes('if (queueNeedsSort)'));
assert.ok(districtStreamer.includes('if (queueHead > 0)'));
assert.ok(districtStreamer.includes('queue.splice(0, queueHead)'));
assert.ok(districtStreamer.includes('queue.sort((a, b) => a.asset.priority - b.asset.priority)'));
assert.ok(!districtStreamer.includes('queue.slice(queueHead)'), 'priority refresh must sort in place without allocating a pending-queue copy');
assert.ok(districtStreamer.includes('priorityAnchor.x = player.x') && districtStreamer.includes('priorityAnchor.z = player.z'),
  'priority refresh must reuse the existing position anchor');
assert.ok(districtStreamer.includes('const queuedEntry = queue[queueHead++]'));
assert.ok(districtStreamer.includes('queuedEntry.version !== asset.queueVersion'));
assert.ok(districtStreamer.includes('function failAsset(asset, error)'));
assert.ok(districtStreamer.includes('Math.min(30000, 1000 * (2 ** Math.min(asset.retryCount - 1, 5)))'));
assert.ok(districtStreamer.includes('failAsset(asset, new Error(\'Asset exceeds district resident-memory budget.\'))'),
  'network and memory-budget failures must share bounded retry backoff');
assert.ok(!districtStreamer.includes('queue.shift()'));
assert.ok(districtStreamer.includes('queuedAssets: [...assets.values()].filter(asset => asset.queued).length'),
  'queued diagnostics must exclude invalidated stale queue entries');
assert.ok(districtStreamer.includes('if (queueHead >= 64 && queueHead * 2 >= queue.length)'),
  'district queue must compact consumed entries without per-request array shifting');
assert.ok(main.includes('textureWarmupQueue.size')&&!main.includes('textureWarmupQueue.length'),
  'texture warmup diagnostics must use the queue size interface');
assert.ok(main.includes('textureWarmupPreparedSet=new WeakSet()')&&main.includes('textureWarmupOwners=new WeakMap()'),
  'texture upload ownership must be tracked per streamed root');
assert.ok(main.includes('tnrTextureWarmupPendingCount')&&main.includes('if(root.userData.tnrTextureWarmupPendingCount===0)'),
  'a streamed building root must become visible as soon as its own textures are ready');
assert.ok(main.includes('small upload-time budget per frame')&&main.includes('maxBatch=isSoftwareRenderer?1:3')&&main.includes('performance.now()-started<2.5'),
  'texture uploads must respect a small per-frame CPU budget and software-renderer limits');
assert.ok(main.includes('else renderer.render(scene,camera);')&&!main.includes('if(texturesReady){\\n   if(postProcessingActive'),
  'the main world must continue rendering while unrelated streamed textures are warming up');
assert.ok(main.includes('window.__tnrFrameCount=(window.__tnrFrameCount||0)+1;')&&!main.includes('if(texturesReady){window.__tnrFrameCount'),
  'playable frame progress must not be blocked by the global texture warmup queue');

// Runtime profiler keeps a bounded frame window and exposes real subsystem samples.
assert.ok(main.includes("import { createRuntimeProfiler } from './runtime-profiler.js'"));
assert.ok(main.includes("runtimeProfiler.recordFrame(frameMs,devicePerformance.getProfile().platform||'web')"));
assert.ok(main.includes("runtimeProfiler.recordPhase('traffic'"));
assert.ok(main.includes("runtimeProfiler.recordPhase('collision'"));
assert.ok(main.includes("runtimeProfiler.recordPhase('streaming'"));
assert.ok(main.includes("runtimeProfiler.recordPhase('render'"));
assert.ok(main.includes('runtimeProfile:runtimeProfiler.snapshot()'));
assert.ok(main.includes("'FRAME P95 '+profile.frames.p95Ms.toFixed(1)"));
assert.ok(main.includes("'CPU ms T/C/S/R '+profile.phases.traffic.emaMs.toFixed(2)"));
assert.ok(profiler.includes('const size = Math.max(30, Math.floor(capacity))')&&profiler.includes('new Float32Array(size)'));
assert.ok(profiler.includes('p95Ms: Number(percentile(.95).toFixed(2))'));
assert.ok(profilingDocs.includes('SwiftShader software rendering')&&profilingDocs.includes('GPU completion time is not measured'));
assert.ok(main.includes("runtimeProfiler.increment('trafficCollisionCandidates')"));
assert.ok(main.includes('distanceSq<6.5025'));
assert.ok(main.includes('const maxTraffic=traffic.length'),'all authored traffic must remain active on every platform');
assert.ok(main.includes('new Float32Array(traffic.length)'));
assert.ok(main.includes('while(trafficLimit>maxTraffic)'));
assert.ok(main.includes('trafficBudget:maxTraffic'));
assert.ok(main.includes("runtimeProfiler.increment('trafficCollisionTests')"));
assert.ok(main.includes("runtimeProfiler.increment('trafficCollisionHits')"));
assert.ok(main.includes("runtimeProfiler.recordFrame(frameMs,devicePerformance.getProfile().platform||'web')"),'frame samples must be attributed to the active platform');
assert.ok(main.includes("const trafficInterval=1/Math.max(30,adaptiveSimulationHz)"),'traffic cadence must follow the adaptive simulation rate');
assert.ok(main.includes("const crowdInterval=1/Math.max(15,Math.min(20,Math.floor(adaptiveSimulationHz*.5)))"),'pedestrian crowd updates must use an adaptive cadence');
assert.ok(main.includes("runtimeProfiler.recordPhase('pedestrian'"),'crowd update time must be measured');
assert.ok(main.includes("runtimeProfiler.recordPhase('effects'"),'street effect update time must be measured');
assert.ok(main.includes('glassShardPool.find(item=>!item.active)'),'glass shards must reuse pooled records');
assert.ok(main.includes('glassCrackPool.find(item=>!item.userData.tnrActive)'),'glass crack overlays must be pooled');
assert.ok(main.includes('collisionScuffPoolCursor'),'collision scuffs must reuse a bounded mesh pool');
assert.ok(districtStreamer.includes('residentTextureBytes')&&districtStreamer.includes('loadLatencyStats()'),'district streamer must expose texture residency and load latency estimates');
assert.ok(openWorld.includes('districtTransitionCount')&&openWorld.includes('maxTransitionMs'),'district transition refresh spikes must be measured');
assert.ok(profiler.includes('platforms, phases: phaseSnapshot'),'runtime snapshots must expose separate platform windows');


const devicePerformance=await readFile(new URL('../src/device-performance.js',import.meta.url),'utf8');
const surfaceLibrary=await readFile(new URL('../src/surface-library.js',import.meta.url),'utf8');
assert.ok(main.includes('renderer.initTexture(texture)'),'textures must be explicitly prewarmed');
assert.ok(main.includes('processTextureWarmup();'),'texture uploads must be spread across frames');
assert.ok(main.includes('cameraOrbitTargetYaw')&&main.includes('cameraOrbitPinned')&&main.includes('Math.exp(-18*dt)')&&main.includes('cameraSmoothedLookTarget'),'360 camera orbit input and camera target must be smoothed and persist after touch drag');
assert.ok(main.includes('const radial=64')&&main.includes('segments=5'),'player body must use denser Catmull-Rom tessellation');
assert.ok(surfaceLibrary.includes('const size=mobile?512:1024'),'PBR atlas resolution must be upgraded');
assert.ok(devicePerformance.includes('activeProcessorCount')&&devicePerformance.includes('assetLoadConcurrency'),'iOS CPU core telemetry must inform background preparation');
assert.ok(devicePerformance.includes('const stopPolling=()=>{if(pollTimer!==null){clearInterval(pollTimer);pollTimer=null}}'),'native performance polling must stop when the app is backgrounded');
assert.ok(devicePerformance.includes("if(document.visibilityState==='hidden')stopPolling()"),'backgrounding must release the periodic native polling timer');
assert.ok(devicePerformance.includes('else{void refresh();startPolling()}'),'foregrounding must refresh telemetry and resume polling');
assert.ok(districtStreamer.includes('setConcurrency')&&openWorld.includes('preloadDistricts'),'streamer must support CPU-aware concurrency and look-ahead preload');
assert.ok(openWorld.includes('onTextureCreated?.(texture,visibilityRoot)')&&openWorld.includes('STREAM_RADIUS+CHUNK_LENGTH*1.5'),'district textures and adjacent districts must be prepared before visibility');
assert.ok(openWorld.includes('new T.MeshPhysicalMaterial({ color:0xffffff, map:districtAsphaltMap')&&openWorld.includes('districtPuddleNormalMap')&&openWorld.includes('function setWeather(wetness=0,raining=false,dt=0,wind=.25)'),'streamed district asphalt and gutter puddles must respond to wet weather with animated ripple normals');
assert.ok(openWorld.includes('districtPuddleInstances:chunks.reduce')&&openWorld.includes('DistrictGutterPuddleReflections')&&openWorld.includes('districtPuddles.computeBoundingSphere()')&&openWorld.includes('districtPuddles.frustumCulled=true'),'district puddle instances must remain bounded and observable');
assert.ok(freeRoam.includes('function updateWeather(dt=0,wetness=0,raining=false,wind=.25)')&&freeRoam.includes('puddleNormalMap.offset.x'),'free-roam puddle reflections must animate with wind and weather');
assert.ok(surfaceLibrary.includes('Longitudinal tire-polished bands')&&surfaceLibrary.includes('Sealant patches'),'asphalt atlas must include tire-polished wear and irregular repair patches');
assert.ok(main.includes('openWorld.setWeather(wetness,rainOn,dt,windStrength)')&&main.includes('freeRoamNetwork.updateWeather(dt,wetness,rainOn,windStrength)'),'both expressway and free-roam district surfaces must receive per-frame weather updates');
assert.ok(openWorld.includes('tnrTextureWarmupPending')&&openWorld.includes('tnrStreamVisible'),'districts must stay hidden until texture warmup completes');
assert.ok(districtStreamer.includes('onAssetLoaded?.(instance,asset,asset.root)'),'streamed assets must be texture-prepared before becoming visible');
const contactHotPath=vehicleContact.slice(vehicleContact.indexOf('export function getOrientedSideRubContact'));
assert.ok(vehicleContact.includes('const contactScratchByThree = new WeakMap()'),'vehicle side-contact scratch objects should be cached per Three.js instance');
assert.ok(vehicleContact.includes('const PLAYER_HALF_EXTENTS = [1.12, 2.32]')&&vehicleContact.includes('const OTHER_HALF_EXTENTS = [1.08, 2.12]'),'vehicle contact extents should be shared constants');
assert.ok(contactHotPath.includes('const s = getContactScratch(THREE)')&&contactHotPath.includes('s.result.playerPoint.copy(s.playerPoint)'),'vehicle side-contact calculations should reuse scratch vectors and the result object');
assert.ok(!contactHotPath.includes('new THREE.Vector3')&&!contactHotPath.includes('new THREE.Quaternion')&&!contactHotPath.includes('.clone(')&&!contactHotPath.includes('const aHalf = [')&&!contactHotPath.includes('const bHalf = ['),'vehicle side-contact hot path must not allocate vectors, quaternions, clones, or extent arrays');
assert.ok(main.includes('const rubMidpointScratch=new THREE.Vector3()')&&main.includes('const rubPlayerPoint=sideRub?rubContact.playerPoint:null')&&main.includes('rubMidpointScratch.copy(rubPlayerPoint)')&&!main.includes('sideRub?rubContact.playerPoint:new THREE.Vector3()')&&!main.includes('rubPlayerPoint.clone().add(rubTrafficPoint)'),'traffic side-rub handling must reuse its midpoint scratch vector and avoid per-vehicle point allocations');

console.log('PERFORMANCE AND STARTUP SAFETY CONTRACT PASSED (static regression checks)');
