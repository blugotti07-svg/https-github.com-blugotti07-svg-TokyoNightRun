import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const profiler=await readFile(new URL('../src/runtime-profiler.js',import.meta.url),'utf8');
const gpuTimer=await readFile(new URL('../src/gpu-timer.js',import.meta.url),'utf8');
const vehiclePhysics=await readFile(new URL('../src/vehicle-physics.js',import.meta.url),'utf8');
const districtStreamer=await readFile(new URL('../src/district-asset-streamer.js',import.meta.url),'utf8');
const openWorld=await readFile(new URL('../src/open-world.js',import.meta.url),'utf8');
const freeRoamNetwork=await readFile(new URL('../src/free-roam-network.js',import.meta.url),'utf8');
const streetEffects=await readFile(new URL('../src/street-effects.js',import.meta.url),'utf8');
const climateSystem=await readFile(new URL('../src/climate-system.js',import.meta.url),'utf8');
const seasonalWildlife=await readFile(new URL('../src/seasonal-wildlife.js',import.meta.url),'utf8');
const openWorldSource=await readFile(new URL('../src/open-world.js',import.meta.url),'utf8');
const profilingDocs=await readFile(new URL('../docs/RUNTIME_PROFILING.md',import.meta.url),'utf8');

// Reflection captures must restore visibility and environment state even if WebGL throws.
assert.ok(main.includes('let captureComplete=false;'),'world reflection capture must track completion');
assert.ok(main.includes('}finally{\n   scene.environment=captureComplete&&worldReflectionFace===0?worldReflectionTarget.texture:oldEnvironment;'),'world reflection state must always be restored');
assert.ok(main.includes('}finally{car.visible=wasVisible}'),'player visibility must be restored after reflection capture errors');
assert.ok(main.includes('setPlayerReflectionEnvironment(playerReflectionTarget.texture)')&&main.includes('pane.material.envMap=texture'),'completed local cubemap must feed player paint, cabin glass, windshield and rear glass without changing traffic glass');
assert.ok(main.includes('reflectionHeadroom=smoothedFrameMs<17'),'reflection probes must still make progress at a stable 60Hz frame cadence');
assert.ok(main.includes('playerReflectionReady=false;playerReflectionFace=0;worldReflectionFace=0'),'WebGL context restoration must rebuild reflection probe faces before reusing local cubemaps');
assert.ok(main.includes('playerReflectionTarget.width!==reflectionResolution')&&main.includes('playerReflectionReady=false')&&main.includes('setPlayerReflectionEnvironment(null)'),'quality-tier cubemap resizes must invalidate stale local reflection data and recapture it');
assert.ok(!main.includes('t.mesh.geometry.dispose()')&&main.includes('const snowTrackGeometry=new THREE.PlaneGeometry(1,1)'),'snow-track cleanup must not dispose geometry shared by all marks');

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
assert.ok(main.includes('typeof savedGraphicsSettings?.quality===\'string\'')&&main.includes('typeof savedHardwareScan?.recommendedPreset===\'string\''),'saved quality values must be validated before normalization');
assert.ok(main.includes('typeof code===\'string\'&&code.length<=32')&&main.includes('const savedControlBindings=readStoredObject'),'malformed saved key bindings must be ignored rather than breaking input labels');
assert.ok(main.includes("return !!(code&&keys[code])||!!(arrows[action]&&keys[arrows[action]])")&&!main.includes('keys[defaultControlBindings[action]]'),'custom key bindings must replace, not silently retain, the default key');
assert.ok(main.includes("if(code==='KeyG'&&!e.repeat)setHighBeam(!highBeamActive)")&&!main.includes("if(e.code==='KeyG')startRace()"),'the G key must not both toggle high beams and launch a race');
assert.ok(main.includes('function saveWallet()')&&main.includes('function saveGarage(){saveWallet();')&&main.includes('wallet-1000);saveWallet()'),'all garage purchases and police fines must persist wallet changes');
assert.ok(main.includes('const ownedGeometries=[],geometryCopies=new Map()')&&main.includes('for(const geometry of record.ownedGeometries||[])geometry.dispose()')&&main.includes('releaseDebrisPiece(d)'),'detached collision debris must own and dispose isolated geometry clones when recycled');
assert.ok(main.includes('typeof savedProfile.username===\'string\'')&&main.includes('new Intl.DateTimeFormat(\'en-US\',{timeZone:savedProfile.timeZone})'),'saved driver profile fields and time zones must be validated before use');
assert.ok(main.includes('const storage=(()=>{try{return globalThis.localStorage||null}catch{return null}})()')&&main.includes('function safeSetStoredItem(key,value)'),'unavailable browser storage must not crash game startup or purchase saves');
assert.ok(main.includes("graphicsPreference==='visual'&&!profile.lowPowerMode&&!profile.lowMemory")&&main.includes("graphicsPreference==='visual'&&!hardwareProfile.lowPowerMode&&!hardwareProfile.lowMemory"),'visual quality overrides must not bypass native low-memory safety caps');
assert.ok(!/safeSetStoredItem\([^;\n]*\)\)[A-Za-z_$]/.test(main),'safe storage writes must remain correctly terminated before following statements');
assert.ok(main.includes('districtHudRefreshAccumulator>=.15'),'district labels should update at a lower cadence');
assert.ok(main.includes('const tireFrameInputs=carWheels.map((wheel,index)=>({id:index,radius:.448}))'),
  'tire solver inputs should be allocated once');
assert.ok(main.includes('const tireFrame=tireDynamics.step(tireFrameInputs)'),
  'hot loop should pass preallocated tire samples');

// Suspension hot path reuses per-wheel contacts and mutable summary state.
assert.ok(main.includes('input.normalLoad=(Number.isFinite(suspension?.normalLoad)?suspension.normalLoad:1)*3500'),'zero-load airborne wheels must not receive a fabricated tire normal force');
assert.ok(main.includes('input.surfaceGrip=(Number.isFinite(suspension?.surfaceGrip)?suspension.surfaceGrip:terrainGrip)*baseSurfaceGrip'),'zero-grip surfaces must not be replaced by the fallback terrain grip');
assert.ok(vehiclePhysics.includes('const contacts = (wheels || []).map(wheel => ({'));
assert.ok(vehiclePhysics.includes('const lastStepSummary = {'));
assert.ok(vehiclePhysics.includes('contact.normal.copy(normal)'));
assert.ok(vehiclePhysics.includes('surfaceNormal.x = normal.x'));
assert.ok(!vehiclePhysics.includes('contacts.filter('));
assert.ok(!vehiclePhysics.includes('contacts.push('));
assert.ok(!vehiclePhysics.includes('normal.clone()'));
const tireDynamics=await readFile(new URL('../src/tire-dynamics.js',import.meta.url),'utf8');
assert.ok(tireDynamics.includes('state.saturated=load>0&&finalMagnitude>=limit*.995'),'zero-load wheels must not be treated as tire-force saturation');
assert.ok(tireDynamics.includes('finite(input.normalLoad, 0)'),'non-finite tire inputs must be sanitized before force calculations');
assert.ok(tireDynamics.includes('const grip = clamp(finite(input.surfaceGrip, 1), 0, 1.5)'),'zero-friction surfaces must not be clamped to an invented minimum grip');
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
assert.ok(html.includes('window.addEventListener("tnr-game-ready",()=>{') && html.includes('if(loading){finishLoading();window.dispatchEvent(new Event("tnr-show-lobby"));}'),'first-frame event must finish loading and enter the lobby');
assert.ok(html.includes('},60000);'),'startup watchdog must prevent an infinite loading lock');
assert.ok(html.includes('aria-valuenow'),'startup progress must expose accessible progress state');
assert.ok(html.includes('aria-label="Startup indicator; completion waits for the first rendered frame"') && html.includes('id="loadPercent">0</span>% <span id="loadStage">STARTUP</span>'),'startup indicator must remain generic until the first rendered frame rather than claim an asset-load percentage');
// Runtime profiler keeps a bounded frame window and exposes real subsystem samples.
assert.ok(main.includes("import { createRuntimeProfiler } from './runtime-profiler.js'"));
assert.ok(main.includes("runtimeProfiler.recordFrame(frameMs,devicePerformance.getProfile().platform||'web',getRuntimeScreenName())"));
assert.ok(main.includes("runtimeProfiler.recordPhase('traffic'"));
assert.ok(main.includes("runtimeProfiler.recordPhase('collision'"));
assert.ok(main.includes("runtimeProfiler.recordPhase('streaming'"));
assert.ok(main.includes("runtimeProfiler.recordPhase('render'"));
assert.ok(main.includes('runtimeProfile:runtimeProfiler.snapshot()'));
assert.ok(main.includes("import { createGpuTimer } from './gpu-timer.js'"));
assert.ok(main.includes('gpuTimer.beginFrame()')&&main.includes('gpuTimer.endFrame()'));
const gpuFrameBegin=main.indexOf('gpuQueryStarted=gpuTimer.beginFrame()');
const firstReflectionRender=main.indexOf('renderReflectionFace(worldReflectionCamera');
const gpuFrameEnd=main.indexOf('if(gpuQueryStarted)gpuTimer.endFrame()');
assert.ok(gpuFrameBegin>=0&&firstReflectionRender>gpuFrameBegin&&gpuFrameEnd>firstReflectionRender,'GPU timing must include shadow/reflection work and close in the outer frame finally block');
assert.ok(main.includes('gpuTiming:gpuTimer.snapshot()'));
assert.ok(main.includes("'GPU P95 '+(gpu.supported?"),'F10 overlay must expose real GPU timer-query results or an explicit unavailable reason');
assert.ok(gpuTimer.includes('EXT_disjoint_timer_query_webgl2')&&gpuTimer.includes('GPU_DISJOINT_EXT'));
assert.ok(profilingDocs.includes('asynchronous GPU execution time')&&profilingDocs.includes('EXT_disjoint_timer_query_webgl2'));
assert.ok(main.includes("'FRAME P95 '+profile.frames.p95Ms.toFixed(1)"));
assert.ok(main.includes("'CPU ms T/C/S/R '+profile.phases.traffic.emaMs.toFixed(2)"));
assert.ok(profiler.includes('Math.min(3600')&&profiler.includes('Number.isFinite(requestedCapacity)')&&profiler.includes('new Float32Array(size)'),'runtime profiler storage must reject non-finite capacities and remain bounded');
assert.ok(profiler.includes('p95Ms: Number(percentile(.95).toFixed(2))'));
assert.ok(profilingDocs.includes('SwiftShader software rendering')&&profilingDocs.includes('CI also does not provide an accurate GPU timestamp query'));
assert.ok(main.includes("runtimeProfiler.increment('trafficCollisionCandidates')"));
assert.ok(main.includes('distanceSq<6.5025'));
assert.ok(main.includes('const maxTraffic=traffic.length'),'all authored traffic must remain active on every platform');
assert.ok(main.includes('new Float32Array(traffic.length)'));
assert.ok(main.includes('while(trafficLimit>maxTraffic)'));
assert.ok(main.includes('trafficBudget:maxTraffic'));
assert.ok(main.includes("runtimeProfiler.increment('trafficCollisionTests')"));
assert.ok(main.includes("runtimeProfiler.increment('trafficCollisionHits')"));
assert.ok(main.includes("runtimeProfiler.recordFrame(frameMs,devicePerformance.getProfile().platform||'web',getRuntimeScreenName())"),'frame samples must be attributed to the active platform');
assert.ok(main.includes("const trafficInterval=1/Math.max(30,adaptiveSimulationHz)"),'traffic cadence must follow the adaptive simulation rate');
assert.ok(main.includes("const crowdInterval=1/Math.max(15,Math.min(20,Math.floor(adaptiveSimulationHz*.5)))"),'pedestrian crowd updates must use an adaptive cadence');
assert.ok(main.includes("runtimeProfiler.recordPhase('pedestrian'"),'crowd update time must be measured');
assert.ok(main.includes("runtimeProfiler.recordPhase('effects'"),'street effect update time must be measured');
assert.ok(main.includes('glassShardPool.find(item=>!item.active)'),'glass shards must reuse pooled records');
assert.ok(main.includes('glassCrackPool.find(item=>!item.userData.tnrActive)'),'glass crack overlays must be pooled');
assert.ok(main.includes('collisionScuffPoolCursor'),'collision scuffs must reuse a bounded mesh pool');
assert.ok(districtStreamer.includes('residentTextureBytes')&&districtStreamer.includes('loadLatencyStats()'),'district streamer must expose texture residency and load latency estimates');
assert.ok(districtStreamer.includes('inFlightUrls.has(asset.url)'),'duplicate district asset URLs must share a single active request');
assert.ok(districtStreamer.indexOf('if (bytes > maxResidentBytes)')<districtStreamer.indexOf('evictUntilBudget(bytes)'),'oversized district assets must be rejected before evicting cached assets');
assert.ok(districtStreamer.includes('loadedTextureCount = Math.max(0, loadedTextureCount - Math.max(0,(entry.textureCount || 0)-(entry.unresolvedTextureCount || 0)))'),'resident texture counts must decrease when LRU entries are evicted');
assert.ok(districtStreamer.includes('function reportError(error, asset)'),'throwing asset error callbacks must not break the streaming pump');
const terrainCollision=await readFile(new URL('../src/terrain-collision.js',import.meta.url),'utf8');
assert.ok(terrainCollision.includes('maxCellsPerTriangle = 4096')&&terrainCollision.includes('Triangle mesh vertices and transformed coordinates must be finite'),'terrain spatial indexing must reject unbounded or non-finite triangle data');
assert.ok(openWorld.includes('districtTransitionCount')&&openWorld.includes('maxTransitionMs'),'district transition refresh spikes must be measured');
assert.ok(freeRoamNetwork.includes('hiddenCrowdMatrix=new T.Matrix4().makeScale(0,0,0)')&&freeRoamNetwork.includes('npcHeadMesh.setMatrixAt(i,hiddenCrowdMatrix)'),'inactive instanced pedestrians must be hidden before the first crowd activation pass');
assert.ok(freeRoamNetwork.includes('terrainGrips.fill(.72)')&&freeRoamNetwork.includes("surface:'city-ground',grips:terrainGrips"), 'off-road city-ground heightfield must preserve reduced tire grip');
assert.ok(openWorldSource.includes('let visibilityTravelAccumulator = 0')&&openWorldSource.includes('visibilityTravelAccumulator+=Math.abs(delta)')&&openWorldSource.includes('CHUNK_LENGTH*.2'),'district visibility must refresh while chunks scroll, not only when a chunk wraps');
assert.ok(openWorldSource.includes('chunk.root.position.z < 90-LOOP_LENGTH')&&openWorldSource.includes('distanceTravelled = Math.max(0, distanceTravelled + delta)'),'district streaming and district labels must remain correct while reversing');
assert.ok(main.includes('parkGroup.position.z< -365')&&main.includes('p.group.position.z< -596')&&main.includes('d.position.z< -1230'),'park, parked cars and road dashes must recycle in reverse');
assert.ok(main.includes('travel>=0&&m.position.z>16')&&main.includes('travel<0&&m.position.z< -374'),'sakura petals must wrap only on the trailing edge for the active travel direction');
assert.ok(streetEffects.includes('b.position.z< -692')&&streetEffects.includes('f.g.position.z< -756')&&streetEffects.includes('p.mesh.position.z< -290')&&streetEffects.includes('truck.position.z< -460'),'street-effect props and the gravel truck must recycle in reverse');
assert.ok(seasonalWildlife.includes('speed<0?1:-1')&&seasonalWildlife.includes('speed<0?-1.8:1.8')&&seasonalWildlife.includes('b.position.z>player.position.z+145'),'seasonal birds must avoid and respawn relative to the actual direction of travel');
assert.ok(seasonalWildlife.includes('b.position.z=player.position.z+20+Math.random()*55'),'reverse wildlife respawns must remain ahead of the reversing player');
assert.ok(climateSystem.includes('speed<0&&positions[ix+2]< -88')&&climateSystem.includes('speed<0?18+Math.random()*45'),'seasonal particles must respawn on the correct side while reversing');
assert.ok(climateSystem.includes('speed<0&&mistPos[ix+2]<-88')&&climateSystem.includes('mistPos[ix+2]=speed<0?18+Math.random()*45'),'mist particles must recycle in both travel directions');
assert.ok(streetEffects.includes('d.p.set(position.x+')&&!streetEffects.includes('d.p.copy(position).add(new THREE.Vector3'),'spray droplets must reuse their pooled vectors instead of allocating per particle');
assert.ok(main.includes('b.group.position.z< -1190')&&main.includes('l.position.z< -1200')&&main.includes('t.group.position.z< -700'),'buildings, lamps and traffic must recycle in reverse');
assert.ok(main.includes('m.position.z< -374')&&main.includes('z< -120'),'sakura petals and snow particles must remain in range during reverse travel');
assert.ok(main.includes('Math.abs(speed)>2')&&main.includes('Math.abs(speed)>4')&&main.includes('Math.abs(speed)>5'),'traffic, roadside props and pedestrian collisions must remain active while reversing');
assert.ok(main.includes('Math.sign(speed||1)*(3+Math.abs(speed)*.07)')&&main.includes('Math.sign(speed||1)*(2+Math.abs(speed)*.08)')&&main.includes('t.group.position.z+=speed<0?5:-5'),'pedestrians, props and traffic must be knocked away from the car in either direction');
assert.ok(main.includes('travel<0?14+Math.random()*80')&&main.includes('travel<0?18+Math.random()*100'),'pedestrians and roadside props must recycle ahead of the player in reverse');
assert.ok(main.includes('z=speed<0?18+Math.random()*100:-Math.random()*100')&&main.includes('z=speed<0?18+Math.random()*110:-Math.random()*110'),'rain and snow particles must respawn on the leading side in either travel direction');
assert.ok(main.includes('speed>=0&&z>18')&&main.includes('speed<0&&z< -120'),'snowflake boundary recycling must not undo a direction-aware respawn');
assert.ok(streetEffects.includes('Math.abs(speed)>4')&&streetEffects.includes('Math.abs(speed)*.28')&&streetEffects.includes('Math.abs(speed)>7'),'puddle spray and gravel effects must remain direction-independent');
assert.ok(streetEffects.includes('playerPos.z+(speed<0?180:-180)'),'the free-roam gravel truck must spawn ahead in the current direction of travel');
assert.ok(streetEffects.includes('speed<0?(truck.position.z<playerPos.z-35||truck.position.z>playerPos.z+360)'),'the reverse gravel truck must not be teleported on every update');
assert.ok(streetEffects.includes('flagNormalUpdateInterval=mobile?3:2')&&streetEffects.includes('if(refreshFlagNormals)geo.computeVertexNormals()'),'cloth normal recomputation must be throttled below the full render cadence');
assert.ok(climateSystem.includes('Math.sin(nowMs*.0006+i)'),'mist particles must reuse a single frame timestamp instead of querying the clock per particle');
assert.ok(seasonalWildlife.includes('const nowMs = performance.now()')&&seasonalWildlife.includes('forwardScratch'),'wildlife simulation must cache one frame timestamp and reuse camera-relative vectors');
assert.ok(!seasonalWildlife.includes('player.position.clone()')&&!seasonalWildlife.includes('leaf.userData.localOffset.clone()'),'wildlife update must not allocate throwaway vectors for each frame or attached leaf');
assert.ok(profiler.includes('platforms, screens, phases: phaseSnapshot'),'runtime snapshots must expose separate platform windows');


const devicePerformance=await readFile(new URL('../src/device-performance.js',import.meta.url),'utf8');
const devicePolicy=await readFile(new URL('../src/device-profile-policy.js',import.meta.url),'utf8');
assert.ok(devicePerformance.includes('lowMemory:base.lowMemory'),'benchmark overrides must never clear native low-memory safety state');
const androidProfileTests=await readFile(new URL('../tests/android-device-profiles.mjs',import.meta.url),'utf8');
const androidMatrixDocs=await readFile(new URL('../docs/ANDROID_DEVICE_COMPATIBILITY.md',import.meta.url),'utf8');
assert.ok(devicePerformance.includes('setGpuRenderer(value)'),'native profile must incorporate the active GL renderer');
assert.ok(main.includes('lastAppliedDeviceProfileKey')&&main.includes('if(key===lastAppliedDeviceProfileKey)return'),'unchanged five-second thermal polls must not rebuild all scene quality state');
assert.ok(main.includes('devicePerformance.setGpuRenderer(rendererName)'),'renderer identification must reach adaptive device policy');
assert.ok(main.includes('enabled:!isSoftwareRenderer&&!isAutomatedBrowser'),'GPU timer queries must be disabled for automated/headless browser runs');
assert.ok(main.includes('fpsBenchmarkEligible:!isSoftwareRenderer&&!isAutomatedBrowser'),'headless frame rates must never be presented as physical GPU benchmark eligibility');
const hardwareScan=await readFile(new URL('../src/hardware-scan.js',import.meta.url),'utf8');
assert.ok(hardwareScan.includes('navigator.webdriver===true')&&hardwareScan.includes('measurement:\'gl.finish-wall-time-including-driver-overhead\''),'hardware scan must skip automated GPU benchmarks and identify completion-wall-time measurements');
assert.ok(hardwareScan.includes('finally{')&&hardwareScan.includes('gl.deleteShader(vertexShader)')&&hardwareScan.includes('gl.deleteShader(fragmentShader)'),'repeated hardware scans must release all temporary WebGL resources');
assert.ok(hardwareScan.includes('gpuScore==null?cpuScore*.8+memoryScore*.2')&&hardwareScan.includes("gpuScore:gpuScore==null?null:"),'GPU-unavailable scans must use CPU/memory fallback and never fabricate a GPU score');
const nativeBridge=await readFile(new URL('../native/android/TNRDevicePerformancePlugin.java',import.meta.url),'utf8');
assert.ok(nativeBridge.includes('@CapacitorPlugin(name = "TNRDevicePerformance")')&&nativeBridge.includes('getCurrentThermalStatus()'),'Android native bridge must expose device and thermal telemetry');
assert.ok(devicePolicy.includes('androidGpuTier(info)')&&devicePolicy.toLowerCase().includes('adreno')&&devicePolicy.toLowerCase().includes('mali'),'Android policy must classify GPU generations, not just vendor names');
assert.ok(devicePolicy.includes('applySafetyCaps(p,info)'),'thermal and low-power caps must apply to all mobile platforms');
assert.ok(androidProfileTests.includes('Redmi Note 10')&&androidProfileTests.includes('Galaxy S20')&&androidProfileTests.includes('Xiaomi 14'),'device regression matrix must cover Samsung, Redmi and Xiaomi hardware');
assert.ok(androidMatrixDocs.includes('physical device run is required')&&androidMatrixDocs.includes('15-minute sustained session'),'Android performance documentation must distinguish automated validation from physical sustained testing');
const surfaceLibrary=await readFile(new URL('../src/surface-library.js',import.meta.url),'utf8');
assert.ok(main.includes('renderer.initTexture(texture)'),'textures must be explicitly prewarmed');
assert.ok(main.includes('processTextureWarmup();'),'texture uploads must be spread across frames');
assert.ok(main.includes('cameraOrbitTargetYaw')&&main.includes('cameraOrbitPinned')&&main.includes('Math.exp(-18*dt)')&&main.includes('cameraSmoothedLookTarget'),'360 camera orbit input and camera target must be smoothed and persist after touch drag');
assert.ok(main.includes('const radial=64')&&main.includes('segments=5'),'player body must use denser Catmull-Rom tessellation');
assert.ok(surfaceLibrary.includes('const size=mobile?512:1024'),'PBR atlas resolution must be upgraded');
assert.ok(devicePolicy.includes('activeProcessorCount')&&devicePolicy.includes('assetLoadConcurrency'),'iOS CPU core telemetry must inform background preparation');
assert.ok(districtStreamer.includes('setConcurrency')&&openWorld.includes('preloadDistricts'),'streamer must support CPU-aware concurrency and look-ahead preload');
assert.ok(openWorld.includes('onTextureCreated?.(texture,visibilityRoot)')&&openWorld.includes('STREAM_RADIUS+CHUNK_LENGTH*1.5'),'district textures and adjacent districts must be prepared before visibility');
assert.ok(openWorld.includes('tnrTextureWarmupPending')&&openWorld.includes('tnrStreamVisible'),'districts must stay hidden until texture warmup completes');
assert.ok(districtStreamer.includes('onAssetLoaded?.(instance,asset,asset.root)'),'streamed assets must be texture-prepared before becoming visible');
console.log('PERFORMANCE AND STARTUP SAFETY CONTRACT PASSED (static regression checks)');
