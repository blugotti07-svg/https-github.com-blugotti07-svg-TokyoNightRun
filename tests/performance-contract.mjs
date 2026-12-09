import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const profiler=await readFile(new URL('../src/runtime-profiler.js',import.meta.url),'utf8');
const vehiclePhysics=await readFile(new URL('../src/vehicle-physics.js',import.meta.url),'utf8');
const districtStreamer=await readFile(new URL('../src/district-asset-streamer.js',import.meta.url),'utf8');
const openWorld=await readFile(new URL('../src/open-world.js',import.meta.url),'utf8');
const freeRoamNetwork=await readFile(new URL('../src/free-roam-network.js',import.meta.url),'utf8');
const profilingDocs=await readFile(new URL('../docs/RUNTIME_PROFILING.md',import.meta.url),'utf8');

// Reflection captures must restore visibility and environment state even if WebGL throws.
assert.ok(main.includes('let captureComplete=false;'),'world reflection capture must track completion');
assert.ok(main.includes('}finally{\n   scene.environment=captureComplete&&worldReflectionFace===0?worldReflectionTarget.texture:oldEnvironment;'),'world reflection state must always be restored');
assert.ok(main.includes('}finally{car.visible=wasVisible}'),'player visibility must be restored after reflection capture errors');
assert.ok(main.includes('smoothedFrameMs+Math.min(measuredReflectionCost,5.5)<16.0'),'reflection faces must reserve measured frame-time headroom');
assert.ok(main.includes('reflectionQueryBacklog<4'),'reflection capture must be throttled when GPU timer queries backlog');
assert.ok(main.includes('const cadenceScale=constrained?2.25:moderate?1.4:1'),'mobile reflection cadence must slow down under thermal or low-power pressure');
assert.ok(main.includes('const mobileReflectionCap=thermalConstrained?32:'),'mobile reflection resolution must respect thermal and GPU tier caps');
assert.ok(main.includes('metalness:.06,roughness:.052')&&main.includes('envMapIntensity:2.65'),'vehicle glass must use a low-metalness, high-clarity reflective PBR response');
assert.ok(main.includes('metalness:.08,roughness:.16')&&main.includes('envMapIntensity:2.7'),'wet-road pools must use water-like rather than metallic reflection response');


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
assert.ok(main.includes('let tireFrame=tireDynamics.step(tireFrameInputs)'),
  'hot loop should pass preallocated tire samples through the first coupled tire pass');
assert.ok(main.includes('const tireSubstepDt=dt*.5'),
  'tire and suspension coupling should preserve the full frame duration across two half-steps');
assert.equal(main.split('vehiclePhysics.step(tireSubstepDt').length - 1, 2,
  'suspension loads must be solved twice using half-frame integration');
assert.ok(main.includes('tireFrame=tireDynamics.step(tireFrameInputs)'),
  'second tire pass must consume the updated suspension contact loads');
assert.ok(main.includes('tireSuspensionCouplingIterations:2'),
  'runtime diagnostics must expose the two-pass coupling iteration count');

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
assert.ok(openWorld.includes('metalness: .045, roughness: .065')&&openWorld.includes('envMapIntensity:2.15'),'district windows must use reflective architectural glazing');
assert.ok(openWorld.includes('metalness: .78, roughness: .26')&&openWorld.includes('envMapIntensity:1.55'),'district steel trim must retain brushed-metal reflections');
assert.ok(profiler.includes('platforms, phases: phaseSnapshot'),'runtime snapshots must expose separate platform windows');


const devicePerformance=await readFile(new URL('../src/device-performance.js',import.meta.url),'utf8');
const surfaceLibrary=await readFile(new URL('../src/surface-library.js',import.meta.url),'utf8');
assert.ok(main.includes('renderer.initTexture(texture)'),'textures must be explicitly prewarmed');
assert.ok(main.includes('processTextureWarmup();'),'texture uploads must be spread across frames');
assert.ok(main.includes('cameraOrbitTargetYaw')&&main.includes('cameraOrbitPinned')&&main.includes('Math.exp(-18*dt)')&&main.includes('cameraSmoothedLookTarget'),'360 camera orbit input and camera target must be smoothed and persist after touch drag');
assert.ok(main.includes('const radial=isMobileDevice?48:80')&&main.includes('segments=isMobileDevice?4:6')&&main.includes('bodyStations.length'),'player body must use higher desktop tessellation and a reduced mobile mesh budget');
assert.ok(surfaceLibrary.includes('const size=mobile?512:1024'),'PBR atlas resolution must be upgraded');
assert.ok(devicePerformance.includes('activeProcessorCount')&&devicePerformance.includes('assetLoadConcurrency'),'iOS CPU core telemetry must inform background preparation');
assert.ok(districtStreamer.includes('setConcurrency')&&openWorld.includes('preloadDistricts'),'streamer must support CPU-aware concurrency and look-ahead preload');
assert.ok(openWorld.includes('onTextureCreated?.(texture,visibilityRoot)')&&openWorld.includes('STREAM_RADIUS+CHUNK_LENGTH*1.5'),'district textures and adjacent districts must be prepared before visibility');
assert.ok(openWorld.includes('tnrTextureWarmupPending')&&openWorld.includes('tnrStreamVisible'),'districts must stay hidden until texture warmup completes');
assert.ok(districtStreamer.includes('onAssetLoaded?.(instance,asset,asset.root)'),'streamed assets must be texture-prepared before becoming visible');


assert.ok(main.includes('wheelWellArchGeometry')&&main.includes('suspensionDamperGeometry'),'player car must include shared wheel-well liners and suspension dampers');
assert.ok(freeRoamNetwork.includes('puddleNormalMap')&&freeRoamNetwork.includes('metalness:.025')&&freeRoamNetwork.includes('puddleCount = mobile ? 180 : 520'),'wet-road pools must use water-like ripple normals and a bounded mobile instance budget');
assert.ok(freeRoamNetwork.includes('puddleMaterial.normalScale.setScalar')&&freeRoamNetwork.includes('puddleMaterial.roughness=T.MathUtils.lerp'),'puddle roughness and ripple strength must respond to wetness');
assert.ok(openWorld.includes("facadeFamily==='commercial-glass'")&&openWorld.includes("facadeFamily==='historic-masonry'")&&openWorld.includes("facadeFamily==='coastal-concrete'")&&openWorld.includes("facadeFamily==='weathered-natural'"),'district facade atlases must encode distinct construction styles');

assert.ok(main.includes('metalness:.72,roughness:.22')&&main.includes('envMapIntensity:2.55'),'metallic flake paint must retain a clearcoat and strong environment response');
assert.ok(openWorld.includes('canvas.width = options.mobile ? 384 : 768')&&openWorld.includes('options.mobile?2:3'),'mobile facade atlases must use reduced resolution and variant count');
assert.ok(openWorld.includes('maxConcurrent:options.assetLoadConcurrency||(options.mobile?1:2)')&&openWorld.includes('(options.mobile?160:384)*1024*1024'),'mobile district asset streaming must use lower concurrency and resident-memory budget');
assert.ok(openWorld.includes('options.mobile?320:420'),'mobile district visibility radius must be reduced to limit active geometry');


assert.ok(main.includes('scene.background=skyEnvironment;scene.environment=skyEnvironment'),'procedural sky must remain visible to local vehicle reflection captures');
assert.ok(main.includes('new THREE.CubeCamera(.1,180,playerReflectionTarget)'),'vehicle reflection probe must include nearby city geometry within its local capture range');
assert.ok(main.includes('material.envMap=playerReflectionTarget.texture')&&main.includes('renderReflectionFace(playerReflectionCamera,playerReflectionTarget,playerReflectionFace)'),'vehicle physical materials must sample a continuously refreshed local cubemap');
assert.ok(main.includes('const wasVisible=car.visible;car.visible=false;')&&main.includes('finally{car.visible=wasVisible}'),'local cubemap captures must exclude the vehicle itself and restore visibility safely');
assert.ok(main.includes('metalness:.06,roughness:.052,transparent:true,opacity:.84,clearcoat:1')&&main.includes('envMapIntensity:2.65'),'windshield and side glass must retain a clear, reflective physical response');

console.log('PERFORMANCE AND STARTUP SAFETY CONTRACT PASSED (static regression checks)');
