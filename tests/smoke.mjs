import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { SourceMapConsumer } from 'source-map';

const port = 4173;
const server = spawn('npm', ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  shell: process.platform === 'win32'
});
let serverOutput = '';
server.stdout.on('data', chunk => serverOutput += chunk.toString());
server.stderr.on('data', chunk => serverOutput += chunk.toString());

let browser;
const watchdog = setTimeout(() => { console.error('Smoke-test watchdog expired after 540 seconds'); process.exit(1); }, 540000);
let testPassed = false;
try {
  const base = 'http://127.0.0.1:' + port + '/?quality=LOW';
  let listening = false;
  for (let i = 0; i < 80; i++) {
    try {
      const response = await fetch(base);
      if (response.ok) { listening = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!listening) throw new Error('Vite preview did not start.\n' + serverOutput);

  browser = await chromium.launch({
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(30000);
  const fastClick = async selector => page.locator(selector).evaluate(el => el.click());
  const measureUiFramePacing = async label => page.evaluate(async label => {
    const intervals=[];let previous=0;const start=performance.now();
    await new Promise(resolve=>{
      const tick=now=>{
        if(previous)intervals.push(now-previous);
        previous=now;
        if(now-start<1200)requestAnimationFrame(tick);else resolve();
      };
      requestAnimationFrame(tick);
    });
    const sorted=[...intervals].sort((a,b)=>a-b);
    const percentile=p=>sorted[Math.min(sorted.length-1,Math.max(0,Math.ceil(sorted.length*p)-1))]||0;
    return {label,samples:sorted.length,p50Ms:+percentile(.5).toFixed(2),p95Ms:+percentile(.95).toFixed(2),p99Ms:+percentile(.99).toFixed(2),maxMs:+(sorted.at(-1)||0).toFixed(2),over33Ms:intervals.filter(ms=>ms>33.33).length,over50Ms:intervals.filter(ms=>ms>50).length};
  },label);
  const uiFramePacing=[];
  const uiTransitions=[];
  const clickAndMeasureDialogTransition=async (buttonSelector,modalSelector,label)=>{
    const started=Date.now();
    await fastClick(buttonSelector);
    const state=await page.waitForFunction(({modalSelector})=>{
      const modal=document.querySelector(modalSelector);
      const card=modal?.querySelector('.utility-card,.garage-card,.meet-card,.texture-card');
      if(!modal||!card)return false;
      const modalStyle=getComputedStyle(modal);
      const cardStyle=getComputedStyle(card);
      const visible=modalStyle.display!=='none'&&Number(modalStyle.opacity)>=0.99;
      const matrix=new DOMMatrixReadOnly(cardStyle.transform==='none'?undefined:cardStyle.transform);
      const atRest=Math.abs(matrix.m41)<0.1&&Math.abs(matrix.m42)<0.1&&Math.abs(matrix.a-1)<0.002&&Math.abs(matrix.d-1)<0.002;
      return visible&&atRest?{duration:cardStyle.transitionDuration,property:cardStyle.transitionProperty}:false;
    },{modalSelector},{timeout:12000,polling:100}).then(handle=>handle.jsonValue());
    const durationMs=Date.now()-started;
    if(!state)throw new Error(label+' did not reach its visible, settled dialog state.');
    if(!state.duration.includes('0.2s')&&!state.duration.includes('0.18s'))throw new Error(label+' lost its CSS motion contract: '+JSON.stringify(state));
    uiTransitions.push({label,durationMs,property:state.property,cssDuration:state.duration});
  };
  await mkdir('artifacts', { recursive: true });
  const captureAuditScreenshot = async name => {
    await page.screenshot({path:'artifacts/'+name+'.png',animations:'disabled',caret:'hide',timeout:0});
  };
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', error => pageErrors.push(error.stack || error.message));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });

  await page.goto(base, { waitUntil: 'networkidle', timeout: 30000 });
  const creatorBranding = await page.evaluate(() => ({
    loading: document.querySelector('#creatorCredit')?.textContent || '',
    profile: document.querySelector('.profile-credit')?.textContent || '',
    artwork: document.querySelector('.loading-art')?.getAttribute('viewBox') || ''
  }));
  if (!creatorBranding.loading.includes('DAVE RAMBLEZ') ||
      !creatorBranding.profile.includes('DAVE RAMBLEZ') ||
      creatorBranding.artwork !== '0 0 1200 440') {
    throw new Error('Creator branding or cinematic Tokyo loading artwork is missing: ' + JSON.stringify(creatorBranding));
  }
  console.log('Dave Ramblez creator identity and cinematic loading artwork passed');
  console.log('Browser page loaded');
  await captureAuditScreenshot('01-first-boot-lobby');
  uiFramePacing.push(await measureUiFramePacing('registration-lobby-visible'));
  await page.locator('#driverName').fill('SmokeTester');
  await page.locator('#driverAge').fill('25');
  await fastClick('#profileForm button[type="submit"]');

  try {
    await page.waitForFunction(() => window.__tnrGameReady === true || document.querySelector('#gameError')?.style.display === 'block', null, { timeout: 45000 });
    if (!(await page.evaluate(() => window.__tnrGameReady === true))) throw new Error('Runtime error before first frame');
  } catch {
    const overlay = await page.locator('#gameError').innerText().catch(() => '');
    let mapped = '';
    const stack = pageErrors[0] || '';
    const match = stack.match(/assets\/([^:]+\.js):(\d+):(\d+)/);
    if (match) {
      try {
        const mapName = (await readdir('./dist/assets')).find(name => name === match[1] + '.map');
        if (mapName) {
          const rawMap = JSON.parse(await readFile('./dist/assets/' + mapName, 'utf8'));
          const consumer = await new SourceMapConsumer(rawMap);
          const position = consumer.originalPositionFor({ line: Number(match[2]), column: Math.max(0, Number(match[3]) - 1) });
          mapped = '\nMapped source: ' + JSON.stringify(position);
          consumer.destroy();
        }
      } catch (mapError) { mapped = '\nSource-map decode failed: ' + mapError.message; }
    }
    throw new Error('3D renderer never produced its first frame. Overlay: ' + overlay + mapped + '\nPage errors: ' + pageErrors.join('\n') + '\nConsole errors: ' + consoleErrors.join('\n'));
  }

  await page.waitForFunction(() => document.querySelector('#loadingScreen')?.style.display === 'none', null, { timeout: 30000 });
  console.log('First 3D frame rendered and loading overlay dismissed');
  await captureAuditScreenshot('02-first-playable-frame');
  await page.waitForFunction(() => {const d=window.__tnrDiagnostics?.();return d?.openWorld?.loadedChunks===16&&d?.textureWarmup?.queued===0}, null, {timeout:30000,polling:100});
  const diagnostics = await page.evaluate(() => window.__tnrDiagnostics?.() || null);
  if (!diagnostics) throw new Error('3D diagnostics hook missing.');
  if (!diagnostics.textureWarmup || diagnostics.textureWarmup.queued !== 0 || diagnostics.textureWarmup.failures > 0 || diagnostics.textureWarmup.prepared < 1) throw new Error('Initial texture prewarm did not finish cleanly before the first playable frame: ' + JSON.stringify(diagnostics.textureWarmup));
  if (diagnostics.terrainCollision?.heightfieldCount !== 1 || diagnostics.tireDynamics?.model !== 'load-sensitive-friction-circle-brush') {
    throw new Error('Terrain heightfield or tire-force model was not initialized: ' + JSON.stringify({terrain:diagnostics.terrainCollision,tires:diagnostics.tireDynamics}));
  }
  if (!diagnostics.openWorld?.districtAssets?.boundedMemory || !diagnostics.openWorld?.districtAssets?.boundedConcurrency) {
    throw new Error('District asset streamer did not report bounded memory and concurrency: ' + JSON.stringify(diagnostics.openWorld?.districtAssets));
  }
  if (!diagnostics.seasonalClimate || !['spring','summer','autumn','winter'].includes(diagnostics.seasonalClimate.season) || diagnostics.seasonalClimate.timezone !== 'Asia/Tokyo' || diagnostics.seasonalClimate.particles < 100 || diagnostics.seasonalClimate.seasonalParticlesVisible !== (diagnostics.seasonalClimate.season === 'winter' ? diagnostics.seasonalClimate.weather === 'snow' : diagnostics.seasonalClimate.weather !== 'snow')) {
    throw new Error('Japan-calendar seasonal climate system did not initialize: ' + JSON.stringify(diagnostics.seasonalClimate));
  }
  if (!String(diagnostics.performanceSystems?.reflections || '').includes('global world cube probe') || diagnostics.performanceSystems?.reflectionCapture !== 'incremental six-face cubemap updates spread across frames' || (diagnostics.streetEffects?.flags || 0) < 7) {
    throw new Error('Global environment reflections or wind-driven street flags did not initialize: ' + JSON.stringify({reflections:diagnostics.performanceSystems?.reflections,streetEffects:diagnostics.streetEffects}));
  }
  if (!diagnostics.roadSurface || !diagnostics.roadSurface.freeRoamVisible || diagnostics.roadSurface.roadSegments < 34 || diagnostics.roadSurface.roadWidth < 25) {
    throw new Error('Playable Tokyo road surface is hidden or missing: ' + JSON.stringify(diagnostics.roadSurface));
  }
  if (!diagnostics.carAero || diagnostics.carAero.widebodyFlares !== 4 || diagnostics.carAero.vinylPanels < 3 || diagnostics.carAero.aerodynamicBodyStations < 9 || diagnostics.carAero.bodyLength < 5 || !diagnostics.carAero.largerJdmDriftCoupe) {
    throw new Error('Aggressive Japanese race-car aero/vinyl package failed to initialize: ' + JSON.stringify(diagnostics.carAero));
  }
  if (!diagnostics.carAero.sculptedHood || !diagnostics.carAero.beveledRoof || !diagnostics.streetGrid?.beveledBuildingGeometry || diagnostics.streetGrid?.architectureStyle !== 'rounded-modern-glass-facades') {
    throw new Error('Modern sculpted vehicle and rounded glass city architecture did not initialize: ' + JSON.stringify({car:diagnostics.carAero,city:diagnostics.streetGrid}));
  }
  if (diagnostics.streetGrid?.laneMarkingDrawCalls !== 2 || (diagnostics.streetGrid?.laneMarkingInstances || 0) < 1500) {
    throw new Error('City lane markings are not using instanced rendering: ' + JSON.stringify(diagnostics.streetGrid));
  }
  if (!diagnostics.openWorld?.sharedPbrAtlasReuse) {
    throw new Error('Streamed districts are not reusing the shared asphalt/concrete PBR atlases: ' + JSON.stringify(diagnostics.openWorld));
  }
  if (!diagnostics.openWorld?.asyncDistrictLoading || diagnostics.openWorld?.loadedChunks !== 16 || diagnostics.openWorld?.buildingLodMeshes < 100 || !diagnostics.openWorld?.buildingLodTiers || !(diagnostics.openWorld?.visibilityRefreshes >= 1) || !String(diagnostics.performanceSystems?.reflectionScheduling || '').includes('one probe face per frame')) {
    throw new Error('District streaming visibility or serialized reflection scheduling did not initialize: ' + JSON.stringify({openWorld:diagnostics.openWorld,performance:diagnostics.performanceSystems}));
  }
  if (!diagnostics.freeRoamCollision?.sweptBuildingAabb || !diagnostics.freeRoamCollision?.sweptPedestrianCapsules || diagnostics.freeRoamCollision?.vehicleRadiusMeters !== 2.8 || !diagnostics.freeRoamCollision?.speedAdaptiveSweepMargin || !diagnostics.freeRoamCollision?.tireGroundClearance) {
    throw new Error('Swept vehicle/building, pedestrian and tire-ground safeguards did not initialize: ' + JSON.stringify(diagnostics.freeRoamCollision));
  }
  if (!diagnostics.streetGrid?.surfaceSampling?.roadAndGround || !diagnostics.streetGrid?.surfaceSampling?.worldSpaceHeight || !diagnostics.streetGrid?.surfaceSampling?.worldSpaceNormal) {
    throw new Error('Terrain surface sampler is missing rendered road/ground height and normal data: ' + JSON.stringify(diagnostics.streetGrid?.surfaceSampling));
  }
  if (diagnostics.suspension?.solver !== 'four-corner-surface-sampled-spring-damper' || !diagnostics.suspension?.terrainAware || !diagnostics.suspension?.allWheelsGrounded || diagnostics.suspension?.groundedWheels !== 4 || !diagnostics.suspension?.worldToChassisContactProjection) {
    throw new Error('Terrain-aware wheel contact solver did not keep all four tires grounded: ' + JSON.stringify(diagnostics.suspension));
  }
  if (!diagnostics.streetGrid?.staticStreetInstanceBuffers) {
    throw new Error('Immutable street geometry is not using static GPU instance buffers: ' + JSON.stringify(diagnostics.streetGrid));
  }
  if (!diagnostics.openWorld?.pbrSurfaceSet || !diagnostics.streetGrid?.pbrSurfaceSet || (diagnostics.streetGrid?.surfaceMaps?.length || 0) < 6 || !diagnostics.surfaceDetail?.pbrTextureSet || (diagnostics.surfaceDetail?.materialMaps?.length || 0) < 8) {
    throw new Error('Layered PBR road, concrete, brick, rubber and metal texture library did not initialize: ' + JSON.stringify({street:diagnostics.streetGrid,surfaces:diagnostics.surfaceDetail}));
  }
  if (diagnostics.suspension?.wheelStruts !== 4 || !diagnostics.suspension?.independentSpringDamper || !diagnostics.suspension?.semiImplicitSpringIntegration || !diagnostics.suspension?.perWheelNormalLoad || !diagnostics.suspension?.continuousTireRoadContact || !diagnostics.suspension?.independentSteerAndSpinPivots || !diagnostics.suspension?.instancedSpokes || !diagnostics.suspension?.instancedLugNuts || diagnostics.suspension?.wheelSpinAxis !== 'local-axle' || !diagnostics.suspension?.rollingAnimation || !diagnostics.suspension?.finiteSpinAngles || !diagnostics.vehicleHandling?.freeRoamLateralSlip) {
    throw new Error('Independent suspension and free-roam tire-slip handling did not initialize: ' + JSON.stringify({suspension:diagnostics.suspension,handling:diagnostics.vehicleHandling}));
  }
  if (diagnostics.performanceSystems?.softwareRenderer && !diagnostics.openWorld?.softwareLod) {
    throw new Error('Software-renderer district detail fallback was not enabled: ' + JSON.stringify(diagnostics.openWorld));
  }
  if (!diagnostics.trafficSimulation?.timeAndDistancePreserved || !diagnostics.trafficSimulation?.sweptCollision || typeof diagnostics.trafficSimulation?.throttled !== 'boolean') {
    throw new Error('Adaptive traffic update is not preserving simulation time and travel: ' + JSON.stringify(diagnostics.trafficSimulation));
  }
  if (!diagnostics.snowballSystem?.sharedGeometry || !diagnostics.snowballSystem?.sharedMaterial || diagnostics.snowballSystem?.maxActive !== 24 || diagnostics.snowballSystem?.perSpawnResourceAllocation !== false) {
    throw new Error('Snowball interactions are not using bounded shared GPU resources: ' + JSON.stringify(diagnostics.snowballSystem));
  }
  if (!diagnostics.webgl || diagnostics.canvasWidth < 640 || diagnostics.canvasHeight < 360) {
    throw new Error('WebGL canvas is not initialized at a usable size: ' + JSON.stringify(diagnostics));
  }
  if (diagnostics.dayNight?.cycleMinutes !== 1440 || diagnostics.dayNight?.timezone !== 'Asia/Tokyo' || !diagnostics.dayNight?.realTimeSynced) {
    throw new Error('Tokyo day/night lighting is not synchronized to Japan Standard Time: ' + JSON.stringify(diagnostics.dayNight));
  }
  const minimumRenderDistance=diagnostics.performanceSystems?.softwareRenderer?260:700;
  if (!diagnostics.performanceSystems?.postProcessing || !['native MSAA plus adaptive FXAA','mobile-native-disabled'].includes(diagnostics.performanceSystems.antiAliasing) || !(diagnostics.performanceSystems.renderDistance >= minimumRenderDistance) || !String(diagnostics.performanceSystems.dynamicLighting||'').includes('time-of-day')) {
    throw new Error('Adaptive anti-aliasing, post-processing, dynamic lighting or distance budget did not initialize: ' + JSON.stringify(diagnostics.performanceSystems));
  }
  if (!diagnostics.gpuResources || diagnostics.gpuResources.geometries < 1 || diagnostics.gpuResources.textures < 1 || diagnostics.pixelRatio > 1.25) {
    throw new Error('GPU resource telemetry or conservative framebuffer budget failed: ' + JSON.stringify({gpu:diagnostics.gpuResources,pixelRatio:diagnostics.pixelRatio}));
  }
  if (!diagnostics.performanceSystems?.frameMetrics?.overlayAvailable || !Number.isFinite(diagnostics.performanceSystems.frameMetrics.maxFrameMs)) {
    throw new Error('Live frame-time diagnostics did not initialize: ' + JSON.stringify(diagnostics.performanceSystems?.frameMetrics));
  }
  await page.keyboard.press('F10');
  await page.waitForFunction(() => document.querySelector('#tnrPerformanceOverlay')?.style.display === 'block');
  const performanceOverlayText = await page.locator('#tnrPerformanceOverlay').innerText();
  if (!performanceOverlayText.includes('TOKYO NIGHT RUN') || !performanceOverlayText.includes('DRAW CALLS') || !performanceOverlayText.includes('GEOMETRIES') || !performanceOverlayText.includes('TRAFFIC CANDIDATES') || !performanceOverlayText.includes('P95 WEB/ANDROID/IOS') || !performanceOverlayText.includes('TEXTURE EST') || !performanceOverlayText.includes('TEXTURE PREWARM') || !performanceOverlayText.includes('TEXTURE ASSETS')) {
    throw new Error('F10 performance overlay is missing frame/GPU resource metrics: ' + performanceOverlayText);
  }
  await page.keyboard.press('F10');
  await page.waitForFunction(() => document.querySelector('#tnrPerformanceOverlay')?.style.display === 'none');

  const japanClockParts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(part => [part.type, part.value]));
  const expectedJapanPhase = (Number(japanClockParts.hour)*3600 + Number(japanClockParts.minute)*60 + Number(japanClockParts.second)) / 86400;
  const japanPhaseError = Math.min(Math.abs(diagnostics.dayNight?.phase - expectedJapanPhase), 1 - Math.abs(diagnostics.dayNight?.phase - expectedJapanPhase));
  if (!diagnostics.dayNight?.liveSun || !diagnostics.dayNight?.liveMoon || !diagnostics.dayNight?.liveEnvironment || diagnostics.dayNight.cycleMinutes !== 1440 || diagnostics.dayNight.timezone !== 'Asia/Tokyo' || !diagnostics.dayNight.realTimeSynced || !Number.isFinite(japanPhaseError) || japanPhaseError > .002) {
    throw new Error('Dynamic day/night is not synchronized to the real Japan clock: ' + JSON.stringify({dayNight:diagnostics.dayNight,expectedJapanPhase,japanPhaseError}));
  }
  if (!diagnostics.input?.wheelGrounding || !Number.isFinite(diagnostics.input.wheelGrounding.carCenterY) || Math.abs(diagnostics.input.wheelGrounding.carCenterY-diagnostics.input.wheelGrounding.carTireRadius-diagnostics.input.wheelGrounding.roadSurfaceY)>.03) {
    throw new Error('Player tire grounding clearance is below the road plane: ' + JSON.stringify(diagnostics.input?.wheelGrounding));
  }
  if (diagnostics.input?.riderStore?.outfits !== 6) throw new Error('Six coin-funded rider outfits did not initialize: ' + JSON.stringify(diagnostics.input?.riderStore));
  const culture=diagnostics.undergroundCulture;
  if(!culture||culture.makers!==8||culture.uniqueMakerIds!==8||culture.carMakerAssignments!==8||culture.importParts!==20||culture.crateOddsTotal!==100||culture.regions!==8||!culture.earnedCurrencyOnly||!culture.cosmeticOnly||culture.paidRandomRewards||culture.onlineLeaderboard) {
    throw new Error('Underground culture, original marques, loot odds or offline leaderboard safeguards failed: '+JSON.stringify(culture));
  }
  console.log('Eight fictional makers, 20 imported cosmetics, 100% disclosed crate odds and eight local regional crowns initialized');

  if ((diagnostics.runtimeProfile?.frames?.samples || 0) < 10 || diagnostics.sceneObjects < 50 || diagnostics.buildings < 50 || diagnostics.traffic < 1) {
    throw new Error('3D world is incomplete or the render loop is not collecting frame samples: ' + JSON.stringify({frames:diagnostics.runtimeProfile?.frames,sceneObjects:diagnostics.sceneObjects,buildings:diagnostics.buildings,traffic:diagnostics.traffic}));
  }

  if (!diagnostics.seasonalWildlife || diagnostics.seasonalWildlife.pigeons < 8 || diagnostics.seasonalWildlife.windshieldDroplets < 18 || !diagnostics.racingSkins || diagnostics.racingSkins.player < 8 || diagnostics.racingSkins.npcPalette < 10 || diagnostics.racingSkins.exhaustOutlets !== 2) {
    throw new Error('Pigeon, windshield weather, expanded racing skins or exhaust systems failed to initialize: ' + JSON.stringify({wildlife: diagnostics.seasonalWildlife, skins: diagnostics.racingSkins}));
  }
  console.log('Street pigeons, windshield water beads, eight player liveries, twelve NPC paint variants and dual exhaust outlets initialized');
  if (!diagnostics.streetEffects || diagnostics.streetEffects.bars < 12 || diagnostics.streetEffects.flags !== 7 || diagnostics.streetEffects.fireworks !== 3 || diagnostics.streetEffects.puddles !== 12 || diagnostics.streetEffects.waterDropletPool < 50 || diagnostics.streetEffects.truckWheels !== 18 || !diagnostics.streetEffects.truckVisible) {
    throw new Error('Neon atmosphere, fireworks, flags or 18-wheel gravel truck failed to initialize: ' + JSON.stringify(diagnostics.streetEffects));
  }
  console.log('Neon bars, fireworks, wind flags, water and gravel truck systems initialized');
  if (!diagnostics.koiPonds || diagnostics.koiPonds.ponds !== 8 || diagnostics.koiPonds.fish < 12 || diagnostics.koiPonds.expresswayPonds !== 4 || diagnostics.koiPonds.estimatedPondDrawCalls > 110) {
    throw new Error('Koi pond decoration or animated fish failed to initialize: ' + JSON.stringify(diagnostics.koiPonds));
  }
  console.log('Traffic diagnostics', JSON.stringify({traffic:diagnostics.traffic,active:diagnostics.trafficActive,types:diagnostics.trafficTypes,underglow:diagnostics.underglowTraffic,geometryCache:diagnostics.trafficGeometryCache}));
  if (!diagnostics.trafficGeometryCache?.staticGeometrySharing || !diagnostics.trafficGeometryCache?.parkedDentIsolation || diagnostics.trafficGeometryCache.uniqueDentableBodyShells !== 34 || diagnostics.trafficGeometryCache.uniqueDentablePanelMeshes !== 130 || diagnostics.trafficGeometryCache.sharedStaticGeometries < 8) {
    throw new Error('Shared static vehicle geometry cache or independent parked-car damage meshes failed: ' + JSON.stringify(diagnostics.trafficGeometryCache));
  }
  if (Object.values(diagnostics.trafficTypes||{}).reduce((sum,count)=>sum+count,0) !== 24 || !(diagnostics.trafficActive>0&&diagnostics.trafficActive<=24) || !diagnostics.trafficTypes?.sedan || !diagnostics.trafficTypes?.suv || !diagnostics.trafficTypes?.['drift-coupe'] || !diagnostics.trafficTypes?.hatchback || !diagnostics.underglowTraffic) {
    throw new Error('Original 24-vehicle sedan/SUV/drift/hatchback fleet or adaptive visible subset failed to initialize: ' + JSON.stringify(diagnostics.trafficTypes));
  }
  if (!diagnostics.damageSystem || diagnostics.damageSystem.playerGlassPanels !== 3 || diagnostics.damageSystem.trafficGlassPanels !== 72 || diagnostics.damageSystem.trafficDamagePanels < 72 || diagnostics.damageSystem.playerBodyVertices < 100) {
    throw new Error('Vehicle dent, glass or panel damage systems failed to initialize: ' + JSON.stringify(diagnostics.damageSystem));
  }
  console.log('Koi ponds, expanded traffic fleet, vehicle glass and panel damage systems initialized');

  if (!diagnostics.openWorld || diagnostics.openWorld.districtCount !== 16 || diagnostics.openWorld.cityChunks !== 16 || diagnostics.openWorld.visibleChunks !== 0 || diagnostics.openWorld.streamingHysteresisMeters !== 50) {
    throw new Error('Procedural Tokyo districts were not initialized: ' + JSON.stringify(diagnostics.openWorld));
  }
  const cityDetail = diagnostics.openWorld?.streetLevel;
  if (!cityDetail || diagnostics.openWorld.urbanDistricts !== 8 || cityDetail.storefronts !== 64 || cityDetail.vendingMachines !== 48 || cityDetail.streetLamps !== 48 || cityDetail.crosswalks !== 48) {
    throw new Error('Dense Japanese city street assets did not initialize as expected: ' + JSON.stringify(diagnostics.openWorld));
  }
  console.log('Async district loading, multi-tier building LOD, eight urban districts and dense Japanese street props passed');
  if (!diagnostics.freeRoam || diagnostics.streetGrid?.crowdSpatialCellSize !== 12 || diagnostics.streetGrid?.buildingSpatialBuckets !== 441 || diagnostics.streetGrid?.intersections !== 441 || diagnostics.streetGrid?.roadSegments !== 42 || diagnostics.streetGrid?.roadDrawCalls !== 2 || diagnostics.streetGrid?.roadEdgeDrawCalls !== 2 || diagnostics.streetGrid?.sidewalkDrawCalls !== 2 || diagnostics.streetGrid?.curbDrawCalls !== 2 || diagnostics.streetGrid?.buildingFacadeVariants?.length !== 3 || diagnostics.streetGrid?.buildingFacadeVariants?.some(v=>!v.textured) || diagnostics.streetGrid?.puddleReflectionInstances < 200 || diagnostics.streetGrid?.instancedBuildingCount < 1500 || diagnostics.streetGrid?.mapWidth !== 1400 || diagnostics.streetGrid?.pedestrianCount < 64 || diagnostics.streetGrid?.storefrontSignInstances < 140 || diagnostics.streetGrid?.awningInstances < 90 || diagnostics.streetGrid?.vendingMachineInstances < 70 || diagnostics.streetGrid?.streetLightPools < 80 || diagnostics.streetGrid?.accentLights < 4 || diagnostics.streetGrid?.pedestrianDrawCalls !== 4 || diagnostics.streetGrid?.pedestrianLimbInstances < 256) {
    throw new Error('Free-roam Tokyo street grid was not initialized: ' + JSON.stringify(diagnostics.streetGrid));
  }
  if (!diagnostics.platformProfile || diagnostics.headroomTarget !== 0.15 || Math.abs(diagnostics.workloadBudgetMs - 14.1695) > 0.01) {
    throw new Error('Platform performance policy diagnostics missing: ' + JSON.stringify({profile: diagnostics.platformProfile, headroomTarget: diagnostics.headroomTarget, workloadBudgetMs: diagnostics.workloadBudgetMs}));
  }
  if (!diagnostics.adaptiveBudget || diagnostics.adaptiveBudget.traffic < 1 || diagnostics.adaptiveBudget.simulationHz < 20 || diagnostics.adaptiveBudget.anisotropy < 1) {
    throw new Error('Adaptive rendering budget was not initialized: ' + JSON.stringify(diagnostics.adaptiveBudget));
  }
  if (diagnostics.mobile && diagnostics.pixelRatio > 1.21) {
    throw new Error('Mobile render profile exceeded its pixel-ratio cap: ' + JSON.stringify({mobile: diagnostics.mobile, pixelRatio: diagnostics.pixelRatio}));
  }
  console.log('Free-roam and mobile diagnostics passed: ' + JSON.stringify({streetGrid: diagnostics.streetGrid, mobile: diagnostics.mobile, quality: diagnostics.quality, pixelRatio: diagnostics.pixelRatio, estimatedFps: diagnostics.estimatedFps}));
  if (!diagnostics.surfaceDetail || !diagnostics.surfaceDetail.asphaltWearTexture || !diagnostics.surfaceDetail.cracks || !diagnostics.surfaceDetail.repairPatches || !diagnostics.surfaceDetail.fadedAbrasion || diagnostics.surfaceDetail.tireTreadBlocks !== 320 || !diagnostics.surfaceDetail.tireSidewallLayers) {
    throw new Error('High-detail asphalt wear or tire tread geometry failed to initialize: ' + JSON.stringify(diagnostics.surfaceDetail));
  }
  console.log('Procedural asphalt cracks, repair patches, faded abrasion and 320 instanced tire tread blocks passed');
  console.log('3D scene diagnostics passed: ' + JSON.stringify(diagnostics));

  // Exercise the real PC driving inputs against the live simulation before other gameplay modes.
  if(!diagnostics.realisticBurnoutMode)throw new Error('Realistic burnout mode should default to enabled for this gameplay test.');
  await page.keyboard.down('w');await page.keyboard.down('Space');await page.waitForTimeout(950);
  const burnoutState=await page.evaluate(()=>window.__tnrDiagnostics());
  if(!burnoutState.burnoutActive||burnoutState.burnoutSmokePuffs<1||burnoutState.skidMarkCount<1||burnoutState.burnoutWheelSpin<=0||burnoutState.tireHeat<=24){
    throw new Error('Live W+SPACE burnout failed to spin the rear tires, emit smoke, lay marks and heat the tires: '+JSON.stringify({active:burnoutState.burnoutActive,smoke:burnoutState.burnoutSmokePuffs,skids:burnoutState.skidMarkCount,spin:burnoutState.burnoutWheelSpin,heat:burnoutState.tireHeat}));
  }
  await page.keyboard.up('Space');await page.waitForTimeout(1500);
  const launchState=await page.evaluate(()=>window.__tnrDiagnostics());
  if(launchState.burnoutActive||launchState.speed<=0.5)throw new Error('Releasing SPACE with W held did not transition from burnout into forward acceleration: '+JSON.stringify({active:launchState.burnoutActive,speed:launchState.speed}));
  await page.keyboard.up('w');await page.waitForTimeout(250);
  await page.keyboard.down('s');await page.waitForTimeout(2200);
  const reverseState=await page.evaluate(()=>window.__tnrDiagnostics());
  if(!reverseState.reverseEngaged||!reverseState.reverseLightsActive||reverseState.speed>=-.5)throw new Error('Holding PC S did not brake, engage reverse and illuminate white reverse lamps: '+JSON.stringify({speed:reverseState.speed,reverse:reverseState.reverseEngaged,lamps:reverseState.reverseLightsActive}));
  await page.keyboard.up('s');await page.keyboard.down('w');await page.waitForTimeout(1800);
  const forwardAgain=await page.evaluate(()=>window.__tnrDiagnostics());
  if(forwardAgain.speed<=0||forwardAgain.reverseEngaged||forwardAgain.reverseLightsActive)throw new Error('W did not smoothly cancel reverse and return to forward motion: '+JSON.stringify({speed:forwardAgain.speed,reverse:forwardAgain.reverseEngaged,lamps:forwardAgain.reverseLightsActive}));
  await page.keyboard.up('w');
  console.log('Live PC reverse, reverse lamps, rear-wheel burnout smoke/skids/heat and burnout-to-launch transition passed');

  // Exercise the two reported crash triggers immediately, before slower visual/UI checks.
  const sendModeKey = () => page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', {key:'m', code:'KeyM', bubbles:true}));
    window.dispatchEvent(new KeyboardEvent('keyup', {key:'m', code:'KeyM', bubbles:true}));
  });
  const assertSceneStillRendering = async label => {
    const before = await page.evaluate(() => window.__tnrFrameCount || 0);
    const softwareRenderer = await page.evaluate(() => navigator.webdriver || /swiftshader|llvmpipe|softpipe|software/i.test(window.__tnrDiagnostics?.().performanceSystems?.rendererName || ''));
    const requiredFrames = softwareRenderer ? 1 : 2;
    const frameTimeout = softwareRenderer ? 45000 : 20000;
    try {
      await page.waitForFunction(({previous,required}) => (window.__tnrFrameCount || 0) >= previous + required, {previous:before,required:requiredFrames}, {timeout:frameTimeout,polling:100});
    } catch (error) {
      const details = await page.evaluate(() => ({
        frameCount:window.__tnrFrameCount||0,
        gameError:document.querySelector('#gameError')?.innerText||'',
        diagnostics:window.__tnrDiagnostics?.()
      })).catch(() => null);
      throw new Error(label + ' stopped rendering. Details: ' + JSON.stringify(details) + '; ' + error.message + '; console: ' + consoleErrors.join('\\n'));
    }
    if (pageErrors.length) throw new Error(label + ' caused a browser runtime error: ' + pageErrors.join('\\n'));
  };
  await sendModeKey();
  await page.waitForFunction(() => (window.__tnrDiagnostics?.().openWorld?.districtAssets?.loadedAssets || 0) > 0, null, {timeout:20000,polling:100});
  let modeState = await page.evaluate(() => window.__tnrDiagnostics());
  if ((modeState.openWorld?.districtAssets?.loadedAssets || 0) < 1 || (modeState.openWorld?.districtAssets?.requestCount || 0) < 1) throw new Error('Real district GLB bundles did not load from the deployed asset paths: '+JSON.stringify(modeState.openWorld?.districtAssets));
  if (modeState.freeRoam || modeState.openWorld.visibleChunks < 1 || modeState.openWorld.visibleChunks > 4) {
    throw new Error('M-key expressway switch did not keep nearby city chunks bounded: ' + JSON.stringify({freeRoam:modeState.freeRoam,openWorld:modeState.openWorld}));
  }
  await assertSceneStillRendering('M-key expressway switch');
  await sendModeKey();
  modeState = await page.evaluate(() => window.__tnrDiagnostics());
  if (!modeState.freeRoam || modeState.openWorld.visibleChunks !== 0) {
    throw new Error('M-key did not return to free roam and unload expressway districts: ' + JSON.stringify(modeState.openWorld));
  }
  await fastClick('#race');
  let raceState = await page.evaluate(() => window.__tnrDiagnostics());
  if (!raceState.raceActive || raceState.freeRoam || raceState.openWorld.visibleChunks < 1 || raceState.openWorld.visibleChunks > 4) {
    throw new Error('Race button did not start with bounded expressway streaming: ' + JSON.stringify({raceActive:raceState.raceActive,freeRoam:raceState.freeRoam,openWorld:raceState.openWorld}));
  }
  await assertSceneStillRendering('Race button');
  await sendModeKey();
  raceState = await page.evaluate(() => window.__tnrDiagnostics());
  if (!raceState.raceActive || raceState.freeRoam) {
    throw new Error('M-key interrupted an active race: ' + JSON.stringify({raceActive:raceState.raceActive,freeRoam:raceState.freeRoam}));
  }
  await fastClick('#reset');
  raceState = await page.evaluate(() => window.__tnrDiagnostics());
  if (raceState.raceActive) throw new Error('Run reset did not cancel the active race.');
  await sendModeKey();
  raceState = await page.evaluate(() => window.__tnrDiagnostics());
  if (!raceState.freeRoam || raceState.openWorld.visibleChunks !== 0) {
    throw new Error('M-key could not recover to free roam after reset: ' + JSON.stringify(raceState.openWorld));
  }
  if (pageErrors.length) throw new Error('Race/M regression test produced browser errors: ' + pageErrors.join('\\n'));
  console.log('Race button, M-key mode lock, reset recovery, bounded city streaming and render-loop continuity passed');
  await page.locator('#qualitySelect').selectOption('ULTIMATE');
  const ultimateDiagnostics = await page.evaluate(() => window.__tnrDiagnostics());
  if (ultimateDiagnostics.quality !== 'ULTIMATE' || ultimateDiagnostics.qualitySettings?.shadow !== 3072 || ultimateDiagnostics.qualitySettings?.anisotropy !== 16 || ultimateDiagnostics.qualitySettings?.reflections < 2.5 || ultimateDiagnostics.qualitySettings?.detail < 1.3) {
    throw new Error('ULTIMATE preset does not enable its advertised high-fidelity settings: ' + JSON.stringify(ultimateDiagnostics.qualitySettings));
  }
  await page.locator('#qualitySelect').selectOption('LOW');
  const lowDiagnostics = await page.evaluate(() => window.__tnrDiagnostics());
  if (lowDiagnostics.quality !== 'LOW' || lowDiagnostics.qualitySettings?.rain !== false || lowDiagnostics.qualitySettings?.shadow !== 512 || lowDiagnostics.qualitySettings?.reflections >= ultimateDiagnostics.qualitySettings.reflections) {
    throw new Error('LOW and ULTIMATE graphics presets are not meaningfully differentiated.');
  }
  console.log('Five-tier graphics controls and high-fidelity preset budgets passed');

  await page.keyboard.down('w');
  await page.waitForTimeout(150);
  const throttleRegistered = await page.evaluate(() => window.__tnrDiagnostics().input.throttle);
  await page.keyboard.up('w');
  if (!throttleRegistered) throw new Error('W-key throttle input did not reach the game controls.');
  console.log('Keyboard throttle input passed');
  await page.keyboard.down('d');
  await page.waitForFunction(() => window.__tnrDiagnostics().input.steerResponse > .2, null, {timeout:15000,polling:100});
  const steerRightDiagnostics=await page.evaluate(()=>window.__tnrDiagnostics().input);
  const steerRightRegistered=steerRightDiagnostics.steerRight;
  await page.keyboard.up('d');
  if(!steerRightRegistered)throw new Error('D-key steering input did not reach the game controls.');
  await page.keyboard.down('a');await page.waitForTimeout(180);
  const steerLeftRegistered=await page.evaluate(()=>window.__tnrDiagnostics().input.steerLeft);
  await page.keyboard.up('a');
  if(!steerLeftRegistered)throw new Error('A-key steering input did not reach the game controls.');
  console.log('WASD throttle and left/right steering inputs passed');
  await page.evaluate(() => { const buttons=Array.from({length:16},(_,i)=>({pressed:i===0,value:i===0?1:0})); const pad={connected:true,id:'Xbox / PlayStation Standard Gamepad',axes:[-.8,0,0,0],buttons}; Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[pad]}); });
  const gamepadPollTimeout=await page.evaluate(()=>window.__tnrDiagnostics().performanceSystems?.softwareRenderer?30000:5000);
  await page.waitForFunction(() => window.__tnrDiagnostics().input.gamepadConnected && window.__tnrDiagnostics().input.gamepad.left && window.__tnrDiagnostics().input.gamepad.gas, null, {timeout:gamepadPollTimeout,polling:100});
  await page.evaluate(() => Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[]}));
  console.log('Standard-layout Xbox / PS4 / PS5 controller polling passed');
  console.log('Starting HUD/modal interaction checks');
  const modalMotionContract = await page.evaluate(() => {
    const selectors = ['#garageModal','#meetModal','#textureModal','.utility-modal'];
    return selectors.map(selector => {
      const element=document.querySelector(selector);
      const style=getComputedStyle(element);
      const card=element.querySelector('.garage-card,.meet-card,.texture-card,.utility-card');
      const cardStyle=card?getComputedStyle(card):null;
      return {selector,transition:style.transitionDuration,cardTransition:cardStyle?.transitionDuration||''};
    });
  });
  if(modalMotionContract.some(item=>!item.transition.includes('0.18s')||!item.cardTransition.includes('0.2s'))) {
    throw new Error('Lobby/game modal transitions are missing compositor-friendly motion: '+JSON.stringify(modalMotionContract));
  }
  const overlayStack = await page.evaluate(() => ({hud:Number(getComputedStyle(document.querySelector('#hud')).zIndex),controls:Number(getComputedStyle(document.querySelector('#controlsModal')).zIndex),systems:Number(getComputedStyle(document.querySelector('#systemsModal')).zIndex),garage:Number(getComputedStyle(document.querySelector('#garageModal')).zIndex),meet:Number(getComputedStyle(document.querySelector('#meetModal')).zIndex),texture:Number(getComputedStyle(document.querySelector('#textureModal')).zIndex),hardware:Number(getComputedStyle(document.querySelector('#hardwareScanScreen')).zIndex)}));
  if (Object.entries(overlayStack).some(([name,z]) => name!=='hud' && z<=overlayStack.hud)) throw new Error('A modal is hidden beneath the interactive HUD: '+JSON.stringify(overlayStack));
  console.log('Opening controls modal');
  await clickAndMeasureDialogTransition('#controlsBtn','#controlsModal','controls-modal-open');
  await page.waitForFunction(() => document.querySelector('#controlsModal')?.style.display === 'grid');
  await captureAuditScreenshot('03-controls-menu');
  uiFramePacing.push(await measureUiFramePacing('controls-menu-steady-state'));
  console.log('Testing control remapping');
  await fastClick('[data-bind-action="accelerate"]');
  await page.keyboard.press('i');
  await page.waitForFunction(() => window.__tnrDiagnostics().input.controlBindings.accelerate === 'KeyI');
  await page.keyboard.down('i');await page.waitForTimeout(120);
  const remappedThrottle = await page.evaluate(() => window.__tnrDiagnostics().input.throttle);
  await page.keyboard.up('i');
  if (!remappedThrottle) throw new Error('Remapped accelerator key did not drive the car.');
  console.log('Closing controls modal');
  await clickAndMeasureDialogTransition('#controlsClose','#controlsModal','controls-modal-close');
  console.log('Testing systems modal');
  await fastClick('#systemsBtn');
  await page.waitForFunction(() => document.querySelector('#systemsModal')?.style.display === 'grid');
  await captureAuditScreenshot('04-systems-menu');
  await fastClick('#systemsClose');
  console.log('Testing meet modal');
  await fastClick('#meetBtn');
  await page.waitForFunction(() => document.querySelector('#meetModal')?.style.display === 'grid');
  await captureAuditScreenshot('05-car-meet-menu');
  await fastClick('[data-meet="street"]');
  await page.waitForFunction(() => document.querySelector('#meetModal')?.style.display === 'none');
  await page.waitForFunction(() => document.querySelector('#status')?.textContent.includes('LOCAL MEET'));
  const meetStartState=await page.evaluate(()=>({status:document.querySelector('#status')?.textContent,meetStatus:document.querySelector('#meetStatus')?.textContent,lotVisible:window.__tnrDiagnostics?.().streetActivity?.meetLotVisible,meetLotCars:window.__tnrDiagnostics?.().streetActivity?.meetLotCars}));
  if(!meetStartState.status?.includes('LOCAL MEET')||!meetStartState.meetStatus?.includes('MEET LIVE')||meetStartState.lotVisible!==true||meetStartState.meetLotCars!==6) throw new Error('Selecting a car-meet event did not stage all six display cars and enter active gameplay: '+JSON.stringify(meetStartState));
  const vehicleConstruction=await page.evaluate(()=>window.__tnrDiagnostics?.().vehicleConstruction);
  if(!vehicleConstruction||vehicleConstruction.playerDetailMeshes!==8||vehicleConstruction.trafficWithDetail!==24||vehicleConstruction.parkedWithDetail!==10||vehicleConstruction.parkedWheelAssemblies!==40) throw new Error('Player, traffic and parked vehicles are missing complete detail assemblies: '+JSON.stringify(vehicleConstruction));
  const trafficBody=await page.evaluate(()=>window.__tnrDiagnostics?.().trafficGeometryCache);
  if(!trafficBody?.trafficBodyRoundedCrossSection||trafficBody.trafficBodyLongitudinalStations<10||trafficBody.trafficBodyVertices<2000||trafficBody.trafficBodyBounds?.minZ> -1.8||trafficBody.trafficBodyBounds?.maxZ<1.8) throw new Error('Traffic body shell is missing its rounded longitudinal aero geometry: '+JSON.stringify(trafficBody));
  await page.waitForTimeout(700);
  if(!(await page.locator('#status').textContent()).includes('LOCAL MEET')) throw new Error('Car-meet timer/HUD did not remain active after closing the meet menu.');
  console.log('Street meet button starts a live timed event and keeps its HUD active');
  console.log('Testing garage modal');
  await page.evaluate(() => window.__tnrTestSetWallet?.(10000));
  await fastClick('#garageBtn');
  await page.waitForFunction(() => document.querySelector('#garageModal')?.style.display === 'grid');
  await captureAuditScreenshot('06-garage-menu');
  await fastClick('#buyGarageKey');
  await fastClick('[data-car="violet"]');
  await fastClick('#buyNitro');
  await fastClick('#buyNitroPack');
  const walletPersistence = await page.evaluate(() => ({
    wallet:window.__tnrDiagnostics().wallet,
    stored:Number(localStorage.getItem('tnr-wallet')),
    garageUnlocked:window.__tnrDiagnostics().garageUnlocked
  }));
  if (!walletPersistence.garageUnlocked || walletPersistence.wallet !== 7450 || walletPersistence.stored !== 7450) {
    throw new Error('Garage and nitro purchases did not persist the exact wallet balance: ' + JSON.stringify(walletPersistence));
  }
  await fastClick('#garageClose');
  console.log('Garage key, car, nitro and boost-pack purchases persist the wallet balance');
  console.log('Testing underground exchange tabs');
  await fastClick('#marketBtn');
  await page.waitForFunction(() => document.querySelector('#undergroundModal')?.classList.contains('is-open'),null,{timeout:15000});
  await captureAuditScreenshot('07-underground-market');
  uiFramePacing.push(await measureUiFramePacing('underground-market-steady-state'));
  const storefrontPresentation=await page.evaluate(()=>({
    worldSimulationPaused:window.__tnrDiagnostics?.().uiPerformance?.worldSimulationPausedWhenModal,
    worldRenderHz:window.__tnrDiagnostics?.().uiPerformance?.worldRenderHz,
    backdropSkippedOnSoftwareRenderer:window.__tnrDiagnostics?.().uiPerformance?.backdropSkippedOnSoftwareRenderer,
    softwareRenderer:window.__tnrDiagnostics?.().performanceSystems?.softwareRenderer,
    cardAnimation:getComputedStyle(document.querySelector('#marketItems .market-item')).animationName,
    panelScroll:getComputedStyle(document.querySelector('#marketPanel')).overflowY,
    reducedMotionSupported:matchMedia('(prefers-reduced-motion: reduce)').media!=='not all'
  }));
  if(!storefrontPresentation.worldSimulationPaused||storefrontPresentation.worldRenderHz>30||storefrontPresentation.backdropSkippedOnSoftwareRenderer!==storefrontPresentation.softwareRenderer||storefrontPresentation.cardAnimation!=='marketCardEnter'||storefrontPresentation.panelScroll!=='auto'||!storefrontPresentation.reducedMotionSupported){
    throw new Error('Storefront did not enter its low-cost animated UI mode: '+JSON.stringify(storefrontPresentation));
  }
  if(await page.locator('#marketItems .market-item').count()!==6)throw new Error('Weekly limited-import rotation did not show six parts');
  await fastClick('#crateTab');
  if(await page.locator('#crateOdds > div').count()!==20)throw new Error('Hood crate must disclose every possible drop');
  const crateOddsText=await page.locator('#crateOdds').innerText();
  if(!crateOddsText.includes('7%')||!crateOddsText.includes('3.75%'))throw new Error('Hood crate probability table missing item-level odds');
  await fastClick('#makerTab');
  if(await page.locator('#makerList .maker-entry').count()!==8)throw new Error('Eight original fictional maker emblems are not rendered');
  await fastClick('#leaderTab');
  if(await page.locator('#regionSelect option').count()!==8)throw new Error('Regional crown selector must include all eight Japan regions');
  if(await page.locator('#rankLadder .rank-step').count()!==5)throw new Error('Five-step district-to-national title hierarchy is missing');
  await page.locator('#regionSelect').selectOption('kansai');
  if(!(await page.locator('#regionalTitle').innerText()).includes('KANSAI'))throw new Error('Regional crown board did not switch region');
  await fastClick('#undergroundClose');
  console.log('Testing texture modal');
  await fastClick('#texturePackBtn');
  await page.waitForFunction(() => document.querySelector('#textureModal')?.style.display === 'grid');
  await captureAuditScreenshot('08-texture-pack-dialog');
  const textureMotion = await page.evaluate(() => {
    const modal=document.querySelector('#textureModal'),card=modal.querySelector('.texture-card');
    return {modalDisplay:getComputedStyle(modal).display,modalOpacity:getComputedStyle(modal).opacity,modalTransition:getComputedStyle(modal).transition,cardOpacity:getComputedStyle(card).opacity,cardTransform:getComputedStyle(card).transform,cardTransition:getComputedStyle(card).transition};
  });
  if(textureMotion.modalDisplay!=='grid'||textureMotion.modalTransition==='all 0s ease 0s'||textureMotion.cardTransition==='all 0s ease 0s') throw new Error('Texture dialog did not reach its visible transition state: '+JSON.stringify(textureMotion));
  await fastClick('#textureCancel');
  // Inline display:none is applied at close time, but CSS discrete display transitions
  // intentionally keep the exiting overlay rendered until its opacity transition ends.
  // Wait for the actual rendered state rather than treating the inline style as completion.
  await page.waitForFunction(() => ['controlsModal','systemsModal','meetModal','garageModal','undergroundModal','textureModal'].every(id => getComputedStyle(document.getElementById(id)).display === 'none'),null,{timeout:12000}).catch(async error => {
    const state=await page.evaluate(()=>Object.fromEntries(['controlsModal','systemsModal','meetModal','garageModal','undergroundModal','textureModal'].map(id=>{const el=document.getElementById(id);return [id,{inline:el.style.display,computed:getComputedStyle(el).display,opacity:getComputedStyle(el).opacity,pointerEvents:getComputedStyle(el).pointerEvents,classes:el.className}]})));
    await captureAuditScreenshot('09-failed-modal-dismissal');
    throw new Error('Modal close transition did not finish rendering display:none: '+JSON.stringify(state)+'; '+error.message);
  });
  const modalDismissed = await page.evaluate(() => ['controlsModal','systemsModal','meetModal','garageModal','undergroundModal','textureModal'].every(id => getComputedStyle(document.getElementById(id)).display==='none'));
  if (!modalDismissed) throw new Error('Modal close buttons left an overlay rendered after transition completion.');
  await page.waitForTimeout(280);
  await captureAuditScreenshot('09-all-menus-dismissed');
  uiFramePacing.push(await measureUiFramePacing('gameplay-after-menu-dismissal'));
  await writeFile('./artifacts/ui-frame-pacing.json',JSON.stringify({createdAt:new Date().toISOString(),browser:'Chromium Playwright',softwareRenderer:!!(await page.evaluate(()=>window.__tnrDiagnostics?.().performanceSystems?.softwareRenderer)),note:'requestAnimationFrame callback intervals include browser scheduling and software-renderer load; these are UI responsiveness diagnostics, not GPU frame-time or physical-device FPS claims.',measurements:uiFramePacing,transitions:uiTransitions},null,2));
  const desktopHudLayout=await page.evaluate(()=>{
    if(document.body.dataset.device!=='desktop')return {skipped:true};
    const rect=id=>{const r=document.querySelector(id).getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}};
    const actions=rect('#actions'),speed=rect('#speedbox');
    return {actions,speed,verticalGap:speed.top-actions.bottom};
  });
  if(!desktopHudLayout.skipped&&desktopHudLayout.verticalGap<8)throw new Error('Desktop action controls overlap the speed cluster: '+JSON.stringify(desktopHudLayout));
  const toastState=await page.evaluate(()=>({opacity:getComputedStyle(document.querySelector('#toast')).opacity,text:document.querySelector('#toast').textContent}));
  if(Number(toastState.opacity)>.05) console.log('Transient notification still fading after menu dismissal:',toastState);
  console.log('Testing 360 orbit hold button');
  const orbitButton=page.locator('#cameraOrbitHold');
  const orbitBefore=await page.evaluate(()=>window.__tnrDiagnostics().input.cameraOrbitYaw);
  const orbitBox=await orbitButton.boundingBox();
  await page.mouse.move(orbitBox.x+orbitBox.width/2,orbitBox.y+orbitBox.height/2);
  await page.mouse.down();
  await page.mouse.move(orbitBox.x+orbitBox.width/2+90,orbitBox.y+orbitBox.height/2+20,{steps:4});
  await page.mouse.up();
  const orbitAfter=await page.evaluate(()=>window.__tnrDiagnostics().input.cameraOrbitYaw);
  if (Math.abs(orbitAfter-orbitBefore)<.3 || await orbitButton.evaluate(el=>el.classList.contains('active'))) throw new Error('360 hold-to-orbit button did not pan and release cleanly.');
  console.log('Testing camera reset and front view');
  await fastClick('#cameraReset');
  await fastClick('#cameraFront');
  let frontCameraEnabled = await page.evaluate(() => window.__tnrDiagnostics().input.cameraFrontView);
  if (!frontCameraEnabled) { const probe = await page.evaluate(() => { const b=document.querySelector('#cameraFront'),r=b?.getBoundingClientRect();return {onclick:b?.getAttribute('onclick'),handler:typeof window.__tnrToggleFrontCamera,onclickType:typeof b?.onclick,toggleCount:window.__tnrDiagnostics().input.cameraFrontToggleCount,dragging:window.__tnrDiagnostics().cameraDragging,rect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null,hit:r?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML?.slice(0,220):null,hudZ:getComputedStyle(document.querySelector('#hud')).zIndex,actionsZ:getComputedStyle(document.querySelector('#actions')).zIndex}; }); throw new Error('Front-facing 360 camera mode did not activate: '+JSON.stringify(probe)); }
  await fastClick('#cameraFront');
  await page.mouse.move(700,450);await page.mouse.down();await page.mouse.move(940,450,{steps:8});await page.mouse.up();
  const orbitYaw = await page.evaluate(() => window.__tnrDiagnostics().input.cameraOrbitYaw);
  if (Math.abs(orbitYaw) < .4) throw new Error('360 camera pointer orbit did not update.');
  await page.waitForFunction(() => window.__tnrDiagnostics().input.cameraFollowStable, null, {timeout:5000});
  const cameraFollowStable = await page.evaluate(() => window.__tnrDiagnostics().input.cameraFollowStable);
  if (!cameraFollowStable) throw new Error('Camera follow target drifted away from the vehicle.');
  console.log('Remappable keyboard controls, front camera and stable 360-degree camera orbit passed');
  console.log('Race/M mode tests already passed before the extended UI suite');

  await fastClick('#bikeMode');
  let bikeDiagnostics = await page.evaluate(() => window.__tnrDiagnostics());
  if (!bikeDiagnostics.dirtbikeMode) throw new Error('Dirtbike mode did not activate.');
  if (!Number.isFinite(bikeDiagnostics.input.wheelGrounding.bikeCenterY) || Math.abs(bikeDiagnostics.input.wheelGrounding.bikeCenterY-bikeDiagnostics.input.wheelGrounding.bikeTireRadius-bikeDiagnostics.input.wheelGrounding.roadSurfaceY)>.03) throw new Error('Motorcycle tire grounding clearance is below the road plane: '+JSON.stringify(bikeDiagnostics.input.wheelGrounding));
  await fastClick('#riderStore');
  const outfitStoreCount = await page.locator('#riderStoreGrid .rider-outfit').count();
  if (outfitStoreCount !== 6) throw new Error('Rider outfit store did not render all six outfits: ' + outfitStoreCount);
  await fastClick('#riderStoreClose');
  await fastClick('#bikeView');
  bikeDiagnostics = await page.evaluate(() => window.__tnrDiagnostics());
  if (!bikeDiagnostics.bikeFirstPerson) throw new Error('Dirtbike first-person cockpit view did not activate.');
  await page.keyboard.down('v');
  await page.mouse.move(560,360);
  await page.mouse.move(760,360,{steps:5});
  await page.waitForTimeout(100);
  const heldOrbit = await page.evaluate(() => window.__tnrDiagnostics());
  if (!heldOrbit.input.cameraLookHeld || heldOrbit.input.cameraDistance < 5 || !heldOrbit.bikeFirstPerson) throw new Error('Hold-to-look orbit did not temporarily orbit the motorcycle while driving: ' + JSON.stringify(heldOrbit.input));
  await page.keyboard.up('v');
  await fastClick('#bikeView');
  await page.keyboard.down('q');
  await page.waitForTimeout(250);
  const keyboardWheelieRegistered = await page.evaluate(() => window.__tnrDiagnostics().input.wheelie);
  await page.keyboard.up('q');
  if (!keyboardWheelieRegistered) throw new Error('Q-key wheelie input was not registered.');
  await page.locator('#wheelieControl').dispatchEvent('pointerdown', {pointerId:1,pointerType:'mouse',isPrimary:true,button:0});
  await page.waitForFunction(() => window.__tnrDiagnostics().wheelieAngle > 0, null, {timeout:15000});
  bikeDiagnostics = await page.evaluate(() => window.__tnrDiagnostics());
  await page.locator('#wheelieControl').dispatchEvent('pointerup', {pointerId:1,pointerType:'mouse',isPrimary:true,button:0});
  if (!(bikeDiagnostics.wheelieAngle > 0)) throw new Error('Dirtbike hold control did not raise the front wheel: ' + JSON.stringify(bikeDiagnostics));
  await fastClick('#bikeMode');
  console.log('Dirtbike mode, first-person cockpit and wheelie controls passed');

  await fastClick('#taxi');
  const taxiStarted = await page.evaluate(() => window.__tnrDiagnostics().taxiActive);
  if (!taxiStarted) throw new Error('Taxi side-job button did not activate its gameplay event.');
  console.log('Taxi mission control passed');
  await fastClick('#reset');
  await fastClick('#streetChallengeBtn');
  const activeStreetChallenge = await page.evaluate(() => window.__tnrDiagnostics().streetActivity);
  await page.evaluate(() => {
    window.startTaxi?.();
    window.startDirtbikeRace?.();
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyM',bubbles:true}));
  });
  const activeEventGuards = await page.evaluate(() => window.__tnrDiagnostics());
  if (!activeEventGuards.freeRoam || activeEventGuards.taxiActive || activeEventGuards.raceActive || activeEventGuards.dirtbikeRaceActive || activeEventGuards.dirtbikeMode) {
    throw new Error('An unrelated event or mode switch interrupted an active crew wager: ' + JSON.stringify(activeEventGuards));
  }
  const activeWagerState = await page.evaluate(() => ({wallet:window.__tnrDiagnostics().wallet,escrow:Number(localStorage.getItem('tnr-street-wager-escrow'))}));
  if (!activeStreetChallenge?.challenge || activeStreetChallenge.meetMode !== 'drift' || activeWagerState.wallet !== 7200 || activeWagerState.escrow !== 250) {
    throw new Error('Nearby live drift crew did not start and escrow the selected wager: ' + JSON.stringify({challenge:activeStreetChallenge,wallet:activeWagerState}));
  }
  await fastClick('#reset');
  const resetStreetChallenge = await page.evaluate(() => window.__tnrDiagnostics().streetActivity);
  const refundedWagerState = await page.evaluate(() => ({wallet:window.__tnrDiagnostics().wallet,stored:Number(localStorage.getItem('tnr-wallet')),escrow:localStorage.getItem('tnr-street-wager-escrow')}));
  if (resetStreetChallenge?.challenge || resetStreetChallenge?.meetMode || resetStreetChallenge?.meetTimer > 0 || refundedWagerState.wallet !== 7450 || refundedWagerState.stored !== 7450 || refundedWagerState.escrow !== null) {
    throw new Error('Run reset did not cancel the challenge and refund its escrowed wager: ' + JSON.stringify({challenge:resetStreetChallenge,wallet:refundedWagerState}));
  }
  console.log('Live crew wager challenge and complete reset cancellation passed');
  if (pageErrors.length) throw new Error('Browser uncaught exceptions: ' + pageErrors.join('\n'));
  const broadPhaseBefore = await page.evaluate(() => {
    const c = window.__tnrDiagnostics().runtimeProfile.counters;
    return { candidates:c.trafficCollisionCandidates, narrow:c.trafficCollisionTests, hits:c.trafficCollisionHits };
  });
  const trafficHitsBefore = broadPhaseBefore.hits;
  const collisionProbeArmed = await page.evaluate(() => window.__tnrTestArmTrafficImpact?.() === true);
  if (!collisionProbeArmed) throw new Error('Deterministic browser-only traffic collision probe could not arm.');
  try {
    await page.waitForFunction(previous => window.__tnrDiagnostics().runtimeProfile.counters.trafficCollisionHits > previous, trafficHitsBefore, {timeout:5000});
  } finally {
    await page.evaluate(() => window.__tnrTestRestoreTrafficImpact?.());
  }
  const trafficHitsAfter = await page.evaluate(() => window.__tnrDiagnostics().runtimeProfile.counters.trafficCollisionHits);
  if (trafficHitsAfter <= trafficHitsBefore) throw new Error('Traffic impact did not exercise the collision damage profiler.');
  const broadPhaseAfter = await page.evaluate(() => {
    const c = window.__tnrDiagnostics().runtimeProfile.counters;
    return { candidates:c.trafficCollisionCandidates, narrow:c.trafficCollisionTests, hits:c.trafficCollisionHits };
  });
  if (broadPhaseAfter.candidates <= broadPhaseBefore.candidates ||
      broadPhaseAfter.narrow <= broadPhaseBefore.narrow ||
      broadPhaseAfter.hits <= broadPhaseBefore.hits ||
      broadPhaseAfter.narrow > broadPhaseAfter.candidates) {
    throw new Error('Traffic broad-phase candidate/narrow-phase counters are inconsistent: ' + JSON.stringify({before:broadPhaseBefore,after:broadPhaseAfter}));
  }
  console.log('Dense-traffic broad-phase counters passed: ' + JSON.stringify(broadPhaseAfter));

  const runtimeProfile = await page.evaluate(() => window.__tnrDiagnostics().runtimeProfile);
  if (!runtimeProfile || runtimeProfile.frames.samples < 10 ||
      runtimeProfile.phases.traffic.samples < 1 ||
      runtimeProfile.phases.collision.samples < 1 ||
      runtimeProfile.phases.streaming.samples < 1 ||
      runtimeProfile.phases.pedestrian.samples < 1 ||
      runtimeProfile.phases.effects.samples < 1 ||
      runtimeProfile.phases.render.samples < 10 ||
      runtimeProfile.platforms.web.samples < 10) {
    throw new Error('Runtime profiling did not collect frame, traffic, collision, streaming and render samples: ' + JSON.stringify(runtimeProfile));
  }
  console.log('RUNTIME PROFILE SNAPSHOT ' + JSON.stringify(runtimeProfile));
  // Capture real browser frames and compare the five quality tiers in one Chromium session.
  // CI may use SwiftShader; its frame times are not accepted as physical-GPU FPS results.
  await mkdir('./artifacts',{recursive:true});
  const qualityAudit=[];
  for(const preset of ['LOW','MEDIUM','HIGH','VERY HIGH','ULTIMATE']){
    await page.locator('#qualitySelect').selectOption(preset);
    await page.waitForTimeout(1800);
    const sample=await page.evaluate(()=>{const d=window.__tnrDiagnostics?.();const software=!!d?.performanceSystems?.softwareRenderer;return {quality:d?.quality,frameP95Ms:software?null:d?.runtimeProfile?.frames?.p95Ms,frameP99Ms:software?null:d?.runtimeProfile?.frames?.p99Ms,renderCpuEmaMs:software?null:d?.runtimeProfile?.phases?.render?.emaMs,gpuTiming:software?null:d?.gpuTiming,drawCalls:d?.gpuResources?.drawCalls,triangles:d?.gpuResources?.triangles,geometries:d?.gpuResources?.geometries,textures:d?.gpuResources?.textures,pixelRatio:d?.pixelRatio,canvasWidth:d?.canvasWidth,canvasHeight:d?.canvasHeight,buildings:d?.openWorld?.buildingMeshes,buildingDensityPerChunk:d?.openWorld?.buildingDensityPerChunk,pedestrians:d?.streetGrid?.pedestrianCount,softwareRenderer:d?.performanceSystems?.softwareRenderer}});
    if(sample.quality!==preset||!Number.isFinite(sample.drawCalls)||sample.drawCalls<1||!Number.isFinite(sample.triangles)||sample.triangles<1)throw new Error('Quality-tier browser audit returned incomplete render telemetry: '+JSON.stringify(sample));
    qualityAudit.push(sample);
    // Capture the canvas viewport directly. Locator.screenshot waits for a stable
    // element box, which can time out while WebGL continuously repaints under SwiftShader.
    // The page-level clipped capture avoids that stability wait and excludes HUD overlays.
    const canvasBounds=await page.locator('canvas').first().boundingBox();
    if(!canvasBounds||canvasBounds.width<1||canvasBounds.height<1)throw new Error('Gameplay canvas has no capturable bounds.');
    await page.screenshot({path:'artifacts/tnr-'+preset.toLowerCase().replace(/[^a-z]+/g,'-')+'.png',clip:canvasBounds,animations:'disabled',caret:'hide',scale:'css',timeout:0});
  }
  await writeFile('./artifacts/quality-tier-benchmark.json',JSON.stringify({createdAt:new Date().toISOString(),browser:'Chromium Playwright',hardwareBenchmarkEligible:qualityAudit.every(x=>!x.softwareRenderer),captureTarget:'gameplay-canvas',note:'Software-rendered browser runs intentionally omit frame-time and GPU-time measurements; only draw calls, triangles, resources, dimensions and scene-density diagnostics are retained. Physical GPU timings require a hardware-accelerated browser.',targetFrameMs:16.67,qualityAudit},null,2));
  console.log('QUALITY TIER BROWSER AUDIT '+JSON.stringify(qualityAudit));

  await page.close();
  const scanContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const scanPage = await scanContext.newPage();
  await scanPage.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'networkidle', timeout: 30000 });
  await scanPage.locator('#driverName').fill('ScanTester');
  await scanPage.locator('#driverAge').fill('25');
  await scanPage.locator('#profileForm button[type="submit"]').click();
  await scanPage.waitForFunction(() => window.__tnrGameReady === true, null, { timeout: 30000 });
  await scanPage.waitForFunction(() => {
    const button = document.querySelector('#hardwareContinue');
    return button && !button.disabled;
  }, null, { timeout: 30000 });
  const firstRunScan = await scanPage.evaluate(() => window.__tnrHardwareScanResult || null);
  if (!firstRunScan || firstRunScan.version !== 1 || !firstRunScan.profile || !['LOW','MEDIUM','HIGH','VERY HIGH','ULTIMATE'].includes(firstRunScan.recommendedPreset)) {
    throw new Error('First-launch hardware scan did not return a valid preset: ' + JSON.stringify(firstRunScan));
  }
  if (!firstRunScan.metrics || typeof firstRunScan.metrics.cpuOpsPerSecond !== 'number' || !firstRunScan.metrics.webgl) {
    throw new Error('Hardware scan did not measure CPU and WebGL capabilities: ' + JSON.stringify(firstRunScan));
  }
  await scanPage.locator('#hardwareRescan').click();
  await scanPage.waitForFunction(() => window.__tnrHardwareScanResult?.cached === false && document.querySelector('#hardwareScanStatus')?.textContent.includes('SCAN COMPLETE'), null, { timeout: 30000 });
  console.log('Hardware rescan button reran the local benchmark');
  await scanPage.locator('#hardwareContinue').click();
  await scanPage.waitForFunction(() => document.querySelector('#hardwareScanScreen')?.style.display === 'none');
  await scanPage.locator('#hardwareScanOpen').click();
  await scanPage.waitForFunction(() => window.__tnrHardwareRescanResult?.cached === false || !!window.__tnrHardwareRescanError, null, { timeout: 30000 });
  const inGameRescan = await scanPage.evaluate(() => ({result:window.__tnrHardwareRescanResult||null,error:window.__tnrHardwareRescanError||null,status:document.querySelector('#hardwareScanStatus')?.textContent||''}));
  if (inGameRescan.error || !inGameRescan.result || !inGameRescan.status.includes('SCAN COMPLETE')) throw new Error('In-game hardware rescan failed: '+JSON.stringify(inGameRescan));
  console.log('In-game run-scan-again control forces a fresh benchmark without relying on page reload');
  await scanPage.locator('#hardwarePreference').selectOption('visual');
  await scanPage.locator('#hardwareContinue').click();
  await scanPage.waitForFunction(() => document.querySelector('#hardwareScanScreen')?.style.display === 'none');
  const visualPreset = await scanPage.locator('#qualitySelect').inputValue();
  const appliedPreference = await scanPage.evaluate(() => window.__tnrGraphicsPreference);
  const hudPreference = await scanPage.locator('#graphicsPreferenceSelect').inputValue();
  if (hudPreference !== 'visual') throw new Error('In-game graphics priority selector did not reflect the first-run choice.');
  if (appliedPreference !== 'visual') throw new Error('Visual-quality preference was not applied.');
  if (!['LOW','MEDIUM','HIGH','VERY HIGH','ULTIMATE'].includes(visualPreset)) throw new Error('Hardware scan did not apply a valid graphics preset.');
  // Verify persistence at the efficient tier so software-rendered CI does not spend its reload budget rendering ULTIMATE.
  await scanPage.locator('#qualitySelect').selectOption('LOW');
  const selectedPreset = await scanPage.locator('#qualitySelect').inputValue();
  const cachedScanState = await scanPage.evaluate(() => {
    const panel = document.querySelector('#hardwareScanScreen');
    panel.style.display = 'grid';
    const applied = window.__tnrApplyCachedHardwareSetup?.() || false;
    return {applied,visible:panel.style.display!=='none',scan:JSON.parse(localStorage.getItem('tnr-hardware-scan-v1')||'null'),
      quality:document.querySelector('#qualitySelect')?.value,preference:window.__tnrDiagnostics?.().graphicsPreference,hudPreference:document.querySelector('#graphicsPreferenceSelect')?.value};
  });
  if (!cachedScanState.applied || cachedScanState.visible || cachedScanState.scan?.version !== 1) throw new Error('Cached hardware profile did not skip first-run setup: ' + JSON.stringify(cachedScanState));
  if (cachedScanState.quality !== selectedPreset || cachedScanState.preference !== 'visual' || cachedScanState.hudPreference !== 'visual') throw new Error('Player graphics selection did not persist in cached startup: ' + JSON.stringify(cachedScanState));
  await scanContext.close();
  console.log('First-launch hardware scan, graphics recommendation and cached second-launch behavior passed');

  console.log('TOKYO NIGHT RUN PLAYABILITY SMOKE TEST PASSED');
  console.log(JSON.stringify({ ...diagnostics, throttleRegistered, taxiStarted }));
  testPassed = true;
} finally {
  clearTimeout(watchdog);
  if (browser) browser.close().catch(() => {});
  server.kill('SIGTERM');
  if (testPassed) process.exit(0);
}
