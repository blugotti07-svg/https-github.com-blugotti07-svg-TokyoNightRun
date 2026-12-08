import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const profiler=await readFile(new URL('../src/runtime-profiler.js',import.meta.url),'utf8');
const vehiclePhysics=await readFile(new URL('../src/vehicle-physics.js',import.meta.url),'utf8');
const districtStreamer=await readFile(new URL('../src/district-asset-streamer.js',import.meta.url),'utf8');
const openWorld=await readFile(new URL('../src/open-world.js',import.meta.url),'utf8');
const profilingDocs=await readFile(new URL('../docs/RUNTIME_PROFILING.md',import.meta.url),'utf8');

// Reflection captures must restore visibility and environment state even if WebGL throws.
assert.ok(main.includes('let captureComplete=false;'),'world reflection capture must track completion');
assert.ok(main.includes('}finally{\n   scene.environment=captureComplete&&worldReflectionFace===0?worldReflectionTarget.texture:oldEnvironment;'),'world reflection state must always be restored');
assert.ok(main.includes('}finally{car.visible=wasVisible}'),'player visibility must be restored after reflection capture errors');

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
assert.ok(html.includes('requestAnimationFrame(updateLoadingFrame)')&&html.includes('window.__tnrStartupProgress?.()'),'startup progress must animate on RAF and read measured texture preparation');
assert.ok(html.includes('fill.style.transform=')&&html.includes('Math.exp(-elapsed*7)'),'loading progress must interpolate smoothly using compositor transforms');
assert.ok(html.includes('if(loading)finishLoading();'),'first-frame event must finish loading');
assert.ok(html.includes('#undergroundModal.is-open')&&html.includes('.underground-card{transform:translate3d(0,16px,0)')&&html.includes('marketCardEnter'),'storefront must use smooth modal and staggered card transitions');
assert.ok(html.includes('prefers-reduced-motion:reduce'),'storefront and splash motion must respect reduced-motion settings');
assert.ok(html.includes('},60000);'),'startup watchdog must prevent an infinite loading lock');
assert.ok(html.includes('aria-valuenow'),'startup progress must expose accessible progress state');
assert.ok(html.includes('% STARTUP'),'startup indicator must not claim a measured asset-load percentage');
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
assert.ok(profiler.includes('const requestedCapacity = Number(capacity)')&&profiler.includes('Number.isFinite(requestedCapacity) ? Math.max(30, Math.floor(requestedCapacity)) : 300')&&profiler.includes('new Float32Array(size)'));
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
const buildDistrictStart=openWorld.indexOf('function buildDistrict');
const visibilityStart=openWorld.indexOf('function updateChunkVisibility',buildDistrictStart);
assert.ok(buildDistrictStart>=0&&visibilityStart>buildDistrictStart&&!openWorld.slice(buildDistrictStart,visibilityStart).includes('root.position.z = -index * CHUNK_LENGTH;'),'late district construction must not reset a chunk position after streaming has moved it');
assert.ok(openWorld.includes('chunk.loaded&&chunk.streamingVisible'),'district GLBs must wait for the owning chunk build before streaming');
assert.ok(profiler.includes('platforms, phases: phaseSnapshot'),'runtime snapshots must expose separate platform windows');


const devicePerformance=await readFile(new URL('../src/device-performance.js',import.meta.url),'utf8');
const surfaceLibrary=await readFile(new URL('../src/surface-library.js',import.meta.url),'utf8');
assert.ok(main.includes('renderer.initTexture(texture)'),'textures must be explicitly prewarmed');
assert.ok(main.includes('processTextureWarmup();'),'texture uploads must be spread across frames');
assert.ok(main.includes('cameraOrbitTargetYaw')&&main.includes('cameraOrbitPinned')&&main.includes('Math.exp(-18*dt)')&&main.includes('cameraSmoothedLookTarget'),'360 camera orbit input and camera target must be smoothed and persist after touch drag');
assert.ok(main.includes('const radial=64')&&main.includes('segments=5'),'player body must use denser Catmull-Rom tessellation');
assert.ok(surfaceLibrary.includes('const size=mobile?512:1024'),'PBR atlas resolution must be upgraded');
assert.ok(devicePerformance.includes('activeProcessorCount')&&devicePerformance.includes('assetLoadConcurrency'),'iOS CPU core telemetry must inform background preparation');
assert.ok(districtStreamer.includes('setConcurrency')&&openWorld.includes('preloadDistricts'),'streamer must support CPU-aware concurrency and look-ahead preload');
assert.ok(openWorld.includes('onTextureCreated?.(texture,visibilityRoot)')&&openWorld.includes('STREAM_RADIUS+CHUNK_LENGTH*1.5'),'district textures and adjacent districts must be prepared before visibility');
assert.ok(openWorld.includes('tnrTextureWarmupPending')&&openWorld.includes('tnrStreamVisible'),'districts must stay hidden until texture warmup completes');
assert.ok(districtStreamer.includes('onAssetLoaded?.(instance,asset,asset.root)'),'streamed assets must be texture-prepared before becoming visible');

// Storefront UI should not compete with vehicle simulation, reflection probes or crowd updates.
assert.ok(main.includes('function isStorefrontOverlayOpen()')&&main.includes('worldSimulationPausedWhenModal:true')&&main.includes("profileLobbyScreen?.style.display==='grid'")&&main.includes('lobbyWorldRenderingPaused:true'));
assert.ok(main.includes('now-menuRenderTimestamp>=33.333'),'storefront backdrop must be capped at 30 Hz');
assert.ok(main.includes('if(!isSoftwareRenderer)')&&main.includes('backdropSkippedOnSoftwareRenderer:isSoftwareRenderer'),'software renderers must skip the costly 3D shop backdrop to protect UI frame pacing');
assert.ok(main.includes('storefront CSS refresh-rate animation with paused world simulation'));
assert.ok(main.includes("marketItemsEl.innerHTML=getWeeklyParts().map((part,index)=>{")&&main.includes("style=\"--market-index:'+index+'\""),'market cards should stagger without rebuilding in the render loop');
assert.ok(main.includes('undergroundOpenFrame=requestAnimationFrame(')&&main.includes('function closeUnderground()')&&main.includes("undergroundModal.style.pointerEvents='none'"),'shop open/close must use an animated lifecycle');
assert.ok(main.includes('textureWarmupEnqueued++')&&main.includes('texturesEnqueued:textureWarmupEnqueued'),'startup percentage must be tied to actual texture upload progress');

// Automotive glass and architectural glazing must use environment reflections and faceted breakable shards.
assert.ok(main.includes('envMapIntensity:2.8,reflectivity:1,ior:1.48'),'vehicle glass must have high-quality environment reflection response');
assert.ok(main.includes('isMobileDevice?64:256')&&main.includes('isMobileDevice?72:30')&&main.includes('reflectionCpuBudgetMs=isMobileDevice?12.0:13.5')&&main.includes('gpuTimerLastMs<12.5'),'world cubemap reflections must be clear enough on mobile and refreshed incrementally without six-face frame spikes');
assert.ok(main.includes('glassShardGeometry.computeBoundingSphere()')&&main.includes('glassShardGeometry.computeVertexNormals()'),'glass shards must be volumetric, faceted geometry');
assert.ok(main.includes('multiply(glassShardLocalRotation.setFromAxisAngle(glassShardLocalAxis,a))'),'glass shards must retain the impacted window orientation when receiving local spin');
assert.ok(main.includes('const shardLimit=isMobileDevice?14:28'),'glass debris must be capped per platform');
assert.ok(main.includes('record.maxLife=isMobileDevice?4.2:6.5'),'mobile glass debris lifetime must be bounded');
assert.ok(main.includes('ior:1.5,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:2.4'),'shards must retain reflective glass facets');
const streetNetwork=await readFile(new URL('../src/free-roam-network.js',import.meta.url),'utf8');
const districtWorld=await readFile(new URL('../src/open-world.js',import.meta.url),'utf8');
assert.ok(streetNetwork.includes('new T.MeshPhysicalMaterial({ color: 0x596477, roughness: .24')&&streetNetwork.includes('envMapIntensity:2.0')&&streetNetwork.includes('mat.roughness=index===0?.24'),'street curtain-wall glass must be reflective');
assert.ok(districtWorld.includes('roughness:.045, metalness:.2, clearcoat:1')&&districtWorld.includes('envMapIntensity:3.5')&&districtWorld.includes('emissiveIntensity:.3'),'district storefront glass must be reflective');
assert.ok(districtWorld.includes('shopGlass.envMapIntensity=3.5+wet*1.05'),'wet storefront glass must retain the strengthened reflection response');
assert.ok(districtWorld.includes('asphalt.envMapIntensity=.8+wet*1.75')&&districtWorld.includes('sidewalk.envMapIntensity=.62+wet*1.35'),'district asphalt and sidewalks must strengthen environment reflections in wet weather');
assert.ok(districtWorld.includes('districtPuddleMaterial.envMapIntensity=1.5+wet*3.0')&&districtWorld.includes('roughness: .24, metalness: .32, clearcoat:1'),'puddles and tower curtain walls must retain sharper reflections');
assert.ok(streetNetwork.includes('roadMat.envMapIntensity=1.1+wet*2.35')&&streetNetwork.includes('envMapIntensity:4.4'),'street-grid asphalt and puddle films must intensify wet reflections');
assert.ok(surfaceLibrary.includes('const surfaceLibraryCache=new WeakMap()')&&surfaceLibrary.includes('if(cache?.has(cacheKey))return cache.get(cacheKey)')&&surfaceLibrary.includes('cache.set(cacheKey,library)'),'procedural PBR texture atlases must be reused across repeated scene initialization');

console.log('PERFORMANCE AND STARTUP SAFETY CONTRACT PASSED (static regression checks)');

const mainSource=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
assert.match(mainSource,/const asphaltMap=surfaceTextures\.asphaltColor\.clone\(\)/,'main asphalt uses the shared cached PBR atlas');
assert.match(mainSource,/const concreteMap=surfaceTextures\.concreteColor\.clone\(\)/,'main concrete reuses cached PBR atlas pixels');
assert.match(mainSource,/const asphaltBump=surfaceTextures\.asphaltNormal\.clone\(\)/,'main asphalt normal map reuses cached atlas pixels');
assert.match(mainSource,/const facadeBump=surfaceTextures\.concreteNormal\.clone\(\)/,'main facade bump map reuses cached concrete normal data');
