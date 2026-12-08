import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { SourceMapConsumer } from 'source-map';
import { inflateSync } from 'node:zlib';

function decodeScreenshotPng(buffer) {
  let offset=8,width=0,height=0,bitDepth=0,colorType=0,interlace=0;
  const compressed=[];
  while(offset<buffer.length){
    const length=buffer.readUInt32BE(offset);offset+=4;
    const type=buffer.toString('ascii',offset,offset+4);offset+=4;
    const data=buffer.subarray(offset,offset+length);offset+=length+4;
    if(type==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);bitDepth=data[8];colorType=data[9];interlace=data[12];}
    else if(type==='IDAT')compressed.push(data);
    else if(type==='IEND')break;
  }
  const channels=colorType===6?4:colorType===2?3:0;
  if(!width||!height||bitDepth!==8||!channels||interlace!==0)throw new Error('Unsupported browser screenshot PNG encoding.');
  const stride=width*channels,raw=inflateSync(Buffer.concat(compressed));
  const pixels=Buffer.alloc(height*stride);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c};
  for(let y=0;y<height;y++){
    const rowStart=y*(stride+1),filter=raw[rowStart],row=y*stride,previous=(y-1)*stride;
    for(let x=0;x<stride;x++){
      const value=raw[rowStart+1+x],left=x>=channels?pixels[row+x-channels]:0,up=y?pixels[previous+x]:0,upperLeft=y&&x>=channels?pixels[previous+x-channels]:0;
      let predictor=0;
      if(filter===1)predictor=left;
      else if(filter===2)predictor=up;
      else if(filter===3)predictor=Math.floor((left+up)/2);
      else if(filter===4)predictor=paeth(left,up,upperLeft);
      else if(filter!==0)throw new Error('Unknown PNG row filter '+filter);
      pixels[row+x]=(value+predictor)&255;
    }
  }
  return {width,height,channels,pixels};
}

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
  const base = 'http://127.0.0.1:' + port + '/?quality=LOW&tnrTest=1';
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
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => true }));
  page.setDefaultTimeout(30000);
  const fastClick = async selector => page.locator(selector).evaluate(el => el.click());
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
  await page.waitForFunction(() => document.querySelector('#lobbyScreen')?.style.display === 'block' && window.__tnrLobbyDiagnostics?.().active === true, null, { timeout: 15000 });
  const initialReflectionMetrics = await page.evaluate(() => window.__tnrDiagnostics?.().reflectionCaptureMetrics || null);
  console.log('Reflection browser diagnostics before capture wait: ' + JSON.stringify(initialReflectionMetrics));
  if (!initialReflectionMetrics?.memoryEstimateBytes?.total || !initialReflectionMetrics?.memoryEstimateModel || initialReflectionMetrics.memoryEstimateBytes.total < initialReflectionMetrics.memoryEstimateBytes.lobby + initialReflectionMetrics.memoryEstimateBytes.shop) throw new Error('Reflection GPU memory diagnostics are missing or internally inconsistent: ' + JSON.stringify(initialReflectionMetrics));
  await page.screenshot({ path: 'reflection-lobby-before.png' });
  try {
    await page.waitForFunction(() => (window.__tnrDiagnostics?.().reflectionCaptureMetrics?.lobby?.faceCaptures || 0) >= 7, null, {timeout:45000,polling:100});
  } catch (error) {
    const state=await page.evaluate(()=>({frameCount:window.__tnrFrameCount||0,lobby:window.__tnrLobbyDiagnostics?.()||null,reflection:window.__tnrDiagnostics?.().reflectionCaptureMetrics?.lobby||null,profile:window.__tnrDiagnostics?.().runtimeProfile?.screens?.lobby||null}));
    throw new Error('Lobby reflection refresh did not advance through a second capture face: '+JSON.stringify(state)+'\\nPage errors: '+pageErrors.join('\\n')+'\\nConsole errors: '+consoleErrors.join('\\n')+'\\n'+error.message);
  }
  const lobbyReflectionMetrics = await page.evaluate(() => window.__tnrDiagnostics?.().reflectionCaptureMetrics?.lobby || null);
  if (!lobbyReflectionMetrics?.envMapActive || !lobbyReflectionMetrics?.floorEnvMapActive) throw new Error('The completed lobby cubemap was not applied to the showroom environment and floor: ' + JSON.stringify(lobbyReflectionMetrics));
  await page.screenshot({ path: 'reflection-lobby.png' });
  const lobbyDiagnostics = await page.evaluate(() => window.__tnrLobbyDiagnostics?.() || null);
  if (!lobbyDiagnostics || lobbyDiagnostics.sceneObjects < 20 || lobbyDiagnostics.showroomCars !== 2 || !lobbyDiagnostics.reflectiveFloor || !lobbyDiagnostics.environmentReflections || !lobbyDiagnostics.ambientLighting || !lobbyDiagnostics.neonLighting || !lobbyDiagnostics.roadEntry || !lobbyDiagnostics.adaptiveFramePacing || !lobbyDiagnostics.shaderWarmupReady || !Number.isFinite(lobbyDiagnostics.fps) || !lobbyDiagnostics.frameStats || lobbyDiagnostics.frameStats.samples < 1 || !Number.isFinite(lobbyDiagnostics.frameStats.p95Ms)) {
    throw new Error('Japanese neon 3D showroom lobby did not initialize correctly: ' + JSON.stringify(lobbyDiagnostics));
  }
  if (await page.locator('#hud').evaluate(el => getComputedStyle(el).display !== 'none')) throw new Error('Driving HUD must remain hidden while the player is in the lobby.');
  await fastClick('#lobbyMarket');
  await page.waitForFunction(() => document.querySelector('#undergroundModal')?.style.display === 'grid' && window.__tnrLobbyDiagnostics?.().active === true);
  try {
    await page.waitForFunction(() => (window.__tnrDiagnostics?.().reflectionCaptureMetrics?.shop?.faceCaptures || 0) >= 7, null, {timeout:45000,polling:100});
  } catch (error) {
    const state=await page.evaluate(()=>({frameCount:window.__tnrFrameCount||0,reflection:window.__tnrDiagnostics?.().reflectionCaptureMetrics?.shop||null,profile:window.__tnrDiagnostics?.().runtimeProfile?.screens?.shop||null}));
    throw new Error('Shop reflection refresh did not advance through a second capture face: '+JSON.stringify(state)+'\\nPage errors: '+pageErrors.join('\\n')+'\\nConsole errors: '+consoleErrors.join('\\n')+'\\n'+error.message);
  }
  const shopPreviewMetrics = await page.evaluate(() => window.__tnrDiagnostics?.().reflectionCaptureMetrics?.shop || null);
  console.log('Shop preview render diagnostics: ' + JSON.stringify(shopPreviewMetrics));
  if (!shopPreviewMetrics?.lastLayout?.clipPath || shopPreviewMetrics.lastLayout.canvasZIndex !== '1301' || !(shopPreviewMetrics.lastLayout.stage?.width > 100)) throw new Error('Shop preview canvas was not clipped and layered over the visible modal stage: ' + JSON.stringify(shopPreviewMetrics?.lastLayout));
  if (!shopPreviewMetrics.envMapActive || !shopPreviewMetrics.floorEnvMapActive) throw new Error('The shop cubemap must remain active while the next six-face refresh is underway: ' + JSON.stringify(shopPreviewMetrics));
  if (shopPreviewMetrics.instancedSpokes !== 10 || shopPreviewMetrics.instancedLugNuts !== 10 || shopPreviewMetrics.wheelRenderObjects !== 8 || shopPreviewMetrics.previewRenderFrames < 1) throw new Error('Shop forged-wheel preview did not retain its instanced detail and render path: ' + JSON.stringify(shopPreviewMetrics));
  await page.locator('canvas[data-engine]').screenshot({ path: 'reflection-canvas.png' });
  await page.screenshot({ path: 'reflection-shop.png' });
  const shopStageBounds = await page.locator('#marketReflectionStage').boundingBox();
  if (!shopStageBounds) throw new Error('Shop reflection stage has no visible browser bounds.');
  const shopStageScreenshot = await page.screenshot({ path: 'reflection-shop-stage.png', clip: shopStageBounds });
  const canvasVisibility = await page.locator('canvas[data-engine]').evaluate(el => el.style.visibility);
  await page.locator('canvas[data-engine]').evaluate(el => { el.style.visibility = 'hidden'; });
  const noPreviewCanvasScreenshot = await page.screenshot({ clip: shopStageBounds });
  await page.locator('canvas[data-engine]').evaluate((el, visibility) => { el.style.visibility = visibility; }, canvasVisibility);
  const visiblePixels = decodeScreenshotPng(shopStageScreenshot);
  const hiddenPixels = decodeScreenshotPng(noPreviewCanvasScreenshot);
  if (visiblePixels.width !== hiddenPixels.width || visiblePixels.height !== hiddenPixels.height) throw new Error('Shop preview screenshot dimensions changed during the canvas visibility comparison.');
  let changedPixels = 0, changedNeonPixels = 0;
  for (let i = 0; i < visiblePixels.pixels.length; i += visiblePixels.channels) {
    const r = visiblePixels.pixels[i], g = visiblePixels.pixels[i+1], b = visiblePixels.pixels[i+2];
    const hr = hiddenPixels.pixels[i], hg = hiddenPixels.pixels[i+1], hb = hiddenPixels.pixels[i+2];
    const changed = Math.abs(r-hr)+Math.abs(g-hg)+Math.abs(b-hb) > 36;
    const neon = Math.max(r,g,b) > 72 && Math.max(r,g,b)-Math.min(r,g,b) > 38;
    if (changed) { changedPixels++; if (neon) changedNeonPixels++; }
  }
  console.log('Shop preview visual pixel validation: ' + JSON.stringify({width:visiblePixels.width,height:visiblePixels.height,changedPixels,changedNeonPixels}));
  if (changedPixels < 300 || changedNeonPixels < 80) throw new Error('The live 3D wheel preview is not visibly contributing neon-lit pixels to the shop stage: ' + JSON.stringify({changedPixels,changedNeonPixels,width:visiblePixels.width,height:visiblePixels.height}));
  const marketLobbyBackdrop = await page.evaluate(() => ({lobby:getComputedStyle(document.querySelector('#lobbyScreen')).display,modal:getComputedStyle(document.querySelector('#undergroundModal')).backgroundColor}));
  if (marketLobbyBackdrop.lobby !== 'block' || !marketLobbyBackdrop.modal.includes('0.38')) throw new Error('Parts exchange must retain the neon showroom behind its translucent menu: '+JSON.stringify(marketLobbyBackdrop));
  await fastClick('#undergroundClose');
  await page.locator('#lobbyQuality').selectOption('LOW');
  if (await page.locator('#qualitySelect').inputValue() !== 'LOW') throw new Error('Lobby graphics preset did not update the shared renderer.');
  await page.locator('#lobbyPreference').selectOption('smooth');
  if (await page.locator('#graphicsPreferenceSelect').inputValue() !== 'smooth') throw new Error('Lobby render-priority selection did not update the shared graphics profile.');
  await page.locator('#lobbyPreference').selectOption('balanced');
  await fastClick('#lobbyGarage');
  await page.waitForFunction(() => document.querySelector('#garageModal')?.style.display === 'grid' && window.__tnrLobbyDiagnostics?.().active === true);
  await fastClick('#garageClose');
  console.log('Lobby parts exchange and garage preserve the live neon showroom backdrop');
  await fastClick('#lobbyRoadEntry');
  await page.waitForFunction(() => document.querySelector('#loadStage')?.textContent === 'ROAD ENTRY' && document.querySelector('#loadingScreen')?.style.display === 'grid', null, { timeout: 5000 });
  await page.waitForFunction(() => document.querySelector('#lobbyScreen')?.style.display === 'none' && document.querySelector('#hud')?.style.display !== 'none', null, { timeout: 10000 });
  console.log('3D showroom lobby, reflective floor, neon lighting and ROAD ENTRY loading transition passed');
  await page.waitForFunction(() => {const d=window.__tnrDiagnostics?.();return d?.openWorld?.loadedChunks===16&&d?.textureWarmup?.queued===0}, null, {timeout:30000,polling:100});
  const diagnostics = await page.evaluate(() => window.__tnrDiagnostics?.() || null);
  if (!diagnostics) throw new Error('3D diagnostics hook missing.');
  if (!diagnostics.textureWarmup || diagnostics.textureWarmup.queued !== 0 || diagnostics.textureWarmup.failures > 0 || diagnostics.textureWarmup.prepared < 1) throw new Error('Initial texture prewarm did not finish cleanly before the first playable frame: ' + JSON.stringify(diagnostics.textureWarmup));
  if (diagnostics.terrainCollision?.heightfieldCount !== 1 || diagnostics.tireDynamics?.model !== 'load-sensitive-friction-circle-brush') {
    throw new Error('Terrain heightfield or tire-force model was not initialized: ' + JSON.stringify({terrain:diagnostics.terrainCollision,tires:diagnostics.tireDynamics}));
  }
  if (!Number.isFinite(diagnostics.openWorld?.facadeAtlasVariants) || diagnostics.openWorld.facadeAtlasVariants > 8 || diagnostics.openWorld.facadeAtlasVariantBudget !== 8) throw new Error('District facade atlas budget exceeded: '+JSON.stringify({variants:diagnostics.openWorld?.facadeAtlasVariants,budget:diagnostics.openWorld?.facadeAtlasVariantBudget}));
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

  const softwareOrAutomated = diagnostics.performanceSystems?.softwareRenderer || diagnostics.performanceSystems?.automatedBrowser;
  const minimumFrames = softwareOrAutomated ? 3 : 10;
  if (diagnostics.frameCount < minimumFrames || diagnostics.sceneObjects < 50 || diagnostics.buildings < 50 || diagnostics.traffic < 1) {
    throw new Error('3D world is incomplete or not animating: ' + JSON.stringify(diagnostics));
  }
  if (softwareOrAutomated && diagnostics.performanceSystems?.fpsBenchmarkEligible !== false) {
    throw new Error('Software/automated renderer must never be marked eligible for a hardware FPS benchmark');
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
  if (!diagnostics.damageSystem || diagnostics.damageSystem.playerGlassPanels !== 2 || diagnostics.damageSystem.trafficGlassPanels !== 48 || diagnostics.damageSystem.trafficDamagePanels < 72 || diagnostics.damageSystem.playerBodyVertices < 100) {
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
  const overlayStack = await page.evaluate(() => ({hud:Number(getComputedStyle(document.querySelector('#hud')).zIndex),controls:Number(getComputedStyle(document.querySelector('#controlsModal')).zIndex),systems:Number(getComputedStyle(document.querySelector('#systemsModal')).zIndex),garage:Number(getComputedStyle(document.querySelector('#garageModal')).zIndex),meet:Number(getComputedStyle(document.querySelector('#meetModal')).zIndex),texture:Number(getComputedStyle(document.querySelector('#textureModal')).zIndex),hardware:Number(getComputedStyle(document.querySelector('#hardwareScanScreen')).zIndex)}));
  if (Object.entries(overlayStack).some(([name,z]) => name!=='hud' && z<=overlayStack.hud)) throw new Error('A modal is hidden beneath the interactive HUD: '+JSON.stringify(overlayStack));
  console.log('Opening controls modal');
  await fastClick('#controlsBtn');
  await page.waitForFunction(() => document.querySelector('#controlsModal')?.style.display === 'grid');
  console.log('Testing control remapping');
  await fastClick('[data-bind-action="accelerate"]');
  await page.keyboard.press('i');
  await page.waitForFunction(() => window.__tnrDiagnostics().input.controlBindings.accelerate === 'KeyI');
  await page.keyboard.down('i');await page.waitForTimeout(120);
  const remappedThrottle = await page.evaluate(() => window.__tnrDiagnostics().input.throttle);
  await page.keyboard.up('i');
  if (!remappedThrottle) throw new Error('Remapped accelerator key did not drive the car.');
  console.log('Closing controls modal');
  await fastClick('#controlsClose');
  console.log('Testing systems modal');
  await fastClick('#systemsBtn');await fastClick('#systemsClose');
  console.log('Testing meet modal');
  await fastClick('#meetBtn');await fastClick('#meetClose');
  console.log('Testing garage modal');
  await fastClick('#garageBtn');await fastClick('#garageClose');
  console.log('Testing underground exchange tabs');
  await fastClick('#marketBtn');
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
  await fastClick('#texturePackBtn');await fastClick('#textureCancel');
  const modalDismissed = await page.evaluate(() => ['controlsModal','systemsModal','meetModal','garageModal','undergroundModal','textureModal'].every(id => getComputedStyle(document.getElementById(id)).display==='none'));
  if (!modalDismissed) throw new Error('One or more modal close buttons did not dismiss their overlay.');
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
  await fastClick('#lobbyReturn');
  await page.waitForFunction(() => document.querySelector('#lobbyScreen')?.style.display === 'block' && window.__tnrLobbyDiagnostics?.().active === true, null, {timeout:10000});
  await fastClick('#lobbyRoadEntry');
  await page.waitForFunction(() => document.querySelector('#loadStage')?.textContent === 'ROAD ENTRY' && document.querySelector('#loadingScreen')?.style.display === 'grid', null, {timeout:5000});
  await page.waitForFunction(() => document.querySelector('#lobbyScreen')?.style.display === 'none' && document.querySelector('#hud')?.style.display !== 'none', null, {timeout:10000});
  console.log('Return-to-lobby and second road-entry transition passed');

  await fastClick('#taxi');
  const taxiStarted = await page.evaluate(() => window.__tnrDiagnostics().taxiActive);
  if (!taxiStarted) throw new Error('Taxi side-job button did not activate its gameplay event.');
  console.log('Taxi mission control passed');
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
  if (!firstRunScan.metrics || typeof firstRunScan.metrics.cpuOpsPerSecond !== 'number' ||
      typeof firstRunScan.metrics.webgl !== 'boolean' || typeof firstRunScan.metrics.softwareRenderer !== 'boolean') {
    throw new Error('Hardware scan did not return CPU and explicit graphics-capability status: ' + JSON.stringify(firstRunScan));
  }
  // Headless CI intentionally disables the synthetic GPU benchmark. Do not
  // mistake that safe skip for a missing WebGL context or a physical-GPU result.
  if (firstRunScan.metrics.softwareRenderer &&
      (firstRunScan.metrics.gpuMs !== null || firstRunScan.profile.gpuScore !== null ||
       String(firstRunScan.profile.family || '').includes('benchmarked') ||
       !String(firstRunScan.metrics.gpuMeasurement || '').startsWith('skipped-'))) {
    throw new Error('Software/automated browser reported a misleading GPU benchmark result: ' + JSON.stringify(firstRunScan));
  }
  if (!firstRunScan.metrics.softwareRenderer && firstRunScan.metrics.gpuMs === null &&
      (firstRunScan.profile.gpuScore !== null || String(firstRunScan.profile.family || '').includes('benchmarked'))) {
    throw new Error('Unavailable GPU benchmark was incorrectly represented as measured: ' + JSON.stringify(firstRunScan));
  }
  if (!firstRunScan.metrics.softwareRenderer && firstRunScan.metrics.webgl && firstRunScan.metrics.gpuMs === null &&
      !String(firstRunScan.metrics.benchmarkNote || '').includes('unavailable')) {
    throw new Error('Hardware scan omitted both a GPU result and an explicit unavailable explanation: ' + JSON.stringify(firstRunScan.metrics));
  }
  await scanPage.locator('#hardwareRescan').click();
  await scanPage.waitForFunction(() => window.__tnrHardwareScanResult?.cached === false && document.querySelector('#hardwareScanStatus')?.textContent.includes('SCAN COMPLETE'), null, { timeout: 30000 });
  console.log('Hardware rescan button reran the local benchmark');
  await scanPage.locator('#hardwareContinue').click();
  await scanPage.waitForFunction(() => document.querySelector('#hardwareScanScreen')?.style.display === 'none');
  await scanPage.locator('#lobbyRoadEntry').click();
  await scanPage.waitForFunction(() => document.querySelector('#lobbyScreen')?.style.display === 'none' && document.querySelector('#hud')?.style.display !== 'none', null, {timeout:30000});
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
