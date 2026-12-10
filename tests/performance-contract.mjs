import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const readSource=async url=>(await readFile(url,'utf8')).replace(/\r\n/g,'\n');
const main=await readSource(new URL('../src/main.js',import.meta.url));
const html=await readSource(new URL('../index.html',import.meta.url));
const profiler=await readSource(new URL('../src/runtime-profiler.js',import.meta.url));
const vehiclePhysics=await readSource(new URL('../src/vehicle-physics.js',import.meta.url));
const differential=await readSource(new URL('../src/limited-slip-differential.js',import.meta.url));
const districtStreamer=await readSource(new URL('../src/district-asset-streamer.js',import.meta.url));
const openWorld=await readSource(new URL('../src/open-world.js',import.meta.url));
const freeRoam=await readSource(new URL('../src/free-roam-network.js',import.meta.url));
const profilingDocs=await readSource(new URL('../docs/RUNTIME_PROFILING.md',import.meta.url));
const browserSmoke=await readSource(new URL('./smoke.mjs',import.meta.url));

// The desktop Visual + Ultimate path must be able to use the full measured GPU pixel-ratio budget.
assert.ok(main.includes("return Math.min(q.pixel,cap,isMobileDevice?mobileCap:(visualOverride?2.1:1.25));"),
  'desktop visual mode must not clamp Ultimate below its measured 2.1 pixel-ratio ceiling');
assert.ok(main.includes("ULTIMATE:{pixel:2.1,shadow:3072")&&main.includes("anisotropy:16"),
  'Ultimate must retain its highest authored desktop shadow and texture-filtering settings');
assert.ok(main.includes('isMobileDevice?512:(Number(navigator.deviceMemory)>=8?2048:1024)'),
  'desktop systems with at least 8 GiB reported memory should receive 2K procedural surface textures');
assert.ok(main.includes("(isMobileDevice?'balanced':'visual')"),
  'desktop installs should default to the visual graphics preference while mobile stays balanced');
assert.ok(main.includes("(isMobileDevice?'LOW':'ULTIMATE')).toUpperCase()"),
  'fresh desktop installs should start at Ultimate quality while mobile starts at Low');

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
assert.ok(main.includes("import { getLimitedSlipLeftShare } from './limited-slip-differential.js'")&&main.includes('const rearWheelIndices=carWheels.reduce')&&main.includes('getLimitedSlipLeftShare(rearLeftTraction,rearRightTraction,1.6)')&&main.includes('engineAcceleration*420'), 'rear drive torque must use a traction-aware, torque-conserving limited-slip split');
assert.ok(differential.includes('const minimumShare = 1 / (1 + bias)')&&differential.includes('return Math.max(minimumShare, Math.min(1 - minimumShare, left / total))'), 'limited-slip torque bias must remain bounded and symmetric');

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
assert.ok(openWorld.includes('new T.MeshPhysicalMaterial({ color:0xffffff, map:districtAsphaltMap')&&openWorld.includes('districtPuddleNormalMap')&&openWorld.includes('function setWeather(wetness=0,raining=false,dt=0,wind=.25)'),'streamed district asphalt and gutter puddles must respond to wet weather with animated ripple normals');
assert.ok(openWorld.includes('districtPuddleInstances:chunks.reduce')&&openWorld.includes('DistrictGutterPuddleReflections')&&openWorld.includes('districtPuddles.computeBoundingSphere()')&&openWorld.includes('districtPuddles.frustumCulled=true'),'district puddle instances must remain bounded and observable');
assert.ok(freeRoam.includes('function updateWeather(dt=0,wetness=0,raining=false,wind=.25)')&&freeRoam.includes('puddleNormalMap.offset.x'),'free-roam puddle reflections must animate with wind and weather');
assert.ok(surfaceLibrary.includes('Longitudinal tire-polished bands')&&surfaceLibrary.includes('Sealant patches'),'asphalt atlas must include tire-polished wear and irregular repair patches');
assert.ok(surfaceLibrary.includes("brickHeight=heightAtlas(907,'brick')")&&surfaceLibrary.includes("brickNormal:texture(normalFromHeight(brickHeight,.72),false,2)")&&surfaceLibrary.includes('brickRoughness'),'brick facade atlas must include mortar relief normals and a dedicated roughness map');
assert.ok(freeRoam.includes('surfaceTextures?.brickNormal')&&freeRoam.includes('surfaceTextures?.brickRoughness'),'brick facade materials must consume their dedicated relief and roughness maps');
assert.ok(main.includes("garageBoosts>0||wallet>=600"),'garage nitro packs must be purchasable with sufficient coins when no stored refills remain');
assert.ok(main.includes("target.routeFixed=car.position.x+2.3")&&main.includes("car.position.z-.4"),'deterministic traffic-impact test must avoid side-rub overlap and hit the hard-collision path');
assert.ok(browserSmoke.includes("localStorage.setItem('tnr-wallet','2000')")&&browserSmoke.includes("Stored refills: 2")&&browserSmoke.includes("Stored refills: 1"),'browser smoke must verify garage key purchase, two-refill pack purchase, and one-refill consumption');
assert.ok(main.includes('openWorld.setWeather(wetness,rainOn,dt,windStrength)')&&main.includes('freeRoamNetwork.updateWeather(dt,wetness,rainOn,windStrength)'),'both expressway and free-roam district surfaces must receive per-frame weather updates');
assert.ok(openWorld.includes('tnrTextureWarmupPending')&&openWorld.includes('tnrStreamVisible'),'districts must stay hidden until texture warmup completes');
assert.ok(districtStreamer.includes('onAssetLoaded?.(instance,asset,asset.root)'),'streamed assets must be texture-prepared before becoming visible');
// Regression guards for the reported Edge shortcut collision and depth-buffer flicker.
assert.ok(!main.includes("if(code==='F9'") && main.includes("if(code==='F10'"),'F9 must remain unbound so it cannot toggle game modes in Edge');
assert.ok(main.includes('ground.position.set(0,-.5,-390)'),'expressway ground must remain clearly below the asphalt surface');
assert.ok(main.includes('polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2'),'transparent road puddles must be biased away from the road depth plane');
assert.ok(main.includes('pool.position.set(x,.022+(i%3)*.0005,z)'),'puddle overlay must keep a stable positive road clearance');
assert.ok(freeRoam.includes('roadAlongMat.polygonOffset=true')&&freeRoam.includes('roadAlong.renderOrder=1'),'perpendicular free-roam road ribbons must use deterministic depth bias at intersections');
assert.ok(openWorld.includes('intersectionAsphalt.polygonOffset=true')&&openWorld.includes('cross.renderOrder=1'),'district cross streets must use deterministic depth bias where they overlap side roads');
assert.ok(main.includes('scene.fog.density=Math.min(.00055') && main.includes('scene.backgroundIntensity=.38+daylight*.36'),'distant fog and background intensity must stay below the washed-out haze budget');
assert.ok(main.includes('scene.fog.density=Math.min(.00055,qualityPresets[qualityLevel].fog*.42*(.82+wetness*.18))') && !main.includes('Math.min(.0013,qualityPresets[qualityLevel].fog'),'per-frame weather updates must not restore the old high fog density');
assert.ok(main.split('scene.fog.density=Math.min(.00055').length-1>=3,'all initial, quality and weather fog updates must share the capped haze budget');
assert.ok(browserSmoke.includes('const browserArgs = [')&&browserSmoke.includes("'--use-angle=swiftshader'")&&browserSmoke.includes("'--enable-unsafe-swiftshader'")&&browserSmoke.includes('only in this isolated headless test process'),'hosted Edge smoke must use a CI-only software WebGL fallback when virtual GPU contexts reset');

// Desktop packaging must not expose Node APIs to game content or force SwiftShader.
const packageJson=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
const desktopMain=await readFile(new URL('../desktop/main.cjs',import.meta.url),'utf8');
assert.equal(packageJson.main,'desktop/main.cjs');
assert.ok(packageJson.scripts['build:desktop']?.includes('electron-builder'),'Windows desktop build command must be available');
assert.ok(desktopMain.includes('contextIsolation: true')&&desktopMain.includes('nodeIntegration: false')&&desktopMain.includes('sandbox: true'),'desktop renderer must remain isolated');
assert.ok(!desktopMain.includes('disableHardwareAcceleration')&&!desktopMain.includes('use-angle=swiftshader'),'desktop package must retain native GPU selection');

console.log('PERFORMANCE AND STARTUP SAFETY CONTRACT PASSED (static regression checks)');
