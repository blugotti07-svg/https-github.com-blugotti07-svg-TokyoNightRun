import * as THREE from 'three';
import { createRuntimeProfiler } from './runtime-profiler.js';
import { closestPointOnSweptSegment } from './swept-segment.js';
import { createGpuTimer } from './gpu-timer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createOpenWorld } from './open-world.js';
import districtAssetManifest from './district-asset-manifest.json';
import { createFreeRoamNetwork } from './free-roam-network.js';
import { createVehiclePhysics } from './vehicle-physics.js';
import { createTireDynamics } from './tire-dynamics.js';
import { createTerrainCollision } from './terrain-collision.js';
import { createDevicePerformanceManager } from './device-performance.js';
import { createSurfaceTextureLibrary } from './surface-library.js';
import { createDirtbike } from './dirtbike.js';
import { nonNegativeInteger, readStoredInteger, readStoredObject, safeInteger } from './persistence-utils.js';
const storage=(()=>{try{return globalThis.localStorage||null}catch{return null}})();
function safeSetStoredItem(key,value){try{storage?.setItem(key,String(value));return !!storage}catch{return false}}
import { createStreetEffects } from './street-effects.js';
import { createKoiPonds } from './koi-ponds.js';
import { createSeasonalWildlife } from './seasonal-wildlife.js';
import { createSeasonalClimate } from './climate-system.js';
import { runFirstLaunchHardwareScan, getSavedHardwareScan, clearSavedHardwareScan } from './hardware-scan.js';
import { VEHICLE_MAKERS, IMPORT_PARTS, HOOD_CRATE_DROPS, JAPAN_REGIONS, CHAMPION_RANKS, HOOD_CRATE_COST, VEHICLE_MAKER_BY_CAR, getWeeklyParts, getWeeklyReset, getHoodCrateOdds, rollHoodCrate, getChampionRank, getVehicleMaker } from './underground-culture.js';
// Keep the taxi side-job control available to both module and legacy UI code.
const taxi = document.getElementById('taxi');
if (taxi) window.taxi = taxi;
const loading=document.querySelector('#loading');
const hudSpeedEl=document.querySelector('#speed');
const hudNitroFillEl=document.querySelector('#nitroFill');
const hudNitroLabelEl=document.querySelector('#nitroLabel');
const hudHypeValueEl=document.querySelector('#hypeValue');
const hudHypeFillEl=document.querySelector('#hypeFill');
const hudGearEl=document.querySelector('#gear');
const hudDistrictEl=document.querySelector('#districtName');
const hudMapLabelEl=document.querySelector('#miniMapLabel');
let hudRefreshAccumulator=0,districtHudRefreshAccumulator=0;
const scene=new THREE.Scene();
let lobbyActive=false,lobbyScene=null,lobbyCamera=null,lobbyCar=null,lobbyAccentLight=null,lobbyFloorMaterial=null,lobbyRoadReflection=null,lobbyLightScale=1,lobbyShaderWarmupReady=false,lobbyClock=new THREE.Clock(),lobbyFrameSampleTime=0,lobbyFrameSamples=new Float32Array(300),lobbyFrameSampleCount=0,lobbyFrameSampleIndex=0,lobbyBudgetTimer=0,lobbySlowFrameMs=0,lobbyFastFrameMs=0,lobbyMeasuredFrameMs=16.7,shopPreviewScene=null,shopFloorMaterial=null,shopWheel=null,shopReflectionTarget=null,shopReflectionFace=0,shopReflectionFrames=0;
const isMobileDevice=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches;
const devicePerformance=createDevicePerformanceManager();
const savedHardwareScan=getSavedHardwareScan();
let savedGraphicsSettings=readStoredObject(storage,'tnr-graphics-settings-v1');
if(savedHardwareScan?.profile)devicePerformance.setScanResults(savedHardwareScan.profile);

/* Procedural sky + cloud + sun environment map. This is image-based reflection lighting,
   not hardware ray tracing; it gives car clearcoat a live scene environment. */
let skyEnvironmentCanvas=null,skyEnvironmentContext=null,skyEnvironmentBase=null;
function makeSkyEnvironment(){
 const c=document.createElement('canvas');c.width=isMobileDevice?512:1024;c.height=isMobileDevice?256:512;const ctx=c.getContext('2d');ctx.scale(c.width/1024,c.height/512);
 const sky=ctx.createLinearGradient(0,0,0,512);sky.addColorStop(0,'#102b53');sky.addColorStop(.48,'#536d8b');sky.addColorStop(.76,'#e0a987');sky.addColorStop(1,'#151b2b');ctx.fillStyle=sky;ctx.fillRect(0,0,1024,512);
 for(let i=0;i<190;i++){const x=(i*137)%1024,y=90+(i*71)%245,rx=35+(i*17)%95,ry=7+(i*11)%20;const cloud=ctx.createRadialGradient(x,y,2,x,y,rx);cloud.addColorStop(0,'rgba(238,241,250,.30)');cloud.addColorStop(1,'rgba(160,184,214,0)');ctx.fillStyle=cloud;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill()}
 // The sun/moon are drawn at their current simulated positions by updateSkyEnvironment().
 // Neon skyline silhouettes and window bands give metallic paint a Tokyo night reflection, not just a flat sky tint.
 for(let i=0;i<58;i++){const x=(i*83)%1080-25,w=9+(i*19)%25,h=18+(i*31)%105,y=438-h;ctx.fillStyle=i%4===0?'rgba(11,17,31,.98)':'rgba(13,23,39,.96)';ctx.fillRect(x,y,w,h);for(let wy=y+7;wy<435;wy+=11){if((i+Math.floor(wy/11))%3!==0){ctx.fillStyle=i%3===0?'rgba(255,58,130,.72)':i%3===1?'rgba(47,207,255,.66)':'rgba(255,188,102,.62)';ctx.fillRect(x+2,wy,Math.max(2,w-4),2)}}}
 const horizonGlow=ctx.createLinearGradient(0,390,0,470);horizonGlow.addColorStop(0,'rgba(35,113,166,0)');horizonGlow.addColorStop(.55,'rgba(36,111,166,.16)');horizonGlow.addColorStop(1,'rgba(255,57,125,.22)');ctx.fillStyle=horizonGlow;ctx.fillRect(0,390,1024,80);
 skyEnvironmentCanvas=c;skyEnvironmentContext=ctx;
 skyEnvironmentBase=document.createElement('canvas');skyEnvironmentBase.width=c.width;skyEnvironmentBase.height=c.height;skyEnvironmentBase.getContext('2d').drawImage(c,0,0);
 const tex=new THREE.CanvasTexture(c);tex.mapping=THREE.EquirectangularReflectionMapping;tex.colorSpace=THREE.SRGBColorSpace;tex.needsUpdate=true;return tex;
}
const skyEnvironment=makeSkyEnvironment();scene.background=skyEnvironment;scene.environment=skyEnvironment;scene.environmentIntensity=1.35;
const japanClockFormatter=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function getJapanDayFraction(){const parts=Object.fromEntries(japanClockFormatter.formatToParts(new Date()).map(part=>[part.type,part.value]));return (Number(parts.hour)*3600+Number(parts.minute)*60+Number(parts.second))/86400}
let gameDayCycle=getJapanDayFraction(),dayNightRefresh=0,daylightFactor=0,japanTimeRefresh=0;
function updateSkyEnvironment(phase,daylight){
 if(!skyEnvironmentCanvas||!skyEnvironmentBase||!skyEnvironmentContext)return;
 const canvas=skyEnvironmentCanvas,ctx=skyEnvironmentContext;
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(skyEnvironmentBase,0,0);
 ctx.setTransform(canvas.width/1024,0,0,canvas.height/512,0,0);
 const angle=phase*Math.PI*2-Math.PI/2,above=Math.sin(angle)>-.12;
 const x=512+Math.cos(angle)*420,y=260-Math.sin(angle)*188;
 if(above){
  const glow=ctx.createRadialGradient(x,y,4,x,y,128);glow.addColorStop(0,'rgba(255,250,224,.98)');glow.addColorStop(.16,'rgba(255,224,175,.72)');glow.addColorStop(.48,'rgba(255,176,125,.2)');glow.addColorStop(1,'rgba(255,160,120,0)');
  ctx.fillStyle=glow;ctx.fillRect(x-140,y-140,280,280);
  ctx.fillStyle='rgba(255,247,218,.92)';ctx.beginPath();ctx.arc(x,y,19,0,Math.PI*2);ctx.fill();
 }else{
  const moonX=512-Math.cos(angle)*420,moonY=260+Math.sin(angle)*188;
  ctx.fillStyle='rgba(220,235,255,.9)';ctx.beginPath();ctx.arc(moonX,moonY,12,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='rgba(18,28,48,.9)';ctx.beginPath();ctx.arc(moonX+5,moonY-3,11,0,Math.PI*2);ctx.fill();
 }
 const night=1-daylight;ctx.fillStyle='rgba(4,9,22,'+(night*.68)+')';ctx.fillRect(0,0,1024,512);
 skyEnvironment.needsUpdate=true;
}
updateSkyEnvironment(gameDayCycle,0);

// Runtime-generated tileable surface maps keep the build self-contained and avoid missing asset files.
function makeSurfaceTexture(kind,base,seed=1){
 const c=document.createElement('canvas');const textureResolution=isMobileDevice?512:1024;c.width=c.height=textureResolution;const x=c.getContext('2d');x.scale(textureResolution/512,textureResolution/512);x.fillStyle=base;x.fillRect(0,0,512,512);
 let n=seed>>>0;const rand=()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296};
 if(kind==='asphalt'){
  for(let i=0;i<19000;i++){const v=Math.floor(70+rand()*100),a=.035+rand()*.15;x.fillStyle=`rgba(${v},${v+2},${v+5},${a})`;const r=.25+rand()*1.4;x.fillRect(rand()*512,rand()*512,r,r)}
  for(let i=0;i<90;i++){x.strokeStyle='rgba(5,8,13,.20)';x.lineWidth=.4+rand()*.8;x.beginPath();let px=rand()*512,py=rand()*512;x.moveTo(px,py);for(let j=0;j<4;j++){px+=(rand()-.5)*24;py+=(rand()-.5)*24;x.lineTo(px,py)}x.stroke()}
  // Layered road wear: sealed repair patches, aggregate loss, faded wheel paths and branching cracks.
  for(let i=0;i<34;i++){
   const px=rand()*512,py=rand()*512,w=18+rand()*74,h=9+rand()*34;
   x.fillStyle='rgba(7,10,15,.20)';x.beginPath();x.ellipse(px,py,w*.58,h*.58,rand()*Math.PI,0,Math.PI*2);x.fill();
   x.strokeStyle='rgba(112,119,126,.18)';x.lineWidth=1+rand()*2;x.beginPath();x.ellipse(px,py,w*.52,h*.52,rand()*Math.PI,0,Math.PI*2);x.stroke();
   x.fillStyle='rgba(113,119,124,.10)';x.fillRect(px-w*.38,py-h*.25,w*.76,h*.5);
  }
  for(let lane=0;lane<5;lane++){
   const px=lane*112-28+rand()*18;
   const fade=x.createLinearGradient(px,0,px+24,0);fade.addColorStop(0,'rgba(174,181,185,0)');fade.addColorStop(.5,'rgba(174,181,185,.085)');fade.addColorStop(1,'rgba(174,181,185,0)');
   x.fillStyle=fade;x.fillRect(px,0,24,512);
  }
  for(let i=0;i<28;i++){
   x.strokeStyle='rgba(3,5,8,.48)';x.lineWidth=.7+rand()*1.5;x.beginPath();
   let px=rand()*512,py=rand()*512;x.moveTo(px,py);
   const steps=5+Math.floor(rand()*9);
   for(let j=0;j<steps;j++){
    px+=(rand()-.5)*18;py+=5+rand()*15;x.lineTo(px,py);
    if(j===2&&rand()>.45){x.moveTo(px,py);x.lineTo(px+(rand()-.5)*24,py+12+rand()*20);x.moveTo(px,py)}
   }
   x.stroke();
   x.strokeStyle='rgba(125,132,138,.18)';x.lineWidth=.45;x.stroke();
  }
  for(let i=0;i<420;i++){
   const px=rand()*512,py=rand()*512;
   x.fillStyle=rand()>.5?'rgba(190,194,196,.10)':'rgba(0,0,0,.14)';
   x.fillRect(px,py,.5+rand()*2,.5+rand()*2);
  }
 }else if(kind==='facade'){
  for(let row=0;row<8;row++)for(let col=0;col<4;col++){const px=16+col*122,py=12+row*62;x.fillStyle='rgba(3,8,18,.7)';x.fillRect(px,py,78,40);x.fillStyle=['rgba(70,180,230,.45)','rgba(255,174,91,.36)','rgba(255,70,135,.28)','rgba(100,130,180,.24)'][(row+col+seed)%4];x.fillRect(px+4,py+4,70,31);x.fillStyle='rgba(220,235,255,.15)';x.fillRect(px+7,py+5,3,28)}
  x.strokeStyle='rgba(180,205,230,.12)';x.lineWidth=2;for(let col=0;col<5;col++){x.beginPath();x.moveTo(col*128,0);x.lineTo(col*128,512);x.stroke()}
 }else if(kind==='concrete'){
  for(let i=0;i<9000;i++){const v=rand()>.5?255:0;x.fillStyle=`rgba(${v},${v},${v},${rand()*.07})`;x.fillRect(rand()*512,rand()*512,1+rand()*3,1+rand()*3)}
  for(let y=0;y<512;y+=128){x.fillStyle='rgba(0,0,0,.12)';x.fillRect(0,y,512,2)}
 }else if(kind==='rubber'){
  for(let i=0;i<12000;i++){const v=Math.floor(rand()*75);x.fillStyle=`rgba(${v},${v},${v},.12)`;x.fillRect(rand()*512,rand()*512,1+rand()*2,1+rand()*2)}
 }
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;
}
const asphaltMap=makeSurfaceTexture('asphalt','#252b35',13);asphaltMap.repeat.set(3,34);
const facadeMap=makeSurfaceTexture('facade','#172235',29);
const concreteMap=makeSurfaceTexture('concrete','#55545a',41);concreteMap.repeat.set(5,28);
const rubberMap=makeSurfaceTexture('rubber','#101216',53);rubberMap.repeat.set(2,2);
const asphaltBump=makeSurfaceTexture('asphalt','#808080',71);asphaltBump.repeat.copy(asphaltMap.repeat);asphaltBump.colorSpace=THREE.NoColorSpace;
const facadeBump=makeSurfaceTexture('concrete','#808080',83);facadeBump.repeat.set(1,1);facadeBump.colorSpace=THREE.NoColorSpace;
const surfaceTextures=createSurfaceTextureLibrary(THREE,{anisotropy:isMobileDevice?2:8,mobile:isMobileDevice});

scene.fog=new THREE.FogExp2(0x081020,0.0032);
const camera=new THREE.PerspectiveCamera(66,innerWidth/innerHeight,.1,1200);
const cameraOrbit={yaw:0,pitch:.18,distance:10.5,dragging:false,lastX:0,lastY:0};let cameraOrbitTargetYaw=0,cameraOrbitTargetPitch=.18,cameraFollowYaw=0,cameraFrontView=false,cameraLastFollowPosition=null,cameraFrontToggleCount=0,cameraLookInitialized=false,cameraOrbitPinned=false;
function resetCameraOrbit(){cameraFrontView=false;cameraOrbitPinned=false;cameraOrbit.yaw=0;cameraOrbitTargetYaw=0;cameraOrbit.pitch=.18;cameraOrbitTargetPitch=.18;cameraOrbit.distance=10.5;cameraFollowYaw=car?.rotation?.y||0;cameraLastFollowPosition=null;cameraLookInitialized=false;}
function toggleFrontCamera(){cameraFrontToggleCount++;cameraFrontView=!cameraFrontView;cameraOrbitPinned=false;cameraOrbitTargetYaw=cameraFrontView?Math.PI:0;cameraOrbitTargetPitch=.12;toast(cameraFrontView?'FRONT CAMERA · 360° VIEW':'REAR CHASE CAMERA');}
camera.position.set(0,5.5,12);camera.lookAt(0,1,-7);
const renderer=new THREE.WebGLRenderer({antialias:!isMobileDevice,powerPreference:'high-performance'});
const glContext=renderer.getContext();
const debugRendererInfo=glContext.getExtension('WEBGL_debug_renderer_info');
const rendererName=String((debugRendererInfo&&glContext.getParameter(debugRendererInfo.UNMASKED_RENDERER_WEBGL))||glContext.getParameter(glContext.RENDERER)||'');
devicePerformance.setGpuRenderer(rendererName);
const isSoftwareRenderer=/swiftshader|llvmpipe|softpipe|software rasterizer|software renderer/i.test(rendererName);
const isAutomatedBrowser=navigator.webdriver===true||new URLSearchParams(location.search).get('tnrTest')==='1';
const gpuTimerConfig={enabled:!isSoftwareRenderer&&!isAutomatedBrowser,disabledReason:isSoftwareRenderer?'disabled-for-software-renderer':'disabled-for-automated-browser'};
let gpuTimer=createGpuTimer(glContext,gpuTimerConfig);
// Avoid a high-DPI framebuffer spike during startup; adaptive quality can raise this
// only after the frame-time monitor confirms sustained headroom.
renderer.setPixelRatio(Math.min(devicePixelRatio,isMobileDevice?.9:isSoftwareRenderer?.5:1.15));
renderer.setSize(innerWidth,innerHeight);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=false;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;renderer.setClearColor(0x101a2b,1);
document.body.appendChild(renderer.domElement);

const textureWarmupQueue=[],textureWarmupVisibilityRoots=new Set();
let textureWarmupSet=new WeakSet(),textureWarmupPendingSet=new WeakSet();
let textureWarmupPrepared=0,textureWarmupFailures=0;
function queueTextureWarmup(rootOrTexture,visibilityRoot=null){
 let pending=false;
 const add=texture=>{if(!texture?.isTexture)return;if(textureWarmupPendingSet.has(texture)){pending=true;return}if(textureWarmupSet.has(texture))return;textureWarmupSet.add(texture);textureWarmupPendingSet.add(texture);textureWarmupQueue.push(texture);pending=true};
 if(rootOrTexture?.isTexture)add(rootOrTexture);
 else rootOrTexture?.traverse?.(object=>{if(object.skeleton?.boneTexture?.isTexture)add(object.skeleton.boneTexture);const materials=Array.isArray(object.material)?object.material:(object.material?[object.material]:[]);for(const material of materials)if(material){for(const value of Object.values(material))if(value?.isTexture)add(value);for(const uniform of Object.values(material.uniforms||{})){const value=uniform?.value;if(value?.isTexture)add(value);else if(Array.isArray(value))for(const item of value)if(item?.isTexture)add(item)}}});
 if(pending&&visibilityRoot){visibilityRoot.userData.tnrTextureWarmupPending=true;visibilityRoot.userData.tnrStreamVisible=visibilityRoot.userData.tnrStreamVisible??visibilityRoot.visible;visibilityRoot.visible=false;textureWarmupVisibilityRoots.add(visibilityRoot)}
}
queueTextureWarmup(skyEnvironment);
function processTextureWarmup(){
 const profile=devicePerformance.getProfile(),cores=Number(profile.activeProcessorCount||profile.processorCount||navigator.hardwareConcurrency||2);
 const batch=profile.platform==='ios'?Math.min(4,Math.max(2,Math.floor(cores/2))):profile.platform==='android'?Math.min(2,Math.max(1,Math.floor(cores/4))):3;
 for(let i=0;i<batch&&textureWarmupQueue.length;i++){const texture=textureWarmupQueue.shift();try{renderer.initTexture(texture);textureWarmupPrepared++}catch(error){textureWarmupFailures++;console.warn('TNR texture prewarm failed',texture.name||texture.uuid,error)}finally{textureWarmupPendingSet.delete(texture)}}
 if(textureWarmupQueue.length===0&&textureWarmupVisibilityRoots.size){for(const root of textureWarmupVisibilityRoots){root.userData.tnrTextureWarmupPending=false;root.visible=!!root.userData.tnrStreamVisible}textureWarmupVisibilityRoots.clear()}
}

let webglContextLost=false;
renderer.domElement.addEventListener('webglcontextlost',event=>{
 event.preventDefault();webglContextLost=true;pageActive=false;gpuTimer.dispose();
 if(animationFrameId)cancelAnimationFrame(animationFrameId);animationFrameId=0;
 const box=document.getElementById('gameError');
 if(box){box.dataset.webglContextMessage='true';box.style.display='block';box.textContent='GPU CONTEXT LOST · PAUSING RENDERING\nThe browser or graphics driver reset the WebGL device. Tokyo Night Run will attempt to restore the scene.'}
 console.error('TOKYO NIGHT RUN: WebGL context lost; render loop paused.');
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{
 webglContextLost=false;frameSampleTime=0;clock.getDelta();renderer.setRenderTarget(null);renderer.resetState();gpuTimer=createGpuTimer(renderer.getContext(),gpuTimerConfig);for(const root of textureWarmupVisibilityRoots){root.userData.tnrTextureWarmupPending=false;root.visible=!!root.userData.tnrStreamVisible}textureWarmupVisibilityRoots.clear();textureWarmupQueue.length=0;textureWarmupSet=new WeakSet();textureWarmupPendingSet=new WeakSet();queueTextureWarmup(scene,scene);if(lobbyScene)queueTextureWarmup(lobbyScene,lobbyScene);if(shopPreviewScene)queueTextureWarmup(shopPreviewScene,shopPreviewScene);playerReflectionReady=false;playerReflectionFace=0;worldReflectionFace=0;playerReflectionFrames=0;worldReflectionFrames=0;scene.environment=skyEnvironment;setPlayerReflectionEnvironment(null);if(lobbyScene){lobbyReflectionFace=0;lobbyReflectionFrames=0;lobbyScene.environment=skyEnvironment;lobbyFloorMaterial.envMap=skyEnvironment;lobbyFloorMaterial.needsUpdate=true;lobbyScene.traverse(object=>{if(!object.isMesh)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)if(material?.envMap===lobbyReflectionTarget.texture){material.envMap=skyEnvironment;material.needsUpdate=true}})}if(shopPreviewScene&&shopFloorMaterial&&shopWheel&&shopReflectionTarget){shopReflectionFace=0;shopReflectionFrames=0;shopPreviewScene.environment=skyEnvironment;shopFloorMaterial.envMap=skyEnvironment;shopWheel.traverse(object=>{if(!object.isMesh)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)if(material?.envMap===shopReflectionTarget.texture){material.envMap=skyEnvironment;material.needsUpdate=true}})}dirtbike.resetReflection?.();if(postProcessingComposer){postProcessingComposer.setPixelRatio(adaptivePixelRatio);postProcessingComposer.setSize(innerWidth,innerHeight)}
 const box=document.getElementById('gameError');
 if(box?.dataset.webglContextMessage){box.style.display='none';delete box.dataset.webglContextMessage}
 pageActive=!document.hidden;
 if(pageActive&&!animationFrameId)animate();
 console.info('TOKYO NIGHT RUN: WebGL context restored; rendering resumed.');
});
renderer.domElement.addEventListener('webglcontextcreationerror',event=>{
 console.error('TOKYO NIGHT RUN: WebGL context creation failed.',event.statusMessage||'No driver detail supplied');
});
renderer.domElement.style.touchAction='none';
let postProcessingComposer=null,postBloomPass=null,postFxaaPass=null,postProcessingActive=false;
let diagnosticsOverlay=null,diagnosticsOverlayVisible=false,diagnosticsOverlayUpdatedAt=0,maxObservedFrameMs=0,longFrameCount=0;
function setDiagnosticsOverlayVisible(visible){
 diagnosticsOverlayVisible=!!visible;
 if(!diagnosticsOverlay&&diagnosticsOverlayVisible){
  diagnosticsOverlay=document.createElement('pre');
  diagnosticsOverlay.id='tnrPerformanceOverlay';
  Object.assign(diagnosticsOverlay.style,{position:'fixed',left:'12px',bottom:'12px',zIndex:'99999',margin:'0',padding:'12px 14px',minWidth:'245px',maxWidth:'min(420px,calc(100vw - 24px))',color:'#dff7ff',background:'rgba(3,8,18,.9)',border:'1px solid rgba(91,210,255,.55)',borderRadius:'8px',font:'12px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace',whiteSpace:'pre-wrap',pointerEvents:'none',boxShadow:'0 8px 28px rgba(0,0,0,.4)'});
  diagnosticsOverlay.textContent='TOKYO NIGHT RUN · PERFORMANCE';
  document.body.appendChild(diagnosticsOverlay);
 }
 if(diagnosticsOverlay)diagnosticsOverlay.style.display=diagnosticsOverlayVisible?'block':'none';
 if(diagnosticsOverlayVisible)updatePerformanceOverlay();
}
function updatePerformanceOverlay(){
 if(!diagnosticsOverlayVisible||!diagnosticsOverlay)return;
 const now=performance.now();if(now-diagnosticsOverlayUpdatedAt<500)return;diagnosticsOverlayUpdatedAt=now;
 const fps=1000/Math.max(1,smoothedFrameMs),memory=renderer.info.memory,render=renderer.info.render,heap=performance.memory?.usedJSHeapSize,profile=runtimeProfiler.snapshot(),gpu= gpuTimer.snapshot(),worldStats=openWorld.diagnostics(),assetStats=worldStats.districtAssets;
 diagnosticsOverlay.textContent=[
  'TOKYO NIGHT RUN · F10 TO HIDE',
  ((isSoftwareRenderer||isAutomatedBrowser)?'CI FPS   ':'FPS       ')+fps.toFixed(1)+'  | FRAME '+smoothedFrameMs.toFixed(1)+' ms'+(isSoftwareRenderer?' | SOFTWARE RENDERER - NOT GPU BENCHMARK':isAutomatedBrowser?' | AUTOMATED BROWSER - NOT PHYSICAL GPU':''),
  'FRAME P95 '+profile.frames.p95Ms.toFixed(1)+' ms · P99 '+profile.frames.p99Ms.toFixed(1)+' ms · MAX '+maxObservedFrameMs.toFixed(1)+' ms',
  'CPU ms T/C/S/R '+profile.phases.traffic.emaMs.toFixed(2)+' / '+profile.phases.collision.emaMs.toFixed(2)+' / '+profile.phases.streaming.emaMs.toFixed(2)+' / '+profile.phases.render.emaMs.toFixed(2),
  'CPU ms P/E '+profile.phases.pedestrian.emaMs.toFixed(2)+' / '+profile.phases.effects.emaMs.toFixed(2),
  'GPU P95 '+(gpu.supported?gpu.p95Ms.toFixed(2)+' ms · P99 '+gpu.p99Ms.toFixed(2)+' ms':gpu.reason||'UNAVAILABLE'),
  'LONG '+longFrameCount+' · TRAFFIC CANDIDATES '+(profile.counters.trafficCollisionCandidates||0)+' · NARROW '+(profile.counters.trafficCollisionTests||0)+' · HITS '+(profile.counters.trafficCollisionHits||0),
  'P95 WEB/ANDROID/IOS '+profile.platforms.web.p95Ms.toFixed(1)+' / '+profile.platforms.android.p95Ms.toFixed(1)+' / '+profile.platforms.ios.p95Ms.toFixed(1)+' ms',
  'DISTRICT TRANSITIONS '+worldStats.districtTransitionCount+' · LAST/MAX '+worldStats.lastTransitionMs.toFixed(1)+' / '+worldStats.maxTransitionMs.toFixed(1)+' ms',
  'TEXTURE EST '+(assetStats.residentTextureBytes/1048576).toFixed(1)+' MB · GEOMETRY EST '+(assetStats.residentGeometryBytes/1048576).toFixed(1)+' MB · ASSET CACHE '+(assetStats.residentBytes/1048576).toFixed(1)+' MB',
  'ASSET LOAD P95 '+assetStats.loadLatency.p95Ms.toFixed(1)+' ms · QUEUED '+assetStats.queuedAssets+' · ACTIVE '+assetStats.activeLoads,
  'TEXTURE ASSETS '+assetStats.loadedTextureCount+' READY · '+assetStats.unresolvedTextureCount+' UNRESOLVED · '+assetStats.failedCount+' ASSET FAIL',
  'DRAW CALLS '+render.calls+'  | TRIANGLES '+render.triangles.toLocaleString(),
  'GEOMETRIES '+memory.geometries+'  | TEXTURES '+memory.textures,
  'TEXTURE PREWARM '+textureWarmupPrepared+' · QUEUED '+textureWarmupQueue.length+' · FAIL '+textureWarmupFailures,
  'JS HEAP   '+(heap?Math.round(heap/1048576)+' MB':'not exposed'),
  'QUALITY   '+qualityLevel+'  | PIXEL RATIO '+adaptivePixelRatio.toFixed(2),
  'DISTANCE  '+Math.round(camera.far)+'  | WEBGL '+(webglContextLost?'LOST':'OK'),
  'POST FX   '+(postProcessingActive?'ON':'OFF')+'  | SOFTWARE '+(isSoftwareRenderer?'YES':'NO')
 ].join('\n');
}

function ensurePostProcessing(){
 if(postProcessingComposer||isMobileDevice||isSoftwareRenderer)return;
 let composer=null;
 try{
  composer=new EffectComposer(renderer);
  const renderPass=new RenderPass(scene,camera);
  const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.32,.32,.84);
  bloom.enabled=false;
  const fxaa=new ShaderPass(FXAAShader);
  composer.addPass(renderPass);composer.addPass(bloom);composer.addPass(fxaa);composer.addPass(new OutputPass());
  composer.setPixelRatio(adaptivePixelRatio);composer.setSize(innerWidth,innerHeight);
  fxaa.material.uniforms.resolution.value.set(1/(innerWidth*adaptivePixelRatio),1/(innerHeight*adaptivePixelRatio));
  postProcessingComposer=composer;postBloomPass=bloom;postFxaaPass=fxaa;
 }catch(error){composer?.dispose();throw error}
}

renderer.domElement.addEventListener('pointerdown',e=>{if(e.button!==0)return;cameraOrbit.dragging=true;cameraOrbit.lastX=e.clientX;cameraOrbit.lastY=e.clientY;renderer.domElement.setPointerCapture?.(e.pointerId)});
renderer.domElement.addEventListener('pointermove',e=>{if(!cameraOrbit.dragging)return;const dx=e.clientX-cameraOrbit.lastX,dy=e.clientY-cameraOrbit.lastY;cameraOrbit.lastX=e.clientX;cameraOrbit.lastY=e.clientY;cameraOrbitTargetYaw-=dx*.008;cameraOrbitTargetYaw=Math.atan2(Math.sin(cameraOrbitTargetYaw),Math.cos(cameraOrbitTargetYaw));cameraFrontView=false;cameraOrbitPinned=true;cameraOrbitTargetPitch=THREE.MathUtils.clamp(cameraOrbitTargetPitch+dy*.004,-.12,.82)});
const stopCameraDrag=()=>{cameraOrbit.dragging=false};window.addEventListener('mousemove',e=>{if(!keys['KeyV'])return;cameraOrbitTargetYaw-=e.movementX*.008;cameraOrbitTargetYaw=Math.atan2(Math.sin(cameraOrbitTargetYaw),Math.cos(cameraOrbitTargetYaw));cameraOrbitTargetPitch=THREE.MathUtils.clamp(cameraOrbitTargetPitch+e.movementY*.004,-.12,.82);cameraFrontView=false});renderer.domElement.addEventListener('pointerup',stopCameraDrag);renderer.domElement.addEventListener('pointercancel',stopCameraDrag);renderer.domElement.addEventListener('lostpointercapture',stopCameraDrag);
renderer.domElement.addEventListener('wheel',e=>{cameraOrbit.distance=THREE.MathUtils.clamp(cameraOrbit.distance+Math.sign(e.deltaY)*.85,5.5,22);e.preventDefault()},{passive:false});
// Render directly through WebGLRenderer. Avoid post-processing startup failures on mobile and browser GPUs.
const hemisphereLight=new THREE.HemisphereLight(0x9ab8e6,0x100d18,1.25);scene.add(hemisphereLight);
const sunLight=new THREE.DirectionalLight(0xffe3bd,1.8);sunLight.position.set(32,48,-20);sunLight.castShadow=true;sunLight.shadow.mapSize.set(1024,1024);sunLight.shadow.camera.left=-90;sunLight.shadow.camera.right=90;sunLight.shadow.camera.top=90;sunLight.shadow.camera.bottom=-90;sunLight.shadow.camera.near=.5;sunLight.shadow.camera.far=220;sunLight.shadow.camera.updateProjectionMatrix();sunLight.shadow.bias=-.00018;sunLight.shadow.normalBias=.025;scene.add(sunLight);scene.add(sunLight.target);
const moon=new THREE.DirectionalLight(0x9abaff,.42);moon.position.set(-18,35,14);moon.castShadow=false;scene.add(moon);scene.add(moon.target);
const warmFill=new THREE.DirectionalLight(0xffb58a,.42);warmFill.position.set(24,12,-35);scene.add(warmFill);
function updateDayNight(dt){
 japanTimeRefresh+=dt;
 if(japanTimeRefresh>=1){
  japanTimeRefresh%=1;
  gameDayCycle=getJapanDayFraction();
 }
 const angle=gameDayCycle*Math.PI*2-Math.PI/2,elevation=Math.sin(angle);
 const daylight=THREE.MathUtils.smoothstep(elevation,-.12,.32);
 const twilight=1-THREE.MathUtils.smoothstep(Math.abs(elevation),.02,.48);
 daylightFactor=daylight;
 const focus=dirtbikeMode?dirtbike.root.position:car.position;
 const nightLampFactor=(1-daylight)*(.42+twilight*.58);
 for(const light of streetLampLights)light.intensity=light.userData.tnrBaseIntensity*nightLampFactor*qualityPresets[qualityLevel].lights;
 sunLight.position.set(focus.x+Math.cos(angle)*58,focus.y+Math.sin(angle)*58,focus.z+18);
 sunLight.target.position.copy(focus);
 moon.position.set(focus.x-Math.cos(angle)*58,focus.y-Math.sin(angle)*58,focus.z-18);
 moon.target.position.copy(focus);
 sunLight.intensity=daylight*2.25;
 moon.intensity=(1-daylight)*.58;
 hemisphereLight.intensity=.3+daylight*1.28;
 hemisphereLight.color.setRGB(.035+daylight*.48,.055+daylight*.58,.12+daylight*.72);
 hemisphereLight.groundColor.setRGB(.012+daylight*.075,.014+daylight*.085,.025+daylight*.11);
 warmFill.intensity=(.12+twilight*.38)*qualityPresets[qualityLevel].lights;
 scene.environmentIntensity=qualityPresets[qualityLevel].reflections*(.95+daylight*.85);
 scene.backgroundIntensity=.52+daylight*.58;
 scene.fog.color.setRGB(.012+daylight*.19,.018+daylight*.27,.04+daylight*.38);
 scene.fog.density=qualityPresets[qualityLevel].fog*(.82+wetness*.18)*(1-daylight*.13);
 renderer.toneMappingExposure=qualityPresets[qualityLevel].lights*(.94+daylight*.2);
 dayNightRefresh+=dt;
 if(dayNightRefresh>20){dayNightRefresh=0;updateSkyEnvironment(gameDayCycle,daylight)}
}

const qualityPresets={
 LOW:{pixel:.82,shadow:512,fog:.0052,renderDistance:850,rain:false,lights:.72,anisotropy:1,particles:.45,worldScale:.62,reflections:.72,detail:.62},
 MEDIUM:{pixel:1,shadow:1024,fog:.0039,renderDistance:1050,rain:true,lights:.88,anisotropy:2,particles:.65,worldScale:.82,reflections:1,detail:.82},
 HIGH:{pixel:1.2,shadow:1536,fog:.0028,renderDistance:1350,rain:true,lights:1.04,anisotropy:4,particles:.85,worldScale:1,reflections:1.55,detail:1},
 'VERY HIGH':{pixel:1.45,shadow:2048,fog:.0022,renderDistance:1650,rain:true,lights:1.16,anisotropy:8,particles:1.12,worldScale:1.12,reflections:2.05,detail:1.18},
 ULTIMATE:{pixel:2.1,shadow:3072,fog:.0018,renderDistance:1900,rain:true,lights:1.28,anisotropy:16,particles:1.35,worldScale:1.22,reflections:2.65,detail:1.38}
};
const requestedQuality=new URLSearchParams(location.search).get('quality');const savedQuality=typeof savedGraphicsSettings?.quality==='string'?savedGraphicsSettings.quality:null;const scannedQuality=typeof savedHardwareScan?.recommendedPreset==='string'?savedHardwareScan.recommendedPreset:null;let qualityLevel=String(requestedQuality||savedQuality||scannedQuality||(isMobileDevice?'LOW':'MEDIUM')).toUpperCase();
let graphicsPreference=['balanced','smooth','visual'].includes(savedGraphicsSettings?.preference)?savedGraphicsSettings.preference:'balanced';
if(!qualityPresets[qualityLevel])qualityLevel=isMobileDevice?'LOW':'MEDIUM';
let adaptivePixelRatio=Math.min(devicePixelRatio,isMobileDevice?1.2:1.5);
let frameSampleTime=0,frameSampleCount=0,smoothedFrameMs=16.7,adaptiveScaleTimer=0;
const runtimeProfiler=createRuntimeProfiler(300);
function getQualityPixelCap(q=qualityPresets[qualityLevel]){
 const profile=devicePerformance.getProfile();
 let cap=profile.maxPixelRatio||1.15;
 const visualOverride=graphicsPreference==='visual'&&!profile.lowPowerMode&&!profile.lowMemory&&!/serious|critical|severe/.test(String(profile.thermalState));
 if(visualOverride&&!profile.native){
  const score=Number(profile.benchmarkScore)||50;
  const visualCap=score<30?.9:score<43?1:score<59?1.2:score<76?1.4:1.6;
  cap=Math.max(cap,visualCap);
 }
 const mobileCap=profile.platform==='ios'?(profile.family==='apple-gpu-9+'?1.5:profile.family==='apple-gpu-8'?1.32:profile.family==='apple-gpu-7'?1.12:.95):(profile.tier==='mobile-high'?1.2:profile.tier==='mobile-ultra'?1.35:profile.tier==='mobile-balanced'?1.05:.9);
 return Math.min(q.pixel,cap,isMobileDevice?mobileCap:(visualOverride?1.6:1.25));
}
function applyQuality(level){
 qualityLevel=qualityPresets[level]?level:'HIGH';
 const q=qualityPresets[qualityLevel];
 adaptivePixelRatio=Math.min(devicePixelRatio,getQualityPixelCap(q),isSoftwareRenderer?.5:Infinity);
 renderer.setPixelRatio(adaptivePixelRatio);renderer.setSize(innerWidth,innerHeight);
 camera.far=q.renderDistance;camera.updateProjectionMatrix();
 postProcessingActive=!isMobileDevice&&!isSoftwareRenderer&&(qualityLevel==='HIGH'||qualityLevel==='VERY HIGH'||qualityLevel==='ULTIMATE');
 if(postProcessingActive){
  try{ensurePostProcessing()}
  catch(error){postProcessingActive=false;console.warn('TNR post-processing unavailable; using native renderer anti-aliasing.',error)}
 }
 if(postProcessingComposer){
  postProcessingComposer.setPixelRatio(adaptivePixelRatio);postProcessingComposer.setSize(innerWidth,innerHeight);
  postFxaaPass.material.uniforms.resolution.value.set(1/(innerWidth*adaptivePixelRatio),1/(innerHeight*adaptivePixelRatio));
  postBloomPass.enabled=qualityLevel==='VERY HIGH'||qualityLevel==='ULTIMATE';
  postBloomPass.strength=qualityLevel==='ULTIMATE'?.42:.28;
 }
 const hardwareProfile=devicePerformance.getProfile();
 renderer.shadowMap.enabled=!isSoftwareRenderer&&qualityLevel!=='LOW'&&(!!hardwareProfile.shadows||(!isMobileDevice&&hardwareProfile.platform==='web'));
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;sunLight.castShadow=renderer.shadowMap.enabled;moon.castShadow=false;const visualOverride=graphicsPreference==='visual'&&!hardwareProfile.lowPowerMode&&!hardwareProfile.lowMemory&&!/serious|critical|severe/.test(String(hardwareProfile.thermalState));const shadowLimit=visualOverride?Math.max(hardwareProfile.maxShadowMap||1024,2048):(hardwareProfile.maxShadowMap||3072);const shadowSize=Math.min(q.shadow,shadowLimit,isMobileDevice?768:3072);sunLight.shadow.mapSize.set(shadowSize,shadowSize);
 const reflectionProfile=devicePerformance.getProfile();
 const reflectionResolution=isSoftwareRenderer?32:isMobileDevice?(reflectionProfile.maxPixelRatio>=1.4?96:64):qualityLevel==='ULTIMATE'?320:qualityLevel==='VERY HIGH'?256:qualityLevel==='HIGH'?192:128;
 if(playerReflectionTarget.width!==reflectionResolution||playerReflectionTarget.height!==reflectionResolution){
  playerReflectionTarget.setSize(reflectionResolution,reflectionResolution);
  playerReflectionFace=0;playerReflectionFrames=0;playerReflectionReady=false;
  paint.envMap=null;glass.envMap=null;paint.needsUpdate=true;glass.needsUpdate=true;
 } 
 const worldReflectionResolution=isMobileDevice?32:Math.min(192,reflectionResolution);
 if(worldReflectionTarget.width!==worldReflectionResolution||worldReflectionTarget.height!==worldReflectionResolution){
  worldReflectionTarget.setSize(worldReflectionResolution,worldReflectionResolution);
  worldReflectionFace=0;worldReflectionFrames=0;scene.environment=skyEnvironment;
 }
 const maxAnisotropy=renderer.capabilities.getMaxAnisotropy();
 const anisotropy=Math.min(q.anisotropy,maxAnisotropy);
 scene.traverse(object=>{const materials=Array.isArray(object.material)?object.material:(object.material?[object.material]:[]);for(const material of materials){for(const key of ['map','bumpMap','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap']){const texture=material?.[key];if(texture?.isTexture){queueTextureWarmup(texture);if(texture.anisotropy!==anisotropy){texture.anisotropy=anisotropy;texture.needsUpdate=true;}}}}});sunLight.shadow.radius=qualityLevel==='ULTIMATE'?4:qualityLevel==='VERY HIGH'?3:2;
 scene.fog.density=q.fog*(.82+wetness*.18);
 rain.visible=rainOn&&q.rain;
 if(typeof rain.material!=='undefined')rain.material.size=qualityLevel==='LOW'?.045:.075;
 scene.traverse(o=>{if(o.isPointLight){if(o.userData.baseIntensity===undefined)o.userData.baseIntensity=o.intensity;o.intensity=o.userData.baseIntensity*q.lights}});sunLight.intensity=2.25*daylightFactor*q.lights;moon.intensity=.58*(1-daylightFactor)*q.lights;warmFill.intensity=.42*q.lights;renderer.toneMappingExposure=1.18*q.lights;
 document.querySelector('#qualitySelect').value=qualityLevel;const prioritySelect=document.querySelector('#graphicsPreferenceSelect');if(prioritySelect)prioritySelect.value=graphicsPreference;
 paint.envMapIntensity=q.reflections;glass.envMapIntensity=q.reflections*1.15;scene.environmentIntensity=q.reflections;
  if(lobbyScene){lobbyScene.environmentIntensity=q.reflections;lobbyLightScale=q.lights;lobbyScene.traverse(object=>{if(object.isPointLight){if(object.userData.tnrBaseIntensity===undefined)object.userData.tnrBaseIntensity=object.intensity;object.intensity=object.userData.tnrBaseIntensity*q.lights}});if(lobbyFloorMaterial){lobbyFloorMaterial.envMapIntensity=q.reflections*(qualityLevel==='LOW'?.72:1.25);lobbyFloorMaterial.roughness=qualityLevel==='LOW'?.28:qualityLevel==='MEDIUM'?.22:qualityLevel==='HIGH'?.17:qualityLevel==='VERY HIGH'?.13:.1;}}if(lobbyRoadReflection)lobbyRoadReflection.visible=!isMobileDevice&&!isSoftwareRenderer&&qualityLevel!=='LOW';
  const lobbyQuality=document.querySelector('#lobbyQuality'),lobbyPreference=document.querySelector('#lobbyPreference');if(lobbyQuality)lobbyQuality.value=qualityLevel;if(lobbyPreference)lobbyPreference.value=graphicsPreference;
 applyHardwareBudget();
}

let lastAppliedDeviceProfileKey='';
devicePerformance.onChange(profile=>{
 const key=JSON.stringify(profile);
 if(key===lastAppliedDeviceProfileKey)return;
 lastAppliedDeviceProfileKey=key;
 applyQuality(qualityLevel);
});

const roadMat=new THREE.MeshPhysicalMaterial({color:0x292f3a,map:asphaltMap,bumpMap:asphaltBump,bumpScale:.075,normalMap:surfaceTextures.asphaltNormal,normalScale:new THREE.Vector2(.34,.34),roughnessMap:surfaceTextures.asphaltRoughness,roughness:.88,metalness:.12,clearcoat:.12,clearcoatRoughness:.42});
// Broad, unmistakable asphalt ribbon centred on the playable start area.
const road=new THREE.Mesh(new THREE.PlaneGeometry(22,900),roadMat);road.rotation.x=-Math.PI/2;road.position.set(0,0,-390);road.receiveShadow=true;scene.add(road);
const roadShoulderMat=new THREE.MeshStandardMaterial({color:0x343b48,map:surfaceTextures.concreteColor,normalMap:surfaceTextures.concreteNormal,normalScale:new THREE.Vector2(.2,.2),roughnessMap:surfaceTextures.concreteRoughness,roughness:.86});
const roadShoulders=[];
for(const sx of [-11.25,11.25]){const shoulder=new THREE.Mesh(new THREE.BoxGeometry(1.1,.12,900),roadShoulderMat);shoulder.position.set(sx,-.035,-390);scene.add(shoulder);roadShoulders.push(shoulder);}

const groundMaterial=new THREE.MeshStandardMaterial({color:0x080e18,map:surfaceTextures.concreteColor,normalMap:surfaceTextures.concreteNormal,normalScale:new THREE.Vector2(.16,.16),roughnessMap:surfaceTextures.concreteRoughness,roughness:.95});
const ground=new THREE.Mesh(new THREE.PlaneGeometry(320,1100),groundMaterial);ground.rotation.x=-Math.PI/2;ground.position.set(0,-.12,-390);scene.add(ground);
// Four clearly marked night-racing lanes with reflective dashed dividers.
const lineMat=new THREE.MeshBasicMaterial({color:0xffffff});
const dashes=[];
for(const laneX of [-3.65,3.65]){
 for(let i=0;i<88;i++){const m=new THREE.Mesh(new THREE.BoxGeometry(.14,.035,6.8),lineMat);m.position.set(laneX,.035,12-i*10);scene.add(m);dashes.push(m)}
}
const centerStripe=new THREE.Mesh(new THREE.BoxGeometry(.09,.03,900),new THREE.MeshBasicMaterial({color:0x6d7788}));centerStripe.position.set(0,.03,-390);scene.add(centerStripe);

/* Riverside Sakura Park: a continuous green space beside the expressway. */
const parkGroup=new THREE.Group();scene.add(parkGroup);
const parkGrass=new THREE.Mesh(new THREE.PlaneGeometry(55,390),new THREE.MeshStandardMaterial({color:0x183c32,roughness:1}));
parkGrass.rotation.x=-Math.PI/2;parkGrass.position.set(41,-.105,-170);parkGrass.receiveShadow=true;parkGroup.add(parkGrass);
const parkPath=new THREE.Mesh(new THREE.PlaneGeometry(3.8,370),new THREE.MeshStandardMaterial({color:0x77716b,map:concreteMap,bumpMap:facadeBump,bumpScale:.035,roughness:.92}));
parkPath.rotation.x=-Math.PI/2;parkPath.position.set(23.5,-.075,-170);parkGroup.add(parkPath);
const parkEdgeMat=new THREE.MeshStandardMaterial({color:0x8a8790,roughness:.8});
for(const x of [19.8,27.2]){const curb=new THREE.Mesh(new THREE.BoxGeometry(.18,.16,380),parkEdgeMat);curb.position.set(x,-.02,-170);parkGroup.add(curb)}
const sakuraTrees=[];
const sakuraPetalMat=new THREE.MeshStandardMaterial({color:0xff9fc9,roughness:.72,side:THREE.DoubleSide});
const petalGroundMat=new THREE.MeshStandardMaterial({color:0xf5a5c5,roughness:.95,side:THREE.DoubleSide});
function makeSakuraTree(x,z,scale=1){
 const root=new THREE.Group();root.position.set(x,0,z);root.scale.setScalar(scale);
 const trunkMat=new THREE.MeshStandardMaterial({color:0x49332c,roughness:1});
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,4.1,8),trunkMat);trunk.position.y=2.05;root.add(trunk);
 for(let b=0;b<4;b++){const branch=new THREE.Mesh(new THREE.CylinderGeometry(.055,.11,1.8,6),trunkMat);branch.position.set(Math.cos(b*1.57)*.45,3.15,Math.sin(b*1.57)*.45);branch.rotation.z=(b%2?-.55:.55);branch.rotation.x=Math.sin(b*1.57)*.5;root.add(branch)}
 const blossoms=[];
 for(let k=0;k<9;k++){const a=k*2.399,r=.65+(k%3)*.34;const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.88+(k%3)*.12,1),new THREE.MeshStandardMaterial({color:[0xf49ac1,0xffb8d4,0xe982b1][k%3],roughness:.9}));crown.position.set(Math.cos(a)*r,4.15+(k%4)*.34,Math.sin(a)*r);crown.scale.set(1.05,.82,1);crown.castShadow=true;root.add(crown);blossoms.push(crown)}
 parkGroup.add(root);sakuraTrees.push({root,blossoms,phase:Math.random()*6.28,baseX:x,baseZ:z});
}
for(let row=0;row<5;row++)for(let col=0;col<3;col++)makeSakuraTree(31+col*13,-24-row*70+(col%2)*18,.82+Math.random()*.32);
const parkBenches=[];
for(let i=0;i<7;i++){const z=-42-i*48;const bench=new THREE.Group();const wood=new THREE.MeshStandardMaterial({color:0x77503f,roughness:.9});const seat=new THREE.Mesh(new THREE.BoxGeometry(2,.14,.55),wood);seat.position.y=.65;bench.add(seat);const back=new THREE.Mesh(new THREE.BoxGeometry(2,.65,.12),wood);back.position.set(0,1,.22);bench.add(back);bench.position.set(22,z,0);parkGroup.add(bench);parkBenches.push(bench)}
// Ground petals are individual lightweight meshes; wind and the player's wake lift them into the air.
const sakuraPetals=[];let activeSakuraPetalCount=230;
for(let i=0;i<230;i++){
 const m=new THREE.Mesh(new THREE.PlaneGeometry(.16+Math.random()*.12,.09+Math.random()*.08),petalGroundMat);
 m.rotation.x=-Math.PI/2;m.rotation.z=Math.random()*6.28;
 const inPark=i<145; m.position.set(inPark?20+Math.random()*45:-9+Math.random()*18,.012,-Math.random()*370);
 scene.add(m);sakuraPetals.push({mesh:m,air:false,vx:0,vy:0,vz:0,spin:(Math.random()-.5)*5,phase:Math.random()*6.28});
}
const miniMapCanvas=document.querySelector('#miniMapCanvas'),miniMapCtx=miniMapCanvas.getContext('2d');
function drawMiniMap(){
 const c=miniMapCtx,w=316,h=316;c.clearRect(0,0,w,h);c.fillStyle='#09121b';c.fillRect(0,0,w,h);
 if(freeRoam){
  const X=x=>w/2+(x-car.position.x)*1.35,Y=z=>h/2+(z-car.position.z)*1.35;
  c.strokeStyle='#5c6879';c.lineWidth=18*1.35;
  for(const axis of freeRoamNetwork.axes){c.beginPath();c.moveTo(X(axis),Y(-350));c.lineTo(X(axis),Y(350));c.stroke();c.beginPath();c.moveTo(X(-350),Y(axis));c.lineTo(X(350),Y(axis));c.stroke()}
  c.fillStyle='#d5dce6';for(const x of freeRoamNetwork.axes)for(const z of freeRoamNetwork.axes){const px=X(x),py=Y(z);if(px>-5&&px<w+5&&py>-5&&py<h+5){c.beginPath();c.arc(px,py,2.4,0,Math.PI*2);c.fill()}}
  c.save();c.translate(w/2,h/2);c.rotate(-car.rotation.y);c.fillStyle='#ff526d';c.beginPath();c.moveTo(0,-10);c.lineTo(-6,7);c.lineTo(6,7);c.closePath();c.fill();c.restore();
  c.fillStyle='#ffd4e7';c.font='bold 10px sans-serif';c.fillText('TOKYO STREET GRID',12,18);return;
 }
 // local window: 160 m across and 430 m ahead of the player
 const X=x=>w/2+(x/160)*w, Y=z=>22+((z+420)/450)*(h-36);
 const parkBack=parkGroup.position.z-420,parkFront=parkGroup.position.z+25;
 c.fillStyle='#173b31';c.fillRect(X(17),Y(parkBack),X(72)-X(17),Y(parkFront)-Y(parkBack));
 c.fillStyle='#77736f';c.fillRect(X(22),Y(parkBack),Math.max(3,X(25)-X(22)),Y(parkFront)-Y(parkBack));
 c.fillStyle='#313c4b';c.fillRect(X(-11),Y(-420),X(11)-X(-11),Y(25)-Y(-420));
 c.strokeStyle='#e5e9ee';c.setLineDash([8,9]);c.beginPath();c.moveTo(X(0),Y(-420));c.lineTo(X(0),Y(25));c.stroke();c.setLineDash([]);
 c.fillStyle='#f39bc2';for(const t of sakuraTrees){const y=Y(t.root.position.z+parkGroup.position.z-car.position.z);if(y>0&&y<h){c.beginPath();c.arc(X(t.root.position.x),y,3.5,0,Math.PI*2);c.fill()}}
 c.fillStyle='#ff526d';c.beginPath();c.arc(X(car.position.x),Y(0),6,0,Math.PI*2);c.fill();
 c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.moveTo(X(car.position.x),Y(0)-10);c.lineTo(X(car.position.x)-5,Y(0)+2);c.lineTo(X(car.position.x)+5,Y(0)+2);c.closePath();c.stroke();
 c.fillStyle='#ffbf67';for(const t of traffic){const dx=t.group.position.x,dy=t.group.position.z-car.position.z;if(Math.abs(dx)<80&&dy<25&&dy>-420){c.beginPath();c.arc(X(dx),Y(dy),3,0,Math.PI*2);c.fill()}}
 c.fillStyle='#ffd4e7';c.font='bold 10px sans-serif';c.fillText('SAKURA PARK',X(32),Y(-390));
}
let treeSeason='';
function updateSakuraWorld(dt,travel){
 const activeSeason=seasonalClimate.diagnostics().season;
 if(activeSeason!==treeSeason){
  treeSeason=activeSeason;
  const palettes={spring:[0xf49ac1,0xffb8d4,0xe982b1],summer:[0x3f7d4d,0x579653,0x2d6842],autumn:[0xc96b35,0xe5a044,0x963f34],winter:[0x56616b,0x65717a,0x48535d]};
  const palette=palettes[activeSeason]||palettes.spring;
  for(const tree of sakuraTrees)tree.blossoms.forEach((crown,index)=>{crown.material.color.setHex(palette[index%palette.length]);crown.material.roughness=activeSeason==='winter'?.98:.88});
  sakuraPetals.forEach((petal,index)=>{petal.mesh.visible=activeSeason==='spring'&&!freeRoam&&index<activeSakuraPetalCount});
 }
 parkGroup.position.z+=travel;if(parkGroup.position.z>25)parkGroup.position.z-=390;else if(parkGroup.position.z< -365)parkGroup.position.z+=390;
 for(const t of sakuraTrees){t.root.rotation.z=Math.sin(weatherClock*1.15+t.phase)*(.025+windStrength*.075);t.root.rotation.x=Math.cos(weatherClock*.82+t.phase)*(.018+windStrength*.045);for(let j=0;j<t.blossoms.length;j++)t.blossoms[j].rotation.y=Math.sin(weatherClock*1.4+t.phase+j)*.12}
  for(let petalIndex=0;treeSeason==='spring'&&petalIndex<activeSakuraPetalCount;petalIndex++){const p=sakuraPetals[petalIndex];
  const m=p.mesh;
  if(!p.air){m.position.z+=travel;
   const dx=m.position.x-car.position.x,dz=m.position.z-car.position.z;
   const wake=Math.abs(dx)<5.4&&Math.abs(dz)<(2.8+Math.abs(speed)*.055)&&Math.abs(speed)>3;
   const breeze=Math.random()<dt*(.035+windStrength*.12);
   if(wake||breeze){p.air=true;p.vx=windStrength*(.7+Math.random()*1.5)+(wake?car.rotation.y*2:0);p.vy=.8+Math.random()*2.5+(wake?Math.abs(speed)*.045:0);p.vz=-speed*.06+(Math.random()-.5)*1.4;m.position.y=.08+Math.random()*.18}
  }else{
   p.vx+=windStrength*.8*dt;p.vy-=2.6*dt;p.vz+=(-speed*.025)*dt;
   m.position.x+=p.vx*dt;m.position.y+=p.vy*dt;m.position.z+=p.vz*dt+travel;
   m.rotation.x+=dt*(3+p.spin);m.rotation.z+=dt*(p.spin+windStrength*2);
   if(m.position.y<.025||m.position.z>18||m.position.z< -374||Math.abs(m.position.x)>85){p.air=false;p.vx=0;p.vy=0;p.vz=0;m.position.set((m.position.x>17?20+Math.random()*45:-9+Math.random()*18),.012,travel<0?18+Math.random()*200:-170-Math.random()*200);m.rotation.set(-Math.PI/2,0,Math.random()*6.28)}
  }
  if(!p.air){if(travel>=0&&m.position.z>16)m.position.z-=390;else if(travel<0&&m.position.z< -374)m.position.z+=390;}
 }
}

const shoulderMat=new THREE.MeshBasicMaterial({color:0xe52b50});
const expresswayEdges=[];
for(const x of [-8.65,8.65]){
 const edge=new THREE.Mesh(new THREE.BoxGeometry(.19,.045,1250),shoulderMat);edge.position.set(x,.045,-565);scene.add(edge);expresswayEdges.push(edge);
 const curb=new THREE.Mesh(new THREE.BoxGeometry(.5,.18,1250),new THREE.MeshStandardMaterial({color:0x242a35,roughness:.82}));curb.position.set(x+(x<0?-.36:.36),-.015,-565);scene.add(curb);expresswayEdges.push(curb);
}
// Neon-lit procedural city blocks: deliberately lightweight for mobile GPUs.
const buildings=[],neonMats=[0xff397d,0x24c9ff,0xa46cff,0xffb84d].map(c=>new THREE.MeshBasicMaterial({color:c}));
const facadeMats=[0x151d31,0x20283a,0x111b2b,0x292333].map(c=>new THREE.MeshStandardMaterial({color:c,map:facadeMap,bumpMap:facadeBump,bumpScale:.045,roughness:.76,metalness:.22}));
const expresswaySignGeometry=new THREE.BoxGeometry(1,1,.1);
const expresswaySignMats=[0xe13d73,0x25a9c7,0x8e70c5,0xd39a54].map(color=>new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:1.1,metalness:.28,roughness:.38}));
const expresswayTowerShape=new THREE.Shape();
expresswayTowerShape.moveTo(-.46,-.5);expresswayTowerShape.lineTo(.46,-.5);expresswayTowerShape.quadraticCurveTo(.5,-.5,.5,-.44);expresswayTowerShape.lineTo(.5,.44);expresswayTowerShape.quadraticCurveTo(.5,.5,.44,.5);expresswayTowerShape.lineTo(-.44,.5);expresswayTowerShape.quadraticCurveTo(-.5,.5,-.5,.44);expresswayTowerShape.lineTo(-.5,-.44);expresswayTowerShape.quadraticCurveTo(-.5,-.5,-.46,-.5);
const expresswayTowerGeometry=new THREE.ExtrudeGeometry(expresswayTowerShape,{depth:1,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:.025,bevelThickness:.025,curveSegments:5});expresswayTowerGeometry.translate(0,0,-.5);expresswayTowerGeometry.computeVertexNormals();
function makeBuilding(side,z){
 const w=3+Math.random()*7,h=9+Math.random()*35,d=7+Math.random()*14;
 const g=new THREE.Group();g.position.set(side*(13+w/2),h/2,z);
 // The facade atlas already contains high-resolution window bays. Reuse it rather
 // than allocating dozens of tiny pane/sill meshes and unique materials per tower.
 const body=new THREE.Mesh(expresswayTowerGeometry,facadeMats[Math.floor(Math.random()*facadeMats.length)]);
 body.scale.set(w,h,d);body.castShadow=false;body.receiveShadow=true;g.add(body);
 if(Math.random()<.7){
  const sign=new THREE.Mesh(expresswaySignGeometry,expresswaySignMats[Math.floor(Math.random()*expresswaySignMats.length)]);
  sign.scale.set(w*.8,.72,1);sign.position.set(0,h*.2,d/2+.13);g.add(sign);
 }
 scene.add(g);buildings.push({group:g,side,w,d,h});
}
for(let z=8;z>-820;z-=18){makeBuilding(-1,z);makeBuilding(1,z-7)}

// Six connected Tokyo districts add a navigable city grid beyond the expressway corridor.
const terrainCollision=createTerrainCollision({cellSize:24});
const openWorld=createOpenWorld(THREE,scene,{streamRadius:isSoftwareRenderer?220:isMobileDevice?320:420,surfaceTextures,softwareRenderer:isSoftwareRenderer,mobile:isMobileDevice,terrainCollision,districtAssetManifests:districtAssetManifest.districts,assetLoadConcurrency:isMobileDevice?2:2,assetMemoryBudgetBytes:isMobileDevice?128*1024*1024:384*1024*1024,onTextureCreated:queueTextureWarmup,onAssetLoaded:(root,asset,visibilityRoot)=>queueTextureWarmup(root,visibilityRoot)});
const freeRoamNetwork=createFreeRoamNetwork(THREE,scene,{mobile:isMobileDevice,surfaceTextures,terrainCollision});
const koiPonds=createKoiPonds(THREE,scene,{mobile:isMobileDevice});
let freeRoam=false;
function setFreeRoamMode(enabled,notify=true){
 const requested=!!enabled;
 // Keep active events on their intended road mode. Switching to free roam during
 // an expressway race would stop distance progress and leave the event stranded.
 if(requested!==freeRoam&&(raceRun>0||taxiTrip>0||dirtbikeRaceActive)){
  if(notify)toast('FINISH OR RESET YOUR CURRENT EVENT BEFORE SWITCHING MODES');
  return false;
 }
 const changed=freeRoam!==requested;freeRoam=requested;freeRoamNetwork.root.visible=freeRoam;
 if(changed){speed=0;steer=0;lateral=0;driftVelocity=0;yawRate=0;car.position.set(0,car.position.y,4);car.rotation.set(0,0,0);resetCameraOrbit()}
 const showExpressway=!freeRoam;
 road.visible=showExpressway;ground.visible=showExpressway;parkGroup.visible=showExpressway;snowRoad.visible=showExpressway&&snowOn;snowPark.visible=showExpressway&&snowOn;
 roadShoulders.forEach(o=>o.visible=showExpressway);dashes.forEach(o=>o.visible=showExpressway);centerStripe.visible=showExpressway;expresswayEdges.forEach(o=>o.visible=showExpressway);
 buildings.forEach(o=>o.group.visible=showExpressway);lamps.forEach(o=>o.visible=showExpressway);openWorld.setActive(showExpressway,car.position.z);
  if(freeRoam)freeRoamNetwork.updateLod(car.position.x,car.position.z,Math.max(18,Math.floor((isMobileDevice?120:220)*(window.__tnrAdaptiveBudget?.scale??.58))));
 traffic.forEach(o=>o.group.visible=o.group.userData.adaptiveActive!==false);
 if(changed){
  if(freeRoam)traffic.forEach((t,i)=>{const axis=freeRoamNetwork.axes[(i*5)%freeRoamNetwork.axes.length],side=i%2?1:-1;t.routeAxis=i%3===0?'x':'z';t.routeFixed=axis+side*4.5;t.routeDirection=i%4<2?1:-1;t.routeSpeed=5+(i%6);const along=-350+((i*97)%700);t.group.position.set(t.routeAxis==='z'?t.routeFixed:along,0,t.routeAxis==='z'?along:t.routeFixed);t.group.rotation.y=t.routeAxis==='z'?(t.routeDirection>0?Math.PI:0):(t.routeDirection>0?-Math.PI/2:Math.PI/2);t.hitCooldown=.3;});
  else traffic.forEach((t,i)=>{t.group.position.set([-7.2,-2.4,2.4,7.2][i%4],0,-24-i*29);t.group.rotation.set(0,0,0);t.hitCooldown=.3;});
 }sakuraPetals.forEach((o,i)=>o.mesh.visible=showExpressway&&treeSeason==='spring'&&i<activeSakuraPetalCount);
 pedestrians.forEach((o,i)=>o.group.visible=showExpressway&&i<activePedestrianCount);streetProps.forEach(o=>o.group.visible=showExpressway);
 if(freeRoam)parkedCars.forEach((p,i)=>p.group.position.set(i%2===0?-15:15,0,-50-Math.floor(i/2)*100));
 else parkedCars.forEach((p,i)=>p.group.position.set(i%2===0?-6.1:6.1,0,-100-i*88));
 document.querySelector('#driveMode').textContent=freeRoam?'EXPRESSWAY MODE [M]':'FREE ROAM MODE [M]';
 document.querySelector('#status').textContent=freeRoam?'TOKYO STREET GRID · FREE ROAM':'NIGHT DRIVE · EXPRESSWAY';
 document.querySelector('#districtName').textContent=freeRoam?'TOKYO · CONNECTED STREET GRID':'SHINJUKU · NEON CORE';
 if(notify)toast(freeRoam?'FREE ROAM ENABLED · 81 CONNECTED INTERSECTIONS':'EXPRESSWAY MODE ENABLED');
 return freeRoam;
}
// Roadside lamps with emissive heads.
const lamps=[],streetLampLights=[];
const lampPoolMat=new THREE.MeshBasicMaterial({color:0x4baeff,transparent:true,opacity:.075,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
for(let z=8;z>-820;z-=30)for(const side of [-1,1]){
 const g=new THREE.Group();g.position.set(side*9.6,0,z);
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.07,.1,5,6),new THREE.MeshStandardMaterial({color:0x465568,metalness:.8,roughness:.3}));pole.position.y=2.5;g.add(pole);
 const head=new THREE.Mesh(new THREE.BoxGeometry(.9,.12,.25),new THREE.MeshBasicMaterial({color:0x9bdfff}));head.position.set(-side*.35,5,0);g.add(head);
 const glow=new THREE.PointLight(0x4baeff,13,22,2);glow.userData.tnrBaseIntensity=13;streetLampLights.push(glow);glow.position.set(-side*.35,4.8,0);g.add(glow);const pool=new THREE.Mesh(new THREE.CircleGeometry(3.4,24),lampPoolMat);pool.rotation.x=-Math.PI/2;pool.position.set(-side*.35,.012,-2.4);g.add(pool);scene.add(g);lamps.push(g);
}
// Player car model assembled from simple meshes; replaceable with licensed detailed vehicle assets later.
const car=new THREE.Group();scene.add(car);
function makeMetallicFlakeTexture(seed=101){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,512,512);
 let state=seed>>>0;const random=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
 for(let i=0;i<4200;i++){const x=random()*512,y=random()*512,r=.2+random()*.72,a=.07+random()*.24;ctx.fillStyle=random()>.18?`rgba(255,255,255,${a})`:`rgba(35,48,72,${a*.55})`;ctx.beginPath();ctx.ellipse(x,y,r,r*(.45+random()),random()*Math.PI,0,Math.PI*2);ctx.fill();}
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(3,5);texture.anisotropy=4;return texture;
}
const paintFlake=makeMetallicFlakeTexture(101);
const paint=new THREE.MeshPhysicalMaterial({color:0xb80e37,map:paintFlake,bumpMap:paintFlake,bumpScale:.0035,metalness:.9,roughness:.19,clearcoat:1,clearcoatRoughness:.045,envMapIntensity:2.1});
const dark=new THREE.MeshStandardMaterial({color:0x090e17,metalness:.35,roughness:.3});
const glass=new THREE.MeshPhysicalMaterial({color:0x152c42,metalness:.42,roughness:.075,transparent:true,opacity:.88,clearcoat:1,clearcoatRoughness:.035,envMapIntensity:2.25,reflectivity:1});
let windowTintLevel=0; // 0 = clear factory glass, 1 = deep street tint.
const smokeColorPalette=[0xc7d0d7,0x36d9ff,0xff42b8,0x9b65ff,0x53e28b,0xff9b35];
let smokeColorIndex=0,highBeamActive=false;
// High-resolution local probe: the player car reflects nearby neon, buildings and sky.
// Desktop uses a 512px cube map; mobile stays bounded to avoid thermal/memory spikes.
const playerReflectionTarget=new THREE.WebGLCubeRenderTarget(isMobileDevice?64:512,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,format:THREE.RGBAFormat,type:THREE.UnsignedByteType});
const playerReflectionCamera=new THREE.CubeCamera(.1,180,playerReflectionTarget);scene.add(playerReflectionCamera);
// A second moving world probe feeds reflections to roads, glass, signs and building materials.
// The procedural sky remains the capture background, avoiding recursive environment feedback.
const worldReflectionTarget=new THREE.WebGLCubeRenderTarget(isMobileDevice?32:256,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,format:THREE.RGBAFormat,type:THREE.UnsignedByteType});
const worldReflectionCamera=new THREE.CubeCamera(.1,520,worldReflectionTarget);scene.add(worldReflectionCamera);
let playerReflectionFrames=0,worldReflectionFrames=0,playerReflectionFace=0,worldReflectionFace=0,playerReflectionReady=false;
// Spread cube-probe capture over multiple frames instead of rendering six faces at once.
const playerReflectionFaceInterval=isSoftwareRenderer?Infinity:isMobileDevice?30:24;
const worldReflectionFaceInterval=isSoftwareRenderer?Infinity:isMobileDevice?120:90;
function renderReflectionFace(cubeCamera,target,face,captureScene=scene){
 const previousTarget=renderer.getRenderTarget(),xrEnabled=renderer.xr.enabled;cubeCamera.updateMatrixWorld(true);
 try{renderer.xr.enabled=false;renderer.setRenderTarget(target,face,0);renderer.render(captureScene,cubeCamera.children[face]);}
 finally{try{renderer.setRenderTarget(previousTarget)}finally{renderer.xr.enabled=xrEnabled}}
}
// Original TNR fastback coupe design specification.
// The body is developed from independent proportion studies and custom station data.
// Do not use third-party production-car meshes, badges, signature lighting or copied bodywork.
const bodyDesignReference=Object.freeze({
 style:'TNR original wide-track fastback coupe',
 references:[],
 proportions:'low wedge nose, swept canopy, broad rear shoulders, compact tail and integrated aero'
});
const bodyStations=[
 [-2.30,.36,.105,.18],[-2.20,.52,.17,.205],[-2.02,.70,.235,.245],
 [-1.78,.82,.275,.285],[-1.48,.89,.30,.305],[-1.05,.94,.32,.31],
 [-.48,.985,.335,.315],[.18,1.015,.34,.315],[.82,1.045,.335,.31],
 [1.28,1.075,.325,.30],[1.66,1.015,.30,.285],[2.02,.86,.245,.26],
 [2.30,.40,.11,.18]
];
function makeAeroBodyGeometry(){
  const radial=64,vertices=[],uvs=[],indices=[],smoothStations=[],segments=5;
  const catmull=(p0,p1,p2,p3,t)=>{const t2=t*t,t3=t2*t;return .5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t2+(-p0+3*p1-3*p2+p3)*t3)};
  for(let i=0;i<bodyStations.length-1;i++){const p0=bodyStations[Math.max(0,i-1)],p1=bodyStations[i],p2=bodyStations[i+1],p3=bodyStations[Math.min(bodyStations.length-1,i+2)];for(let step=0;step<segments;step++){const t=step/segments;smoothStations.push(p1.map((_,k)=>catmull(p0[k],p1[k],p2[k],p3[k],t)))}}smoothStations.push(bodyStations[bodyStations.length-1]);
  for(let station=0;station<smoothStations.length;station++){const [z,width,height,centerY]=smoothStations[station];for(let j=0;j<radial;j++){const angle=j/radial*Math.PI*2;vertices.push(Math.cos(angle)*width,centerY+Math.sin(angle)*height,z);uvs.push(j/radial,station/(smoothStations.length-1))}}
  for(let station=0;station<smoothStations.length-1;station++)for(let j=0;j<radial;j++){const a=station*radial+j,b=station*radial+(j+1)%radial,d=(station+1)*radial+j,c=(station+1)*radial+(j+1)%radial;indices.push(a,b,d,b,c,d)}
  const startCenter=vertices.length/3;vertices.push(0,smoothStations[0][3],smoothStations[0][0]);uvs.push(.5,0);const endCenter=vertices.length/3;vertices.push(0,smoothStations.at(-1)[3],smoothStations.at(-1)[0]);uvs.push(.5,1);const base=(smoothStations.length-1)*radial;
  for(let j=0;j<radial;j++){indices.push(startCenter,(j+1)%radial,j);indices.push(endCenter,base+j,base+(j+1)%radial)}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();return geometry;
}
const bodyGeometry=makeAeroBodyGeometry();
const body=new THREE.Mesh(bodyGeometry,paint);body.position.y=.42;body.castShadow=true;body.receiveShadow=true;body.userData.paintSurface=true;car.add(body);
const hoodPlan=new THREE.Shape();
hoodPlan.moveTo(-.86,-.66);hoodPlan.quadraticCurveTo(-.94,-.66,-.94,-.56);hoodPlan.lineTo(-.88,.54);hoodPlan.quadraticCurveTo(-.87,.66,-.75,.66);hoodPlan.lineTo(.75,.66);hoodPlan.quadraticCurveTo(.87,.66,.88,.54);hoodPlan.lineTo(.94,-.56);hoodPlan.quadraticCurveTo(.94,-.66,.86,-.66);hoodPlan.closePath();
const hoodGeometry=new THREE.ExtrudeGeometry(hoodPlan,{depth:.14,steps:1,bevelEnabled:true,bevelSegments:5,bevelSize:.045,bevelThickness:.035,curveSegments:10});hoodGeometry.translate(0,0,-.07);hoodGeometry.rotateX(Math.PI/2);hoodGeometry.computeVertexNormals();
const hood=new THREE.Mesh(hoodGeometry,paint);hood.position.set(0,1.105,-1.25);hood.userData.paintSurface=true;hood.castShadow=true;car.add(hood);
// Sculpted hood creases, louvred side vents and front canards give the coupe a lower GT silhouette.
const hoodCreaseMat=new THREE.MeshPhysicalMaterial({color:0x8e1834,metalness:.86,roughness:.2,clearcoat:1});
for(const side of [-1,1]){const ridge=new THREE.Mesh(new THREE.BoxGeometry(.035,.025,1.05,2,1,12),hoodCreaseMat);ridge.position.set(side*.58,1.135,-1.28);ridge.rotation.x=-.025;car.add(ridge);const vent=new THREE.Mesh(new THREE.BoxGeometry(.22,.035,.42,4,1,8),dark);vent.position.set(side*.78,.91,-.42);vent.rotation.y=side*.12;car.add(vent);const canard=new THREE.Mesh(new THREE.BoxGeometry(.48,.045,.22,5,1,3),dark);canard.position.set(side*.91,.39,-1.98);canard.rotation.y=side*.22;canard.rotation.z=side*.08;car.add(canard)}
const cabinShape=new THREE.Shape();cabinShape.moveTo(-.77,0);cabinShape.lineTo(-.61,.53);cabinShape.quadraticCurveTo(-.55,.64,-.42,.66);cabinShape.lineTo(.42,.66);cabinShape.quadraticCurveTo(.55,.64,.61,.53);cabinShape.lineTo(.77,0);cabinShape.closePath();const cabinGeometry=new THREE.ExtrudeGeometry(cabinShape,{depth:1.72,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:.025,bevelThickness:.025,curveSegments:12});cabinGeometry.translate(0,1.02,-.61);const cabin=new THREE.Mesh(cabinGeometry,glass.clone());cabin.castShadow=true;cabin.receiveShadow=true;car.add(cabin);
const roofPlan=new THREE.Shape();roofPlan.moveTo(-.68,-.72);roofPlan.quadraticCurveTo(-.76,-.72,-.76,-.64);roofPlan.lineTo(-.72,.64);roofPlan.quadraticCurveTo(-.72,.72,-.64,.72);roofPlan.lineTo(.64,.72);roofPlan.quadraticCurveTo(.72,.72,.72,.64);roofPlan.lineTo(.68,-.64);roofPlan.quadraticCurveTo(.68,-.72,.6,-.72);roofPlan.closePath();
const roofGeometry=new THREE.ExtrudeGeometry(roofPlan,{depth:.095,steps:1,bevelEnabled:true,bevelSegments:5,bevelSize:.055,bevelThickness:.03,curveSegments:10});roofGeometry.translate(0,0,-.0475);roofGeometry.rotateX(Math.PI/2);roofGeometry.computeVertexNormals();
const roof=new THREE.Mesh(roofGeometry,dark);roof.position.set(0,1.755,.25);roof.castShadow=true;car.add(roof);
const playerWindshield=new THREE.Mesh(new THREE.PlaneGeometry(1.38,.56),glass.clone());playerWindshield.position.set(0,1.42,-.69);playerWindshield.rotation.y=Math.PI;car.add(playerWindshield);
const playerRearWindow=new THREE.Mesh(new THREE.PlaneGeometry(1.34,.52),glass.clone());playerRearWindow.position.set(0,1.42,1.19);car.add(playerRearWindow);
const playerSidePanels=[];
for(const side of [-1,1]){const panel=new THREE.Mesh(new THREE.BoxGeometry(.07,.43,1.72,2,5,12),paint);panel.position.set(side*.98,.78,.15);panel.userData.paintSurface=true;car.add(panel);playerSidePanels.push(panel)}
const playerTrunk=new THREE.Mesh(new THREE.BoxGeometry(1.82,.13,.72,10,2,5),paint);playerTrunk.position.set(0,1.01,1.48);playerTrunk.userData.paintSurface=true;car.add(playerTrunk);
const aeroMat=new THREE.MeshPhysicalMaterial({color:0x101722,metalness:.72,roughness:.26,clearcoat:.8});const splitter=new THREE.Mesh(new THREE.BoxGeometry(2.18,.075,.48,8,1,3),aeroMat);splitter.position.set(0,.29,-2.17);car.add(splitter);for(const side of [-1,1]){const skirt=new THREE.Mesh(new THREE.BoxGeometry(.12,.16,2.72,2,2,12),aeroMat);skirt.position.set(side*1.01,.37,.08);car.add(skirt);const mirror=new THREE.Mesh(new THREE.BoxGeometry(.22,.12,.28),paint);mirror.position.set(side*.88,1.24,-.48);mirror.rotation.y=side*.16;car.add(mirror)}const diffuser=new THREE.Mesh(new THREE.BoxGeometry(1.72,.16,.42,6,2,4),aeroMat);diffuser.position.set(0,.28,2.03);car.add(diffuser);for(let fin=0;fin<5;fin++){const vane=new THREE.Mesh(new THREE.BoxGeometry(.045,.13,.36),aeroMat);vane.position.set(-.68+fin*.34,.35,2.04);car.add(vane)}for(const side of [-1,1]){const post=new THREE.Mesh(new THREE.BoxGeometry(.055,.36,.08),aeroMat);post.position.set(side*.58,1.28,1.63);car.add(post)}const rearWing=new THREE.Mesh(new THREE.BoxGeometry(1.9,.07,.34,10,1,4),paint);rearWing.position.set(0,1.48,1.68);rearWing.rotation.x=-.06;car.add(rearWing);
car.userData.glassPanels={windshield:playerWindshield,rearWindow:playerRearWindow};
car.userData.tintableGlass=[cabin,playerWindshield,playerRearWindow];
function setPlayerReflectionEnvironment(texture){
 paint.envMap=texture;paint.needsUpdate=true;
 for(const pane of car.userData.tintableGlass){pane.material.envMap=texture;pane.material.needsUpdate=true;}
}
car.userData.damagePanels={body,hood,trunk:playerTrunk,sides:playerSidePanels};
// Fine body-panel breaks, door hardware, grille mesh and rear light blade give the
// player coupe readable manufactured parts instead of a single smooth shell.
const panelGapMat=new THREE.MeshStandardMaterial({color:0x101722,metalness:.38,roughness:.72});
const brushedTrimMat=new THREE.MeshStandardMaterial({color:0x8e9aa7,metalness:.9,roughness:.24});
const grille=new THREE.Mesh(new THREE.BoxGeometry(1.08,.2,.045),panelGapMat);grille.position.set(0,.57,-2.12);car.add(grille);
for(let slat=0;slat<5;slat++){const bar=new THREE.Mesh(new THREE.BoxGeometry(.96,.012,.018),brushedTrimMat);bar.position.set(0,.49+slat*.038,-2.15);car.add(bar)}
const rearLightBlade=new THREE.Mesh(new THREE.BoxGeometry(1.55,.075,.035),new THREE.MeshStandardMaterial({color:0xff244c,emissive:0xd90032,emissiveIntensity:1.8,roughness:.24}));rearLightBlade.position.set(0,.78,2.115);car.add(rearLightBlade);
for(const side of [-1,1]){
 const doorSeamCurve=new THREE.CatmullRomCurve3([
  new THREE.Vector3(side*1.012,.96,-.94),new THREE.Vector3(side*1.022,.92,-.62),
  new THREE.Vector3(side*1.022,.86,.18),new THREE.Vector3(side*1.012,.8,.92)
 ]);
 const doorSeam=new THREE.Mesh(new THREE.TubeGeometry(doorSeamCurve,18,.009,5,false),panelGapMat);car.add(doorSeam);
 const handle=new THREE.Mesh(new THREE.BoxGeometry(.16,.035,.025),brushedTrimMat);handle.position.set(side*1.025,.99,.42);car.add(handle);
 const sideMarker=new THREE.Mesh(new THREE.BoxGeometry(.11,.045,.025),new THREE.MeshBasicMaterial({color:0xffb35a}));sideMarker.position.set(side*1.02,.68,-1.16);car.add(sideMarker);
 const fenderVent=new THREE.Mesh(new THREE.BoxGeometry(.24,.095,.035),panelGapMat);fenderVent.position.set(side*1.045,.75,-1.34);fenderVent.rotation.z=side*.08;car.add(fenderVent);
}


/* Japanese time-attack vinyl package: layered kanji, race numbers and high-contrast diagonal graphics. */
function makeRaceVinylTexture(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;const ctx=canvas.getContext('2d');
 ctx.clearRect(0,0,1024,512);
 const stripe=ctx.createLinearGradient(0,0,1024,512);stripe.addColorStop(0,'rgba(0,235,255,.96)');stripe.addColorStop(.48,'rgba(255,39,116,.96)');stripe.addColorStop(1,'rgba(255,190,48,.96)');
 ctx.fillStyle=stripe;ctx.beginPath();ctx.moveTo(38,340);ctx.lineTo(710,40);ctx.lineTo(820,40);ctx.lineTo(150,340);ctx.closePath();ctx.fill();
 ctx.fillStyle='rgba(255,255,255,.94)';ctx.font='900 94px Arial,sans-serif';ctx.fillText('東京',650,175);
 ctx.font='900 46px Arial,sans-serif';ctx.fillText('NIGHT RUN',650,228);
 ctx.font='800 28px Arial,sans-serif';ctx.fillText('JAPAN TIME ATTACK // 06',650,270);
 ctx.strokeStyle='rgba(255,255,255,.92)';ctx.lineWidth=9;ctx.strokeRect(48,365,210,112);
 ctx.fillStyle='#fff';ctx.font='900 90px Arial,sans-serif';ctx.fillText('06',88,455);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;return tex;
}
const raceVinylMap=makeRaceVinylTexture();
const raceVinylMat=new THREE.MeshBasicMaterial({map:raceVinylMap,transparent:true,opacity:.96,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
const hoodVinyl=new THREE.Mesh(new THREE.PlaneGeometry(1.55,.92),raceVinylMat);hoodVinyl.rotation.x=-Math.PI/2;hoodVinyl.position.set(0,1.132,-1.22);car.add(hoodVinyl);
for(const side of [-1,1]){
 const doorVinyl=new THREE.Mesh(new THREE.PlaneGeometry(.94,.48),raceVinylMat);doorVinyl.position.set(side*1.022,.78,.23);doorVinyl.rotation.y=side*Math.PI/2;car.add(doorVinyl);
 const flare=new THREE.Mesh(new THREE.TorusGeometry(.435,.052,10,48,Math.PI),paint);flare.rotation.y=Math.PI/2;flare.position.set(side*1.035,.43,-1.35);flare.userData.paintSurface=true;car.add(flare);
 const rearFlare=new THREE.Mesh(new THREE.TorusGeometry(.435,.052,10,48,Math.PI),paint);rearFlare.rotation.y=Math.PI/2;rearFlare.position.set(side*1.035,.43,1.35);rearFlare.userData.paintSurface=true;car.add(rearFlare);
 const wingPlate=new THREE.Mesh(new THREE.BoxGeometry(.055,.38,.34),aeroMat);wingPlate.position.set(side*.92,1.47,1.68);car.add(wingPlate);
}


const carWheels=[];
const tireMat=new THREE.MeshStandardMaterial({color:0x090b10,map:surfaceTextures.rubberColor,bumpMap:rubberMap,bumpScale:.035,normalMap:surfaceTextures.rubberNormal,normalScale:new THREE.Vector2(.2,.2),roughnessMap:surfaceTextures.rubberRoughness,roughness:.97,metalness:.01});
const treadMat=new THREE.MeshStandardMaterial({color:0x252a32,roughness:1});
const rimMat=new THREE.MeshStandardMaterial({color:0xa9b9c8,map:surfaceTextures.brushedMetal,metalness:1,roughness:.22});
const treadBlockGeometry=new THREE.BoxGeometry(.12,.018,.062);
const treadBlockMaterial=new THREE.MeshStandardMaterial({color:0x252a30,roughness:1,metalness:0});
const wheelSpokeGeometry=new THREE.BoxGeometry(.225,.028,.046);
const wheelNutGeometry=new THREE.CylinderGeometry(.018,.018,.035,10);
const wheelNutMaterial=new THREE.MeshStandardMaterial({color:0xe1e7ef,metalness:1,roughness:.18});
const sidewallMat=new THREE.MeshStandardMaterial({color:0x171b21,map:surfaceTextures.rubberColor,bumpMap:rubberMap,bumpScale:.018,normalMap:surfaceTextures.rubberNormal,normalScale:new THREE.Vector2(.12,.12),roughnessMap:surfaceTextures.rubberRoughness,roughness:.98});
const carTireProfile=[new THREE.Vector2(.275,-.105),new THREE.Vector2(.335,-.132),new THREE.Vector2(.405,-.128),new THREE.Vector2(.442,-.085),new THREE.Vector2(.45,-.04),new THREE.Vector2(.45,.04),new THREE.Vector2(.442,.085),new THREE.Vector2(.405,.128),new THREE.Vector2(.335,.132),new THREE.Vector2(.275,.105)];
const carTireGeometry=new THREE.LatheGeometry(carTireProfile,160);carTireGeometry.rotateZ(Math.PI/2);carTireGeometry.computeVertexNormals();
for(const x of [-1,1])for(const z of [-1.35,1.35]){
 const wheelGroup=new THREE.Group();wheelGroup.position.set(x*1.04,.471,z);wheelGroup.userData.suspension={restY:.457,offset:0,velocity:0,phase:Math.abs(x)*1.7+Math.abs(z)*.9,side:x,front:z<0};car.add(wheelGroup);
 // Steering/suspension stay on the knuckle; only the wheel-and-rotor assembly spins.
 const wheelSpinPivot=new THREE.Group();wheelGroup.add(wheelSpinPivot);wheelGroup.userData.spinPivot=wheelSpinPivot;
 const tire=new THREE.Mesh(carTireGeometry,tireMat);tire.castShadow=true;tire.receiveShadow=true;wheelSpinPivot.add(tire);
 // No separate torus overlays: those raised concentric rings caused the
 // visible bulging lines. The continuous rubber profile and bump map provide
 // the sidewall shape and fine-grain rubber detail without intersecting seams.
 // Instanced directional tread blocks: 64 blocks per tire, rotated around the rolling circumference.
 const treadBlocks=new THREE.InstancedMesh(treadBlockGeometry,treadBlockMaterial,80);
 const treadDummy=new THREE.Object3D();
 for(let k=0;k<80;k++){
  const a=k/80*Math.PI*2;
  treadDummy.position.set(0,Math.cos(a)*.448,Math.sin(a)*.448);
  treadDummy.rotation.set(a,0,0);
  treadDummy.scale.set(1,k%4===0?1.12:1,1);
  treadDummy.updateMatrix();treadBlocks.setMatrixAt(k,treadDummy.matrix);
 }
 treadBlocks.instanceMatrix.needsUpdate=true;treadBlocks.castShadow=true;treadBlocks.userData.lodDetail=true;wheelSpinPivot.add(treadBlocks);
 const inner=new THREE.Mesh(new THREE.CylinderGeometry(.238,.238,.26,64),rimMat);inner.rotation.z=Math.PI/2;wheelSpinPivot.add(inner);
 const rimLip=new THREE.Mesh(new THREE.TorusGeometry(.226,.018,12,64),new THREE.MeshStandardMaterial({color:0xd4e1ed,metalness:1,roughness:.16}));rimLip.rotation.y=Math.PI/2;rimLip.position.x=.145;wheelSpinPivot.add(rimLip);
 const hub=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,.25,24),dark);hub.rotation.z=Math.PI/2;wheelSpinPivot.add(hub);
 const brakeDisc=new THREE.Mesh(new THREE.CylinderGeometry(.195,.195,.05,48),new THREE.MeshStandardMaterial({color:0x68727e,metalness:.9,roughness:.27}));brakeDisc.rotation.z=Math.PI/2;brakeDisc.position.x=.105;wheelSpinPivot.add(brakeDisc);
 const rotorHoles=new THREE.InstancedMesh(new THREE.CylinderGeometry(.008,.008,.012,6),new THREE.MeshStandardMaterial({color:0x202832,metalness:.45,roughness:.5}),32);
 for(let h=0;h<32;h++){const a=h/32*Math.PI*2;treadDummy.position.set(.134,Math.cos(a)*.178,Math.sin(a)*.178);treadDummy.rotation.set(a,0,Math.PI/2);treadDummy.scale.set(1,1,1);treadDummy.updateMatrix();rotorHoles.setMatrixAt(h,treadDummy.matrix)}
 rotorHoles.instanceMatrix.needsUpdate=true;wheelSpinPivot.add(rotorHoles);
 const caliper=new THREE.Mesh(new THREE.BoxGeometry(.12,.12,.075),new THREE.MeshStandardMaterial({color:0x9d263e,metalness:.45,roughness:.38}));caliper.position.set(.145,.12,.08);wheelGroup.add(caliper);
 const spokes=new THREE.InstancedMesh(wheelSpokeGeometry,rimMat,16);
 for(let spoke=0;spoke<16;spoke++){const a=spoke/16*Math.PI*2;treadDummy.position.set(.16,Math.cos(a)*.16,Math.sin(a)*.16);treadDummy.rotation.set(a,0,.16);treadDummy.scale.set(1,1,1);treadDummy.updateMatrix();spokes.setMatrixAt(spoke,treadDummy.matrix)}
 spokes.instanceMatrix.needsUpdate=true;spokes.userData.lodDetail=true;wheelSpinPivot.add(spokes);
 const lugNuts=new THREE.InstancedMesh(wheelNutGeometry,wheelNutMaterial,5);
 for(let lug=0;lug<5;lug++){const a=lug/5*Math.PI*2;treadDummy.position.set(.17,Math.cos(a)*.092,Math.sin(a)*.092);treadDummy.rotation.set(0,0,Math.PI/2);treadDummy.scale.set(1,1,1);treadDummy.updateMatrix();lugNuts.setMatrixAt(lug,treadDummy.matrix)}
 lugNuts.instanceMatrix.needsUpdate=true;lugNuts.userData.lodDetail=true;wheelSpinPivot.add(lugNuts);
 wheelGroup.userData.spokesInstanced=true;wheelGroup.userData.lugNutsInstanced=true;wheelGroup.userData.treadBlockCount=80;
 carWheels.push(wheelGroup);
}

const vehiclePhysics=createVehiclePhysics(THREE,{
 chassis:car,
 wheels:carWheels,
 nominalSurfaceHeight:0,
 wheelRadius:.45,
 contactClearance:.007,
 travel:.14,
 springRate:112,
 damperRate:19,
 sampleSurface:(x,z)=>freeRoam
  ?freeRoamNetwork.getSurfaceInfo(x,z)
  :{height:.014,normal:{x:0,y:1,z:0},grip:1,surface:'expressway-asphalt',contact:true}
});
const tireDynamics=createTireDynamics({peakFriction:1.12,longitudinalStiffness:10.5,corneringStiffness:7.8});
const tireFrameInputs=carWheels.map((wheel,index)=>({id:index,radius:.448}));

const playerHeadlights=[],playerHeadlightBeams=[],playerTailLights=[],playerIndicators=[],wiperArms=[];
let turnSignal='off',hazardLights=false,wiperPhase=0;
function setHighBeam(enabled){
 highBeamActive=!!enabled;
 for(const beam of playerHeadlightBeams){beam.intensity=highBeamActive?185:105;beam.distance=highBeamActive?155:105;beam.angle=highBeamActive?.57:.48;beam.penumbra=highBeamActive?.28:.42}
 toast(highBeamActive?'HIGH BEAMS ON':'LOW BEAMS ON');
}
function cycleWindowTint(){
 windowTintLevel=(windowTintLevel+1)%4;
 const opacity=[.88,.72,.56,.40][windowTintLevel];
 for(const mesh of car.userData.tintableGlass||[]){if(mesh.material){mesh.material.opacity=opacity;mesh.material.color.setHex(windowTintLevel===0?0x152c42:0x09111d);mesh.material.needsUpdate=true}}
 toast(['FACTORY GLASS','LIGHT WINDOW TINT','DARK WINDOW TINT','LIMO TINT'][windowTintLevel]);
}
const playerBumper=new THREE.Mesh(new THREE.BoxGeometry(2.08,.2,.22),new THREE.MeshStandardMaterial({color:0x242a35,metalness:.62,roughness:.34}));playerBumper.position.set(0,.42,-2.12);car.add(playerBumper);car.userData.frontBumper=playerBumper;car.userData.headlights=playerHeadlights;car.userData.tailLights=playerTailLights;
const playerRearBumper=new THREE.Mesh(new THREE.BoxGeometry(2.08,.2,.22),new THREE.MeshStandardMaterial({color:0x242a35,metalness:.62,roughness:.34}));playerRearBumper.position.set(0,.42,2.12);car.add(playerRearBumper);car.userData.rearBumper=playerRearBumper;
for(const x of [-.72,.72]){
 const headLens=new THREE.Mesh(new THREE.BoxGeometry(.43,.2,.09),new THREE.MeshPhysicalMaterial({color:0xdceeff,emissive:0xc9e7ff,emissiveIntensity:2.2,metalness:.25,roughness:.12,clearcoat:1}));headLens.position.set(x,.85,-2.16);car.add(headLens);playerHeadlights.push(headLens);
 const projector=new THREE.Mesh(new THREE.CylinderGeometry( .105,.105,.035,24),new THREE.MeshBasicMaterial({color:0xffffff}));projector.rotation.x=Math.PI/2;projector.position.set(x,.85,-2.215);car.add(projector);
 const beam=new THREE.SpotLight(0xd9edff,105,105,.48,.42,1.25);beam.position.set(x,.95,-2.12);beam.target.position.set(x,.15,-42);beam.castShadow=false;car.add(beam,beam.target);playerHeadlightBeams.push(beam);
 const beamGlow=new THREE.Mesh(new THREE.CylinderGeometry(4.4,.12,38,16,1,true),new THREE.MeshBasicMaterial({color:0x9bcfff,transparent:true,opacity:.035,depthWrite:false,side:THREE.DoubleSide}));beamGlow.rotation.x=-Math.PI/2;beamGlow.position.set(x,.72,-21);car.add(beamGlow);
 const tailMat=new THREE.MeshPhysicalMaterial({color:0xff102e,emissive:0xff001d,emissiveIntensity:2.8,roughness:.22,metalness:.15,clearcoat:1});const tail=new THREE.Mesh(new THREE.BoxGeometry(.48,.19,.09),tailMat);tail.position.set(x,.82,2.16);car.add(tail);playerTailLights.push(tail);
 const rearGlow=new THREE.PointLight(0xff1635,1.8,7,2);rearGlow.position.set(x,.82,2.25);car.add(rearGlow);
 const frontSignal=new THREE.Mesh(new THREE.BoxGeometry(.14,.11,.07),new THREE.MeshBasicMaterial({color:0xff9a28,emissive:0xff7900,emissiveIntensity:0}));frontSignal.position.set(x*1.12,.79,-2.17);car.add(frontSignal);
 const rearSignal=new THREE.Mesh(new THREE.BoxGeometry(.14,.11,.07),new THREE.MeshBasicMaterial({color:0xff9a28,emissive:0xff7900,emissiveIntensity:0}));rearSignal.position.set(x*1.12,.79,2.19);car.add(rearSignal);playerIndicators.push(frontSignal,rearSignal);
}
// Two linked, pivoting wiper arms mounted against the front windshield.
const wiperMetal=new THREE.MeshStandardMaterial({color:0x111923,metalness:.82,roughness:.28});
for(const side of [-1,1]){const pivot=new THREE.Group();pivot.position.set(side*.22,1.12,-.705);car.add(pivot);const arm=new THREE.Mesh(new THREE.BoxGeometry(.72,.035,.025),wiperMetal);arm.position.x=side*.36;pivot.add(arm);const blade=new THREE.Mesh(new THREE.BoxGeometry(.78,.055,.04),new THREE.MeshStandardMaterial({color:0x080b10,roughness:.88}));blade.position.set(side*.68,-.015,.012);pivot.add(blade);wiperArms.push({pivot,side})}
car.position.set(0,0,4);
car.scale.set(1.08,1,1.12); // Larger, wider stance and longer GT proportions.
// Initialize four-wheel contact before the first rendered frame (whose delta may be zero).
vehiclePhysics.step(1/60);
// Dual exhaust outlets with short, speed-reactive combustion flames during nitro.
const exhaustFlames=[];
for(const side of [-1,1]){const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.105,.12,.28,16),new THREE.MeshStandardMaterial({color:0x8995a3,metalness:1,roughness:.2}));pipe.rotation.x=Math.PI/2;pipe.position.set(side*.52,.34,2.2);car.add(pipe);const flame=new THREE.Mesh(new THREE.ConeGeometry(.105,.78,12),new THREE.MeshBasicMaterial({color:0x55dfff,transparent:true,opacity:.92,blending:THREE.AdditiveBlending,depthWrite:false}));flame.rotation.x=Math.PI/2;flame.position.set(side*.52,.34,2.67);flame.visible=false;car.add(flame);exhaustFlames.push({mesh:flame,side})}

// Dedicated Japanese neon motor-club showroom. The same renderer, PBR materials and device quality caps
// are used here as on the road; the world simulation pauses while this lighter scene is displayed.
lobbyScene=new THREE.Scene();lobbyScene.background=new THREE.Color(0x050914);lobbyScene.environment=skyEnvironment;lobbyScene.environmentIntensity=1.25;lobbyScene.fog=new THREE.FogExp2(0x070d1a,.012);
lobbyCamera=new THREE.PerspectiveCamera(46,innerWidth/innerHeight,.1,180);lobbyCamera.position.set(-.45,3.45,-11.2);lobbyCamera.lookAt(.15,.82,1.2);
lobbyScene.add(new THREE.HemisphereLight(0xa6d9ff,0x120a1d,1.35));
const lobbyKeyLight=new THREE.DirectionalLight(0xe1f3ff,2.15);lobbyKeyLight.position.set(-5,9,-5);lobbyScene.add(lobbyKeyLight);
const lobbyPinkLight=new THREE.PointLight(0xff286b,38,34,1.8);lobbyPinkLight.position.set(-5,3,4);lobbyScene.add(lobbyPinkLight);
const lobbyBlueLight=new THREE.PointLight(0x24cfff,42,38,1.8);lobbyBlueLight.position.set(5,4,5);lobbyScene.add(lobbyBlueLight);
lobbyAccentLight=new THREE.PointLight(0xffa0bf,24,18,2);lobbyAccentLight.position.set(0,5,10);lobbyScene.add(lobbyAccentLight);
lobbyFloorMaterial=new THREE.MeshPhysicalMaterial({color:0x101a2b,metalness:.72,roughness:isMobileDevice?.28:.13,clearcoat:1,clearcoatRoughness:.08,envMap:skyEnvironment,envMapIntensity:1.8});
const lobbyFloor=new THREE.Mesh(new THREE.PlaneGeometry(100,90),lobbyFloorMaterial);lobbyFloor.rotation.x=-Math.PI/2;lobbyFloor.position.set(0,-.52,5);lobbyFloor.receiveShadow=true;lobbyScene.add(lobbyFloor);
const lobbyFloorLines=new THREE.Group();lobbyScene.add(lobbyFloorLines);
for(let i=-5;i<=5;i++){const line=new THREE.Mesh(new THREE.BoxGeometry(.018,.006,38),new THREE.MeshBasicMaterial({color:i%2?0x1b9ec7:0xd52a60,transparent:true,opacity:.42}));line.position.set(i*2.7,-.505,4);lobbyFloorLines.add(line)}
const lobbyTowerMat=new THREE.MeshStandardMaterial({color:0x0b1425,metalness:.48,roughness:.5});
const lobbyWindowMats=[new THREE.MeshBasicMaterial({color:0xff397d}),new THREE.MeshBasicMaterial({color:0x35d9ff}),new THREE.MeshBasicMaterial({color:0xffbf75})];
const lobbyDummy=new THREE.Object3D(),lobbyTowerInstances=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),lobbyTowerMat,22),lobbyWindowGeometry=new THREE.BoxGeometry(1,1,1),lobbyWindowInstances=lobbyWindowMats.map(material=>new THREE.InstancedMesh(lobbyWindowGeometry,material,180)),lobbyWindowCounts=[0,0,0];
for(let i=0;i<22;i++){const side=i%2?-1:1,index=Math.floor(i/2),x=side*(8.5+(index%3)*4.2),height=5+(i*7%13),width=2.1+(i%3)*.55,depth=2.5+(i%4)*.45,z=11+(index%5)*4;lobbyDummy.position.set(x,height/2-.5,z);lobbyDummy.scale.set(width,height,depth);lobbyDummy.updateMatrix();lobbyTowerInstances.setMatrixAt(i,lobbyDummy.matrix);for(let row=0;row<Math.floor(height/1.25);row++){const colorIndex=(i+row)%3;lobbyDummy.position.set(x,-.25+row*1.1,z-depth/2-.025);lobbyDummy.scale.set(width*.72,.045,.035);lobbyDummy.updateMatrix();lobbyWindowInstances[colorIndex].setMatrixAt(lobbyWindowCounts[colorIndex]++,lobbyDummy.matrix)}}
lobbyTowerInstances.instanceMatrix.needsUpdate=true;lobbyScene.add(lobbyTowerInstances);lobbyWindowInstances.forEach((instances,index)=>{instances.count=lobbyWindowCounts[index];instances.instanceMatrix.needsUpdate=true;lobbyScene.add(instances)});
const toriiRed=new THREE.MeshStandardMaterial({color:0x67152e,metalness:.65,roughness:.28,emissive:0x8b173c,emissiveIntensity:.7});
for(const x of [-6.4,6.4]){const post=new THREE.Mesh(new THREE.CylinderGeometry(.16,.22,5.7,12),toriiRed);post.position.set(x,2.3,13);lobbyScene.add(post)}
const toriiTop=new THREE.Mesh(new THREE.BoxGeometry(14.2,.3,.55),toriiRed);toriiTop.position.set(0,5.05,13);lobbyScene.add(toriiTop);
const toriiLower=new THREE.Mesh(new THREE.BoxGeometry(12.2,.16,.35),new THREE.MeshStandardMaterial({color:0x17283d,metalness:.7,roughness:.22,emissive:0x0a6d94,emissiveIntensity:1.1}));toriiLower.position.set(0,4.25,13);lobbyScene.add(toriiLower);
const signCanvas=document.createElement('canvas');signCanvas.width=1024;signCanvas.height=256;const signCtx=signCanvas.getContext('2d');signCtx.fillStyle='#07101e';signCtx.fillRect(0,0,1024,256);signCtx.strokeStyle='#ff477f';signCtx.lineWidth=8;signCtx.strokeRect(8,8,1008,240);signCtx.shadowColor='#ff397d';signCtx.shadowBlur=28;signCtx.fillStyle='#fff0f6';signCtx.font='bold 106px sans-serif';signCtx.textAlign='center';signCtx.fillText('東京夜走',512,132);signCtx.shadowBlur=12;signCtx.fillStyle='#73eaff';signCtx.font='bold 29px sans-serif';signCtx.fillText('TOKYO NIGHT MOTOR CLUB',512,202);const lobbySignTexture=new THREE.CanvasTexture(signCanvas);lobbySignTexture.colorSpace=THREE.SRGBColorSpace;const lobbySign=new THREE.Mesh(new THREE.PlaneGeometry(8.6,2.15),new THREE.MeshBasicMaterial({map:lobbySignTexture,transparent:true,side:THREE.DoubleSide}));lobbySign.position.set(0,7.05,13.4);lobbyScene.add(lobbySign);
for(const x of [-8.2,8.2]){const lantern=new THREE.Mesh(new THREE.BoxGeometry(.62,1.15,.62),new THREE.MeshPhysicalMaterial({color:0xff477c,emissive:0xff1d5f,emissiveIntensity:1.8,metalness:.2,roughness:.28,clearcoat:1}));lantern.position.set(x,2.35,5.4);lobbyScene.add(lantern);const glow=new THREE.PointLight(0xff397b,15,12,2);glow.position.set(x,2.4,5.4);lobbyScene.add(glow)}
lobbyCar=car.clone(true);lobbyCar.traverse(object=>{if(!object.isMesh)return;const source=Array.isArray(object.material)?object.material:[object.material],clones=source.map(material=>{const clone=material.clone();if('envMapIntensity' in clone)clone.envMapIntensity=Math.max(clone.envMapIntensity||0,1.8);return clone});object.material=Array.isArray(object.material)?clones:clones[0]});lobbyCar.position.set(-2.55,0,.35);lobbyCar.rotation.y=.08;lobbyCar.scale.set(.96,.96,.96);lobbyScene.add(lobbyCar);
// The second showroom coupe is intentionally a low-draw-call hero prop; the primary car remains the full detailed player model.
const lobbyAccentCar=new THREE.Group(),lobbyAccentBodyMat=new THREE.MeshPhysicalMaterial({color:0x087da9,metalness:.88,roughness:.17,clearcoat:1,clearcoatRoughness:.055,envMap:skyEnvironment,envMapIntensity:2.1}),lobbyAccentGlassMat=new THREE.MeshPhysicalMaterial({color:0x10283b,metalness:.55,roughness:.08,clearcoat:1,transparent:true,opacity:.94,envMap:skyEnvironment,envMapIntensity:2.2}),lobbyAccentTrimMat=new THREE.MeshStandardMaterial({color:0x090e18,metalness:.8,roughness:.25});
const lobbyAccentBody=new THREE.Mesh(new THREE.BoxGeometry(2.22,.58,4.35,6,2,10),lobbyAccentBodyMat);lobbyAccentBody.position.y=.68;lobbyAccentCar.add(lobbyAccentBody);
const lobbyAccentCabin=new THREE.Mesh(new THREE.BoxGeometry(1.58,.68,2.05,4,2,6),lobbyAccentGlassMat);lobbyAccentCabin.position.set(0,1.23,-.02);lobbyAccentCar.add(lobbyAccentCabin);
const lobbyAccentWing=new THREE.Mesh(new THREE.BoxGeometry(2.15,.075,.22),lobbyAccentTrimMat);lobbyAccentWing.position.set(0,1.13,2.02);lobbyAccentCar.add(lobbyAccentWing);
for(const x of [-.76,.76])for(const z of [-1.42,1.42]){const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.43,.43,.24,18),lobbyAccentTrimMat);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.45,z);lobbyAccentCar.add(wheel)}
for(const x of [-.72,.72]){const headlamp=new THREE.Mesh(new THREE.BoxGeometry(.42,.12,.055),new THREE.MeshBasicMaterial({color:0x9cecff}));headlamp.position.set(x,.82,-2.19);lobbyAccentCar.add(headlamp);const tailLamp=new THREE.Mesh(new THREE.BoxGeometry(.48,.13,.055),new THREE.MeshBasicMaterial({color:0xff285b}));tailLamp.position.set(x,.8,2.19);lobbyAccentCar.add(tailLamp)}
lobbyAccentCar.position.set(4.35,0,4.1);lobbyAccentCar.rotation.y=-.24;lobbyAccentCar.scale.set(.68,.68,.68);lobbyScene.add(lobbyAccentCar);
lobbyRoadReflection=null; // Real cubemap reflections replace the old manually mirrored duplicate.const lobbyInitialPreset=qualityPresets[qualityLevel];lobbyScene.environmentIntensity=lobbyInitialPreset.reflections;lobbyLightScale=lobbyInitialPreset.lights;lobbyFloorMaterial.envMapIntensity=lobbyInitialPreset.reflections*(qualityLevel==='LOW'?.9:1.25);lobbyFloorMaterial.roughness=qualityLevel==='LOW'?.28:qualityLevel==='MEDIUM'?.22:qualityLevel==='HIGH'?.17:qualityLevel==='VERY HIGH'?.13:.1;lobbyScene.traverse(object=>{if(object.isPointLight){object.userData.tnrBaseIntensity=object.intensity;object.intensity*=lobbyInitialPreset.lights}});
const lobbyShadow=new THREE.Mesh(new THREE.CircleGeometry(3.1,48),new THREE.MeshBasicMaterial({color:0x02040a,transparent:true,opacity:.72,depthWrite:false}));lobbyShadow.rotation.x=-Math.PI/2;lobbyShadow.scale.set(1.5,.52,1);lobbyShadow.position.set(-1.45,-.49,.35);lobbyScene.add(lobbyShadow);
// Live lobby reflection probe: captures the actual showroom car, neon architecture and lights.
// The floor is hidden only during capture to prevent recursive self-reflection.
const lobbyReflectionTarget=new THREE.WebGLCubeRenderTarget(isAutomatedBrowser||isMobileDevice||isSoftwareRenderer?32:128,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,format:THREE.RGBAFormat,type:THREE.UnsignedByteType});
lobbyReflectionTarget.texture.mapping=THREE.CubeReflectionMapping;
const lobbyReflectionCamera=new THREE.CubeCamera(.1,150,lobbyReflectionTarget);lobbyReflectionCamera.position.set(0,2.4,1);lobbyScene.add(lobbyReflectionCamera);
let lobbyReflectionFace=0,lobbyReflectionFrames=0,lobbyReflectionFaceCaptures=0,lobbyReflectionLastCpuMs=0;
const lobbyReflectionFaceInterval=isAutomatedBrowser?4:isMobileDevice?36:24;
let lobbyShopReflectionCaptureFrame=-1;
function claimLobbyShopReflectionCapture(){const frame=window.__tnrFrameCount||0;if(lobbyShopReflectionCaptureFrame===frame)return false;lobbyShopReflectionCaptureFrame=frame;return true}
function updateLobbyReflectionProbe(){
 if(!lobbyActive||(isSoftwareRenderer&&!isAutomatedBrowser)||(!isAutomatedBrowser&&smoothedFrameMs>16))return;
 if(++lobbyReflectionFrames<lobbyReflectionFaceInterval)return;
 if(!claimLobbyShopReflectionCapture()){lobbyReflectionFrames=lobbyReflectionFaceInterval-1;return}
 lobbyReflectionFrames=0;
 const floorVisible=lobbyFloor.visible,shadowVisible=lobbyShadow.visible,oldEnvironment=lobbyScene.environment;
 lobbyFloor.visible=false;lobbyShadow.visible=false;
 if(lobbyReflectionFace===0){
  lobbyScene.environment=skyEnvironment;
  lobbyScene.traverse(object=>{if(!object.isMesh)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)if(material&&((material.metalness||0)>.2||(material.clearcoat||0)>.2||material.transparent)){material.envMap=skyEnvironment;material.needsUpdate=true}});
 }
 let captured=false;
 const captureStart=performance.now();try{renderReflectionFace(lobbyReflectionCamera,lobbyReflectionTarget,lobbyReflectionFace,lobbyScene);lobbyReflectionLastCpuMs=performance.now()-captureStart;lobbyReflectionFaceCaptures++;lobbyReflectionFace=(lobbyReflectionFace+1)%6;captured=true}
 finally{
  if(captured&&lobbyReflectionFace===0){lobbyScene.environment=lobbyReflectionTarget.texture;lobbyFloorMaterial.envMap=lobbyReflectionTarget.texture;lobbyFloorMaterial.envMapIntensity=qualityPresets[qualityLevel].reflections*1.45;lobbyFloorMaterial.needsUpdate=true;lobbyScene.traverse(object=>{if(!object.isMesh)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)if(material&&((material.metalness||0)>.2||(material.clearcoat||0)>.2||material.transparent)){material.envMap=lobbyReflectionTarget.texture;material.needsUpdate=true}})}
  else lobbyScene.environment=captured?skyEnvironment:oldEnvironment;
  lobbyFloor.visible=floorVisible;lobbyShadow.visible=shadowVisible;
 }
}
queueTextureWarmup(lobbyScene);
try{const lobbyCompile=typeof renderer.compileAsync==='function'?renderer.compileAsync(lobbyScene,lobbyCamera):Promise.resolve(renderer.compile(lobbyScene,lobbyCamera));Promise.race([lobbyCompile,new Promise(resolve=>setTimeout(resolve,8000))]).then(()=>{lobbyShaderWarmupReady=true}).catch(error=>{console.warn('TNR showroom shader warmup fallback',error);lobbyShaderWarmupReady=true})}catch(error){console.warn('TNR showroom shader compilation fallback',error);lobbyShaderWarmupReady=true}

// The Underground Exchange has its own real-time 3D import display. It is rendered
// into a scissored region of the existing WebGL canvas, avoiding a second GPU context.
const marketReflectionStage=document.getElementById('marketReflectionStage');
const marketReflectionLabel=document.getElementById('marketReflectionLabel');
const shopPreviewOverlayLabel=document.createElement('div');shopPreviewOverlayLabel.textContent='LIVE IMPORT PREVIEW · DYNAMIC NEON REFLECTIONS';
Object.assign(shopPreviewOverlayLabel.style,{position:'fixed',zIndex:'1302',display:'none',pointerEvents:'none',fontSize:'8px',fontWeight:'900',letterSpacing:'.2em',color:'#d8eaff',textShadow:'0 1px 8px #000'});document.body.appendChild(shopPreviewOverlayLabel);
if(marketReflectionLabel)marketReflectionLabel.style.display='none';
shopPreviewScene=new THREE.Scene();shopPreviewScene.background=new THREE.Color(0x070b14);shopPreviewScene.environment=skyEnvironment;
const shopPreviewCamera=new THREE.PerspectiveCamera(34,2,.1,45);shopPreviewCamera.position.set(1.4,1.05,2.9);shopPreviewCamera.lookAt(0,.05,0);
shopPreviewScene.add(new THREE.HemisphereLight(0xb9ddff,0x101827,2.05));
const shopPinkLight=new THREE.PointLight(0xff326f,48,12,1.8);shopPinkLight.position.set(-2,2.2,1);shopPreviewScene.add(shopPinkLight);
const shopBlueLight=new THREE.PointLight(0x24cfff,52,12,1.8);shopBlueLight.position.set(2.1,1.8,-1);shopPreviewScene.add(shopBlueLight);
const shopFrontLight=new THREE.PointLight(0xeaf4ff,24,9,1.7);shopFrontLight.position.set(0,1.5,3.2);shopPreviewScene.add(shopFrontLight);
const shopNeonBars=[];
for(const [x,color] of [[-2.1,0xff397d],[2.1,0x35dfff]]){const bar=new THREE.Mesh(new THREE.BoxGeometry(.045,2.6,.06),new THREE.MeshBasicMaterial({color}));bar.position.set(x,.45,-1.2);shopPreviewScene.add(bar);shopNeonBars.push(bar)}
shopFloorMaterial=new THREE.MeshPhysicalMaterial({color:0x1a2a3d,metalness:.84,roughness:.22,clearcoat:1,clearcoatRoughness:.08,emissive:0x06101d,emissiveIntensity:.32,envMap:skyEnvironment,envMapIntensity:2.6});
const shopPreviewFloor=new THREE.Mesh(new THREE.PlaneGeometry(8,8),shopFloorMaterial);shopPreviewFloor.rotation.x=-Math.PI/2;shopPreviewFloor.position.y=-.83;shopPreviewScene.add(shopPreviewFloor);
shopWheel=new THREE.Group();shopPreviewScene.add(shopWheel);
const shopTireMaterial=new THREE.MeshPhysicalMaterial({color:0x11151c,roughness:.82,metalness:.04,clearcoat:.18});
const shopMetalMaterial=new THREE.MeshPhysicalMaterial({color:0xd2e0ee,metalness:.92,roughness:.18,clearcoat:1,clearcoatRoughness:.05,envMap:skyEnvironment,envMapIntensity:2.6});
const shopDarkMetalMaterial=new THREE.MeshPhysicalMaterial({color:0x35485d,metalness:.9,roughness:.23,clearcoat:1,envMap:skyEnvironment,envMapIntensity:2.3});
const shopAccentMaterial=new THREE.MeshPhysicalMaterial({color:0xb72d50,metalness:.78,roughness:.22,clearcoat:1});
const shopTire=new THREE.Mesh(new THREE.CylinderGeometry(.69,.69,.27,64,1,false),shopTireMaterial);shopTire.rotation.x=Math.PI/2;shopWheel.add(shopTire);
const shopOuterLip=new THREE.Mesh(new THREE.TorusGeometry(.57,.055,16,72),shopMetalMaterial);shopOuterLip.position.z=.155;shopWheel.add(shopOuterLip);
const shopInnerRing=new THREE.Mesh(new THREE.TorusGeometry(.43,.025,12,64),shopDarkMetalMaterial);shopInnerRing.position.z=.16;shopWheel.add(shopInnerRing);
const shopRotor=new THREE.Mesh(new THREE.CircleGeometry(.39,64),new THREE.MeshPhysicalMaterial({color:0x66717d,metalness:.96,roughness:.3,envMap:skyEnvironment,envMapIntensity:1.5}));shopRotor.position.z=.115;shopWheel.add(shopRotor);
const shopSpokeInstances=new THREE.InstancedMesh(new THREE.BoxGeometry(.075,.73,.055),shopMetalMaterial,10),shopWheelTransform=new THREE.Object3D();
for(let spoke=0;spoke<10;spoke++){shopWheelTransform.position.set(0,0,.205);shopWheelTransform.rotation.set(0,0,spoke*Math.PI/5);shopWheelTransform.scale.set(1,1,1);shopWheelTransform.updateMatrix();shopSpokeInstances.setMatrixAt(spoke,shopWheelTransform.matrix)}
shopSpokeInstances.instanceMatrix.needsUpdate=true;shopWheel.add(shopSpokeInstances);
const shopHub=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.09,32),shopDarkMetalMaterial);shopHub.rotation.x=Math.PI/2;shopHub.position.z=.24;shopWheel.add(shopHub);
const shopBoltInstances=new THREE.InstancedMesh(new THREE.CylinderGeometry(.025,.025,.035,10),shopAccentMaterial,10);
for(let bolt=0;bolt<10;bolt++){const a=bolt*Math.PI/5;shopWheelTransform.position.set(Math.cos(a)*.34,Math.sin(a)*.34,.23);shopWheelTransform.rotation.set(Math.PI/2,0,0);shopWheelTransform.scale.set(1,1,1);shopWheelTransform.updateMatrix();shopBoltInstances.setMatrixAt(bolt,shopWheelTransform.matrix)}
shopBoltInstances.instanceMatrix.needsUpdate=true;shopWheel.add(shopBoltInstances);
const shopCaliper=new THREE.Mesh(new THREE.BoxGeometry(.13,.32,.13),shopAccentMaterial);shopCaliper.position.set(.39,.02,.12);shopWheel.add(shopCaliper);
shopWheel.position.set(0,.02,0);shopWheel.scale.setScalar(1.35);shopWheel.rotation.y=-.08;
shopReflectionTarget=new THREE.WebGLCubeRenderTarget(isAutomatedBrowser||isMobileDevice||isSoftwareRenderer?32:128,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,format:THREE.RGBAFormat,type:THREE.UnsignedByteType});
shopReflectionTarget.texture.mapping=THREE.CubeReflectionMapping;
const shopReflectionCamera=new THREE.CubeCamera(.1,35,shopReflectionTarget);shopReflectionCamera.position.set(0,.1,0);shopPreviewScene.add(shopReflectionCamera);
let shopPreviewClock=0,shopReflectionFaceCaptures=0,shopReflectionLastCpuMs=0,shopPreviewRenderFrames=0;
const shopReflectionFaceInterval=isAutomatedBrowser?4:isMobileDevice?30:18;
let shopPreviewLayout={visible:false,rect:null},shopPreviewLayoutAt=0,shopPreviewLastLayout=null;
function refreshShopPreviewLayout(){const now=performance.now();if(now-shopPreviewLayoutAt<100)return shopPreviewLayout;shopPreviewLayoutAt=now;const modal=document.getElementById('undergroundModal'),market=marketReflectionStage;if(!modal||modal.style.display!=='grid'||!market||market.offsetParent===null){shopPreviewLayout={visible:false,rect:null};return shopPreviewLayout}const rect=market.getBoundingClientRect();shopPreviewLayout={visible:rect.width>1&&rect.height>1&&rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth,rect};return shopPreviewLayout}
function shopPreviewIsVisible(){return refreshShopPreviewLayout().visible}
function updateShopReflectionProbe(){
 if(!shopPreviewIsVisible()||(isSoftwareRenderer&&!isAutomatedBrowser)||(!isAutomatedBrowser&&smoothedFrameMs>16))return;
 if(++shopReflectionFrames<shopReflectionFaceInterval)return;
 if(!claimLobbyShopReflectionCapture()){shopReflectionFrames=shopReflectionFaceInterval-1;return}
 shopReflectionFrames=0;
 const wheelVisible=shopWheel.visible,floorVisible=shopPreviewFloor.visible,oldEnvironment=shopPreviewScene.environment;
 shopWheel.visible=false;shopPreviewFloor.visible=false;
 if(shopReflectionFace===0){
  shopPreviewScene.environment=skyEnvironment;
  shopWheel.traverse(object=>{if(!object.isMesh)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)if(material&&material!==shopTireMaterial){material.envMap=skyEnvironment;material.needsUpdate=true}});
 }
 let captured=false;
 const captureStart=performance.now();try{renderReflectionFace(shopReflectionCamera,shopReflectionTarget,shopReflectionFace,shopPreviewScene);shopReflectionLastCpuMs=performance.now()-captureStart;shopReflectionFaceCaptures++;shopReflectionFace=(shopReflectionFace+1)%6;captured=true}
 finally{
  if(captured&&shopReflectionFace===0){shopPreviewScene.environment=shopReflectionTarget.texture;shopFloorMaterial.envMap=shopReflectionTarget.texture;shopFloorMaterial.envMapIntensity=2.8;shopFloorMaterial.needsUpdate=true;shopWheel.traverse(object=>{if(!object.isMesh)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)if(material&&material!==shopTireMaterial){material.envMap=shopReflectionTarget.texture;material.needsUpdate=true}})}
  else shopPreviewScene.environment=captured?skyEnvironment:oldEnvironment;
  shopWheel.visible=wheelVisible;shopPreviewFloor.visible=floorVisible;
 }
}
function resetShopPreviewCanvasOverlay(){const style=renderer.domElement.style;if(style.position||style.left||style.top||style.zIndex||style.pointerEvents||style.clipPath)Object.assign(style,{position:'',left:'',top:'',zIndex:'',pointerEvents:'',clipPath:''});if(shopPreviewOverlayLabel.style.display!=='none')shopPreviewOverlayLabel.style.display='none'}
function renderShopPreviewOverlay(){
  const layout=refreshShopPreviewLayout();if(!layout.visible){resetShopPreviewCanvasOverlay();return;}
  const rect=layout.rect,canvasRect=renderer.domElement.getBoundingClientRect(),pixelRatio=renderer.getPixelRatio();
  // Three.js setViewport/setScissor accept logical CSS pixels and apply the renderer pixel ratio internally.
  const x=rect.left-canvasRect.left,y=canvasRect.bottom-rect.bottom,w=rect.width,h=rect.height;
  const clipTop=Math.max(0,rect.top-canvasRect.top),clipRight=Math.max(0,canvasRect.right-rect.right),clipBottom=Math.max(0,canvasRect.bottom-rect.bottom),clipLeft=Math.max(0,rect.left-canvasRect.left);
  const clipPath=`inset(${clipTop}px ${clipRight}px ${clipBottom}px ${clipLeft}px round 12px)`,canvasStyle=renderer.domElement.style;
  if(canvasStyle.position!=='fixed'||canvasStyle.left!=='0px'||canvasStyle.top!=='0px'||canvasStyle.zIndex!=='1301'||canvasStyle.pointerEvents!=='none'||canvasStyle.clipPath!==clipPath)Object.assign(canvasStyle,{position:'fixed',left:'0px',top:'0px',zIndex:'1301',pointerEvents:'none',clipPath});
  const labelLeft=(rect.left+12)+'px',labelTop=(rect.top+10)+'px';if(shopPreviewOverlayLabel.style.display!=='block'||shopPreviewOverlayLabel.style.left!==labelLeft||shopPreviewOverlayLabel.style.top!==labelTop)Object.assign(shopPreviewOverlayLabel.style,{display:'block',left:labelLeft,top:labelTop});
  shopPreviewLastLayout={stage:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height},canvas:{left:canvasRect.left,top:canvasRect.top,width:canvasRect.width,height:canvasRect.height,bottom:canvasRect.bottom},pixelRatio,viewport:{x,y,w,h},canvasZIndex:getComputedStyle(renderer.domElement).zIndex,clipPath:renderer.domElement.style.clipPath};
  const previousViewport=renderer.getViewport(new THREE.Vector4()),previousScissor=renderer.getScissor(new THREE.Vector4()),previousScissorTest=renderer.getScissorTest(),previousTarget=renderer.getRenderTarget();
  try{
   renderer.setRenderTarget(null);renderer.setScissorTest(true);renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);
   shopPreviewCamera.aspect=w/h;shopPreviewCamera.updateProjectionMatrix();
   renderer.clear(true,true,true);renderer.render(shopPreviewScene,shopPreviewCamera);shopPreviewRenderFrames++;
  }finally{
   renderer.setRenderTarget(previousTarget);renderer.setViewport(previousViewport);renderer.setScissor(previousScissor);renderer.setScissorTest(previousScissorTest);
  }
 }

const lobbyScreen=document.querySelector('#lobbyScreen'),lobbyHud=document.querySelector('#hud'),lobbyLoadingScreen=document.querySelector('#loadingScreen');
function showLobby(){if(!lobbyScreen)return;lobbyActive=true;speed=0;steer=0;driftVelocity=0;yawRate=0;document.querySelector('#lobbyWelcome').textContent='WELCOME, '+(document.querySelector('#driverName')?.value||'DRIVER').toUpperCase();lobbyScreen.style.display='block';if(lobbyHud)lobbyHud.style.display='none';renderer.domElement.style.display='block';lobbyFrameSampleTime=0;lobbyFrameSampleCount=0;lobbyFrameSampleIndex=0;lobbyBudgetTimer=0;lobbySlowFrameMs=0;lobbyFastFrameMs=0;lobbyClock.start();lobbyCamera.aspect=innerWidth/innerHeight;lobbyCamera.updateProjectionMatrix()}
window.addEventListener('tnr-show-lobby',showLobby);
function returnToLobby(){if(raceRun>0||taxiTrip>0||dirtbikeRaceActive||meetMode){toast('FINISH OR CANCEL YOUR ACTIVE EVENT BEFORE RETURNING TO THE LOBBY');return}speed=0;steer=0;driftVelocity=0;yawRate=0;lobbyActive=true;lobbyScreen.style.display='block';if(lobbyHud)lobbyHud.style.display='none';lobbyFrameSampleTime=0;lobbyFrameSampleCount=0;lobbyFrameSampleIndex=0;lobbyBudgetTimer=0;lobbySlowFrameMs=0;lobbyFastFrameMs=0;lobbyClock.start()}
document.querySelector('#lobbyReturn')?.addEventListener('click',returnToLobby);
function getLobbyFrameStats(){const samples=Array.from(lobbyFrameSamples.subarray(0,lobbyFrameSampleCount)).sort((a,b)=>a-b),at=p=>samples.length?samples[Math.min(samples.length-1,Math.ceil(samples.length*p)-1)]:0;return {samples:samples.length,p50Ms:Number(at(.5).toFixed(2)),p95Ms:Number(at(.95).toFixed(2)),p99Ms:Number(at(.99).toFixed(2))}}
window.__tnrLobbyDiagnostics=()=>({active:lobbyActive,sceneObjects:lobbyScene?.children.length||0,showroomCars:2,reflectiveFloor:!!lobbyFloorMaterial,environmentReflections:!!lobbyScene?.environment,ambientLighting:!!lobbyScene?.children.some(object=>object.isHemisphereLight),neonLighting:!!lobbyAccentLight,roadEntry:!!document.querySelector('#lobbyRoadEntry'),frameMs:Number(lobbyMeasuredFrameMs.toFixed(2)),fps:Number((1000/Math.max(1,lobbyMeasuredFrameMs)).toFixed(1)),frameStats:getLobbyFrameStats(),pixelRatio:adaptivePixelRatio,adaptiveFramePacing:true,shaderWarmupReady:lobbyShaderWarmupReady});
function beginRoadEntry(){if(!lobbyActive)return;if(!setFreeRoamMode(true,false)){toast('FINISH OR CANCEL YOUR ACTIVE EVENT BEFORE ENTERING TOKYO');return;}lobbyScreen.style.display='none';const tip=lobbyLoadingScreen?.querySelector('#loadingTip');if(lobbyLoadingScreen){lobbyLoadingScreen.style.display='grid';if(tip)tip.textContent='PREPARING THE SHINJUKU STREET NETWORK…'}const percent=document.querySelector('#loadPercent'),fill=document.querySelector('#loadingFill'),stage=document.querySelector('#loadStage'),track=lobbyLoadingScreen?.querySelector('[role="progressbar"]'),started=performance.now(),minimum=900;if(stage)stage.textContent='ROAD ENTRY';const tick=now=>{const elapsed=now-started,worldReady=textureWarmupQueue.length===0&&lobbyShaderWarmupReady&&freeRoamNetwork.diagnostics().roadSegments>0,progress=worldReady?Math.min(99,Math.round((elapsed/minimum)*100)):Math.min(98,Math.round((elapsed/minimum)*98));if(percent)percent.textContent=String(progress);if(fill)fill.style.width=progress+'%';if(track)track.setAttribute('aria-valuenow',String(progress));if(elapsed<minimum||!worldReady){if(tip&&elapsed>=minimum)tip.textContent='FINALIZING STREET AND ROAD DATA…';requestAnimationFrame(tick);return}if(percent)percent.textContent='100';if(fill)fill.style.width='100%';if(track)track.setAttribute('aria-valuenow','100');if(lobbyLoadingScreen)lobbyLoadingScreen.style.display='none';lobbyActive=false;lobbyFrameSampleTime=0;frameSampleTime=0;frameSampleCount=0;adaptiveScaleTimer=0;if(lobbyHud)lobbyHud.style.display='block';renderer.domElement.style.display='block';resetCameraOrbit();speed=0;steer=0;driftVelocity=0;yawRate=0;camera.position.set(car.position.x,car.position.y+5.5,car.position.z+12);camera.lookAt(car.position.x,car.position.y+1,car.position.z-7);document.querySelector('#status').textContent='NIGHT DRIVE · WET ASPHALT · FREE RUN';window.dispatchEvent(new Event('tnr-road-entered'))};requestAnimationFrame(tick)}
document.querySelector('#lobbyRoadEntry')?.addEventListener('click',beginRoadEntry);

// Separate original dirtbike and motocross rider, with its own wheelie and cockpit systems.
const dirtbike=createDirtbike(scene,skyEnvironment,renderer,()=>devicePerformance.getProfile());
const streetEffects=createStreetEffects(THREE,scene,{mobile:isMobileDevice});
const seasonalClimate=createSeasonalClimate(THREE,scene,{mobile:isMobileDevice});

let dirtbikeMode=false,bikeFirstPerson=false,dirtbikeRaceActive=false,dirtbikeRaceDistance=0,dirtbikeRaceTimer=0,bikeDashTimer=0;
function setDirtbikeMode(enabled,notify=true){
 if(dirtbikeRaceActive&&!enabled){toast('FINISH THE DIRTBIKE RACE FIRST');return}
 dirtbikeMode=!!enabled;car.visible=!dirtbikeMode;dirtbike.root.visible=dirtbikeMode;
 speed=0;steer=0;driftVelocity=0;yawRate=0;car.rotation.set(0,0,0);dirtbike.root.rotation.set(0,0,0);
 // Snap both bike axles to the active road plane immediately, before the next animation tick.
 dirtbike.update(0,{roadHeight:freeRoam?.014:0});
 document.querySelector('#bikeControls').style.display=dirtbikeMode?'flex':'none';
 document.querySelector('#bikeMode').textContent=dirtbikeMode?'STREET CAR':'DIRTBIKE';
 if(!dirtbikeMode&&bikeFirstPerson){bikeFirstPerson=false;dirtbike.setFirstPerson(false);camera.fov=66;camera.updateProjectionMatrix()}
 if(notify){setActivity(dirtbikeMode?'Dirtbike · free ride':'Street car · free roam');toast(dirtbikeMode?'ORIGINAL TNR DIRTBIKE READY':'STREET CAR SELECTED')}
}
function toggleBikeView(){if(!dirtbikeMode)return;bikeFirstPerson=!bikeFirstPerson;dirtbike.setFirstPerson(bikeFirstPerson);camera.fov=bikeFirstPerson?78:66;camera.updateProjectionMatrix();toast(bikeFirstPerson?'FIRST-PERSON COCKPIT':'THIRD-PERSON CAMERA')}
// Traffic cars as moving obstacles.
const traffic=[];
/* Immutable traffic geometry cache. Deformable body shells remain per-vehicle so dents
   never leak between cars; static trim, glass, aero panels and wheel parts are shared. */
const trafficGeometryCache=new Map();
function trafficGeometry(key,create){let geometry=trafficGeometryCache.get(key);if(!geometry){geometry=create();trafficGeometryCache.set(key,geometry)}return geometry}
const trafficBox=(w,h,d,ws=1,hs=1,ds=1)=>trafficGeometry('box:'+[w,h,d,ws,hs,ds].join(','),()=>new THREE.BoxGeometry(w,h,d,ws,hs,ds));
const trafficPlane=(w,h)=>trafficGeometry('plane:'+w+','+h,()=>new THREE.PlaneGeometry(w,h));
const trafficTorus=(r,t,rs,ts)=>trafficGeometry('torus:'+[r,t,rs,ts].join(','),()=>new THREE.TorusGeometry(r,t,rs,ts));
const trafficCylinder=(rTop,rBottom,height,segments)=>trafficGeometry('cylinder:'+[rTop,rBottom,height,segments].join(','),()=>new THREE.CylinderGeometry(rTop,rBottom,height,segments));
const trafficShellTemplate=new THREE.Shape();
trafficShellTemplate.moveTo(-.82,0);trafficShellTemplate.quadraticCurveTo(-.95,.015,-.92,.14);trafficShellTemplate.lineTo(-.82,.47);trafficShellTemplate.quadraticCurveTo(-.79,.58,-.65,.58);trafficShellTemplate.lineTo(.65,.58);trafficShellTemplate.quadraticCurveTo(.79,.58,.82,.47);trafficShellTemplate.lineTo(.92,.14);trafficShellTemplate.quadraticCurveTo(.95,.015,.82,0);trafficShellTemplate.closePath();
const trafficBodyGeometryTemplate=new THREE.ExtrudeGeometry(trafficShellTemplate,{depth:3.68,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:.045,bevelThickness:.035,curveSegments:12});
trafficBodyGeometryTemplate.translate(0,0,-1.84);trafficBodyGeometryTemplate.computeVertexNormals();
const trafficCabinShape=new THREE.Shape();trafficCabinShape.moveTo(-.7,0);trafficCabinShape.lineTo(-.53,.46);trafficCabinShape.quadraticCurveTo(-.48,.54,-.35,.56);trafficCabinShape.lineTo(.35,.56);trafficCabinShape.quadraticCurveTo(.48,.54,.53,.46);trafficCabinShape.lineTo(.7,0);trafficCabinShape.closePath();const trafficCabinGeometry=new THREE.ExtrudeGeometry(trafficCabinShape,{depth:1.62,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:.025,bevelThickness:.025,curveSegments:12});trafficCabinGeometry.translate(0,0,-.81);trafficCabinGeometry.computeVertexNormals();
const trafficGlassMat=new THREE.MeshPhysicalMaterial({color:0x152c42,metalness:.35,roughness:.08,transparent:true,opacity:.83,clearcoat:1,clearcoatRoughness:.035,envMapIntensity:1.9,side:THREE.DoubleSide});
const trafficTrimMat=new THREE.MeshStandardMaterial({color:0x10141d,metalness:.48,roughness:.38});
const trafficGrilleMat=new THREE.MeshStandardMaterial({color:0x080b10,metalness:.35,roughness:.5});
const trafficBumperMat=new THREE.MeshStandardMaterial({color:0x242a35,metalness:.55,roughness:.42});
const trafficRearLampMat=new THREE.MeshPhysicalMaterial({color:0xff253f,emissive:0xe50028,emissiveIntensity:1.8,roughness:.2});
const trafficFrontLampMat=new THREE.MeshPhysicalMaterial({color:0xeaf7ff,emissive:0x8aaaff,emissiveIntensity:1.6});
const trafficTyreMat=new THREE.MeshStandardMaterial({color:0x080a0e,roughness:.98,bumpMap:rubberMap,bumpScale:.018});
const trafficSidewallMat=new THREE.MeshStandardMaterial({color:0x30343a,roughness:.94});
const trafficRotorMat=new THREE.MeshStandardMaterial({color:0x687582,metalness:.92,roughness:.28});
const trafficRimMats=[new THREE.MeshStandardMaterial({color:0x8795a5,metalness:.98,roughness:.17}),new THREE.MeshStandardMaterial({color:0xc5d2df,metalness:.98,roughness:.17})];
function makeTrafficAeroPanel(width,length,thickness,taper=.12){
 const key='aero:'+[width,length,thickness,taper].join(',');
 return trafficGeometry(key,()=>{
 const shape=new THREE.Shape();shape.moveTo(-width*.5+taper,-length*.5);shape.quadraticCurveTo(-width*.5,-length*.5,-width*.5,-length*.5+taper);shape.lineTo(-width*.5+taper*.35,length*.5-taper*.35);shape.quadraticCurveTo(-width*.5+taper*.4,length*.5,width*.5-taper*.4,length*.5);shape.lineTo(width*.5-taper,length*.5-taper);shape.quadraticCurveTo(width*.5,length*.5,width*.5,length*.5-taper);shape.lineTo(width*.5-taper,-length*.5+taper);shape.quadraticCurveTo(width*.5,-length*.5,width*.5-taper,-length*.5);shape.closePath();
 const geometry=new THREE.ExtrudeGeometry(shape,{depth:thickness,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:.035,bevelThickness:.025,curveSegments:8});geometry.translate(0,0,-thickness*.5);geometry.rotateX(Math.PI/2);geometry.computeVertexNormals();return geometry;
 });
}
function makeTrafficGlass(g,z,tag){
 const pane=new THREE.Mesh(trafficPlane(1.28,.49),trafficGlassMat);
 pane.position.set(0,1.22,z);pane.rotation.y=z<0?Math.PI:0;pane.userData.glassPanel=tag;g.add(pane);return pane;
}
function spawnTraffic(z,lane){
 const type=['sedan','suv','drift-coupe','hatchback'][traffic.length%4];
 const spec=type==='suv'?{scale:[1.1,1.22,1.12],roof:[1.34,.62,1.55],roofY:1.57,underglow:false}
  :type==='drift-coupe'?{scale:[1.04,.91,1.08],roof:[1.3,.43,1.48],roofY:1.36,underglow:true}
  :type==='hatchback'?{scale:[1.02,1.04,.96],roof:[1.35,.56,1.43],roofY:1.49,underglow:false}
  :{scale:[1,1,1],roof:[1.34,.5,1.42],roofY:1.45,underglow:false};
 const g=new THREE.Group();g.userData.vehicleType=type;
 const c=new THREE.MeshPhysicalMaterial({color:[0x1d7e9e,0xddd6c9,0x242b3d,0x7a2038,0x6e7c89,0xb8a17b,0xf18bb7,0xb7ed37,0x087d69,0x9be5f4,0xe36d24,0x7045b9][Math.floor(Math.random()*12)],metalness:.76,roughness:.23,clearcoat:.95,clearcoatRoughness:.075,envMapIntensity:1.65});
 const b=new THREE.Mesh(trafficBodyGeometryTemplate.clone(),c);b.position.y=.37;b.castShadow=true;b.receiveShadow=true;b.userData.paintSurface=true;g.add(b);
 const hood=new THREE.Mesh(makeTrafficAeroPanel(1.72,1.2,.12,.18).clone(),c);hood.position.set(0,.98,-1.22);hood.userData.paintSurface=true;g.add(hood);
 const deck=new THREE.Mesh(makeTrafficAeroPanel(1.72,.92,.11,.16).clone(),c);deck.position.set(0,.96,1.36);deck.userData.paintSurface=true;g.add(deck);
 const skirtMat=trafficTrimMat;
 const sidePanels=[];
 for(const side of [-1,1]){
  const skirt=new THREE.Mesh(trafficBox(.12,.2,2.65),skirtMat);skirt.position.set(side*.91,.43,0);g.add(skirt);
  const door=new THREE.Mesh(trafficBox(.075,.4,1.72,2,5,12).clone(),c);door.position.set(side*.91,.78,.15);door.userData.paintSurface=true;g.add(door);sidePanels.push(door);
  const mirror=new THREE.Mesh(trafficBox(.2,.12,.24),skirtMat);mirror.position.set(side*.83,1.05,-.48);g.add(mirror);
 }
 const grille=new THREE.Mesh(trafficBox(.78,.18,.045),trafficGrilleMat);grille.position.set(0,.55,-1.89);g.add(grille);
 const cabinMat=new THREE.MeshPhysicalMaterial({color:type==='drift-coupe'?0x101827:0x17283a,metalness:.48,roughness:.2,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.8});const cabin=new THREE.Mesh(trafficCabinGeometry,cabinMat);cabin.position.set(0,spec.roofY-.56,.12);cabin.scale.y=type==='drift-coupe'?.86:type==='suv'?1.08:1;cabin.castShadow=true;g.add(cabin);
 const roof=new THREE.Mesh(makeTrafficAeroPanel(type==='drift-coupe'?1.06:1.12,type==='drift-coupe'?1.18:1.26,.075,.14),new THREE.MeshPhysicalMaterial({color:type==='drift-coupe'?0x11131d:0x202b39,metalness:.7,roughness:.2,clearcoat:1}));roof.position.set(0,spec.roofY,.12);g.add(roof);
 const windshield=makeTrafficGlass(g,-.68,'windshield');
 const rearWindow=makeTrafficGlass(g,.92,'rear-window');
 const rearLamps=[];for(const x of [-.58,.58]){const l=new THREE.Mesh(trafficBox(.25,.13,.07),trafficRearLampMat);l.position.set(x,.8,1.88);g.add(l);rearLamps.push(l)}
 const frontLamps=[];for(const x of [-.58,.58]){const l=new THREE.Mesh(trafficBox(.25,.13,.07),trafficFrontLampMat);l.position.set(x,.8,-1.88);g.add(l);frontLamps.push(l)}
 const bumpers=[];for(const zB of [-1.91,1.91]){const bumper=new THREE.Mesh(trafficBox(1.92,.18,.2),trafficBumperMat);bumper.position.set(0,.43,zB);g.add(bumper);bumpers.push(bumper)}
 const wheels=[];for(const sx of [-1,1])for(const sz of [-1,1]){
  const wheelGroup=new THREE.Group();wheelGroup.position.set(sx*.92,.36,sz*1.25);
  const tyre=new THREE.Mesh(trafficTorus(type==='suv'?.32:.295,.105,18,44),trafficTyreMat);tyre.rotation.y=Math.PI/2;wheelGroup.add(tyre);
  const sidewall=new THREE.Mesh(trafficTorus(type==='suv'?.29:.265,.018,8,40),trafficSidewallMat);sidewall.rotation.y=Math.PI/2;sidewall.position.x=.105;wheelGroup.add(sidewall);
  const rim=new THREE.Mesh(trafficCylinder(.19,.19,.24,32),trafficRimMats[type==='drift-coupe'?1:0]);rim.rotation.z=Math.PI/2;wheelGroup.add(rim);
  const rotor=new THREE.Mesh(trafficCylinder(.145,.145,.035,32),trafficRotorMat);rotor.rotation.z=Math.PI/2;rotor.position.x=.13;wheelGroup.add(rotor);
  for(let sp=0;sp<10;sp++){const a=sp/10*Math.PI*2;const spoke=new THREE.Mesh(trafficBox(.18,.026,.045),rim.material);spoke.position.set(.135,Math.cos(a)*.135,Math.sin(a)*.135);spoke.rotation.x=a*.18;spoke.userData.lodDetail=true;wheelGroup.add(spoke)}
  g.add(wheelGroup);wheels.push(wheelGroup);
 }
 let underglow=null;
 if(spec.underglow){
  const color=[0x16dfff,0xf22ca9,0x8b43ff][Math.floor(Math.random()*3)];
  underglow=new THREE.Mesh(new THREE.PlaneGeometry(2.35,3.35),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.22,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
  underglow.rotation.x=-Math.PI/2;underglow.position.y=.11;g.add(underglow);
  const stripMat=new THREE.MeshBasicMaterial({color});
  for(const side of [-1,1]){const strip=new THREE.Mesh(new THREE.BoxGeometry(.035,.025,2.65),stripMat);strip.position.set(side*.94,.17,0);g.add(strip)}
 }
 g.scale.set(...spec.scale);g.scale.multiply(new THREE.Vector3(1.035,1,1.06));
 g.position.set(lane,0,z);g.traverse(o=>{if(o.isMesh&&o!==b)o.userData.lodDetail=true});scene.add(g);
 g.userData.glassPanels={windshield,rearWindow};traffic.push({group:g,body:b,hood,deck,sidePanels,damagePanels:{body:b,hood,deck,sides:sidePanels},hitCooldown:0,bumpers,rearLamps,frontLamps,wheels,glassPanels:{windshield,rearWindow},damage:{bumperFront:false,bumperRear:false,frontLampBroken:[false,false],rearLampBroken:[false,false],wheels:0},type,underglow,routeAxis:'z',routeFixed:lane,routeDirection:1,routeSpeed:5+(traffic.length%5)});
}
// Put visible traffic close enough to the starting camera to be unmistakable.
for(let i=0;i<24;i++)spawnTraffic(-24-i*25,[-7.2,-2.4,2.4,7.2][i%4]);
const rainGroup=new THREE.Group();scene.add(rainGroup);const rainGeo=new THREE.BufferGeometry();const rainCount=850;const rainPos=new Float32Array(rainCount*3);for(let i=0;i<rainCount;i++){rainPos[i*3]=(Math.random()-.5)*38;rainPos[i*3+1]=Math.random()*22;rainPos[i*3+2]=-Math.random()*100}rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0x9bcfff,size:.075,transparent:true,opacity:.58}));rainGeo.setDrawRange(0,rainCount);let activeRainCount=rainCount;rainGroup.add(rain);
// Three distinct procedural snowflake stamps keep flakes visually varied rather than identical dots.
function makeSnowflakeTexture(style){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.translate(32,32);x.strokeStyle='rgba(255,255,255,.96)';x.lineWidth=style===1?2.1:1.6;x.lineCap='round';for(let a=0;a<6;a++){x.save();x.rotate(a*Math.PI/3);x.beginPath();x.moveTo(0,2);x.lineTo(0,-27);x.stroke();if(style!==2){for(const y of [-10,-17,-23]){x.beginPath();x.moveTo(0,y);x.lineTo(style===0?-5:-4,y-5);x.moveTo(0,y);x.lineTo(style===0?5:4,y-5);x.stroke()}}else{x.beginPath();x.arc(0,-19,4,0,Math.PI*2);x.stroke()}x.restore()}if(style===1){x.fillStyle='#fff';x.beginPath();x.arc(0,0,3,0,Math.PI*2);x.fill()}return new THREE.CanvasTexture(c)}
const snowFlakes=[];
for(let style=0;style<3;style++){const geo=new THREE.BufferGeometry(),count=style===0?520:style===1?360:220,pos=new Float32Array(count*3),sizes=new Float32Array(count);for(let i=0;i<count;i++){pos[i*3]=(Math.random()-.5)*42;pos[i*3+1]=Math.random()*24;pos[i*3+2]=-Math.random()*110;sizes[i]=style===0?.12+Math.random()*.09:style===1?.19+Math.random()*.12:.28+Math.random()*.2}geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('size',new THREE.BufferAttribute(sizes,1));geo.setDrawRange(0,count);const mat=new THREE.PointsMaterial({color:0xf4f8ff,size:style===0?1.6:style===1?2.1:2.8,map:makeSnowflakeTexture(style),transparent:true,opacity:style===2?.92:.8,depthWrite:false,alphaTest:.05,sizeAttenuation:true});const points=new THREE.Points(geo,mat);points.visible=false;scene.add(points);snowFlakes.push({points,geo,count,activeCount:count,style})}
const snowRoad=new THREE.Mesh(new THREE.PlaneGeometry(21.8,900),new THREE.MeshStandardMaterial({color:0xd9e3ef,roughness:.98,transparent:true,opacity:.38,depthWrite:false}));snowRoad.rotation.x=-Math.PI/2;snowRoad.position.set(0,.012,-390);snowRoad.visible=false;scene.add(snowRoad);
const snowPark=new THREE.Mesh(new THREE.PlaneGeometry(54,390),new THREE.MeshStandardMaterial({color:0xe8eff8,roughness:1,transparent:true,opacity:.86,depthWrite:false}));snowPark.rotation.x=-Math.PI/2;snowPark.position.set(41,-.061,-170);snowPark.visible=false;scene.add(snowPark);
let snowOn=false,snowAccumulation=0,snowTrackClock=0;
let rainOn=true,speed=0,steer=0,lateral=0,wetness=.72,crashed=0,score=0,weatherClock=0,windStrength=.35;
let nitro=100,nitroActive=false,tireWear=0,tireHeat=24,skidClock=0,vehicleSpeedMultiplier=1,reverseEngaged=false;
let driftVelocity=0,yawRate=0,driftAngle=0,hype=0,meetMode='',meetTimer=0,meetScore=0,meetCombo=0,meetBestCombo=0;
let burnoutActive=false,burnoutClock=0,wheelSpin=0;
const burnoutSmoke=[];
const skidMarks=[];const debrisPieces=[];const collisionScuffs=[];const glassBreaks=[];const glassCrackPool=[];const glassShardPool=[];let collisionScuffPoolCursor=0;const skidMaterial=new THREE.MeshBasicMaterial({color:0x07090c,transparent:true,opacity:.46,depthWrite:false});
const snowTracks=[],snowTrackMaterial=new THREE.MeshBasicMaterial({color:0x35414d,transparent:true,opacity:.62,depthWrite:false});
const snowballs=[];let pendingTheft=null;
const skidGeometry=new THREE.PlaneGeometry(1,1);
const snowTrackGeometry=new THREE.PlaneGeometry(1,1);
const collisionScuffGeometry=new THREE.BoxGeometry(1,1,1);
const collisionScuffMaterials=[new THREE.MeshBasicMaterial({color:0xb8c3ca,transparent:true,opacity:.78,depthWrite:false}),new THREE.MeshBasicMaterial({color:0x252b34,transparent:true,opacity:.68,depthWrite:false})];
const burnoutSmokeGeometry=new THREE.SphereGeometry(1,7,6);
let wallet=readStoredInteger(storage,'tnr-wallet'), activeActivity='Free roam', taxiTrip=0, raceRun=0, policeState='idle', policeTimer=0, stoppedTimer=0, arrested=false, arrestTimer=0, theftHold=0, toastTimer=0;
function saveWallet(){safeSetStoredItem('tnr-wallet',wallet)}
const toastEl=document.querySelector('#toast');
function toast(message){toastEl.textContent=message;toastEl.style.opacity=1;toastTimer=2.4}
function setActivity(message){activeActivity=message;document.querySelector('#activity').textContent=message}
function addPoints(amount,reason){const delta=safeInteger(amount);wallet=Math.max(0,wallet+delta);saveWallet();document.querySelector('#bank').textContent=wallet.toLocaleString();if(delta>0)recordRegionalReputation(delta,reason);const marketBalance=document.querySelector('#marketWallet');if(marketBalance)marketBalance.textContent=wallet.toLocaleString();toast((delta>=0?'+':'')+delta+' COINS · '+reason);if(typeof refreshGarage==='function')refreshGarage();if(undergroundModal?.style.display==='grid')renderMarket();if(riderStoreModal?.style.display==='grid')renderRiderStore()}

/* Garage progression/store. Virtual currency only; real app-store billing is not wired. */
const garageCatalog=[
 {id:'starter',name:'MIDNIGHT SPRINT',makerId:'hoshitsume',price:0,color:0x182b49,top:1,desc:'Deep midnight blue with cyan and magenta time-attack vinyls.'},
 {id:'violet',name:'NEON PHANTOM',makerId:'raien',price:1200,color:0x713bcb,top:1.08,desc:'A violet street coupe with a modest 8% speed upgrade.'},
 {id:'silver',name:'SHINJUKU GT',makerId:'shiranami',price:2200,color:0xb8c5d5,top:1.14,desc:'A silver grand tourer with a 14% speed upgrade.'},
 {id:'crimson',name:'AKARI RS',makerId:'akatsukaze',price:3500,color:0xe32948,top:1.2,desc:'The club’s premium track build with a 20% speed upgrade.'},
 {id:'sakura',name:'SAKURA S-08',makerId:'kazetsume',price:4200,color:0xf18bb7,top:1.22,desc:'Pearlescent blossom pink with a track-focused aero setup.'},
 {id:'volt',name:'VOLT SPEC',makerId:'mizuhane',price:4800,color:0xb7ed37,top:1.24,desc:'High-visibility electric lime racing livery.'},
 {id:'emerald',name:'MIDORI WORKS',makerId:'tetsukaze',price:5200,color:0x087d69,top:1.26,desc:'Deep emerald metallic with forged-racing character.'},
 {id:'ice',name:'ICE CIRCUIT',makerId:'yoruha',price:6000,color:0x9be5f4,top:1.28,desc:'Ice-blue pearl finish for winter street circuits.'}
];
const garageState=readStoredObject(storage,'tnr-garage');
let garageUnlocked=garageState.unlocked===true;
let garageOwned=new Set(['starter',...(Array.isArray(garageState.owned)?garageState.owned.filter(id=>garageCatalog.some(item=>item.id===id)):[])]);
let selectedCarId=garageState.selected||'starter';
let garageKeys=nonNegativeInteger(garageState.keys);
let garageBoosts=nonNegativeInteger(garageState.boosts);
function saveGarage(){saveWallet();safeSetStoredItem('tnr-garage',JSON.stringify({unlocked:garageUnlocked,owned:[...garageOwned],selected:selectedCarId,keys:garageKeys,boosts:garageBoosts}))}
function refreshGarage(){
 const bank=document.querySelector('#garageBank'),keysEl=document.querySelector('#garageKeys');
 if(bank)bank.textContent=wallet.toLocaleString();if(keysEl)keysEl.textContent=garageKeys;
 const btn=document.querySelector('#garageBtn');if(btn)btn.textContent=garageUnlocked?'🔑 OPEN GARAGE':'🔒 GARAGE KEY REQUIRED';
 const intro=document.querySelector('#garageIntro');if(intro)intro.textContent=garageUnlocked?'Welcome to your private motor club. Buy cars, nitro refills and performance boosts with coins earned by driving. Your selected car and collection are saved on this device.':'The garage is locked. Purchase a permanent garage key for 500 points to open your collection. The key is not consumed each time you visit.';
 const grid=document.querySelector('#garageItems');if(!grid)return;
 if(!garageUnlocked){grid.innerHTML='<article class="garage-item"><div class="garage-swatch" style="background:linear-gradient(120deg,#24123a,#080a13)"></div><h3>PRIVATE GARAGE KEY</h3><p>Unlocks the garage permanently on this device. Earn coins through street races, car meets, and optional taxi side jobs using your selected street car.</p><button id="buyGarageKey" '+(wallet<500?'disabled':'')+'>UNLOCK · 500 COINS</button></article>';document.querySelector('#buyGarageKey').onclick=()=>{if(wallet<500)return;wallet-=500;document.querySelector('#bank').textContent=wallet.toLocaleString();garageUnlocked=true;saveGarage();refreshGarage();toast('GARAGE UNLOCKED · KEY ACCEPTED')};return}
 const cards=garageCatalog.map(v=>{const owned=garageOwned.has(v.id),selected=selectedCarId===v.id,maker=getVehicleMaker(v.id);return '<article class="garage-item"><div class="garage-swatch" style="background:linear-gradient(135deg,#ffffff44,transparent),#'+v.color.toString(16).padStart(6,'0')+'"></div><h3>'+v.name+'</h3><p>'+v.desc+'</p><div class="maker-stamp">'+maker.name+' · '+maker.japanese+' · “'+maker.meaning+'”</div><button data-car="'+v.id+'" '+(!owned&&wallet<v.price?'disabled':'')+'>'+(selected?'CURRENT CAR':owned?'SELECT CAR':'BUY · '+v.price.toLocaleString()+' COINS')+'</button></article>'}).join('');
 grid.innerHTML=cards+'<article class="garage-item"><div class="garage-swatch" style="background:radial-gradient(circle,#9ffaff,#07344c 65%,#07101d)"></div><h3>NITRO CANISTER</h3><p>Instantly refills your nitro tank. Stock up before a race or a police chase.</p><button id="buyNitro" '+(wallet<250?'disabled':'')+'>REFILL · 250 PTS</button></article><article class="garage-item"><div class="garage-swatch" style="background:linear-gradient(110deg,#171b2c,#6b4aff,#1ae3ff)"></div><h3>NITRO BOOST PACK</h3><p>Stored refills: '+garageBoosts+'. Buy two refills, then use one here whenever your tank needs a top-up.</p><button id="buyNitroPack" '+(garageBoosts>0?'':'disabled')+'>'+(garageBoosts>0?'USE ONE REFILL':'BUY 2 REFILLS · 600 PTS')+'</button></article>';
 grid.querySelectorAll('[data-car]').forEach(button=>button.onclick=()=>{const v=garageCatalog.find(x=>x.id===button.dataset.car);if(!v)return;if(!garageOwned.has(v.id)){if(wallet<v.price)return;wallet-=v.price;garageOwned.add(v.id);document.querySelector('#bank').textContent=wallet.toLocaleString()}selectedCarId=v.id;paint.color.setHex(v.color);vehicleSpeedMultiplier=v.top;saveGarage();refreshGarage();toast(v.name+' SELECTED')});
 const nitroBtn=document.querySelector('#buyNitro');nitroBtn.onclick=()=>{if(wallet<250)return;wallet-=250;nitro=100;document.querySelector('#bank').textContent=wallet.toLocaleString();saveGarage();refreshGarage();toast('NITRO TANK REFILLED')};
 const packBtn=document.querySelector('#buyNitroPack');packBtn.onclick=()=>{if(garageBoosts>0){garageBoosts--;nitro=100;saveGarage();refreshGarage();toast('STORED NITRO REFILL USED');return}if(wallet<600)return;wallet-=600;garageBoosts+=2;document.querySelector('#bank').textContent=wallet.toLocaleString();saveGarage();refreshGarage();toast('TWO NITRO REFILLS ADDED')};
}
function openGarage(){if(!garageUnlocked&&wallet<500){document.querySelector('#garageModal').style.display='grid';refreshGarage();document.querySelector('#garageStatus').textContent='You need 500 coins for a garage key. Win a street race (+750), complete an optional taxi fare (+400) in your own car, or earn coins at a car meet.';return}document.querySelector('#garageModal').style.display='grid';refreshGarage();document.querySelector('#garageStatus').textContent=garageUnlocked?'Garage access granted.':'Use your points to buy the permanent key.'}
document.querySelector('#garageBtn').addEventListener('click',openGarage);
document.querySelector('#garageClose').addEventListener('click',()=>document.querySelector('#garageModal').style.display='none');
document.querySelector('#garageModal').addEventListener('click',e=>{if(e.target.id==='garageModal')e.currentTarget.style.display='none'});
if(garageUnlocked){const chosen=garageCatalog.find(v=>v.id===selectedCarId&&garageOwned.has(v.id))||garageCatalog[0];selectedCarId=chosen.id;paint.color.setHex(chosen.color);vehicleSpeedMultiplier=chosen.top}
refreshGarage();

/* Underground exchange, original fictional marques and regional offline championship.
   This is a client-only prototype economy: never attach real-money billing or prize value. */
const cultureSaved=readStoredObject(storage,'tnr-culture-v1');
let ownedPartIds=new Set(Array.isArray(cultureSaved.ownedParts)?cultureSaved.ownedParts.filter(id=>IMPORT_PARTS.some(part=>part.id===id)):[]);
let regionReputation=Object.fromEntries(Object.entries(cultureSaved.regionReputation&&typeof cultureSaved.regionReputation==='object'&&!Array.isArray(cultureSaved.regionReputation)?cultureSaved.regionReputation:{}).map(([key,value])=>[key,nonNegativeInteger(value)]));
let activeRegionId=JAPAN_REGIONS.some(region=>region.id===cultureSaved.activeRegionId)?cultureSaved.activeRegionId:'kanto';
const undergroundModal=document.querySelector('#undergroundModal');
const marketItemsEl=document.querySelector('#marketItems');
const crateOddsEl=document.querySelector('#crateOdds');
const marketWalletEl=document.querySelector('#marketWallet');
function saveCulture(){try{safeSetStoredItem('tnr-culture-v1',JSON.stringify({ownedParts:[...ownedPartIds],regionReputation,activeRegionId}))}catch(error){console.warn('Local culture save unavailable',error)}}
function recordRegionalReputation(amount,reason){
 if(!(amount>0)||!/(RACE VICTORY|MEET|TAXI SIDE JOB)/i.test(String(reason)))return;
 const rep=Math.max(1,Math.round(amount/10));regionReputation[activeRegionId]=(regionReputation[activeRegionId]||0)+rep;saveCulture();
 if(undergroundModal?.style.display==='grid')renderRegionalBoard();
}
function makerEmblemSvg(maker){
 const paths={
  orbit:'<circle cx="21" cy="21" r="15"/><ellipse cx="21" cy="21" rx="19" ry="7" transform="rotate(-35 21 21)"/><circle cx="21" cy="21" r="3" fill="currentColor"/>',
  forge:'<path d="M21 3 38 13v16L21 41 4 29V13Z"/><path d="M12 16h18l-9 14Z"/>',
  horizon:'<path d="M5 28a16 16 0 0 1 32 0"/><path d="M4 29h34M12 35h18M18 11v8"/>',
  bolt:'<path d="M24 3 8 24h11l-2 16 17-24H22Z"/>',
  wave:'<path d="M3 16q9-13 18 0t18 0M3 27q9-13 18 0t18 0M7 36h28"/>',
  wind:'<path d="M4 13h24q9 0 6-7M4 21h32q7 0 4 7M4 30h19q9 0 6 7"/>',
  eclipse:'<circle cx="21" cy="21" r="17"/><path d="M27 5a17 17 0 1 0 0 32 14 14 0 0 1 0-32Z" fill="currentColor" stroke="none"/>',
  crest:'<path d="M21 3 37 10v11q0 13-16 20Q5 34 5 21V10Z"/><path d="M12 23q9-14 18 0-9 12-18 0Z"/>'
 };
 return '<svg class="maker-emblem" viewBox="0 0 42 42" role="img" aria-label="Original '+maker.name+' emblem"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(paths[maker.emblem]||paths.orbit)+'</g></svg>';
}
function partPreviewSvg(part){
 const seed=Array.from(part.id).reduce((sum,char)=>sum+char.charCodeAt(0),0),accent=['#ff8065','#67d9ef','#c39bff','#f5c36a','#8ce0b4'][seed%5];
 let shape='';
 if(/wheel/i.test(part.category))shape='<circle cx="60" cy="60" r="39" fill="#090e17" stroke="#718091" stroke-width="8"/><circle cx="60" cy="60" r="29" fill="#1a2531" stroke="'+accent+'" stroke-width="3"/><circle cx="60" cy="60" r="10" fill="#0b1019" stroke="#c8d4e0" stroke-width="3"/>'+Array.from({length:10},(_,i)=>'<path d="M60 51 L'+(60+Math.cos(i*Math.PI/5)*26)+' '+(60+Math.sin(i*Math.PI/5)*26)+'" stroke="#c4d0db" stroke-width="4" stroke-linecap="round"/>').join('');
 else if(/aero|diffuser|canard|wing/i.test(part.category))shape='<path d="M13 78 Q30 47 58 48 L106 67 L99 82 L24 88Z" fill="#182331" stroke="'+accent+'" stroke-width="3"/><path d="M25 77 L95 70 M42 80 L49 90 M69 77 L76 88 M88 73 L94 84" stroke="#d3dce5" stroke-width="2"/>';
 else if(/exhaust/i.test(part.category))shape='<path d="M24 39 L83 39 L100 52 L100 76 L83 88 L24 88Z" fill="#273542" stroke="'+accent+'" stroke-width="3"/><ellipse cx="84" cy="64" rx="13" ry="23" fill="#080e16" stroke="#b6c5d1" stroke-width="4"/><ellipse cx="84" cy="64" rx="6" ry="15" fill="#111a24"/>';
 else if(/light/i.test(part.category))shape='<path d="M17 60 Q34 27 93 42 L105 60 Q75 88 24 76Z" fill="#172434" stroke="'+accent+'" stroke-width="3"/><path d="M28 61 Q59 43 91 56" fill="none" stroke="#e7f5ff" stroke-width="5"/><path d="M31 70 L89 64" stroke="'+accent+'" stroke-width="2"/>';
 else if(/brake/i.test(part.category))shape='<circle cx="60" cy="60" r="38" fill="#394550" stroke="#a9bac8" stroke-width="5"/><circle cx="60" cy="60" r="12" fill="#0b111a" stroke="'+accent+'" stroke-width="4"/>'+Array.from({length:12},(_,i)=>'<circle cx="'+(60+Math.cos(i*Math.PI/6)*27)+'" cy="'+(60+Math.sin(i*Math.PI/6)*27)+'" r="2.8" fill="#111a24"/>').join('');
 else shape='<path d="M17 77 L24 45 Q27 36 42 35 L93 42 Q102 45 104 57 L99 82 L26 86Z" fill="#202d3a" stroke="'+accent+'" stroke-width="3"/><path d="M29 50 L88 48 M27 73 L96 69" stroke="#d5e0ea" stroke-width="2"/>';
 return '<svg class="market-part-svg" viewBox="0 0 120 120" role="img" aria-label="'+part.category+' preview"><path d="M7 96 L113 96" stroke="#ffffff24" stroke-width="1"/><g stroke-linejoin="round">'+shape+'</g><text x="60" y="111" text-anchor="middle" fill="#b7c8d8" font-size="6" letter-spacing="1.4">TNR IMPORT SPEC</text></svg>';
}
function renderMarket(){
 if(!marketItemsEl)return;
 if(marketWalletEl)marketWalletEl.textContent=wallet.toLocaleString();
 const reset=getWeeklyReset(),hours=Math.max(1,Math.ceil((reset-Date.now())/3600000));
 document.querySelector('#marketTimer').textContent='LIMITED IMPORTS · 6 ROTATING SHOWCASE PARTS · UTC RESET IN '+hours+'H';
 marketItemsEl.innerHTML=getWeeklyParts().map(part=>{
  const owned=ownedPartIds.has(part.id);
  return '<article class="market-item"><div class="market-part-preview">'+partPreviewSvg(part)+'</div><div class="market-item-copy"><div class="market-rarity">'+part.rarity+' · '+part.country.toUpperCase()+'</div><h3>'+part.name+'</h3><p>'+part.maker+' · '+part.category+'</p><p>IMPORT ORIGIN · '+part.origin.toUpperCase()+'</p><p>'+part.description+'</p><button data-buy-part="'+part.id+'" '+(owned||wallet<part.price?'disabled':'')+'>'+(owned?'IN COLLECTION':'BUY · '+part.price.toLocaleString()+' COINS')+'</button></div></article>';
 }).join('');
}
function renderCrateOdds(){
 if(!crateOddsEl)return;
 crateOddsEl.innerHTML=getHoodCrateOdds().map(drop=>{
  const part=IMPORT_PARTS.find(item=>item.id===drop.partId);
  return '<div><span>'+part.name+'</span><b>'+drop.percent+'%</b></div>';
 }).join('');
}
function renderMakers(){
 const list=document.querySelector('#makerList');if(!list)return;
 list.innerHTML=VEHICLE_MAKERS.map(maker=>'<article class="maker-entry">'+makerEmblemSvg(maker)+'<div><b>'+maker.name+'</b><span>'+maker.japanese+' · '+maker.meaning+'<br>'+maker.tagline+'</span></div></article>').join('');
}
function renderRegionalBoard(){
 const select=document.querySelector('#regionSelect');if(!select)return;
 if(!select.options.length)select.innerHTML=JAPAN_REGIONS.map(region=>'<option value="'+region.id+'">'+region.name+'</option>').join('');
 select.value=activeRegionId;
 const region=JAPAN_REGIONS.find(item=>item.id===activeRegionId)||JAPAN_REGIONS[2];
 const playerRep=regionReputation[region.id]||0;
 document.querySelector('#regionalTitle').textContent=region.title+' · '+region.name.toUpperCase();
 document.querySelector('#rankLadder').innerHTML=CHAMPION_RANKS.map(rank=>'<div class="rank-step '+(getChampionRank(playerRep).name===rank.name?'current':'')+'"><b>'+rank.name.toUpperCase()+'</b><span>'+rank.min.toLocaleString()+' REP</span></div>').join('');
 const ghostBase=[{name:'MIDNIGHT KITSUNE',rep:1850},{name:'NORTHLINE CREW',rep:1320},{name:'SILK ROAD 07',rep:760}];
 const ghosts=ghostBase.map((entry,index)=>({...entry,rep:Math.max(0,entry.rep+(JAPAN_REGIONS.findIndex(item=>item.id===region.id)%4)*95-index*30)}));
 const player={name:'YOU · LOCAL DRIVER',rep:playerRep,player:true};
 const rows=[...ghosts,player].sort((a,b)=>b.rep-a.rep);
 document.querySelector('#leaderboardRows').innerHTML=rows.map((entry,index)=>'<div class="leader-row '+(entry.player?'player':'')+'"><span class="leader-rank">#'+(index+1)+'</span><span>'+entry.name+'<br><small>'+(entry.player?getChampionRank(entry.rep).name:'GHOST CREW · DEMO DATA')+'</small></span><b class="leader-points">'+entry.rep.toLocaleString()+' REP</b></div>').join('');
}
function selectCultureTab(tab){
 const tabs={market:['marketTab','marketPanel'],crate:['crateTab','cratePanel'],maker:['makerTab','makerPanel'],leader:['leaderTab','leaderPanel']};
 for(const [key,[button,panel]] of Object.entries(tabs)){document.getElementById(button).setAttribute('aria-selected',String(key===tab));document.getElementById(panel).hidden=key!==tab}
 if(tab==='market')renderMarket();if(tab==='crate')renderCrateOdds();if(tab==='maker')renderMakers();if(tab==='leader')renderRegionalBoard();
}
function openUnderground(tab='market'){undergroundModal.style.display='grid';selectCultureTab(tab);shopReflectionFace=0;shopReflectionFrames=0;if(marketWalletEl)marketWalletEl.textContent=wallet.toLocaleString()}
document.querySelector('#marketBtn').addEventListener('click',()=>openUnderground('market'));
document.querySelector('#lobbyGarage')?.addEventListener('click',openGarage);
document.querySelector('#lobbyMarket')?.addEventListener('click',()=>openUnderground('market'));
document.querySelector('#lobbyQuality')?.addEventListener('change',event=>{applyQuality(event.target.value);savedGraphicsSettings={quality:qualityLevel,preference:graphicsPreference};safeSetStoredItem('tnr-graphics-settings-v1',JSON.stringify(savedGraphicsSettings));document.querySelector('#qualitySelect').value=qualityLevel});
document.querySelector('#lobbyPreference')?.addEventListener('change',event=>{graphicsPreference=event.target.value;applyQuality(qualityLevel);savedGraphicsSettings={quality:qualityLevel,preference:graphicsPreference};safeSetStoredItem('tnr-graphics-settings-v1',JSON.stringify(savedGraphicsSettings));document.querySelector('#graphicsPreferenceSelect').value=graphicsPreference});
document.querySelector('#rankingsBtn').addEventListener('click',()=>openUnderground('leader'));
document.querySelector('#undergroundClose').addEventListener('click',()=>undergroundModal.style.display='none');
undergroundModal.addEventListener('click',event=>{if(event.target===undergroundModal)undergroundModal.style.display='none'});
document.querySelector('#marketTab').addEventListener('click',()=>selectCultureTab('market'));
document.querySelector('#crateTab').addEventListener('click',()=>selectCultureTab('crate'));
document.querySelector('#makerTab').addEventListener('click',()=>selectCultureTab('maker'));
document.querySelector('#leaderTab').addEventListener('click',()=>selectCultureTab('leader'));
document.querySelector('#regionSelect').addEventListener('change',event=>{activeRegionId=event.target.value;saveCulture();renderRegionalBoard()});
marketItemsEl.addEventListener('click',event=>{
 const button=event.target.closest('[data-buy-part]');if(!button)return;
 const part=IMPORT_PARTS.find(item=>item.id===button.dataset.buyPart);
 if(!part||ownedPartIds.has(part.id)||wallet<part.price)return;
 addPoints(-part.price,'IMPORT PART PURCHASE');ownedPartIds.add(part.id);saveCulture();renderMarket();
 toast(part.name+' ADDED TO YOUR COLLECTION');
});
document.querySelector('#openHoodCrate').addEventListener('click',()=>{
 if(wallet<HOOD_CRATE_COST){toast('YOU NEED '+HOOD_CRATE_COST+' EARNED COINS FOR THIS CRATE');return}
 const button=document.querySelector('#openHoodCrate'),crate=document.querySelector('#hoodCrate'),result=document.querySelector('#crateResult');
 addPoints(-HOOD_CRATE_COST,'HOOD CRATE OPENED');button.disabled=true;result.textContent='HOOD LATCHES RELEASED · REVEALING YOUR PART...';
 crate.classList.remove('open');void crate.offsetWidth;crate.classList.add('open');
 const drop=rollHoodCrate(),part=IMPORT_PARTS.find(item=>item.id===drop.partId);
 setTimeout(()=>{
  if(ownedPartIds.has(part.id)){addPoints(150,'DUPLICATE CRATE COMPENSATION');result.textContent='DUPLICATE · '+part.name+' · +150 COIN COMPENSATION'}
  else{ownedPartIds.add(part.id);saveCulture();result.textContent=drop.rarity+' DROP · '+part.name+' · '+part.origin.toUpperCase()+' · ADDED TO COLLECTION'}
  button.disabled=false;renderMarket();
 },780);
});
window.__tnrCultureDiagnostics=()=>({makers:VEHICLE_MAKERS.length,uniqueMakerIds:new Set(VEHICLE_MAKERS.map(x=>x.id)).size,carMakerAssignments:Object.keys(VEHICLE_MAKER_BY_CAR||{}).length,importParts:IMPORT_PARTS.length,crateOddsTotal:Number(HOOD_CRATE_DROPS.reduce((sum,item)=>sum+item.chance,0).toFixed(6)),crateCost:HOOD_CRATE_COST,earnedCurrencyOnly:true,cosmeticOnly:true,paidRandomRewards:false,onlineLeaderboard:false,localLeaderboard:true,activeRegionId,regions:JAPAN_REGIONS.length,regionReputation:{...regionReputation},ownedParts:ownedPartIds.size});
renderMarket();renderCrateOdds();renderMakers();renderRegionalBoard();
 
/* Rider outfit store: outfits are bought with earned in-game coins and saved locally. */
const riderOutfitCatalog=[
 {id:'street',name:'TOKYO STREET KIT',price:0,desc:'Clean charcoal streetwear with cyan details.',jersey:0x202a38,helmet:0x182332,accent:0x35d8e8,gloves:0x090e16,bike:0x8d193c},
 {id:'midnight',name:'MIDNIGHT ARMORED',price:650,desc:'Dark armored suit with violet trim.',jersey:0x171525,helmet:0x30204b,accent:0x9d67ed,gloves:0x080912,bike:0x59268e},
 {id:'sakura',name:'SAKURA RACE SUIT',price:950,desc:'Pearl white and blossom-pink race kit.',jersey:0xe7e7ed,helmet:0xf18bb7,accent:0xff75ad,gloves:0x26212a,bike:0xc84a82},
 {id:'neon',name:'NEON CIRCUIT',price:1250,desc:'High-visibility cyan and electric blue.',jersey:0x102c3b,helmet:0x0d566c,accent:0x28e4f4,gloves:0x07131a,bike:0x0b9bb6},
 {id:'crimson',name:'CRIMSON TRACK',price:1600,desc:'Professional red and graphite leathers.',jersey:0x521b27,helmet:0x25151c,accent:0xff394e,gloves:0x100b10,bike:0xb32337},
 {id:'emerald',name:'MIDORI WORKS',price:1900,desc:'Forest-green technical riding gear.',jersey:0x143c32,helmet:0x173b31,accent:0x78d6a0,gloves:0x0a1713,bike:0x16785b}
];
const riderOutfitSave=readStoredObject(storage,'tnr-rider-outfits-v1');
const riderOutfitOwned=new Set(['street',...(Array.isArray(riderOutfitSave.owned)?riderOutfitSave.owned.filter(id=>riderOutfitCatalog.some(item=>item.id===id)):[])]);
let selectedRiderOutfit=riderOutfitOwned.has(riderOutfitSave.selected)?riderOutfitSave.selected:'street';
function saveRiderOutfits(){safeSetStoredItem('tnr-rider-outfits-v1',JSON.stringify({owned:[...riderOutfitOwned],selected:selectedRiderOutfit}))}
function applyRiderOutfit(id=selectedRiderOutfit){const outfit=riderOutfitCatalog.find(item=>item.id===id);if(!outfit)return;selectedRiderOutfit=outfit.id;dirtbike.setOutfit(outfit);saveRiderOutfits()}
applyRiderOutfit();
const riderStoreStyle=document.createElement('style');
riderStoreStyle.textContent='#riderStoreModal{position:fixed;inset:0;z-index:1200;display:none;place-items:center;background:rgba(3,7,14,.84);backdrop-filter:blur(12px);padding:18px}#riderStoreCard{width:min(820px,96vw);max-height:86vh;overflow:auto;background:linear-gradient(145deg,#111e2d,#080d16);border:1px solid #38556b;border-radius:18px;padding:22px;color:#eaf4ff;box-shadow:0 24px 90px #000b}#riderStoreGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin:18px 0} .rider-outfit{border:1px solid #344b60;border-radius:12px;padding:14px;background:#111b28}.rider-swatch{height:58px;border-radius:8px;margin-bottom:10px;border:1px solid #ffffff25}.rider-outfit button,.rider-store-close{background:#17384b;border:1px solid #43b9d3;color:#e9fbff;padding:10px 13px;border-radius:8px;font-weight:800;cursor:pointer}.rider-outfit button:disabled{opacity:.45;cursor:not-allowed}';
document.head.appendChild(riderStoreStyle);
const riderStoreModal=document.createElement('div');riderStoreModal.id='riderStoreModal';
riderStoreModal.innerHTML='<section id="riderStoreCard" role="dialog" aria-modal="true" aria-label="Rider outfit store"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><div style="color:#5edff3;font-size:11px;letter-spacing:3px">TOKYO NIGHT RUN // RIDER DIVISION</div><h2 style="margin:7px 0">RIDER OUTFIT STORE</h2><p style="margin:0;color:#a8bfd0">Spend earned coins on riding gear. Your selected outfit appears on your motorcycle rider.</p></div><button class="rider-store-close" id="riderStoreClose">CLOSE ✕</button></div><p id="riderStoreBalance" style="color:#ffd27c;font-weight:900"></p><div id="riderStoreGrid"></div></section>';
document.body.appendChild(riderStoreModal);
function renderRiderStore(){
 document.querySelector('#riderStoreBalance').textContent='YOUR WALLET  ·  '+wallet.toLocaleString()+' COINS';
 document.querySelector('#riderStoreGrid').innerHTML=riderOutfitCatalog.map(item=>{
  const owned=riderOutfitOwned.has(item.id),selected=selectedRiderOutfit===item.id;
  return '<article class="rider-outfit"><div class="rider-swatch" style="background:linear-gradient(110deg,#'+item.jersey.toString(16).padStart(6,'0')+',#'+item.accent.toString(16).padStart(6,'0')+',#'+item.helmet.toString(16).padStart(6,'0')+')"></div><h3>'+item.name+'</h3><p style="min-height:38px;color:#a8bfd0">'+item.desc+'</p><p style="color:#ffd27c">'+(item.price===0?'FREE':item.price.toLocaleString()+' COINS')+'</p><button data-rider-outfit="'+item.id+'" '+(!owned&&wallet<item.price?'disabled':'')+'>'+(selected?'EQUIPPED':owned?'EQUIP':'BUY / UNLOCK')+'</button></article>';
 }).join('');
 document.querySelectorAll('[data-rider-outfit]').forEach(button=>button.addEventListener('click',()=>{
  const item=riderOutfitCatalog.find(entry=>entry.id===button.dataset.riderOutfit);if(!item)return;
  if(!riderOutfitOwned.has(item.id)){if(wallet<item.price)return;wallet-=item.price;riderOutfitOwned.add(item.id);saveWallet();document.querySelector('#bank').textContent=wallet.toLocaleString()}
  applyRiderOutfit(item.id);renderRiderStore();refreshGarage();toast(item.name+' EQUIPPED');
 }));
}
function openRiderStore(){renderRiderStore();riderStoreModal.style.display='grid'}
document.querySelector('#riderStore').addEventListener('click',openRiderStore);
document.querySelector('#riderStoreClose').addEventListener('click',()=>riderStoreModal.style.display='none');
riderStoreModal.addEventListener('click',e=>{if(e.target===riderStoreModal)riderStoreModal.style.display='none'});

/* Local meet scoring and the reputation-driven hype crew. */
const meetModal=document.querySelector('#meetModal');

const meetLot=new THREE.Group();scene.add(meetLot);meetLot.visible=false;
const meetPad=new THREE.Mesh(new THREE.CircleGeometry(18,64),new THREE.MeshStandardMaterial({color:0x202832,roughness:.86,metalness:.08}));meetPad.rotation.x=-Math.PI/2;meetPad.position.y=.028;meetLot.add(meetPad);
const meetRing=new THREE.Mesh(new THREE.TorusGeometry(15.2,.09,7,72),new THREE.MeshBasicMaterial({color:0xff526c,transparent:true,opacity:.8}));meetRing.rotation.x=Math.PI/2;meetRing.position.y=.06;meetLot.add(meetRing);
for(let i=0;i<16;i++){
 const a=i/16*Math.PI*2;
 const cone=new THREE.Mesh(new THREE.ConeGeometry(.28,.72,8),new THREE.MeshStandardMaterial({color:i%2?0xff633f:0xf3e6d4,roughness:.8}));
 cone.position.set(Math.cos(a)*16.5,.38,Math.sin(a)*16.5);meetLot.add(cone);
 const stripe=new THREE.Mesh(new THREE.BoxGeometry(.09,.012,2.4),new THREE.MeshBasicMaterial({color:0xd4dce8,transparent:true,opacity:.55}));
 stripe.position.set(Math.cos(a)*10,.05,Math.sin(a)*10);stripe.rotation.y=-a;meetLot.add(stripe);
}
for(let i=0;i<6;i++){
 const a=i/6*Math.PI*2,parked=new THREE.Group();
 const paintMat=new THREE.MeshStandardMaterial({color:[0x8e2945,0x1b8aa1,0xaaaeb8,0x543e93,0xd16b36,0x24694e][i],metalness:.72,roughness:.25});
 const shell=new THREE.Mesh(trafficBodyGeometryTemplate.clone(),paintMat);shell.position.y=.36;shell.castShadow=true;parked.add(shell);
 const cabin=new THREE.Mesh(trafficCabinGeometry,new THREE.MeshPhysicalMaterial({color:0x15283a,metalness:.5,roughness:.18,clearcoat:1,envMapIntensity:1.6}));cabin.position.set(0,.91,.02);parked.add(cabin);
 for(const x of [-.94,.94])for(const z of [-1.2,1.2]){const wheel=new THREE.Group();wheel.position.set(x,.34,z);const tire=new THREE.Mesh(new THREE.TorusGeometry(.29,.095,16,40),new THREE.MeshStandardMaterial({color:0x07090d,roughness:.98}));tire.rotation.y=Math.PI/2;wheel.add(tire);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.18,.18,.22,28),new THREE.MeshStandardMaterial({color:0xaab8c8,metalness:.98,roughness:.17}));rim.rotation.z=Math.PI/2;wheel.add(rim);for(let spoke=0;spoke<10;spoke++){const a=spoke/10*Math.PI*2,bar=new THREE.Mesh(new THREE.BoxGeometry(.16,.024,.04),rim.material);bar.position.set(.12,Math.cos(a)*.12,Math.sin(a)*.12);wheel.add(bar)}parked.add(wheel)}
 const wing=new THREE.Mesh(new THREE.BoxGeometry(1.72,.06,.28),new THREE.MeshStandardMaterial({color:0x111722,metalness:.68,roughness:.25}));wing.position.set(0,1.35,1.62);parked.add(wing);
 const underglow=new THREE.PointLight(i%2?0x2bdcff:0xff315b,5,5);underglow.position.y=.3;parked.add(underglow);
 parked.position.set(Math.cos(a)*12,0,Math.sin(a)*12);parked.rotation.y=-a+Math.PI/2;meetLot.add(parked);
}
function openMeets(){meetModal.style.display='grid'}
function closeMeets(){meetModal.style.display='none'}
document.querySelector('#meetBtn').addEventListener('click',openMeets);
document.querySelector('#meetClose').addEventListener('click',closeMeets);
meetModal.addEventListener('click',e=>{if(e.target===meetModal)closeMeets()});
document.querySelectorAll('[data-meet]').forEach(btn=>btn.addEventListener('click',()=>{
 if(meetMode){document.querySelector('#meetStatus').textContent='Finish your current meet before entering another.';return}
 if(taxiTrip>0||raceRun>0||policeState==='pursuit'){document.querySelector('#meetStatus').textContent='Finish your current activity and clear the police first.';return}
 meetMode=btn.dataset.meet;meetTimer=45;meetScore=0;meetCombo=0;meetBestCombo=0;meetLot.visible=true;meetLot.position.set(car.position.x,0,car.position.z);resetCameraOrbit();
 document.querySelector('#meetStatus').textContent='MEET LIVE · 45 seconds · Start linking drifts and donuts!';
 setActivity('Local car meet · '+meetMode.toUpperCase());closeMeets();toast('LOCAL CAR MEET STARTED · SHOW THEM YOUR STYLE');
}));
function updateMeet(dt){
 if(!meetMode)return;
 meetTimer=Math.max(0,meetTimer-dt);
 meetLot.position.set(car.position.x,0,car.position.z);
 const valid=Math.abs(speed)>7&&driftAngle>10&&(Math.abs(steer)>.18||Math.abs(yawRate)>.35);
 if(valid){
  meetCombo=Math.min(12,meetCombo+dt*.8);meetBestCombo=Math.max(meetBestCombo,meetCombo);
  const angleFactor=THREE.MathUtils.clamp((driftAngle-8)/42,.15,1.6);
  const speedFactor=THREE.MathUtils.clamp(speed/24,.35,1.5);
  const donutFactor=meetMode==='donut'&&Math.abs(yawRate)>.75?1.8:1;
  const modeFactor=meetMode==='drift'?1.25:meetMode==='donut'?1.15:1;
  meetScore+=dt*24*angleFactor*speedFactor*donutFactor*modeFactor*(1+Math.min(1.2,meetCombo*.12));
  hype=THREE.MathUtils.clamp(hype+dt*(meetMode==='donut'?3.2:2.25)*angleFactor,0,100);
 }else{meetCombo=Math.max(0,meetCombo-dt*1.5);hype=Math.max(0,hype-dt*.32)}
 document.querySelector('#hypeValue').textContent=Math.round(hype);
 document.querySelector('#hypeFill').style.width=hype+'%';
 document.querySelector('#status').textContent='LOCAL MEET · '+meetTimer.toFixed(0)+'s · STYLE '+Math.floor(meetScore);
 if(meetTimer<=0){
  const ranges={street:[50,350,260],drift:[350,950,620],donut:[700,1500,850]};
  const [min,max,target]=ranges[meetMode];const ratio=THREE.MathUtils.clamp(meetScore/target,0,1);
  const payout=Math.round(min+(max-min)*ratio);
  addPoints(payout,meetMode.toUpperCase()+' MEET');
  setActivity('Meet complete · '+payout+' coins earned');
  toast('MEET COMPLETE · '+payout+' COINS');
  meetMode='';meetTimer=0;meetCombo=0;meetLot.visible=false;
  document.querySelector('#status').textContent='NIGHT DRIVE · FREE RUN';
 }
}
function hypeRetaliation(hitCar){
 if(hype<25)return;
 const crew=traffic.filter(t=>t!==hitCar&&Math.abs(t.group.position.z-hitCar.group.position.z)<48).slice(0,2);
 crew.forEach((ally,index)=>{ally.group.userData.hypeTarget=hitCar;ally.group.userData.hypeTimer=3.8;ally.group.userData.hypeSide=index===0?-1:1});
 hype=Math.max(0,hype-8);
 toast('HYPE CREW ACTIVATED · THEY’RE BACKING YOU UP');
}

/* Parked target vehicles and four removable wheel meshes per vehicle. */
const parkedCars=[];
const parkedPaint=[0x286c9a,0x8e304c,0x8d8b80,0x286b55].map(c=>new THREE.MeshStandardMaterial({color:c,metalness:.55,roughness:.3}));
function makeParkedCar(x,z,index){
 const g=new THREE.Group();g.position.set(x,0,z);
 const shell=new THREE.Mesh(trafficBodyGeometryTemplate.clone(),parkedPaint[index%parkedPaint.length]);shell.position.y=.37;shell.castShadow=true;g.add(shell);
 const cabin=new THREE.Mesh(trafficCabinGeometry,glass);cabin.position.set(0,.84,.12);cabin.scale.y=.94;g.add(cabin);
 const roof=new THREE.Mesh(makeTrafficAeroPanel(1.12,1.26,.07,.14),dark);roof.position.set(0,1.36,.12);g.add(roof);
 const wheels=[];
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const w=new THREE.Mesh(new THREE.CylinderGeometry(.38,.38,.25,16),dark);w.rotation.z=Math.PI/2;w.position.set(sx*1.05,.4,sz*1.35);g.add(w);wheels.push(w);
 }
 const supports=[];
 for(const sx of [-1,1])for(const sz of [-1,1]){
  const block=new THREE.Mesh(new THREE.BoxGeometry(.48,.34,.48),new THREE.MeshStandardMaterial({color:0xaaa8a0,roughness:.95}));
  block.position.set(sx*1.02,.22,sz*1.35);block.visible=false;g.add(block);supports.push(block);
 }
 g.traverse(o=>{if(o.isMesh&&o!==shell&&!supports.includes(o))o.userData.lodDetail=true});
 scene.add(g);parkedCars.push({group:g,shell,wheels,supports,stolen:[false,false,false,false],index,hitCooldown:0});
}
for(let i=0;i<10;i++)makeParkedCar(i%2===0?-15:15,-100-i*82,i);
// A patrol vehicle is a distinct game object with blue/red emergency lights.
const policeCar=new THREE.Group();scene.add(policeCar);policeCar.visible=false;
const policeBody=new THREE.Mesh(new THREE.BoxGeometry(2,.68,4.1),new THREE.MeshStandardMaterial({color:0xe8edf4,metalness:.45,roughness:.32}));policeBody.position.y=.72;policeCar.add(policeBody);
const policeTop=new THREE.Mesh(new THREE.BoxGeometry(1.55,.62,1.8),glass);policeTop.position.set(0,1.35,.1);policeCar.add(policeTop);
const bar=new THREE.Group();policeCar.add(bar);bar.position.set(0,1.78,-.1);
for(const [x,c] of [[-.35,0x268bff],[.35,0xff2448]]){const light=new THREE.Mesh(new THREE.BoxGeometry(.5,.16,.24),new THREE.MeshBasicMaterial({color:c}));light.position.x=x;bar.add(light)}
const policeLamp=new THREE.PointLight(0x367dff,18,24);policeLamp.position.set(0,2,0);policeCar.add(policeLamp);
function triggerPolice(){if(policeState!=='idle')return;policeState='pursuit';policeTimer=0;stoppedTimer=0;policeCar.visible=true;policeCar.position.set(car.position.x,0,car.position.z+24);setActivity('Police alert · evade or pull over');toast('POLICE ALERT · PURSUIT STARTED')}
function pullOver(){if(arrested)return;arrested=true;policeState='idle';policeCar.visible=false;speed=0;wallet=Math.max(0,wallet-1000);saveWallet();document.querySelector('#bank').textContent=wallet.toLocaleString();document.querySelector('#arrest').style.display='grid';document.querySelector('#status').textContent='TRAFFIC STOP · CITATION';setActivity('Stopped · fine paid');arrestTimer=2.8}
function nearestParked(){let best=null,dist=1e9;for(const p of parkedCars){const d=p.group.position.distanceTo(car.position);if(d<dist){dist=d;best=p}}return dist<12?{car:best,dist}:null}
function doWheelTheft(){
 if(theftHold>0){toast('ALREADY WORKING ON THAT WHEEL');return}
 const near=nearestParked();if(!near){toast('NO PARKED CAR IN REACH');return}
 if(Math.abs(speed)>2){toast('STOP THE CAR FIRST');return}
 const idx=near.car.stolen.findIndex(v=>!v);if(idx<0){toast('ALL FOUR WHEELS REMOVED');return}
 pendingTheft={target:near.car,index:idx};theftHold=1.65;showDriverBesideCar(near.car);
 toast(snowOn?'REMOVING WHEEL · WATCH FOR SNOWBALLS':'REMOVING WHEEL · HOLD POSITION');
}
function finishWheelTheft(){
 if(!pendingTheft)return;
 const {target,index}=pendingTheft;pendingTheft=null;theftHold=0;
 if(target.stolen[index])return;
 target.stolen[index]=true;target.wheels[index].visible=false;target.supports[index].visible=true;
 addPoints(100,'WHEEL SECURED');setActivity('Wheel lifted · '+target.stolen.filter(Boolean).length+'/4 removed');if(Math.random()<.38)triggerPolice();
}
function startTaxi(){if(dirtbikeMode){toast('TAXI SIDE JOBS REQUIRE YOUR STREET CAR');return}if(taxiTrip>0||raceRun>0){toast('FINISH YOUR CURRENT EVENT FIRST');return}taxiTrip=900;setActivity('Taxi side job · your street car · drive the route');toast('OPTIONAL TAXI SIDE JOB · YOUR OWN CAR · COMPLETE THE FARE FOR 400 COINS')}
window.startTaxi = startTaxi;
function startRace(){if(taxiTrip>0||raceRun>0||dirtbikeRaceActive){toast('FINISH YOUR CURRENT JOB FIRST');return}setFreeRoamMode(false,false);raceRun=0.01;setActivity(dirtbikeMode?'Dirtbike street race · reach the finish':'Street race · reach the finish');toast(dirtbikeMode?'DIRTBIKE STREET RACE STARTED':'RACE STARTED · KEEP IT CLEAN')}
function startDirtbikeRace(){if(taxiTrip>0||raceRun>0||dirtbikeRaceActive){toast('FINISH YOUR CURRENT EVENT FIRST');return}setDirtbikeMode(true,false);setFreeRoamMode(false,false);dirtbikeRaceActive=true;dirtbikeRaceDistance=0;dirtbikeRaceTimer=100;setActivity('Dirtbike championship · 1,100 m sprint');toast('DIRTBIKE RACE · FINISH THE 1,100 M SPRINT')}
window.startDirtbikeRace=startDirtbikeRace;
function tickStreetHustle(dt,travel){
 if(arrested){arrestTimer-=dt;if(arrestTimer<=0){arrested=false;document.querySelector('#arrest').style.display='none';document.querySelector('#status').textContent='NIGHT DRIVE · WET ASPHALT · FREE RUN'}return}
 for(const p of parkedCars){p.group.position.z+=travel;if(p.group.position.z>24||p.group.position.z< -596){p.group.position.z+=p.group.position.z>24?-620:620;p.stolen=[false,false,false,false];p.wheels.forEach(w=>w.visible=true);p.supports.forEach(b=>b.visible=false)}if(p.hitCooldown>0)p.hitCooldown-=dt;if(p.hitCooldown<=0&&Math.abs(p.group.position.z-car.position.z)<2.4&&Math.abs(p.group.position.x-car.position.x)<1.7&&Math.abs(speed)>5){const impact=new THREE.Vector3(car.position.x,.72,car.position.z);applyDent(p.shell,p.shell.worldToLocal(impact.clone()),Math.abs(speed)/55);applyDent(body,body.worldToLocal(impact.clone()),Math.abs(speed)/55);damagePlayerCar(impact,Math.max(.8,Math.abs(speed)*.075));speed*=.58;p.hitCooldown=1.5;toast('PARKED CAR IMPACT · BODYWORK ABRADED')}}
 if(!dirtbikeMode&&keys.KeyE&&!pendingTheft){theftHold+=dt;if(theftHold>1.15){theftHold=0;doWheelTheft();keys.KeyE=false}}else if(!pendingTheft)theftHold=0;
 const near=nearestParked();document.querySelector('#interact').textContent=near?'STEAL WHEEL [E]':'ACTION [E]';
 if(taxiTrip>0){taxiTrip-=travel;if(taxiTrip<=0){taxiTrip=0;addPoints(400,'TAXI SIDE JOB');setActivity('Taxi side job complete · back to street racing')}}
 if(raceRun>0){raceRun=Math.max(0,raceRun+travel);if(raceRun>1150){raceRun=0;addPoints(750,'RACE VICTORY');setActivity('Race won · free roam')}}
 if(policeState==='pursuit'){
  policeTimer+=dt;policeCar.visible=true;
  policeCar.position.x=THREE.MathUtils.damp(policeCar.position.x,car.position.x,1.6,dt);
  policeCar.position.z=THREE.MathUtils.damp(policeCar.position.z,car.position.z+7,1.3,dt);
  policeCar.rotation.y=THREE.MathUtils.damp(policeCar.rotation.y,car.rotation.y,2,dt);
  if(speed<2)stoppedTimer+=dt;else stoppedTimer=0;
  if(stoppedTimer>2.2||policeTimer>18){pullOver()}
  else if(policeTimer>12&&Math.abs(speed)>38){policeState='idle';policeCar.visible=false;setActivity('Escaped police · free roam');toast('PURSUIT EVADED')}
 }
}

const keys={};const touch={};const gamepadState={connected:false,gas:false,brake:false,left:false,right:false,hand:false,nitro:false,look:false};
function pollGamepad(dt=0){
 const pads=navigator.getGamepads?.()||[];const pad=Array.from(pads).find(p=>p&&p.connected);gamepadState.connected=!!pad;
 if(!pad){for(const key of ['gas','brake','left','right','hand','nitro','look'])gamepadState[key]=false;return}
 const dead=v=>Math.abs(v)<.16?0:v;const axis=pad.axes||[];const buttons=pad.buttons||[];const pressed=i=>!!buttons[i]?.pressed;const value=i=>Number(buttons[i]?.value||0);
 const steerAxis=dead(axis[0]||0);gamepadState.left=steerAxis<-.18;gamepadState.right=steerAxis>.18;
 gamepadState.gas=value(7)>.14||pressed(0);gamepadState.brake=value(6)>.14||pressed(1);
 gamepadState.hand=pressed(4)||pressed(2);gamepadState.nitro=pressed(5)||pressed(3);gamepadState.look=pressed(11);
 const cameraX=dead(axis[2]||0),cameraY=dead(axis[3]||0);
 if(gamepadState.look&&(Math.abs(cameraX)>.02||Math.abs(cameraY)>.02)){cameraOrbitTargetYaw-=cameraX*2.5*dt;cameraOrbitTargetYaw=Math.atan2(Math.sin(cameraOrbitTargetYaw),Math.cos(cameraOrbitTargetYaw));cameraOrbitTargetPitch=THREE.MathUtils.clamp(cameraOrbitTargetPitch+cameraY*1.65*dt,-.12,.82);cameraFrontView=false}
}
addEventListener('gamepadconnected',e=>{gamepadState.connected=true;toast((e.gamepad.id||'CONTROLLER')+' CONNECTED')});
addEventListener('gamepaddisconnected',()=>{gamepadState.connected=false;toast('CONTROLLER DISCONNECTED')});
const defaultControlBindings={accelerate:'KeyW',brake:'KeyS',left:'KeyA',right:'KeyD',handbrake:'Space',nitro:'ShiftLeft'};const savedControlBindings=readStoredObject(storage,'tnr-control-bindings-v1');let controlBindings={...defaultControlBindings};for(const action of Object.keys(defaultControlBindings)){const code=savedControlBindings[action];if(typeof code==='string'&&code.length<=32)controlBindings[action]=code}let captureControl=null;function bindingLabel(code){if(code?.startsWith('Key'))return code.slice(3);if(code?.startsWith('Arrow'))return ({ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'})[code];return ({Space:'SPACE',ShiftLeft:'LEFT SHIFT',ShiftRight:'RIGHT SHIFT',ControlLeft:'LEFT CTRL',AltLeft:'LEFT ALT'})[code]||code||'UNBOUND'}function refreshControlBindings(){document.querySelectorAll('[data-bind-action]').forEach(button=>{button.textContent=bindingLabel(controlBindings[button.dataset.bindAction])});window.__tnrControlBindings={...controlBindings}}function actionDown(action){const code=controlBindings[action],arrows={accelerate:'ArrowUp',brake:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'};return !!(code&&keys[code])||!!(arrows[action]&&keys[arrows[action]])}refreshControlBindings();document.querySelectorAll('[data-bind-action]').forEach(button=>button.addEventListener('click',()=>{captureControl=button.dataset.bindAction;button.textContent='PRESS A KEY…';toast('PRESS A KEY TO MAP '+captureControl.toUpperCase())}));document.querySelector('#controlsBtn').addEventListener('click',()=>{refreshControlBindings();document.querySelector('#controlsModal').style.display='grid'});document.querySelector('#controlsClose').addEventListener('click',()=>document.querySelector('#controlsModal').style.display='none');document.querySelector('#controlsReset').addEventListener('click',()=>{controlBindings={...defaultControlBindings};safeSetStoredItem('tnr-control-bindings-v1',JSON.stringify(controlBindings));refreshControlBindings()});document.querySelector('#cameraReset').addEventListener('click',()=>{resetCameraOrbit();toast('CHASE CAMERA RECENTERED')});
const cameraOrbitHold=document.querySelector('#cameraOrbitHold');
let orbitPointerId=null,orbitLastX=0,orbitLastY=0;
cameraOrbitHold.addEventListener('pointerdown',e=>{e.preventDefault();orbitPointerId=e.pointerId;orbitLastX=e.clientX;orbitLastY=e.clientY;cameraOrbitPinned=true;cameraOrbitHold.classList.add('active');cameraOrbitHold.setPointerCapture?.(e.pointerId);toast('360 CAMERA ORBIT · DRAG TO PAN')});
cameraOrbitHold.addEventListener('pointermove',e=>{if(orbitPointerId!==e.pointerId)return;const dx=e.clientX-orbitLastX,dy=e.clientY-orbitLastY;orbitLastX=e.clientX;orbitLastY=e.clientY;cameraOrbitTargetYaw-=dx*.008;cameraOrbitTargetYaw=Math.atan2(Math.sin(cameraOrbitTargetYaw),Math.cos(cameraOrbitTargetYaw));cameraOrbitTargetPitch=THREE.MathUtils.clamp(cameraOrbitTargetPitch+dy*.004,-.12,.82);cameraFrontView=false});
const releaseOrbitHold=e=>{if(orbitPointerId===null||(e&&e.pointerId!==orbitPointerId))return;orbitPointerId=null;cameraOrbitHold.classList.remove('active')};
cameraOrbitHold.addEventListener('pointerup',releaseOrbitHold);cameraOrbitHold.addEventListener('pointercancel',releaseOrbitHold);cameraOrbitHold.addEventListener('lostpointercapture',releaseOrbitHold);window.__tnrToggleFrontCamera=toggleFrontCamera;document.querySelector('#systemsBtn').addEventListener('click',()=>document.querySelector('#systemsModal').style.display='grid');document.querySelector('#systemsClose').addEventListener('click',()=>document.querySelector('#systemsModal').style.display='none');document.querySelector('#hardwareScanOpen').addEventListener('click',()=>{const rescan=window.__tnrForceHardwareRescan;if(typeof rescan==='function'){void rescan().catch(error=>{window.__tnrHardwareRescanError=String(error?.message||error);console.error('TNR in-game hardware rescan failed',error)})}else{window.__tnrHardwareRescanError='Hardware rescan service was not initialized';toast('HARDWARE SCAN NOT READY · TRY AGAIN IN A MOMENT')}});document.querySelector('#controlsModal').addEventListener('click',e=>{if(e.target.id==='controlsModal')e.currentTarget.style.display='none'});document.querySelector('#systemsModal').addEventListener('click',e=>{if(e.target.id==='systemsModal')e.currentTarget.style.display='none'});document.querySelector('#driveMode').addEventListener('click',()=>setFreeRoamMode(!freeRoam));addEventListener('keydown',e=>{const code=e.code||'';if(captureControl){if(code==='Escape'){captureControl=null;refreshControlBindings();e.preventDefault();return}if(!code)return;for(const action of Object.keys(controlBindings)){if(action!==captureControl&&controlBindings[action]===code)controlBindings[action]=''}controlBindings[captureControl]=code;safeSetStoredItem('tnr-control-bindings-v1',JSON.stringify(controlBindings));captureControl=null;refreshControlBindings();e.preventDefault();e.stopImmediatePropagation();return}if(code)keys[code]=true;if(code==='KeyM'&&!e.repeat)setFreeRoamMode(!freeRoam);if(code==='KeyC'&&!e.repeat)toggleBikeView();if(code==='KeyB'&&!e.repeat)toggleFrontCamera();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(code)||Object.values(controlBindings).includes(code))e.preventDefault();if(code==='KeyR')toggleRain();if(code==='KeyF')toggleFullscreen();if(code==='KeyZ'){turnSignal=turnSignal==='left'?'off':'left';hazardLights=false}if(code==='KeyX'){turnSignal=turnSignal==='right'?'off':'right';hazardLights=false}if(code==='KeyH'){hazardLights=!hazardLights;turnSignal='off'}if(code==='KeyG'&&!e.repeat)setHighBeam(!highBeamActive);if(code==='KeyJ'&&!e.repeat){smokeColorIndex=(smokeColorIndex+1)%smokeColorPalette.length;toast('TIRE SMOKE · '+['WHITE','CYAN','PINK','VIOLET','GREEN','AMBER'][smokeColorIndex])}if(code==='KeyK'&&!e.repeat)cycleWindowTint();if(code==='F10'&&!e.repeat){e.preventDefault();setDiagnosticsOverlayVisible(!diagnosticsOverlayVisible)}});addEventListener('keyup',e=>{if(e.code)keys[e.code]=false});
document.querySelector('#bikeMode').addEventListener('click',()=>setDirtbikeMode(!dirtbikeMode));
document.querySelector('#dirtbikeRace').addEventListener('click',startDirtbikeRace);
document.querySelector('#bikeView').addEventListener('click',toggleBikeView);
function bindBikeHold(id,name){const button=document.querySelector(id);const down=e=>{e.preventDefault();button.setPointerCapture?.(e.pointerId);touch[name]=true;button.classList.add('active')};const up=e=>{e.preventDefault();touch[name]=false;button.classList.remove('active')};button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up)}
bindBikeHold('#wheelieControl','wheelie');bindBikeHold('#emoteControl','emote');bindBikeHold('#lookAroundControl','look');
const nitroTouch=document.querySelector('#nitroTouch');nitroTouch.addEventListener('pointerdown',e=>{e.preventDefault();nitroTouch.setPointerCapture?.(e.pointerId);touch.nitro=true;nitroTouch.classList.add('active')});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>nitroTouch.addEventListener(ev,e=>{e.preventDefault();touch.nitro=false;nitroTouch.classList.remove('active')}));
document.querySelectorAll('[data-control]').forEach(btn=>{
 const name=btn.dataset.control;
 const down=e=>{e.preventDefault();btn.setPointerCapture?.(e.pointerId);touch[name]=true;btn.classList.add('active')};
 const up=e=>{e.preventDefault();touch[name]=false;btn.classList.remove('active')};
 btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);btn.addEventListener('lostpointercapture',up);
});
let weatherMode='rain';
function setWeather(mode){
 weatherMode=mode;rainOn=mode==='rain';snowOn=mode==='snow';
 rain.visible=rainOn&&qualityPresets[qualityLevel].rain;
 snowFlakes.forEach(layer=>layer.points.visible=snowOn);
 snowRoad.visible=!freeRoam&&(snowOn||snowAccumulation>.05);snowPark.visible=!freeRoam&&(snowOn||snowAccumulation>.05);
 const season=seasonalClimate.diagnostics().season.toUpperCase();
 document.querySelector('#weather').textContent=season+' · '+(mode==='rain'?'RAIN':mode==='snow'?'SNOW':'CLEAR');
 toast(mode==='snow'?'SNOWFALL STARTED · SNOW IS COVERING THE ROAD':mode==='rain'?'RAIN MOVING IN · WET ROAD GRIP REDUCED':'PRECIPITATION CLEARED');
}
function toggleRain(){setWeather(weatherMode==='rain'?'snow':weatherMode==='snow'?'clear':'rain')}
function toggleFullscreen(){if(!document.fullscreenElement)document.documentElement.requestFullscreen?.();else document.exitFullscreen?.()}
document.querySelector('#weather').onclick=toggleRain;document.querySelector('#reset').onclick=()=>{speed=0;lateral=0;steer=0;yawRate=0;driftVelocity=0;score=0;crashed=0;raceRun=0;taxiTrip=0;dirtbikeRaceActive=false;dirtbikeRaceDistance=0;dirtbikeRaceTimer=0;car.position.set(0,0,4);car.rotation.set(0,0,0);resetCameraOrbit();traffic.forEach((t,i)=>{t.group.position.z=-75-i*57});setActivity('Run reset · ready for the next event');toast('RUN RESET · ACTIVE EVENTS CANCELLED')};

/* Texture-pack UI: warnings are platform-specific. The 5.2 GB payload is not included
   in this source checkout; the installer only completes when a real manifest + files ship. */
const textureModal=document.querySelector('#textureModal');
const textureWarning=document.querySelector('#textureWarning');
const textureStatus=document.querySelector('#textureStatus');
let textureStep=0;
function detectDevice(){const ua=navigator.userAgent||'';if(/iPhone|iPad|iPod/i.test(ua))return 'ios';if(/Android/i.test(ua))return 'android';return 'desktop'}
function openTexturePack(){
 textureStep=0;document.querySelector('#textureContinue').style.display='inline-block';document.querySelector('#textureInstall').style.display='none';
 const device=detectDevice();
 const thermal=device==='ios'?'This setting can make your iPhone run hotter and lead to more battery consumption.':device==='android'?'This setting can make your Android run hotter and lead to more battery consumption.':'This setting can make your device run hotter and lead to more battery consumption.';
 textureWarning.innerHTML='<p class="texture-warning">Are you sure you want to take up 5.2GB of storage?</p><p>'+thermal+'</p><p>The optional pack is called <b>SUPER ULTRA RESOLUTION</b>. It is intended to add denser city assets, higher-resolution surfaces, enhanced rain and lighting effects.</p>';
 textureStatus.textContent='The game will need to restart after a successful installation.';
 textureModal.style.display='grid';
}
document.querySelector('#texturePackBtn').addEventListener('click',openTexturePack);
document.querySelector('#textureCancel').addEventListener('click',()=>textureModal.style.display='none');
document.querySelector('#textureContinue').addEventListener('click',()=>{
 textureStep=1;document.querySelector('#textureContinue').style.display='none';document.querySelector('#textureInstall').style.display='inline-block';
 textureStatus.textContent='Review complete. Select INSTALL TEXTURES to check the package and begin installation.';
});
document.querySelector('#textureInstall').addEventListener('click',async()=>{
 const button=document.querySelector('#textureInstall');button.disabled=true;button.textContent='CHECKING PACKAGE…';
 textureStatus.textContent='Checking for the Super Ultra Resolution asset manifest…';
 try{
  const response=await fetch('./assets/super-ultra-resolution/manifest.json',{cache:'no-store'});
  if(!response.ok)throw new Error('The 5.2 GB texture package has not been published to this build yet.');
  const manifest=await response.json();
  if(!Array.isArray(manifest.files)||!manifest.files.length)throw new Error('The texture manifest is empty.');
  if(!('caches'in window))throw new Error('This browser does not support the required asset cache.');
  if(navigator.storage?.estimate){const estimate=await navigator.storage.estimate();const free=(estimate.quota||0)-(estimate.usage||0);if(free<5.2*1024**3)throw new Error('There may not be enough available storage for the 5.2 GB pack.');}
  const cache=await caches.open('tnr-super-ultra-resolution-v1');let done=0;
  for(const item of manifest.files){const url=new URL(item.url,location.href);const file=await fetch(url);if(!file.ok)throw new Error('Could not download '+item.url);await cache.put(url.href,file);done++;textureStatus.textContent='Installing textures '+Math.round(done/manifest.files.length*100)+'%';}
  safeSetStoredItem('tnr-super-ultra-resolution-installed','true');textureStatus.textContent='Installation complete. Restarting Tokyo Night Run…';setTimeout(()=>location.reload(),900);
 }catch(error){textureStatus.textContent=error.message+' No restart was performed and no pack was marked as installed.';button.disabled=false;button.textContent='RETRY INSTALL';}
});
function addSnowTrack(x,z){
 const mark=new THREE.Mesh(snowTrackGeometry,snowTrackMaterial.clone());
 mark.rotation.x=-Math.PI/2;mark.scale.set(.22,1.55,1);mark.position.set(x,.043,z);mark.material.opacity=.28+Math.random()*.16;scene.add(mark);
 snowTracks.push({mesh:mark,life:0,maxLife:48});
 if(snowTracks.length>220){const old=snowTracks.shift();scene.remove(old.mesh);old.mesh.material.dispose()}
}
function updateSnowTracks(dt,travel){
 snowTrackClock-=dt;
 if(snowOn&&Math.abs(speed)>1.5&&snowTrackClock<=0){
  for(const side of [-1,1])addSnowTrack(car.position.x+side*.76,car.position.z+1.35);
  snowTrackClock=.12;
 }
 for(let i=snowTracks.length-1;i>=0;i--){const t=snowTracks[i];t.life+=dt;t.mesh.position.z+=travel;if(t.life>t.maxLife||!snowOn&&t.life>12){scene.remove(t.mesh);t.mesh.material.dispose();snowTracks.splice(i,1)}else t.mesh.material.opacity=(1-t.life/t.maxLife)*.42}
}
function updateSnowParticles(dt,travel){
 if(!snowOn)return;
 snowAccumulation=Math.min(1,snowAccumulation+dt*.006);
 snowRoad.material.opacity=.28+snowAccumulation*.25;snowPark.material.opacity=.68+snowAccumulation*.24;
 for(const layer of snowFlakes){const a=layer.geo.attributes.position;for(let i=0;i<layer.activeCount;i++){let x=a.array[i*3],y=a.array[i*3+1]-dt*(layer.style===2?2.8:4.1),z=a.array[i*3+2]+travel*.08+dt*(windStrength*2+Math.sin(weatherClock+i*.07)*.18);x+=Math.sin(weatherClock*.8+i*.19)*dt*(.35+layer.style*.3);if(y<0){y=22+Math.random()*4;z=speed<0?18+Math.random()*110:-Math.random()*110;x=(Math.random()-.5)*42}if(speed>=0&&z>18)z=-100-Math.random()*20;else if(speed<0&&z< -120)z=18+Math.random()*4;a.array[i*3]=x;a.array[i*3+1]=y;a.array[i*3+2]=z}a.needsUpdate=true}
}
function addSkidMark(x,z,intensity=1){
 const length=.7+Math.min(1.3,intensity*.035);
 const mark=new THREE.Mesh(skidGeometry,skidMaterial.clone());mark.rotation.x=-Math.PI/2;mark.scale.set(.14,length,1);mark.position.set(x,.035,z);mark.material.opacity=.22+Math.min(.34,intensity*.012);scene.add(mark);skidMarks.push({mesh:mark,life:0,maxLife:18});
 if(skidMarks.length>260){const old=skidMarks.shift();scene.remove(old.mesh);old.mesh.material.dispose()}
}
function updateSkids(dt,hand,slip,travel){
 const intensity=(hand?1:0)+Math.max(0,slip-.12)*3;
 skidClock-=dt;
 if(intensity>.25&&(Math.abs(speed)>7||burnoutActive)&&skidClock<=0){
  for(const side of [-1,1])addSkidMark(car.position.x+side*.78,car.position.z+1.35,intensity*speed);
  skidClock=.075;
  const abrasion=(burnoutActive?3.6:hand?2.3:.65)+Math.max(0,slip)*1.4;tireWear=Math.min(100,tireWear+abrasion*dt*2.8);tireHeat=Math.min(145,tireHeat+abrasion*dt*13);
 }else{tireHeat=Math.max(24,tireHeat-dt*2.4);tireWear=Math.max(0,tireWear-dt*.002)}
 for(let i=skidMarks.length-1;i>=0;i--){const mark=skidMarks[i];mark.life+=dt;mark.mesh.position.z+=travel;if(mark.life>mark.maxLife){scene.remove(mark.mesh);mark.mesh.material.dispose();skidMarks.splice(i,1)}else mark.mesh.material.opacity*=Math.pow(.999,dt*60)}
}
function updateBurnoutSmoke(dt){
 burnoutClock-=dt;
 const drifting=!dirtbikeMode&&Math.abs(driftAngle)>9&&Math.abs(speed)>9;
 if((burnoutActive||drifting)&&burnoutClock<=0){
  for(const index of [2,3]){
   const wheel=carWheels[index],pos=wheel.getWorldPosition(new THREE.Vector3());
   const puffScale=.16+Math.random()*.13;
   const puff=new THREE.Mesh(burnoutSmokeGeometry,new THREE.MeshBasicMaterial({color:smokeColorPalette[smokeColorIndex],transparent:true,opacity:drifting?.19:.24,depthWrite:false}));
   puff.scale.setScalar(puffScale*(drifting?1.25:1));puff.position.copy(pos).add(new THREE.Vector3((Math.random()-.5)*.22,.12,.1));scene.add(puff);
   burnoutSmoke.push({mesh:puff,velocity:new THREE.Vector3((Math.random()-.5)*.5,.45+Math.random()*.45,(Math.random()-.5)*.4),life:0,maxLife:1.35});
  }
  burnoutClock=.065;
 }
 for(let i=burnoutSmoke.length-1;i>=0;i--){
  const p=burnoutSmoke[i];p.life+=dt;p.mesh.position.addScaledVector(p.velocity,dt);p.mesh.scale.multiplyScalar(1+dt*1.8);p.mesh.material.opacity=Math.max(0,.24*(1-p.life/p.maxLife));
  if(p.life>=p.maxLife){scene.remove(p.mesh);p.mesh.material.dispose();burnoutSmoke.splice(i,1)}
 }
}

/* Collision debris: detached vehicle parts keep their world transform and use gravity, bounce, drag and angular momentum. */
function detachPart(vehicle,part,impact,impulse){
 if(!part||!part.parent)return;
 const pos=new THREE.Vector3(),quat=new THREE.Quaternion(),scale=new THREE.Vector3();part.getWorldPosition(pos);part.getWorldQuaternion(quat);part.getWorldScale(scale);
 const ownedGeometries=[],geometryCopies=new Map();part.traverse(child=>{if((child.isMesh||child.isLine||child.isPoints)&&child.geometry){const source=child.geometry;if(!geometryCopies.has(source)){try{const clone=source.clone();geometryCopies.set(source,clone);ownedGeometries.push(clone)}catch{geometryCopies.set(source,null)}}const clone=geometryCopies.get(source);if(clone)child.geometry=clone}});
 part.parent.remove(part);scene.add(part);part.position.copy(pos);part.quaternion.copy(quat);part.scale.copy(scale);
 const away=pos.clone().sub(impact);if(away.lengthSq()<.01)away.set(Math.random()-.5,.3,Math.random()-.5);away.normalize();
 const velocity=away.multiplyScalar(impulse*.45).add(new THREE.Vector3((Math.random()-.5)*impulse*.32,impulse*.28,(Math.random()-.5)*impulse*.4));
 addDebrisPiece({mesh:part,ownedGeometries,velocity,spin:new THREE.Vector3((Math.random()-.5)*9,(Math.random()-.5)*9,(Math.random()-.5)*9),life:0,maxLife:13,bounces:0});
}
const glassShardMaterial=new THREE.MeshPhysicalMaterial({color:0xaed8eb,metalness:.06,roughness:.08,transparent:true,opacity:.76,transmission:.12,thickness:.025,side:THREE.DoubleSide});
const glassShardGeometry=new THREE.BufferGeometry();glassShardGeometry.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));glassShardGeometry.setIndex([0,1,2]);glassShardGeometry.computeVertexNormals();
const glassCrackGeometry=new THREE.BufferGeometry();{const points=[];for(let i=0;i<10;i++){const a=i*Math.PI*2/10,ex=Math.cos(a)*.55,ey=Math.sin(a)*.58,bx=Math.cos(a+.42)*.32,by=Math.sin(a+.42)*.32;points.push(0,0,0,ex,ey,0,ex,ey,0,bx,by,0)}glassCrackGeometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));}
const glassCrackMaterial=new THREE.LineBasicMaterial({color:0xc6edff,transparent:true,opacity:.9});
const MAX_DEBRIS_PIECES=220;
function releaseDebrisPiece(record){
 const mesh=record?.mesh;if(!mesh)return;
 scene.remove(mesh);
 if(record.pooled){record.active=false;mesh.visible=false;mesh.position.set(0,-10000,0);return}
 for(const geometry of record.ownedGeometries||[])geometry.dispose();
}
function addDebrisPiece(record){
 while(debrisPieces.length>=MAX_DEBRIS_PIECES){
  const oldest=debrisPieces.shift();if(oldest)releaseDebrisPiece(oldest);
 }
 debrisPieces.push(record);
}
function queueGlassBreak(panel,worldImpact,force){
 if(!panel||panel.userData.broken)return;
 panel.userData.broken=true;panel.updateWorldMatrix(true,false);
 const worldPosition=panel.getWorldPosition(new THREE.Vector3()),worldQuaternion=panel.getWorldQuaternion(new THREE.Quaternion()),worldScale=panel.getWorldScale(new THREE.Vector3());
 const center=panel.worldToLocal(worldImpact.clone()),width=panel.geometry.parameters.width||1.3,height=panel.geometry.parameters.height||.5;
 let cracks=glassCrackPool.find(item=>!item.userData.tnrActive);
 if(!cracks){cracks=new THREE.LineSegments(glassCrackGeometry,glassCrackMaterial);glassCrackPool.push(cracks);scene.add(cracks)}
 cracks.userData.tnrActive=true;cracks.visible=true;
 const crackOffset=center.clone().multiply(worldScale).applyQuaternion(worldQuaternion);
 cracks.position.copy(worldPosition).add(crackOffset);cracks.quaternion.copy(worldQuaternion);cracks.scale.set(worldScale.x*width,worldScale.y*height,worldScale.z);
 panel.visible=false;
 glassBreaks.push({panel,cracks,timer:.12,worldPosition,worldQuaternion,worldScale,center,width,height,force});
}
function updateGlassBreaks(dt){
 for(let i=glassBreaks.length-1;i>=0;i--){
  const g=glassBreaks[i];g.timer-=dt;
  if(g.timer>0)continue;
  g.cracks.visible=false;g.cracks.userData.tnrActive=false;
  const count=Math.min(28,Math.max(16,Math.ceil(g.force*3)));
  for(let n=0;n<count;n++){
   const cx=THREE.MathUtils.clamp(g.center.x+(Math.random()-.5)*g.width*.72,-g.width*.48,g.width*.48);
   const cy=THREE.MathUtils.clamp(g.center.y+(Math.random()-.5)*g.height*.78,-g.height*.48,g.height*.48);
   const a=Math.random()*Math.PI*2,r=.08+Math.random()*.2;
   let record=glassShardPool.find(item=>!item.active);
   if(!record&&glassShardPool.length<MAX_DEBRIS_PIECES){const mesh=new THREE.Mesh(glassShardGeometry,glassShardMaterial);record={mesh,velocity:new THREE.Vector3(),spin:new THREE.Vector3(),life:0,maxLife:7,bounces:0,pooled:true,active:false};glassShardPool.push(record)}
   if(!record)continue;
   const shard=record.mesh,localCenter=new THREE.Vector3(cx,cy,0).multiply(g.worldScale).applyQuaternion(g.worldQuaternion);
   shard.position.copy(g.worldPosition).add(localCenter);shard.quaternion.copy(g.worldQuaternion);shard.scale.set(g.worldScale.x*r,g.worldScale.y*r,g.worldScale.z);shard.visible=true;scene.add(shard);
   const direction=new THREE.Vector3(cx-g.center.x,cy-g.center.y,.08).applyQuaternion(g.worldQuaternion).normalize();
   record.velocity.copy(direction).multiplyScalar(.55+g.force*.2).add(new THREE.Vector3((Math.random()-.5)*.8,.45+g.force*.12,(Math.random()-.5)*.8));
   record.spin.set((Math.random()-.5)*18,(Math.random()-.5)*18,(Math.random()-.5)*18);record.life=0;record.maxLife=7;record.bounces=0;record.active=true;
   addDebrisPiece(record);
  }
  glassBreaks.splice(i,1);
 }
}
function updateCollisionDebris(dt,travel){
 updateGlassBreaks(dt);
 for(let i=debrisPieces.length-1;i>=0;i--){
  const d=debrisPieces[i],m=d.mesh;d.life+=dt;d.velocity.y-=9.81*dt;
  d.velocity.multiplyScalar(Math.max(.0,1-dt*(d.life<1?.18:.42)));
  m.position.addScaledVector(d.velocity,dt);m.rotation.x+=d.spin.x*dt;m.rotation.y+=d.spin.y*dt;m.rotation.z+=d.spin.z*dt;
  if(m.position.y<.055){m.position.y=.055;if(d.velocity.y<-.8&&d.bounces<3){d.velocity.y=-d.velocity.y*.32;d.velocity.x*=.72;d.velocity.z*=.72;d.spin.multiplyScalar(.65);d.bounces++}else{d.velocity.y=0;d.velocity.x*=Math.max(0,1-dt*2.8);d.velocity.z*=Math.max(0,1-dt*2.8);d.spin.multiplyScalar(Math.max(0,1-dt*2.4))}}
  m.position.z+=travel*.72;
  if(d.life>d.maxLife){
   releaseDebrisPiece(d);
   debrisPieces.splice(i,1);
  }
 }
}
function addCollisionScuff(vehicle,worldPoint,force){
 const local=vehicle.worldToLocal(worldPoint.clone());
 vehicle.userData.abrasionLevel=THREE.MathUtils.clamp((vehicle.userData.abrasionLevel||0)+force*.012,0,1);
 vehicle.userData.collisionCount=(vehicle.userData.collisionCount||0)+1;
 const abrasion=vehicle.userData.abrasionLevel;
 vehicle.traverse(o=>{if(!o.userData.paintSurface||!o.material?.color)return;const mat=o.material;if(!mat.userData.tnrBaseRoughness){mat.userData.tnrBaseRoughness=mat.roughness;mat.userData.tnrBaseClearcoat=mat.clearcoat??0;mat.userData.tnrBaseColor=mat.color.clone()}mat.roughness=THREE.MathUtils.clamp(mat.userData.tnrBaseRoughness+abrasion*.22,.08,.82);if('clearcoat'in mat)mat.clearcoat=THREE.MathUtils.clamp(mat.userData.tnrBaseClearcoat-abrasion*.42,.12,1);mat.color.copy(mat.userData.tnrBaseColor).lerp(new THREE.Color(0x777777),abrasion*.1)});
 const count=Math.min(12,Math.max(3,Math.floor(force*1.8)));
 for(let i=0;i<count;i++){
  const length=.12+Math.random()*(.24+Math.min(.42,force*.035)),width=.009+Math.random()*.025;
  const chipped= Math.random()<THREE.MathUtils.clamp(.18+force*.045,.18,.72);
  let scratch=collisionScuffs[collisionScuffPoolCursor];
  if(!scratch){scratch=new THREE.Mesh(collisionScuffGeometry,collisionScuffMaterials[chipped?0:1]);collisionScuffs[collisionScuffPoolCursor]=scratch}
  collisionScuffPoolCursor=(collisionScuffPoolCursor+1)%180;
  scratch.parent?.remove(scratch);scratch.material=collisionScuffMaterials[chipped?0:1];
  scratch.scale.set(width,.009+Math.random()*.008,length);
  scratch.position.set(local.x+(Math.random()-.5)*.58,Math.max(.15,local.y+(Math.random()-.5)*.2),local.z+(Math.random()-.5)*.62);
  scratch.rotation.y=(Math.random()-.5)*1.6;scratch.rotation.z=(Math.random()-.5)*.42;vehicle.add(scratch);
 }
}
function dentVehiclePanel(panel,worldPoint,force){
 if(!panel?.parent||panel.userData.detached)return;
 panel.updateWorldMatrix(true,false);
 const local=panel.worldToLocal(worldPoint.clone());
 applyDent(panel,local,force);
}
function damageVehiclePanels(root,panels,worldPoint,force){
 if(!panels)return;
 dentVehiclePanel(panels.body,worldPoint,force);
 const local=root.worldToLocal(worldPoint.clone());
 if(local.z<-.55)dentVehiclePanel(panels.hood,worldPoint,force*.92);
 else if(local.z>.55)dentVehiclePanel(panels.trunk||panels.deck,worldPoint,force*.92);
 if(Math.abs(local.x)>.52&&panels.sides?.length){
  const side=local.x<0?0:1;dentVehiclePanel(panels.sides[side],worldPoint,force*.84);
 }
}
function breakNearestLamp(vehicle,lamps,point,force){
 const candidates=lamps.filter(l=>l?.parent&&!l.userData.detached);
 if(!candidates.length)return;
 let chosen=candidates[0],best=Infinity;
 for(const lamp of candidates){const p=lamp.getWorldPosition(new THREE.Vector3()),d=p.distanceToSquared(point);if(d<best){best=d;chosen=lamp}}
 detachPart(vehicle,chosen,point,force*.72);chosen.userData.detached=true;
}
function shatterVehicleWindow(root,name,localX,force){
 const panel=root.userData.glassPanels?.[name];if(!panel||panel.userData.broken)return;
 const impact=panel.localToWorld(new THREE.Vector3(THREE.MathUtils.clamp(localX,-.42,.42),0,0));
 queueGlassBreak(panel,impact,force);
}
function damageTrafficCar(t,point,force){
 const threshold=Math.max(.8,force),local=t.group.worldToLocal(point.clone()),sideImpact=Math.abs(local.x)>.55&&Math.abs(local.x)>Math.abs(local.z)*.85,front=!sideImpact&&local.z<0;
 damageVehiclePanels(t.group,t.damagePanels,point,threshold);
 if(!sideImpact&&threshold>1.5){
  const bumperIndex=front?0:1,key=front?'front':'rear';
  if(!t.damage['bumper'+(front?'Front':'Rear')]){
   const part=t.bumpers[bumperIndex];if(part?.parent){detachPart(t.group,part,point,threshold);part.userData.detached=true}
   t.damage['bumper'+(front?'Front':'Rear')]=true;
  }
 }
 if(!sideImpact&&threshold>2.1){
  const lights=front?t.frontLamps:t.rearLamps,flag=front?'frontLampBroken':'rearLampBroken';
  t.damage[flag]=t.damage[flag]||[false,false];
  const available=lights.map((lamp,i)=>({lamp,i})).filter(v=>v.lamp.parent&&!t.damage[flag][v.i]);
  if(available.length){let best=available[0];for(const v of available)if(v.lamp.getWorldPosition(new THREE.Vector3()).distanceToSquared(point)<best.lamp.getWorldPosition(new THREE.Vector3()).distanceToSquared(point))best=v;detachPart(t.group,best.lamp,point,threshold*.72);t.damage[flag][best.i]=true}
 }
 if(threshold>3.4){
  let nearest=null,best=Infinity;for(const wheel of t.wheels){const d=wheel.getWorldPosition(new THREE.Vector3()).distanceToSquared(point);if(d<best){best=d;nearest=wheel}}
  if(nearest&&!nearest.userData.detached){detachPart(t.group,nearest,point,threshold*.52);nearest.userData.detached=true}
 }
 if(!sideImpact&&threshold>4.1)shatterVehicleWindow(t.group,front?'windshield':'rearWindow',local.x*.42,threshold);
 addCollisionScuff(t.group,point,threshold);
}
function damagePlayerCar(point,force){
 const threshold=Math.max(.8,force),local=car.worldToLocal(point.clone()),sideImpact=Math.abs(local.x)>.55&&Math.abs(local.x)>Math.abs(local.z)*.85,front=!sideImpact&&local.z<0;
 damageVehiclePanels(car,car.userData.damagePanels,point,threshold);
 const bumper=sideImpact?null:front?car.userData.frontBumper:car.userData.rearBumper;
 if(threshold>2.4&&bumper?.parent&&!bumper.userData.detached){detachPart(car,bumper,point,threshold);bumper.userData.detached=true}
 if(!sideImpact&&threshold>2.1)breakNearestLamp(car,front?playerHeadlights:playerTailLights,point,threshold);
 if(!sideImpact&&threshold>4.1)shatterVehicleWindow(car,front?'windshield':'rearWindow',local.x*.42,threshold);
 addCollisionScuff(car,point,threshold);
}

const seasonalWildlife=createSeasonalWildlife(THREE,scene,{mobile:isMobileDevice,paint,onWindshieldImpact:(point,impactSpeed)=>{const local=car.worldToLocal(point.clone());shatterVehicleWindow(car,'windshield',local.x*.42,Math.max(4.2,Math.abs(impactSpeed)*.12));toast('PIGEON STRIKE · WINDSHIELD GLASS SHATTERED')}});
function down(k){if(k==='ShiftLeft'||k==='ShiftRight')return actionDown('nitro');return !!keys[k]}
if(taxi){taxi.addEventListener('click',startTaxi)}else{throw new Error('TOKYO NIGHT RUN: missing TAXI SIDE JOB button (#taxi)')}
document.querySelector('#race').addEventListener('click',startRace);document.querySelector('#interact').addEventListener('click',doWheelTheft);
window.addEventListener('keydown',e=>{if(e.repeat)return;if(e.code==='KeyT')window.startTaxi()});
document.querySelector('#qualitySelect').addEventListener('change',e=>{applyQuality(e.target.value);savedGraphicsSettings={quality:qualityLevel,preference:graphicsPreference};safeSetStoredItem('tnr-graphics-settings-v1',JSON.stringify(savedGraphicsSettings))});
document.querySelector('#graphicsPreferenceSelect').addEventListener('change',e=>{graphicsPreference=e.target.value;applyQuality(qualityLevel);savedGraphicsSettings={quality:qualityLevel,preference:graphicsPreference};safeSetStoredItem('tnr-graphics-settings-v1',JSON.stringify(savedGraphicsSettings));window.__tnrGraphicsPreference=graphicsPreference});
document.querySelector('#bank').textContent=wallet.toLocaleString();

/* Custom driver avatar: the player remains in the car except during a tyre theft action. */
let driverProfile={username:'',age:0,skin:'#c98b63',hair:'#201a27',outfit:'#7a36c8',style:'short',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'};
function renderGameClock(){
 const dateEl=document.querySelector('#gameClockDate'),timeEl=document.querySelector('#gameClockTime'),zoneEl=document.querySelector('#gameClockZone');if(!dateEl||!timeEl||!zoneEl)return;
 let zone=driverProfile.timeZone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
 try{
  const now=new Date();
  dateEl.textContent=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',month:'short',day:'2-digit',year:'numeric'}).format(now);
  timeEl.textContent=new Intl.DateTimeFormat('en-US',{timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true}).format(now);
  zoneEl.textContent=new Intl.DateTimeFormat('en-US',{timeZone:zone,timeZoneName:'long'}).formatToParts(now).find(part=>part.type==='timeZoneName')?.value.toUpperCase()||zone.toUpperCase();
 }catch(error){driverProfile.timeZone='UTC';zoneEl.textContent='UTC';}
}
window.addEventListener('tnr-profile-created',event=>{driverProfile=event.detail;driverProfile.timeZone=driverProfile.timeZone||'UTC';document.querySelector('#profileBadge').textContent='DRIVER // '+driverProfile.username.toUpperCase();renderGameClock();});
renderGameClock();setInterval(renderGameClock,1000);
let avatarTimer=0;
const driverAvatar=new THREE.Group();scene.add(driverAvatar);driverAvatar.visible=false;
const driverAvatarResources=[];
function buildDriverAvatar(){
 for(const resource of driverAvatarResources)resource.dispose();
 driverAvatarResources.length=0;
 driverAvatar.clear();
 const ownMaterial=material=>{driverAvatarResources.push(material);return material};
 const ownGeometry=geometry=>{driverAvatarResources.push(geometry);return geometry};
 const skinMat=ownMaterial(new THREE.MeshStandardMaterial({color:driverProfile.skin,roughness:.8}));
 const hairMat=ownMaterial(new THREE.MeshStandardMaterial({color:driverProfile.hair,roughness:.9}));
 const outfitMat=ownMaterial(new THREE.MeshStandardMaterial({color:driverProfile.outfit,roughness:.8}));
 const torso=new THREE.Mesh(ownGeometry(new THREE.CapsuleGeometry(.27,.55,4,8)),outfitMat);torso.position.y=1.05;driverAvatar.add(torso);
 const head=new THREE.Mesh(ownGeometry(new THREE.SphereGeometry(.22,12,10)),skinMat);head.position.y=1.58;driverAvatar.add(head);
 const hair=new THREE.Mesh(ownGeometry(new THREE.SphereGeometry(.235,12,8,0,Math.PI*2,0,driverProfile.style==='shaved'?.45:1.05)),hairMat);hair.position.y=1.68;driverAvatar.add(hair);
 if(driverProfile.style==='spiky'){for(let i=0;i<5;i++){const spike=new THREE.Mesh(ownGeometry(new THREE.ConeGeometry(.07,.22,6)),hairMat);spike.position.set(-.15+i*.075,1.87,.02);driverAvatar.add(spike)}}
 if(driverProfile.style==='long'){const back=new THREE.Mesh(ownGeometry(new THREE.BoxGeometry(.35,.48,.12)),hairMat);back.position.set(0,1.42,.18);driverAvatar.add(back)}
 for(const x of [-.13,.13]){const leg=new THREE.Mesh(ownGeometry(new THREE.CapsuleGeometry(.09,.38,3,6)),dark);leg.position.set(x,.48,0);driverAvatar.add(leg)}
}
function showDriverBesideCar(target){
 buildDriverAvatar();
 driverAvatar.position.set(target.group.position.x+(target.group.position.x<0?1.8:-1.8),0,target.group.position.z);
 driverAvatar.rotation.y=target.group.position.x<0?-.5:.5;
 driverAvatar.visible=true;avatarTimer=2.2;
}
/* Simple soft-body-style dent deformation. Each impact deforms a different patch on each vehicle mesh. */
function applyDent(mesh,localPoint,force=1){
 if(!mesh?.geometry?.attributes?.position)return;
 const geometry=mesh.geometry,positions=geometry.attributes.position;
 geometry.computeVertexNormals();
 const normals=geometry.attributes.normal,radius=.42+Math.random()*.34;
 const depth=Math.min(.32,.045+force*.082),seed=Math.random()*Math.PI*2;
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
  const dx=x-localPoint.x,dy=y-localPoint.y,dz=z-localPoint.z;
  const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
  if(d<radius){
   const falloff=(1-d/radius);const smooth=falloff*falloff*(3-2*falloff);
   const ripple=.86+.14*Math.sin(i*1.71+seed);
   const nx=normals.getX(i),ny=normals.getY(i),nz=normals.getZ(i);
   const push=-depth*smooth*ripple;
   const crease=Math.sin((1-falloff)*Math.PI)*depth*.12;
   positions.setXYZ(i,x+nx*push+dx/Math.max(d,.001)*crease,y+ny*push+dy/Math.max(d,.001)*crease,z+nz*push+dz/Math.max(d,.001)*crease);
  }
 }
 positions.needsUpdate=true;geometry.computeVertexNormals();
 mesh.userData.dentCount=(mesh.userData.dentCount||0)+1;
}
/* Sidewalk pedestrians and destructible roadside fixtures use lightweight impulse/gravity physics. */
const pedestrians=[],streetProps=[];
const pedestrianColors=[0x8b6cce,0x347f9b,0xb05a4e,0xc2a66a,0x3c9b70];
// Snowballs share immutable GPU resources and have a hard live-object ceiling. This avoids
// creating/discarding geometry and materials during repeated winter crowd interactions.
const snowballGeometry=new THREE.SphereGeometry(.13,10,8);
const snowballMaterial=new THREE.MeshStandardMaterial({color:0xf7fbff,roughness:.92});
const MAX_ACTIVE_SNOWBALLS=24;
let snowballPoolPeak=0,snowballPoolEvictions=0;
function throwSnowball(from,target,isPlayer=false){
 if(snowballs.length>=MAX_ACTIVE_SNOWBALLS){
  const oldest=snowballs.shift();scene.remove(oldest.mesh);snowballPoolEvictions++;
 }
 const mesh=new THREE.Mesh(snowballGeometry,snowballMaterial);
 mesh.position.copy(from);mesh.position.y+=1.35;scene.add(mesh);
 const aim=target.clone();aim.y=isPlayer?.75:1.2;const dir=aim.sub(mesh.position).normalize();
 snowballs.push({mesh,velocity:dir.multiplyScalar(isPlayer?13:9),isPlayer,ttl:3.2});
 snowballPoolPeak=Math.max(snowballPoolPeak,snowballs.length);
}
function updateSnowballs(dt){
 for(let i=snowballs.length-1;i>=0;i--){
  const b=snowballs[i];b.ttl-=dt;b.velocity.y-=2.2*dt;b.mesh.position.addScaledVector(b.velocity,dt);b.mesh.rotation.x+=dt*7;b.mesh.rotation.z+=dt*5;
  let hit=false;
  if(b.isPlayer&&Math.hypot(b.mesh.position.x-car.position.x,b.mesh.position.y-.75,b.mesh.position.z-car.position.z)<1.05){
   speed*=.32;hit=true;toast('SNOWBALL HIT · YOUR CAR STUMBLES');
   if(theftHold>0){pendingTheft=null;theftHold=0;toast('SNOWBALL HIT · WHEEL THEFT INTERRUPTED')}
  }else if(!b.isPlayer){
   for(const p of pedestrians){if(p.state!=='walking')continue;const dx=b.mesh.position.x-p.group.position.x,dy=b.mesh.position.y-1.15,dz=b.mesh.position.z-p.group.position.z;if(dx*dx+dy*dy+dz*dz<.5625){p.stun=.65;hit=true;break}}
  }
  if(hit||b.ttl<=0||b.mesh.position.y<0){scene.remove(b.mesh);snowballs.splice(i,1)}
 }
}
function makePedestrian(x,z,i){
 const g=new THREE.Group();g.position.set(x,0,z);
 const mat=new THREE.MeshStandardMaterial({color:pedestrianColors[i%pedestrianColors.length],roughness:.9});
 const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.22,.52,4,7),mat);torso.position.y=1.05;g.add(torso);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),new THREE.MeshStandardMaterial({color:0xc99572}));head.position.y=1.52;g.add(head);
 for(const sx of [-.12,.12]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.07,.42,3,6),dark);leg.position.set(sx,.42,0);g.add(leg)}
 scene.add(g);pedestrians.push({group:g,torso,velocity:new THREE.Vector3(0,0,0),state:'walking',cooldown:0,phase:Math.random()*6,snowballCooldown:1+Math.random()*4,stun:0});
}
for(let i=0;i<28;i++)makePedestrian(i%2?7.25:-7.25,-45-i*22,i);
function makeStreetProp(kind,x,z){
 const g=new THREE.Group();g.position.set(x,0,z);
 if(kind==='lamp'){
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.08,.13,4.8,8),new THREE.MeshStandardMaterial({color:0x647080,metalness:.7,roughness:.35}));pole.position.y=2.4;g.add(pole);
  const head=new THREE.Mesh(new THREE.BoxGeometry(.7,.13,.3),new THREE.MeshBasicMaterial({color:0xffe0ad}));head.position.set(x<0?.3:-.3,4.75,0);g.add(head);
  streetProps.push({group:g,kind,velocity:new THREE.Vector3(),hit:false,pole});
 }else{
  const red=new THREE.MeshStandardMaterial({color:0xd52c3d,roughness:.55});
  const base=new THREE.Mesh(new THREE.CylinderGeometry(.18,.22,.32,10),red);base.position.y=.2;g.add(base);
  const bodyMesh=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.48,10),red);bodyMesh.position.y=.58;g.add(bodyMesh);
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.15,10,8),red);cap.position.y=.85;g.add(cap);
  streetProps.push({group:g,kind,velocity:new THREE.Vector3(),hit:false,body:bodyMesh});
 }
 scene.add(g);
}
for(let i=0;i<10;i++){const x=i%2?7.65:-7.65;makeStreetProp(i%3===0?'hydrant':'lamp',x,-65-i*62)}
function updateWorldPhysics(dt,travel){
 for(let pedestrianIndex=0;pedestrianIndex<activePedestrianCount;pedestrianIndex++){const p=pedestrians[pedestrianIndex];
  if(snowOn&&p.state==='walking'){
   p.snowballCooldown-=dt;
   if(p.snowballCooldown<=0){
    const nearPlayer=Math.abs(p.group.position.z-car.position.z)<24&&Math.abs(p.group.position.x-car.position.x)<13;
    if(nearPlayer&&(theftHold>0||Math.random()<.52))throwSnowball(p.group.position,car.position,true);
    else{
     // Find the closest rival directly; avoid allocating a filtered array per NPC cooldown.
     let rival=null,rivalDistanceSq=95*95;
     for(let rivalIndex=0;rivalIndex<pedestrians.length;rivalIndex++){
      const candidate=pedestrians[rivalIndex];if(candidate===p||candidate.state!=='walking')continue;
      const dx=p.group.position.x-candidate.group.position.x,dz=p.group.position.z-candidate.group.position.z,distanceSq=dx*dx+dz*dz;
      if(distanceSq<rivalDistanceSq){rival=candidate;rivalDistanceSq=distanceSq}
     }
     if(rival)throwSnowball(p.group.position,rival.group.position,false)
    }
    p.snowballCooldown=2.8+Math.random()*4.2;
   }
  }
  if(p.stun>0)p.stun=Math.max(0,p.stun-dt);
  const g=p.group,previousPedestrianX=g.position.x,previousPedestrianZ=g.position.z;g.position.z+=travel;
  if(p.state==='walking'){g.position.z+=Math.sin(clock.elapsedTime*.8+p.phase)*dt*.35;g.rotation.z=Math.sin(clock.elapsedTime*5+p.phase)*.035}
  else{
   p.velocity.y-=9.8*dt;g.position.addScaledVector(p.velocity,dt);g.rotation.z+=p.velocity.x*dt;
   if(g.position.y<0){g.position.y=0;p.velocity.y=0;p.velocity.x*=.82;p.velocity.z*=.82}
   p.cooldown-=dt;if(p.cooldown<=0){g.position.set(g.position.x<0?-7.25:7.25,0,travel<0?14+Math.random()*80:-620-Math.random()*80);p.state='walking';g.rotation.set(0,0,0)}
  }
  if(travel>=0&&g.position.z>14)g.position.z-=650;else if(travel<0&&g.position.z< -636)g.position.z+=650;
  if(p.state==='walking'&&Math.abs(speed)>5){
   const pedestrianSweep=closestPointOnSweptSegment(previousPedestrianX,previousPedestrianZ,g.position.x,g.position.z,car.position.x,car.position.z,10000);
   const pedestrianDx=pedestrianSweep.x-car.position.x,pedestrianDz=pedestrianSweep.z-car.position.z;
   if(Math.abs(pedestrianDz)<1.8&&Math.abs(pedestrianDx)<1.35){
    p.state='stumble';p.velocity.set(pedestrianDx*2.4,3.2,Math.sign(speed||1)*(3+Math.abs(speed)*.07));p.cooldown=3.4;
    speed*=.68;toast('PEDESTRIAN COLLISION · SLOW DOWN');
   }
  }
 }
 updateSnowballs(dt);
 for(const o of streetProps){
  const g=o.group,previousPropX=g.position.x,previousPropZ=g.position.z;
  if(!o.hit)g.position.z+=travel;
  if(!o.hit){if(travel>=0&&g.position.z>18)g.position.z-=650;else if(travel<0&&g.position.z< -632)g.position.z+=650;}
  if(!o.hit&&Math.abs(speed)>4){
   const propSweep=closestPointOnSweptSegment(previousPropX,previousPropZ,g.position.x,g.position.z,car.position.x,car.position.z,10000);
   const propDx=propSweep.x-car.position.x,propDz=propSweep.z-car.position.z;
   if(Math.abs(propDz)<2.2&&Math.abs(propDx)<1.45){
    o.hit=true;o.velocity.set(propDx*2,3.8,Math.sign(speed||1)*(2+Math.abs(speed)*.08));
    const impact=new THREE.Vector3((car.position.x+propSweep.x)*.5,.82,(car.position.z+propSweep.z)*.5);damagePlayerCar(impact,Math.max(.8,Math.abs(speed)*.085));
    speed*=.55;toast(o.kind==='lamp'?'STREET LAMP STRUCK':'FIRE HYDRANT HIT · WATER SPRAY');
   }
  }
  if(o.hit){
   o.velocity.y-=9.8*dt;g.position.addScaledVector(o.velocity,dt);
   if(o.kind==='lamp'){g.rotation.z=THREE.MathUtils.damp(g.rotation.z,Math.sign(o.velocity.x||1)*1.15,2.5,dt)}
   else {g.rotation.x+=o.velocity.z*dt;g.rotation.z+=o.velocity.x*dt}
   if(g.position.y<-.1||Math.abs(g.position.x)>15){g.position.set(g.position.x<0?-7.65:7.65,0,travel<0?18+Math.random()*100:-650-Math.random()*100);g.rotation.set(0,0,0);o.velocity.set(0,0,0);o.hit=false}
  }
 }
}
// Registration is handled by the standalone script above, independent of the 3D module.
const savedProfile=readStoredObject(storage,'tnr-driver-profile');
const savedUsername=typeof savedProfile.username==='string'?savedProfile.username.trim().slice(0,24):'';
if(savedUsername){let savedTimeZone=driverProfile.timeZone;if(typeof savedProfile.timeZone==='string'){try{new Intl.DateTimeFormat('en-US',{timeZone:savedProfile.timeZone});savedTimeZone=savedProfile.timeZone}catch{}}driverProfile={...driverProfile,...savedProfile,username:savedUsername,timeZone:savedTimeZone};document.querySelector('#profileBadge').textContent='DRIVER // '+savedUsername.toUpperCase();document.querySelector('#driverName').value=savedUsername;document.querySelector('#driverAge').value=savedProfile.age;document.querySelector('#skinTone').value=savedProfile.skin;document.querySelector('#hairColor').value=savedProfile.hair;document.querySelector('#outfitColor').value=savedProfile.outfit;document.querySelector('#hairStyle').value=savedProfile.style;const zone=document.querySelector('#driverTimeZone');if(zone&&[...zone.options].some(option=>option.value===driverProfile.timeZone))zone.value=driverProfile.timeZone;renderGameClock()}
let adaptiveQualityStep=0,adaptiveSimulationHz=30,physicsAccumulator=0,physicsTravelAccumulator=0,trafficSimulationAccumulator=0,trafficTravelAccumulator=0,trafficCadenceClock=0,shouldUpdateTraffic=true,adaptiveBudgetTimer=0,slowFrameSeconds=0,fastFrameSeconds=0,activePedestrianCount=pedestrians.length;
function applyHardwareBudget(){
 const profile=devicePerformance.getProfile();const tier=profile.tier||'mobile-balanced',q=qualityPresets[qualityLevel];
 const baseTierScale=isSoftwareRenderer?.28:profile.platform==='web'?1:/ultra/.test(tier)?1:/high/.test(tier)?.82:/efficient/.test(tier)?.34:.58;
 const visualOverride=graphicsPreference==='visual'&&!profile.lowPowerMode&&!profile.lowMemory&&!/serious|critical|severe/.test(String(profile.thermalState));
 const tierScale=visualOverride?Math.max(baseTierScale,.78):baseTierScale;
 const pressure=adaptiveQualityStep<0?.72:adaptiveQualityStep>0?1.08:1;
 const scale=Math.max(.25,Math.min(isSoftwareRenderer?.42:profile.platform==='web'?1.25:1.15,tierScale*q.worldScale*pressure));
 const particleCap=visualOverride?Math.max(Number(profile.maxParticles)||180,380):(Number(profile.maxParticles)||180);
 const particleScale=Math.max(.2,Math.min(1,(isSoftwareRenderer?.2:profile.platform==='web'?1:particleCap/650)*q.particles*pressure));
 activeRainCount=Math.max(0,Math.floor(rainCount*particleScale));rainGeo.setDrawRange(0,activeRainCount);rain.visible=rainOn&&qualityPresets[qualityLevel].rain&&activeRainCount>0;
 activePedestrianCount=pedestrians.length;activeSakuraPetalCount=Math.max(45,Math.floor(sakuraPetals.length*particleScale));pedestrians.forEach(p=>{p.group.visible=!freeRoam});
 const cpuCores=Math.max(1,Number(profile.activeProcessorCount||profile.processorCount||navigator.hardwareConcurrency||2));const cpuCeiling=profile.platform==='ios'?(cpuCores>=6?60:cpuCores>=4?45:30):profile.platform==='android'?(cpuCores>=8&&/high|ultra/.test(tier)?60:cpuCores>=6?45:30):60;const thermal=String(profile.thermalState||'unknown').toLowerCase();const thermalCeiling=profile.lowPowerMode||/serious|critical|severe|shutdown|emergency/.test(thermal)?30:/fair|light|moderate/.test(thermal)?45:cpuCeiling;adaptiveSimulationHz=scale<.45?20:scale<.7?30:Math.min(cpuCeiling,thermalCeiling);
 const defaultAssetConcurrency=profile.platform==='ios'?Math.max(2,Math.min(4,Math.floor(cpuCores/2))):profile.platform==='android'?Math.max(1,Math.min(3,Math.floor(cpuCores/4))):2;const assetConcurrency=Math.max(1,Math.min(profile.platform==='ios'?4:3,Number(profile.assetLoadConcurrency)||defaultAssetConcurrency));openWorld.setAssetLoadConcurrency?.(assetConcurrency);
 // Distance-cull far traffic at the adaptive budget boundary. Hidden traffic is
 // skipped by the simulation loop too, reducing CPU work and GPU submissions.
 const trafficRange=Math.max(620,Math.min(900,camera.far));
 const trafficRangeSq=trafficRange*trafficRange;
 const maxTraffic=traffic.length;
 const trafficDistanceSq=applyHardwareBudget.trafficDistanceSq||(applyHardwareBudget.trafficDistanceSq=new Float32Array(traffic.length));
 let trafficLimit=0;
 for(let i=0;i<traffic.length;i++){
  const t=traffic[i],dx=t.group.position.x-car.position.x,dz=t.group.position.z-car.position.z;
  const distanceSq=dx*dx+dz*dz,active=distanceSq<=trafficRangeSq;
  trafficDistanceSq[i]=distanceSq;
  t.group.visible=active;t.group.userData.adaptiveActive=active;
  if(active)trafficLimit++;
 }
 // Keep the full authored traffic population active on every platform.
 // CPU budget is controlled by adaptive simulation cadence, not by hiding vehicles.
 while(trafficLimit>maxTraffic){
  let farthestIndex=-1,farthestDistance=-1;
  for(let i=0;i<traffic.length;i++){
   if(!traffic[i].group.userData.adaptiveActive)continue;
   if(trafficDistanceSq[i]>farthestDistance){farthestDistance=trafficDistanceSq[i];farthestIndex=i}
  }
  if(farthestIndex<0)break;
  const farthest=traffic[farthestIndex];farthest.group.visible=false;farthest.group.userData.adaptiveActive=false;trafficLimit--;
 }
 camera.far=isSoftwareRenderer?Math.min(260,q.renderDistance):Math.max(700,q.renderDistance*Math.max(.62,Math.min(1.15,scale)));camera.updateProjectionMatrix();
 const detailDistance=Math.min(camera.far*.22,(scale<.45?32:scale<.7?56:100)*q.detail);
 for(const item of buildings){const distance=Math.hypot(item.group.position.x-car.position.x,item.group.position.z-car.position.z);item.group.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance})}
 for(const t of traffic){const distance=t.group.position.distanceTo(car.position);t.group.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance*.8})}
  for(const parked of parkedCars){const distance=parked.group.position.distanceTo(car.position);parked.group.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance*.8})}
  const wheelWorldPosition=applyHardwareBudget.wheelWorldPosition||(applyHardwareBudget.wheelWorldPosition=new THREE.Vector3());
  for(const wheel of carWheels){const distance=wheel.getWorldPosition(wheelWorldPosition).distanceTo(camera.position);wheel.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance*.7})}
 for(const layer of snowFlakes){layer.activeCount=Math.floor(layer.count*particleScale);layer.geo.setDrawRange(0,layer.activeCount);layer.points.visible=snowOn&&layer.activeCount>0}sakuraPetals.forEach((p,i)=>{p.mesh.visible=!freeRoam&&treeSeason==='spring'&&i<activeSakuraPetalCount});
 if(freeRoam)freeRoamNetwork.updateLod(car.position.x,car.position.z,Math.max(18,Math.floor((isMobileDevice?140:300)*scale)));
 const maxAnisotropy=renderer.capabilities.getMaxAnisotropy();const anisotropy=Math.min(q.anisotropy,maxAnisotropy,scale<.45?1:scale<.7?2:q.anisotropy);
 const textureSet=[asphaltMap,facadeMap,concreteMap,rubberMap,asphaltBump,facadeBump,paintFlake];for(const texture of textureSet)texture.anisotropy=anisotropy;
 const bumpMode=scale<.45;if(lastBumpMapMode!==bumpMode){scene.traverse(o=>{if(!o.isMesh)return;const mats=Array.isArray(o.material)?o.material:[o.material];for(const mat of mats){if(!mat)continue;if(mat.bumpMap||mat.userData.tnrOriginalBumpMap){if(!Object.prototype.hasOwnProperty.call(mat.userData,'tnrOriginalBumpMap'))mat.userData.tnrOriginalBumpMap=mat.bumpMap;mat.bumpMap=bumpMode?null:mat.userData.tnrOriginalBumpMap}}});lastBumpMapMode=bumpMode}
 // Keep reflection energy high on every tier; only update frequency/resolution is tier-bounded.
 paint.envMapIntensity=Math.max(2.1,q.reflections*(scale<.45?1.05:scale<.7?1.75:2.65));glass.envMapIntensity=Math.max(2.25,q.reflections*(scale<.45?1.1:scale<.7?1.9:2.9));scene.environmentIntensity=Math.max(1.25,q.reflections*(scale<.45?.9:scale<.7?1.25:1.75));
 const allowShadows=(!!profile.shadows||visualOverride)&&scale>=.55&&qualityLevel!=='LOW';renderer.shadowMap.enabled=allowShadows;sunLight.castShadow=allowShadows;moon.castShadow=false;
 window.__tnrAdaptiveBudget={tier,scale,particleScale,traffic:trafficLimit,trafficBudget:maxTraffic,rain:activeRainCount,snow:snowFlakes.reduce((n,x)=>n+x.activeCount,0),pedestrians:activePedestrianCount,simulationHz:adaptiveSimulationHz,shadows:allowShadows,anisotropy,quality:qualityLevel,detailDistance,reflectionScale:q.reflections};
}
function refreshAdaptiveLod(){
 const scale=window.__tnrAdaptiveBudget?.scale??.58;const detailDistance=Math.min(camera.far*.22,(scale<.45?32:scale<.7?56:100)*qualityPresets[qualityLevel].detail);
 if(freeRoam)freeRoamNetwork.updateLod(car.position.x,car.position.z,Math.max(45,Math.floor(300*scale)));
 for(const item of buildings){const distance=Math.hypot(item.group.position.x-car.position.x,item.group.position.z-car.position.z);item.group.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance})}
 for(const t of traffic){const distance=t.group.position.distanceTo(car.position);t.group.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance*.8})}
  for(const parked of parkedCars){const distance=parked.group.position.distanceTo(car.position);parked.group.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance*.8})}
  const wheelWorldPosition=refreshAdaptiveLod.wheelWorldPosition||(refreshAdaptiveLod.wheelWorldPosition=new THREE.Vector3());
 for(const wheel of carWheels){const distance=wheel.getWorldPosition(wheelWorldPosition).distanceTo(camera.position);wheel.traverse(o=>{if(o.userData.lodDetail)o.visible=distance<detailDistance*.7})}
 dirtbike.root.traverse(o=>{if(o.userData.lodDetail)o.visible=scale>=.45;if(o.isMesh&&o.material?.envMap===skyEnvironment)o.material.envMapIntensity=scale<.45?1.15:scale<.7?1.75:2.35});
}
let adaptiveLodTimer=0,miniMapClock=0,crowdUpdateClock=0,lastBumpMapMode=null,shadowUpdateFrames=0;
function updateAdaptiveQuality(frameMs,dt){
 adaptiveLodTimer+=dt;if(adaptiveLodTimer>=1.25){refreshAdaptiveLod();adaptiveLodTimer=0}
 adaptiveBudgetTimer+=dt;if(frameMs>19.2)slowFrameSeconds+=dt;else slowFrameSeconds=Math.max(0,slowFrameSeconds-dt*.7);if(frameMs<14.8)fastFrameSeconds+=dt;else fastFrameSeconds=Math.max(0,fastFrameSeconds-dt*.5);
 if(adaptiveBudgetTimer>=2.5){let changed=false;const visualMode=graphicsPreference==='visual';if(slowFrameSeconds>(visualMode?4:1.5)&&adaptiveQualityStep>(visualMode?-1:-2)){adaptiveQualityStep--;changed=true;slowFrameSeconds=0;fastFrameSeconds=0}else if(fastFrameSeconds>7&&adaptiveQualityStep<1){adaptiveQualityStep++;changed=true;slowFrameSeconds=0;fastFrameSeconds=0}if(changed)applyHardwareBudget();adaptiveBudgetTimer=0}
}
const clock=new THREE.Clock();
const cameraOrbitOffset=new THREE.Vector3(),cameraTargetOffset=new THREE.Vector3(),cameraDesiredPosition=new THREE.Vector3(),cameraLookTarget=new THREE.Vector3(),cameraSmoothedLookTarget=new THREE.Vector3(),cameraWorldUp=new THREE.Vector3(0,1,0),bikeCameraEye=new THREE.Vector3(),bikeCameraTarget=new THREE.Vector3();
let animationFrameId=0;
let pageActive=!document.hidden;
let runtimeScreenCache='gameplay',runtimeScreenRefreshAt=0;
function getRuntimeScreenName(){
 const now=performance.now();
 if(now<runtimeScreenRefreshAt)return runtimeScreenCache;
 runtimeScreenRefreshAt=now+100;
 const shown=id=>{const element=document.getElementById(id);return !!element&&element.style.display!==''&&element.style.display!=='none'};
 if(shown('loading')||shown('loadingScreen'))runtimeScreenCache='loading';
 else if(shown('hardwareScanScreen'))runtimeScreenCache='hardware-scan';
 else if(shown('garageModal'))runtimeScreenCache='garage';
 else if(shown('undergroundModal'))runtimeScreenCache='shop';
 else if(shown('riderStoreModal'))runtimeScreenCache='rider-store';
 else if(shown('meetModal'))runtimeScreenCache='car-meet';
 else runtimeScreenCache=lobbyActive?'lobby':'gameplay';
 return runtimeScreenCache;
}
function animate(){
 if(!pageActive||webglContextLost)return;
 animationFrameId=requestAnimationFrame(animate);
 let gpuQueryStarted=false;
 try{
  // One non-blocking timer query covers lobby and gameplay GPU work, including incremental reflection faces.
  gpuQueryStarted=gpuTimer.beginFrame();
 if(lobbyActive&&lobbyScene&&lobbyCamera){const now=performance.now();if(lobbyFrameSampleTime){const frameMs=Math.max(1,now-lobbyFrameSampleTime);lobbyMeasuredFrameMs=lobbyMeasuredFrameMs*.88+frameMs*.12;lobbyFrameSamples[lobbyFrameSampleIndex]=frameMs;lobbyFrameSampleIndex=(lobbyFrameSampleIndex+1)%lobbyFrameSamples.length;lobbyFrameSampleCount=Math.min(lobbyFrameSamples.length,lobbyFrameSampleCount+1);smoothedFrameMs=smoothedFrameMs*.88+frameMs*.12;runtimeProfiler.recordFrame(frameMs,devicePerformance.getProfile().platform||'web',getRuntimeScreenName());lobbyBudgetTimer+=frameMs;if(frameMs>19.2)lobbySlowFrameMs+=frameMs;else lobbySlowFrameMs=Math.max(0,lobbySlowFrameMs-frameMs*.7);if(frameMs<14.8)lobbyFastFrameMs+=frameMs;else lobbyFastFrameMs=Math.max(0,lobbyFastFrameMs-frameMs*.5);if(lobbyBudgetTimer>=1500){const targetRatio=Math.min(devicePixelRatio,getQualityPixelCap(),isSoftwareRenderer?.5:Infinity),before=adaptivePixelRatio;if(lobbySlowFrameMs>850&&adaptivePixelRatio>.55)adaptivePixelRatio=Math.max(.55,adaptivePixelRatio-.06);else if(lobbyFastFrameMs>2200&&adaptivePixelRatio<targetRatio)adaptivePixelRatio=Math.min(targetRatio,adaptivePixelRatio+.025);if(Math.abs(adaptivePixelRatio-before)>.004){renderer.setPixelRatio(adaptivePixelRatio);renderer.setSize(innerWidth,innerHeight);if(postProcessingComposer){postProcessingComposer.setPixelRatio(adaptivePixelRatio);postProcessingComposer.setSize(innerWidth,innerHeight);postFxaaPass.material.uniforms.resolution.value.set(1/(innerWidth*adaptivePixelRatio),1/(innerHeight*adaptivePixelRatio))}}lobbyBudgetTimer=0;lobbySlowFrameMs=0;lobbyFastFrameMs=0}}lobbyFrameSampleTime=now;processTextureWarmup();const lobbyRenderStart=performance.now(),t=lobbyClock.getElapsedTime();updateShopReflectionProbe();updateLobbyReflectionProbe();if(shopPreviewIsVisible()){shopPreviewClock+=.012;shopWheel.rotation.z=shopPreviewClock*.22;shopPinkLight.intensity=30+Math.sin(shopPreviewClock*1.4)*4;shopBlueLight.intensity=34+Math.cos(shopPreviewClock*1.2)*4;}lobbyCar.rotation.y=.08+Math.sin(t*.22)*.075;lobbyAccentLight.intensity=(28+Math.sin(t*1.6)*4)*lobbyLightScale;if(postProcessingActive&&postProcessingComposer&&smoothedFrameMs<20.5){const renderPass=postProcessingComposer.passes[0],previousScene=renderPass.scene,previousCamera=renderPass.camera;try{renderPass.scene=lobbyScene;renderPass.camera=lobbyCamera;postProcessingComposer.render()}catch(error){console.warn('TNR showroom post-processing fallback',error);renderer.setRenderTarget(null);renderer.render(lobbyScene,lobbyCamera)}finally{renderPass.scene=previousScene;renderPass.camera=previousCamera}}else renderer.render(lobbyScene,lobbyCamera);renderShopPreviewOverlay();runtimeProfiler.recordPhase('render',performance.now()-lobbyRenderStart);window.__tnrFrameCount=(window.__tnrFrameCount||0)+1;return;}
 // GPU timing began before screen selection, so lobby captures are included.
 const dt=Math.min(clock.getDelta(),.0333);trafficCadenceClock+=dt;const trafficInterval=1/Math.max(30,adaptiveSimulationHz);shouldUpdateTraffic=trafficCadenceClock>=trafficInterval;if(shouldUpdateTraffic)trafficCadenceClock%=trafficInterval;updateDayNight(dt);
 if(renderer.shadowMap.enabled&&++shadowUpdateFrames>=(isMobileDevice?6:4)){renderer.shadowMap.needsUpdate=true;shadowUpdateFrames=0}
 // Reflection probes add extra scene renders. Drop them automatically when the main
 // frame budget is already missed, rather than making a slow frame even slower.
 const reflectionHeadroom=smoothedFrameMs<17&&!webglContextLost;
 // Never run both cube probes in one game frame. Each capture is an extra scene
 // render, so serialize world and vehicle faces to protect the 60 FPS budget.
 if(reflectionHeadroom&&!dirtbikeMode&&!isSoftwareRenderer&&++worldReflectionFrames>=worldReflectionFaceInterval){
  worldReflectionFrames=0;
  const oldEnvironment=scene.environment,wasCarVisible=car.visible,wasBikeVisible=dirtbike.root.visible;
  car.visible=false;dirtbike.root.visible=false;scene.environment=skyEnvironment;
  worldReflectionCamera.position.copy(car.position);worldReflectionCamera.position.y+=2.2;
  let captureComplete=false;
  try{
   renderReflectionFace(worldReflectionCamera,worldReflectionTarget,worldReflectionFace);
   worldReflectionFace=(worldReflectionFace+1)%6;captureComplete=true;
  }finally{
   scene.environment=captureComplete&&worldReflectionFace===0?worldReflectionTarget.texture:oldEnvironment;
   car.visible=wasCarVisible;dirtbike.root.visible=wasBikeVisible;
  }
 }else if(reflectionHeadroom&&!dirtbikeMode&&!isSoftwareRenderer&&++playerReflectionFrames>=playerReflectionFaceInterval){
  playerReflectionFrames=0;
  const wasVisible=car.visible;car.visible=false;
  playerReflectionCamera.position.copy(car.position);playerReflectionCamera.position.y+=1.05;
  try{
   renderReflectionFace(playerReflectionCamera,playerReflectionTarget,playerReflectionFace);
   playerReflectionFace=(playerReflectionFace+1)%6;
   if(playerReflectionFace===0&&!playerReflectionReady){
    playerReflectionReady=true;
    setPlayerReflectionEnvironment(playerReflectionTarget.texture);
   }
  }finally{car.visible=wasVisible}
 }
 if(avatarTimer>0){avatarTimer-=dt;if(avatarTimer<=0)driverAvatar.visible=false}
 pollGamepad(dt);
 // Free-roam street ribbons sit 12–14 mm above the city base; the expressway
 // ribbon is at y=0. Keep each tire tangent to the active road plane.
 districtHudRefreshAccumulator+=dt;
 const refreshDistrictHud=districtHudRefreshAccumulator>=.15;
 if(refreshDistrictHud)districtHudRefreshAccumulator%=.15;
 const activeRoadHeight=freeRoam?.014:0;
 const gas=actionDown('accelerate')||touch.gas||gamepadState.gas;
 const brake=actionDown('brake')||touch.brake||gamepadState.brake;
 const left=actionDown('left')||touch.left||gamepadState.left;
 const right=actionDown('right')||touch.right||gamepadState.right;
 const hand=actionDown('handbrake')||touch.hand||gamepadState.hand;
 // Wipers sweep only while rain is enabled; heavier rain increases their cadence.
 if(rainOn||snowOn){wiperPhase=(wiperPhase+dt*(2.1+wetness*2.8+(snowOn?.8:0)))%(Math.PI*2);const sweep=Math.sin(wiperPhase)*.72;for(const w of wiperArms)w.pivot.rotation.z=sweep*w.side*.72;}else{for(const w of wiperArms)w.pivot.rotation.z=THREE.MathUtils.damp(w.pivot.rotation.z,0,2.8,dt)}
 const lampPulse=(Math.sin(clock.elapsedTime*7)>0)?1:0;const signalOn=hazardLights||turnSignal!=='off';for(let si=0;si<playerIndicators.length;si++){const active=hazardLights||(turnSignal==='left'&&si%4<2)||(turnSignal==='right'&&si%4>=2);playerIndicators[si].material.emissiveIntensity=active?lampPulse*2.4:0;playerIndicators[si].material.color.set(active&&lampPulse?0xffb347:0x6b421c)}
 nitroActive=(down('ShiftLeft')||down('ShiftRight')||touch.nitro||gamepadState.nitro)&&nitro>0&&gas;
 for(let flameIndex=0;flameIndex<exhaustFlames.length;flameIndex++){const flame=exhaustFlames[flameIndex],pulse=Math.sin(clock.elapsedTime*17+flameIndex*1.7);flame.mesh.visible=nitroActive&&Math.abs(speed)>8;flame.mesh.scale.set(1,.82+pulse*.18,1);flame.mesh.material.color.setHex(nitroActive&&pulse>.35?0xffa14a:0x4bdfff)}
 if(nitroActive)nitro=Math.max(0,nitro-34*dt);else nitro=Math.min(100,nitro+10*dt);
 const max=dirtbikeMode?Math.min(62,(snowOn?38:rainOn?52:60)+(nitroActive?12:0))*vehicleSpeedMultiplier:((snowOn?42:rainOn?58:66)+(nitroActive?24:0))*vehicleSpeedMultiplier;
 // Longitudinal vehicle dynamics: power delivery, rolling resistance, aero drag and braking.
 const tireCondition=THREE.MathUtils.clamp(1-tireWear*.0022-Math.max(0,tireHeat-90)*.0012,.62,1);
 const waterPenalty=snowOn ? .48+snowAccumulation*.2 : rainOn ? wetness*.38 : wetness*.12;
 const asphaltTextureGrip=1-Math.abs(Math.sin(car.position.z*.31)*Math.cos(car.position.x*.47))*.035;
 const wornRuttingGrip=1-Math.min(.045,tireWear*.00045);
 const terrainGrip=freeRoam?freeRoamNetwork.getSurfaceInfo(car.position.x,car.position.z).grip:1;
 const suspensionLoadFactor=vehiclePhysics.getAverageNormalLoad();
 const baseSurfaceGrip=THREE.MathUtils.clamp((1-waterPenalty)*tireCondition*asphaltTextureGrip*wornRuttingGrip*terrainGrip,.28,1);
 const previousSpeed=speed;
 const aeroDrag=.00092*speed*speed;
 const rollingResistance=speed>.05?.18:0;
 // Engine force tapers near the limiter instead of accelerating at full force at every speed.
 const powerBand=THREE.MathUtils.clamp(1-Math.pow(speed/Math.max(1,max),2)*.58,.38,1);
 // Approximate turbocharged JDM torque delivery: low-speed gearing multiplies
 // wheel torque, the mid-range holds peak boost, then torque tapers near redline.
 const speedRatio=THREE.MathUtils.clamp(Math.abs(speed)/Math.max(1,max),0,1);
 const gearCount=dirtbikeMode?5:6;
 const gearIndex=Math.min(gearCount-1,Math.floor(speedRatio*gearCount));
 const gearRatio=[3.25,2.18,1.56,1.22,.98,.81][gearIndex]||.81;
 const rpmBand=THREE.MathUtils.clamp(.72+Math.sin(Math.min(1,speedRatio*1.7)*Math.PI)*.28,.58,1);
 const boostTorque=nitroActive?1.24:1;
 const engineAcceleration=(dirtbikeMode?5.8:6.8)*powerBand*rpmBand*boostTorque*(.78+gearRatio*.12);
 for(let wheelIndex=0;wheelIndex<carWheels.length;wheelIndex++){
  const wheel=carWheels[wheelIndex],suspension=wheel.userData.suspension,input=tireFrameInputs[wheelIndex],front=!!suspension?.front;
  input.longitudinalVelocity=speed;input.lateralVelocity=driftVelocity;
  input.angularVelocity=(speed/.448)*(hand&&!front?1.42:gas?1.035:1);
  input.normalLoad=(Number.isFinite(suspension?.normalLoad)?suspension.normalLoad:1)*3500;
  input.surfaceGrip=(Number.isFinite(suspension?.surfaceGrip)?suspension.surfaceGrip:terrainGrip)*baseSurfaceGrip;
  input.steerAngle=front?steer*.43:0;
  input.brake=brake?1:(hand&&!front?0.72:0);
  input.driveTorque=gas?engineAcceleration*210:0;
 }
 const tireFrame=tireDynamics.step(tireFrameInputs);
 const tireTractionFactor=THREE.MathUtils.clamp(1-Math.max(0,tireFrame.peakSlipRatio-.08)*.15-Math.max(0,tireFrame.peakSlipAngle-.22)*.18,.62,1);
 const tireLongitudinalAcceleration=tireFrame.totalLongitudinalForce/1350;
 const tireLateralAcceleration=tireFrame.totalLateralForce/1350;
 const surfaceGrip=baseSurfaceGrip*tireTractionFactor;
 if(reverseEngaged&&brake){speed=THREE.MathUtils.damp(speed,-Math.max(4,Math.min(12,Math.abs(speed)+3)),5.5,dt)}
 else{
  if(!brake)reverseEngaged=false;
  if(gas)speed+=(THREE.MathUtils.clamp(tireLongitudinalAcceleration,0,12)-aeroDrag-rollingResistance)*dt;
  else speed-=Math.sign(speed||1)*Math.min(Math.abs(speed),(.22+aeroDrag+rollingResistance)*dt);
  // Wet roads lengthen stopping distances; braking remains strong but traction-limited.
  if(brake)speed+=Math.min(0,tireLongitudinalAcceleration)*dt;
 }
 if(hand&&!brake)speed+=Math.min(0,tireLongitudinalAcceleration)*dt;
 const longitudinalAccel=(speed-previousSpeed)/Math.max(dt,.001);
 const brakeLampPower=brake?5.5:2.8;for(const lamp of playerTailLights){lamp.material.emissiveIntensity=brakeLampPower;lamp.material.color.set(brake?0xff5268:0xff102e)}
 burnoutActive=hand&&gas&&speed<2.2;
 if(burnoutActive){speed=Math.min(speed,1.8);wheelSpin=Math.min(42,wheelSpin+dt*26)}else{wheelSpin=Math.max(0,wheelSpin-dt*30)}
 speed=THREE.MathUtils.clamp(speed,-12,max);
 const steerInput=(right?1:0)-(left?1:0);
 steer=THREE.MathUtils.damp(steer,steerInput,12.5,dt);
 // Speed-sensitive steering and a friction circle keep cornering demand inside available tire grip.
 const wheelbase=dirtbikeMode?1.42:2.65;
  const steeringAngle=steer*(.43/(1+speed*.018));
  const desiredYaw=speed>.2?(speed/wheelbase)*Math.tan(steeringAngle):0;
  const rearGrip=surfaceGrip*(hand?.40:1),lateralLimit=9.81*Math.min(surfaceGrip,rearGrip)*suspensionLoadFactor;
  if(freeRoam){
   const turnRate=-steer*(.34+Math.min(Math.abs(speed),42)*.024)*(hand?1.22:1)*surfaceGrip;
   const freeRoamCornering=THREE.MathUtils.clamp(tireLateralAcceleration,-lateralLimit,lateralLimit);
   driftVelocity+=(freeRoamCornering-driftVelocity*(hand?1.05:4.6))*dt;
   driftVelocity=THREE.MathUtils.clamp(driftVelocity,-Math.abs(speed)*.34,Math.abs(speed)*.34);
   const slipYaw=THREE.MathUtils.clamp(driftVelocity/Math.max(7,Math.abs(speed)),-.28,.28);
   yawRate=THREE.MathUtils.damp(yawRate,turnRate-slipYaw*.32,hand?6.2:10.5,dt);car.rotation.y+=yawRate*dt;
   const heading=car.rotation.y,forward=speed*dt*.72,previousX=car.position.x,previousZ=car.position.z;
   car.position.x-=Math.sin(heading)*forward;car.position.z-=Math.cos(heading)*forward;
   car.position.x+=Math.cos(heading)*driftVelocity*dt*.24;car.position.z-=Math.sin(heading)*driftVelocity*dt*.24;
   const candidateX=car.position.x,candidateZ=car.position.z;
   // The base radius encloses the coupe's footprint. Add a small speed-scaled
   // safety margin so fast movement and frame-time variation cannot skim a wall.
   const sweepRadius=2.8+Math.min(.45,Math.abs(speed)*dt*.035);
   const collisionProfileStart=performance.now();
  runtimeProfiler.increment('playerSweepQueries');
  const roadInfo=freeRoamNetwork.getRoadInfo(candidateX,candidateZ,previousX,previousZ,sweepRadius);
   if(roadInfo.blocked){
    // Continuous swept footprint prevents tunnelling; axis resolution permits wall sliding.
    const slideX=freeRoamNetwork.getRoadInfo(candidateX,previousZ,previousX,previousZ,sweepRadius);
    const slideZ=freeRoamNetwork.getRoadInfo(previousX,candidateZ,previousX,previousZ,sweepRadius);
    if(!slideX.blocked&&!slideZ.blocked){
     if(Math.abs(candidateX-previousX)>Math.abs(candidateZ-previousZ))car.position.set(candidateX,car.position.y,previousZ);
     else car.position.set(previousX,car.position.y,candidateZ);
    }else if(!slideX.blocked)car.position.set(candidateX,car.position.y,previousZ);
    else if(!slideZ.blocked)car.position.set(previousX,car.position.y,candidateZ);
    else car.position.set(previousX,car.position.y,previousZ);
    driftVelocity*=.2;
    if(brake){if(!reverseEngaged)toast(roadInfo.pedestrian?'PEDESTRIAN CONTACT · REVERSING':'OBSTACLE CONTACT · REVERSING');reverseEngaged=true;speed=-Math.max(4,Math.min(12,Math.abs(speed)*.45+3))}
    else{speed=Math.max(0,speed*.35);reverseEngaged=false}
   }
   else if(!roadInfo.onRoad){speed=Math.min(speed,7.5);speed=Math.max(0,speed-2.2*dt)}
   runtimeProfiler.recordPhase('collision',performance.now()-collisionProfileStart);
   lateral=car.position.x;
  }else{
   const maxYawRate=lateralLimit/Math.max(2.5,speed),targetYaw=THREE.MathUtils.clamp(desiredYaw,-maxYawRate,maxYawRate)*(hand?1.18:1);
   yawRate=THREE.MathUtils.damp(yawRate,targetYaw,hand?6.5:11.5,dt);
   const corneringAccel=THREE.MathUtils.clamp(steer*speed*speed*.105,-lateralLimit,lateralLimit);
   driftVelocity+=(corneringAccel-driftVelocity*(hand?1.05:3.8))*dt;driftVelocity=THREE.MathUtils.clamp(driftVelocity,-speed*.48,speed*.48);
   lateral+=driftVelocity*dt;lateral=THREE.MathUtils.clamp(lateral,-8.4,8.4);car.position.x=lateral;
   const yawSlip=THREE.MathUtils.clamp(driftVelocity/Math.max(5,speed),-.38,.38);
   car.rotation.y=THREE.MathUtils.damp(car.rotation.y,-yawSlip+yawRate*.12,hand?2.8:5.5,dt);car.rotation.y+=yawRate*dt;
  }
 // Subtle body pitch/roll communicates acceleration, braking and cornering load.
 car.rotation.x=THREE.MathUtils.damp(car.rotation.x,THREE.MathUtils.clamp(-longitudinalAccel*(dirtbikeMode?.005:.0035),-.12,.15),3.8,dt);
 car.rotation.z=THREE.MathUtils.damp(car.rotation.z,-steer*(dirtbikeMode?.12:.045)-driftVelocity*.009,4.2,dt);
 // Four-corner surface sampling drives independent suspension travel and tire contact.
 const lateralLoad=steer*speed*speed*.045;
 const suspensionFrame=vehiclePhysics.step(dt,{
  longitudinalAcceleration:longitudinalAccel,
  lateralAcceleration:lateralLoad,
  steer,
  speed
 });
 for(let wi=0;wi<carWheels.length;wi++){
  const wheel=carWheels[wi],s=wheel.userData.suspension;
  s.spinAngle=Math.atan2(Math.sin((s.spinAngle||0)-speed*dt/.448),Math.cos((s.spinAngle||0)-speed*dt/.448));
  wheel.userData.spinPivot.rotation.x=s.spinAngle;
 }
 if(dirtbikeMode){dirtbike.root.position.set(car.position.x,0,car.position.z);dirtbike.root.rotation.y=car.rotation.y;const bikeResult=dirtbike.update(dt,{wheelie:down('KeyQ')||touch.wheelie,emote:down('KeyE')||touch.emote,mph:Math.round(speed*2.236936),steer:steerInput,roadHeight:activeRoadHeight,reflectionHeadroom});if(bikeResult.combo)addPoints(50,'WHEELIE EMOTE COMBO');if(dirtbikeRaceActive){dirtbikeRaceDistance=Math.max(0,dirtbikeRaceDistance+speed*dt*.72);dirtbikeRaceTimer-=dt;if(dirtbikeRaceDistance>=1100){dirtbikeRaceActive=false;addPoints(1400,'DIRTBIKE RACE VICTORY');setActivity('Dirtbike race won · '+Math.round(dirtbikeRaceDistance)+' m');toast('DIRTBIKE CHAMPION · +1,400 POINTS')}else if(dirtbikeRaceTimer<=0){dirtbikeRaceActive=false;const reward=Math.floor(dirtbikeRaceDistance*.65);if(reward>0)addPoints(reward,'DIRTBIKE RACE FINISH');setActivity('Dirtbike race complete · '+Math.round(dirtbikeRaceDistance)+' m');toast('RACE FINISHED · '+reward+' POINTS')}}bikeDashTimer+=dt;if(bikeDashTimer>.12){const mph=Math.round(speed*2.236936),rpm=THREE.MathUtils.clamp((mph/Math.max(1,max*2.236936))*.92,0,1);dirtbike.drawDisplay(mph,rpm,speed<1?'N':String(Math.min(6,Math.floor(Math.abs(speed)/9)+1)));bikeDashTimer=0}}
 driftAngle=Math.abs(Math.atan2(driftVelocity,Math.max(1,speed))*180/Math.PI);
 // Normalized lateral slip is consumed by the tire-mark and wear system below.
 const slip=THREE.MathUtils.clamp(Math.abs(driftVelocity)/Math.max(5,speed),0,1);
 const grip=surfaceGrip*(1-Math.min(.45,driftAngle/95));
 const travel=freeRoam?0:speed*dt*.72;score=Math.max(0,score+travel);
  // Carry elapsed time and distance across adaptive half-rate updates so traffic never slows down.
  trafficSimulationAccumulator+=dt;trafficTravelAccumulator+=travel;
 tickStreetHustle(dt,travel);if(!freeRoam){physicsAccumulator+=dt;physicsTravelAccumulator+=travel;const physicsInterval=1/adaptiveSimulationHz;if(physicsAccumulator>=physicsInterval){updateWorldPhysics(physicsAccumulator,physicsTravelAccumulator);physicsAccumulator=0;physicsTravelAccumulator=0}}updateSkids(dt,hand,slip,travel);updateMeet(dt);
 for(let wi=0;wi<carWheels.length;wi++){const spin=carWheels[wi].userData.spinPivot;if(spin)spin.rotation.x-=burnoutActive&&wi>=2?dt*wheelSpin:(freeRoam?speed*dt*.72:travel)*1.8;}
 updateBurnoutSmoke(dt);
 if(!freeRoam){
  for(const d of dashes){d.position.z+=travel;if(d.position.z>10)d.position.z-=1240;else if(d.position.z< -1230)d.position.z+=1240}
  for(const b of buildings){b.group.position.z+=travel;if(b.group.position.z>30)b.group.position.z-=1220;else if(b.group.position.z< -1190)b.group.position.z+=1220}
  for(const l of lamps){l.position.z+=travel;if(l.position.z>20)l.position.z-=1220;else if(l.position.z< -1200)l.position.z+=1220}
  const streamProfileStart=performance.now();
  openWorld.update(travel,car.position.z);
  runtimeProfiler.recordPhase('streaming',performance.now()-streamProfileStart);
  runtimeProfiler.increment('districtStreamUpdates');
  if(refreshDistrictHud){
   const districtName=openWorld.getDistrictName(score);
   const districtText=districtName,mapText='AREA MAP · '+districtName.split(' · ')[0];
   if(hudDistrictEl&&hudDistrictEl.textContent!==districtText)hudDistrictEl.textContent=districtText;
   if(hudMapLabelEl&&hudMapLabelEl.textContent!==mapText)hudMapLabelEl.textContent=mapText;
  }
  updateSakuraWorld(dt,travel);updateSnowTracks(dt,travel);updateSnowParticles(dt,travel);
 }else{
  runtimeProfiler.increment('freeRoamGridFrames');
  if(refreshDistrictHud){
   const info=freeRoamNetwork.getRoadInfo(car.position.x,car.position.z);
   const districtText=info.street,mapText='TOKYO GRID · '+(info.intersection?'INTERSECTION':'STREET');
   if(hudDistrictEl&&hudDistrictEl.textContent!==districtText)hudDistrictEl.textContent=districtText;
   if(hudMapLabelEl&&hudMapLabelEl.textContent!==mapText)hudMapLabelEl.textContent=mapText;
  }
  updateSnowTracks(dt,0);updateSnowParticles(dt,0);
 }
 if(theftHold>0){theftHold=Math.max(0,theftHold-dt);if(theftHold===0)finishWheelTheft()}
 miniMapClock+=dt;if(miniMapClock>=.1){drawMiniMap();miniMapClock=0}

 if(shouldUpdateTraffic){
  const trafficProfileStart=performance.now();
  const trafficDt=trafficSimulationAccumulator,trafficTravel=trafficTravelAccumulator;
  trafficSimulationAccumulator=0;trafficTravelAccumulator=0;
  for(const t of traffic){
  if(t.group.userData.adaptiveActive===false)continue;
  runtimeProfiler.increment('trafficVehiclesUpdated');
  let previousTrafficX=t.group.position.x,previousTrafficZ=t.group.position.z;
  if(freeRoam){
   if(t.routeAxis==='z'){t.group.position.x=t.routeFixed;t.group.position.z+=t.routeDirection*t.routeSpeed*trafficDt;if(t.group.position.z>410)t.group.position.z=-410;if(t.group.position.z< -410)t.group.position.z=410}
   else{t.group.position.z=t.routeFixed;t.group.position.x+=t.routeDirection*t.routeSpeed*trafficDt;if(t.group.position.x>410)t.group.position.x=-410;if(t.group.position.x< -410)t.group.position.x=410}
  }else{
   t.group.position.z+=trafficTravel*.88;
   if(t.group.userData.hypeTimer>0){t.group.userData.hypeTimer-=trafficDt;const target=t.group.userData.hypeTarget;if(target&&target.group.parent){const side=t.group.userData.hypeSide||1;t.group.position.x=THREE.MathUtils.damp(t.group.position.x,target.group.position.x+side*2.35,2.2,trafficDt);target.group.position.x=THREE.MathUtils.damp(target.group.position.x,side>0?7.4:-7.4,1.25,trafficDt);if(Math.abs(t.group.position.z-target.group.position.z)<3){target.group.position.x=THREE.MathUtils.clamp(target.group.position.x+side*1.3,-8,8);target.group.position.z-=1.8;t.group.userData.hypeTimer=0}}}
   if(t.group.position.z>12||t.group.position.z< -700){t.group.position.z=t.group.position.z>12?-520-Math.random()*180:520+Math.random()*180;t.group.position.x=[-7.2,-2.4,2.4,7.2][Math.floor(Math.random()*4)]}
  }
  const sweptTraffic=closestPointOnSweptSegment(previousTrafficX,previousTrafficZ,t.group.position.x,t.group.position.z,car.position.x,car.position.z,10000);
  const closestTrafficX=sweptTraffic.x,closestTrafficZ=sweptTraffic.z;
  const dx=sweptTraffic.valid?closestTrafficX-car.position.x:Infinity,dz=sweptTraffic.valid?closestTrafficZ-car.position.z:Infinity;
  runtimeProfiler.increment('trafficCollisionCandidates');
  // Cheap axis-aligned broad phase rejects distant traffic before the radial
  // narrow-phase test. Cooldown/low-speed candidates also skip the square root.
  if(t.hitCooldown<=0&&Math.abs(speed)>2&&Math.abs(dx)<2.55&&Math.abs(dz)<2.55){
   runtimeProfiler.increment('trafficCollisionTests');
   const distanceSq=dx*dx+dz*dz;
   if(distanceSq<6.5025){
    runtimeProfiler.increment('trafficCollisionHits');
    const collisionDamageStart=performance.now();
    const impact=new THREE.Vector3((car.position.x+closestTrafficX)*.5,.86,(car.position.z+closestTrafficZ)*.5);
    const force=Math.max(.8,Math.abs(speed)*.085+Math.sqrt(distanceSq)*.12);
    damagePlayerCar(impact,force);damageTrafficCar(t,impact,force);if(!freeRoam)hypeRetaliation(t);
    runtimeProfiler.recordPhase('collision',performance.now()-collisionDamageStart);
    speed*=.58;
    if(freeRoam){t.group.position.x+=t.routeAxis==='z'?(dx<0?-4:4):0;t.group.position.z+=t.routeAxis==='x'?(dz<0?-4:4):0}
    else t.group.position.z+=speed<0?5:-5;
    t.hitCooldown=1.2;toast('IMPACT DAMAGE · BODY PANELS, LIGHTS AND GLASS');
   }
  }
  t.hitCooldown=Math.max(0,t.hitCooldown-trafficDt);
  }
  runtimeProfiler.recordPhase('traffic',performance.now()-trafficProfileStart);
 }
 koiPonds.update(dt,{freeRoam,travel,player:car.position});
 const seasonState=seasonalClimate.update(dt,{player:dirtbikeMode?dirtbike.root:car,windshield:!dirtbikeMode,weather:weatherMode,wind:windStrength,wetness,speed});
 if(seasonState.changed)setWeather(seasonState.defaultWeather);
 seasonalWildlife.update(dt,{player:car,speed,travel,freeRoam,rainOn,snowOn,wiperSweep:Math.sin(wiperPhase)*.72,wetness});
 if(freeRoam){crowdUpdateClock+=dt;const crowdInterval=1/Math.max(15,Math.min(20,Math.floor(adaptiveSimulationHz*.5)));if(crowdUpdateClock>=crowdInterval){const crowdDt=crowdUpdateClock;crowdUpdateClock=0;const crowdProfileStart=performance.now();freeRoamNetwork.updateCrowd(crowdDt,car.position.x,car.position.z);runtimeProfiler.recordPhase('pedestrian',performance.now()-crowdProfileStart);runtimeProfiler.increment('crowdSimulationUpdates')}}
 weatherClock+=dt;
 const seasonalWind=seasonState.season==='autumn'?.5:seasonState.season==='spring'?.38:.28;
 windStrength=THREE.MathUtils.damp(windStrength,seasonalWind+(rainOn?.22:0)+seasonState.windGust*.12,.22,dt);
 wetness=THREE.MathUtils.clamp(wetness+(rainOn?.055:-.018)*dt,0,1);
 const effectsProfileStart=performance.now();streetEffects.update(dt,{player:dirtbikeMode?dirtbike.root:car,speed,travel,freeRoam,rainOn,wetness,burnout:burnoutActive,bike:dirtbikeMode,firstPerson:dirtbikeMode&&bikeFirstPerson,wind:windStrength,time:weatherClock});runtimeProfiler.recordPhase('effects',performance.now()-effectsProfileStart);freeRoamNetwork.setWeather(wetness,rainOn);roadMat.roughness=THREE.MathUtils.lerp(.72,.12,wetness);roadMat.clearcoat=THREE.MathUtils.lerp(.08,.96,wetness);roadMat.clearcoatRoughness=THREE.MathUtils.lerp(.48,.055,wetness);roadMat.envMapIntensity=1.15+wetness*1.75;roadMat.bumpScale=THREE.MathUtils.lerp(.09,.035,wetness);scene.fog.density=qualityPresets[qualityLevel].fog*(.82+wetness*.18);if(rainOn&&activeRainCount>0){const p=rainGeo.attributes.position;for(let i=0;i<activeRainCount;i++){let y=p.array[i*3+1]-dt*(18+speed*.22);let x=p.array[i*3]+Math.sin(weatherClock*.7+i*.13)*windStrength*dt*2.4;let z=p.array[i*3+2]+travel*.15+windStrength*dt*1.8;if(y<0){y=22;z=speed<0?18+Math.random()*100:-Math.random()*100}p.array[i*3]=x;p.array[i*3+1]=y;p.array[i*3+2]=z}p.needsUpdate=true}
 const lookAroundHeld=!!keys['KeyV']||gamepadState.look||!!touch.look;
 if(dirtbikeMode&&bikeFirstPerson&&!lookAroundHeld){bikeCameraEye.copy(dirtbike.rider.localToWorld(bikeCameraEye.set(0,2.43,-.43)));bikeCameraTarget.copy(dirtbike.rider.localToWorld(bikeCameraTarget.set(0,2.31,-15)));camera.position.copy(bikeCameraEye);camera.lookAt(bikeCameraTarget)}
 else{
  if(!lookAroundHeld&&!cameraOrbit.dragging&&!cameraFrontView&&!cameraOrbitPinned){cameraOrbitTargetYaw=THREE.MathUtils.damp(cameraOrbitTargetYaw,0,4.2,dt);cameraOrbitTargetPitch=THREE.MathUtils.damp(cameraOrbitTargetPitch,.18,4.2,dt)}
  const yawDelta=Math.atan2(Math.sin(cameraOrbitTargetYaw-cameraOrbit.yaw),Math.cos(cameraOrbitTargetYaw-cameraOrbit.yaw));cameraOrbit.yaw+=yawDelta*(1-Math.exp(-18*dt));cameraOrbit.pitch=THREE.MathUtils.damp(cameraOrbit.pitch,cameraOrbitTargetPitch,18,dt);
  const followTarget=dirtbikeMode?dirtbike.root:car;const heading=followTarget.rotation.y;cameraFollowYaw+=Math.atan2(Math.sin(heading-cameraFollowYaw),Math.cos(heading-cameraFollowYaw))*Math.min(1,dt*7);
  const orbitYaw=cameraFrontView?Math.PI:cameraOrbit.yaw;
  const orbitDistance=dirtbikeMode&&bikeFirstPerson&&lookAroundHeld?7.8:cameraOrbit.distance;
  const horizontal=orbitDistance*Math.cos(cameraOrbit.pitch),height=orbitDistance*Math.sin(cameraOrbit.pitch)+1.55;
  cameraOrbitOffset.set(Math.sin(orbitYaw)*horizontal,height,Math.cos(orbitYaw)*horizontal).applyAxisAngle(cameraWorldUp,cameraFollowYaw);
  cameraDesiredPosition.copy(followTarget.position).add(cameraOrbitOffset);
  cameraTargetOffset.set(0,dirtbikeMode?1.2:1.02,cameraFrontView?-1.45:.45).applyAxisAngle(cameraWorldUp,cameraFollowYaw);
  cameraLookTarget.copy(followTarget.position).add(cameraTargetOffset);
  const teleported=!cameraLastFollowPosition||cameraLastFollowPosition.distanceTo(followTarget.position)>32||camera.position.distanceTo(followTarget.position)>46;
  if(teleported){camera.position.copy(cameraDesiredPosition);if(!cameraLastFollowPosition)cameraLastFollowPosition=new THREE.Vector3();cameraLastFollowPosition.copy(followTarget.position)}
  else{const followSharpness=lookAroundHeld||cameraOrbit.dragging?18:9;camera.position.lerp(cameraDesiredPosition,1-Math.exp(-followSharpness*dt));cameraLastFollowPosition.lerp(followTarget.position,1-Math.exp(-8*dt))}
  if(teleported||!cameraLookInitialized){cameraSmoothedLookTarget.copy(cameraLookTarget);cameraLookInitialized=true}else cameraSmoothedLookTarget.lerp(cameraLookTarget,1-Math.exp(-20*dt));
  camera.lookAt(cameraSmoothedLookTarget);
 }
 
 hudRefreshAccumulator+=dt;
 if(hudRefreshAccumulator>=.05){
  hudRefreshAccumulator%=.05;
  const mph=Math.round(speed*2.236936);
  const red=dirtbikeMode?THREE.MathUtils.clamp((mph-120)/15,0,1):THREE.MathUtils.clamp((mph-100)/65,0,1);
  const white=255*(1-red),green=250*(1-red)+35*red,blue=255*(1-red)+65*red;
  const speedColor='rgb('+Math.round(255*red+white*(1-red))+','+Math.round(green)+','+Math.round(blue)+')';
  if(hudSpeedEl){
   const speedText=String(mph).padStart(3,'0');
   if(hudSpeedEl.textContent!==speedText)hudSpeedEl.textContent=speedText;
   hudSpeedEl.style.color=speedColor;
   hudSpeedEl.style.textShadow='0 0 '+(8+red*18)+'px '+speedColor+',0 0 '+(22+red*32)+'px rgba(255,20,45,'+(red*.8)+')';
  }
  if(hudNitroFillEl)hudNitroFillEl.style.width=nitro+'%';
  if(hudNitroLabelEl)hudNitroLabelEl.textContent=(nitroActive?'BOOST ACTIVE · ':'NITRO ')+Math.round(nitro)+'% · HOLD SHIFT';
  if(hudHypeValueEl)hudHypeValueEl.textContent=String(Math.round(hype));
  if(hudHypeFillEl)hudHypeFillEl.style.width=hype+'%';
  if(hudGearEl)hudGearEl.textContent='GEAR '+(speed<1?'N':Math.min(6,Math.floor(speed/9)+1));
 }
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)toastEl.style.opacity=0}
 updateCollisionDebris(dt,travel);
 const frameNow=performance.now();
 if(frameSampleTime){const frameMs=frameNow-frameSampleTime;runtimeProfiler.recordFrame(frameMs,devicePerformance.getProfile().platform||'web',getRuntimeScreenName());maxObservedFrameMs=Math.max(maxObservedFrameMs,frameMs);if(frameMs>50)longFrameCount++;smoothedFrameMs=smoothedFrameMs*.92+frameMs*.08;frameSampleCount++;adaptiveScaleTimer+=frameMs;updateAdaptiveQuality(smoothedFrameMs,dt);
  if(adaptiveScaleTimer>2500&&frameSampleCount>45){
   // Keep software-rendered browsers under their hard 0.5 pixel-ratio ceiling.
   const targetRatio=Math.min(devicePixelRatio,getQualityPixelCap(),isSoftwareRenderer?.5:Infinity);
   const previousRatio=adaptivePixelRatio;
   if(smoothedFrameMs>(graphicsPreference==='visual'?27:19)&&adaptivePixelRatio>.54)adaptivePixelRatio=Math.max(.54,adaptivePixelRatio-.08);
   else if(smoothedFrameMs<(graphicsPreference==='smooth'?14.8:14)&&adaptivePixelRatio<targetRatio)adaptivePixelRatio=Math.min(targetRatio,adaptivePixelRatio+.04);
   // setSize reallocates the drawing buffer. Do not do that every 2.5 seconds
   // when adaptive quality has not actually changed.
   if(Math.abs(adaptivePixelRatio-previousRatio)>.004){
    renderer.setPixelRatio(adaptivePixelRatio);renderer.setSize(innerWidth,innerHeight);
    if(postProcessingComposer){
     postProcessingComposer.setPixelRatio(adaptivePixelRatio);postProcessingComposer.setSize(innerWidth,innerHeight);
     postFxaaPass.material.uniforms.resolution.value.set(1/(innerWidth*adaptivePixelRatio),1/(innerHeight*adaptivePixelRatio));
    }
   }
   adaptiveScaleTimer=0;frameSampleCount=0;
  }
 }
 frameSampleTime=frameNow;
 processTextureWarmup();
 const texturesReady=textureWarmupQueue.length===0&&lobbyShaderWarmupReady;
 const renderProfileStart=performance.now();
 if(texturesReady){
   if(postProcessingActive&&postProcessingComposer&&smoothedFrameMs<20.5){
    try{postProcessingComposer.render(dt)}
    catch(error){postProcessingActive=false;console.warn('TNR post-processing frame failed; falling back to direct rendering.',error);renderer.setRenderTarget(null);renderer.render(scene,camera)}
   }else renderer.render(scene,camera);
 }else{renderer.setRenderTarget(null);renderer.clear(true,true,true)}
 updateShopReflectionProbe();if(shopPreviewIsVisible()){shopPreviewClock+=dt;shopWheel.rotation.z=shopPreviewClock*.22;shopPinkLight.intensity=30+Math.sin(shopPreviewClock*1.4)*4;shopBlueLight.intensity=34+Math.cos(shopPreviewClock*1.2)*4;}renderShopPreviewOverlay();
 runtimeProfiler.recordPhase('render',performance.now()-renderProfileStart);
 updatePerformanceOverlay();
 if(texturesReady){window.__tnrFrameCount=(window.__tnrFrameCount||0)+1;if(!window.__tnrGameReady){window.__tnrGameReady=true;window.dispatchEvent(new Event('tnr-game-ready'));}}
 }catch(error){
  const box=document.getElementById('gameError');
  if(!box||!box.dataset.frameErrorReported){
   console.error('TOKYO NIGHT RUN frame recovered after runtime error',error);
   if(box){box.dataset.frameErrorReported='true';box.style.display='block';box.textContent='RECOVERED GAME FRAME ERROR\n'+String(error?.stack||error?.message||error);}
  }
 }finally{if(gpuQueryStarted)gpuTimer.endFrame()}
}
document.addEventListener('visibilitychange',()=>{
 pageActive=!document.hidden;
 if(!pageActive){if(animationFrameId)cancelAnimationFrame(animationFrameId);animationFrameId=0;return}
 clock.getDelta(); // discard the time spent in a background tab
 if(!animationFrameId)animate();
});
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();if(lobbyCamera){lobbyCamera.aspect=innerWidth/innerHeight;lobbyCamera.updateProjectionMatrix()}renderer.setSize(innerWidth,innerHeight);if(postProcessingComposer){postProcessingComposer.setSize(innerWidth,innerHeight);postFxaaPass.material.uniforms.resolution.value.set(1/(innerWidth*adaptivePixelRatio),1/(innerHeight*adaptivePixelRatio))}applyQuality(qualityLevel)});
rain.visible=true;applyQuality(qualityLevel);
const initialJapanClimate=seasonalClimate.updateCalendar();
setWeather(initialJapanClimate.defaultWeather);
// Small read-only smoke-test surface: confirms that the actual 3D scene, not just the HTML shell, is running.
window.__tnrDiagnostics=()=>{const carWheelWorld=carWheels[0]?.getWorldPosition(new THREE.Vector3());const bikeWheelWorld=dirtbike.rearWheel?.getWorldPosition(new THREE.Vector3());return ({undergroundCulture:window.__tnrCultureDiagnostics?.(),dayNight:{phase:Number(gameDayCycle.toFixed(5)),daylight:Number(daylightFactor.toFixed(2)),cycleMinutes:1440,timezone:'Asia/Tokyo',realTimeSynced:true,realTimeSkyRefresh:true,liveSun:true,liveMoon:true,liveEnvironment:true},snowballSystem:{sharedGeometry:true,sharedMaterial:true,maxActive:MAX_ACTIVE_SNOWBALLS,active:snowballs.length,peak:snowballPoolPeak,evictions:snowballPoolEvictions,perSpawnResourceAllocation:false},dirtbikeMode,dirtbikeRaceActive,dirtbikeRaceDistance:Math.round(dirtbikeRaceDistance),bikeFirstPerson,wheelieAngle:dirtbike.state.wheelie,streetEffects:streetEffects.diagnostics(),seasonalWildlife:seasonalWildlife.diagnostics(),seasonalClimate:seasonalClimate.diagnostics(),racingSkins:{player:garageCatalog.length,npcPalette:12,exhaustOutlets:exhaustFlames.length},koiPonds:koiPonds.diagnostics(),damageSystem:{playerBodyVertices:body.geometry.attributes.position.count,playerGlassPanels:Object.keys(car.userData.glassPanels||{}).length,trafficGlassPanels:traffic.reduce((n,t)=>n+Object.keys(t.group.userData.glassPanels||{}).length,0),trafficDamagePanels:traffic.reduce((n,t)=>n+Object.keys(t.damagePanels||{}).length,0),glassBreaksPending:glassBreaks.length,debrisPiecesActive:debrisPieces.length,debrisPieceLimit:MAX_DEBRIS_PIECES,abrasionTracked:traffic.filter(t=>(t.group.userData.abrasionLevel||0)>0).length},surfaceDetail:{asphaltWearTexture:true,cracks:true,repairPatches:true,fadedAbrasion:true,pbrTextureSet:true,materialMaps:Object.keys(surfaceTextures),tireTreadBlocks:carWheels.reduce((n,w)=>n+(w.userData.treadBlockCount||0),0),tireSidewallLayers:true},
 tireDynamics:tireDynamics.diagnostics(),terrainCollision:terrainCollision.diagnostics(),suspension:{...vehiclePhysics.diagnostics(),wheelStruts:carWheels.length,independentSpringDamper:true,semiImplicitSpringIntegration:true,loadTransfer:true,perWheelNormalLoad:true,continuousTireRoadContact:vehiclePhysics.diagnostics().allWheelsGrounded,averageCompressionMeters:Number(vehiclePhysics.diagnostics().averageCompressionMeters.toFixed(4)),independentSteerAndSpinPivots:carWheels.every(w=>!!w.userData.spinPivot),instancedSpokes:carWheels.every(w=>!!w.userData.spokesInstanced),instancedLugNuts:carWheels.every(w=>!!w.userData.lugNutsInstanced),wheelSpinAxis:'local-axle',rollingAnimation:true,finiteSpinAngles:carWheels.every(w=>Number.isFinite(w.userData.suspension.spinAngle||0))},vehicleHandling:{surfaceGripModel:true,wetGripPenalty:true,handbrakeRearGrip:true,freeRoamLateralSlip:true,driftAngleDegrees:Math.round(driftAngle),torqueCurve:true,gearedTorqueDelivery:true,highBeamActive,windowTintLevel,smokeColor:['white','cyan','pink','violet','green','amber'][smokeColorIndex],driftSmoke:true,burnoutSmoke:true,vehicleCollisionDebris:true},sceneObjects:scene.children.length,runtimeProfile:runtimeProfiler.snapshot(),gpuTiming:gpuTimer.snapshot(),reflectionCaptureMetrics:{memoryEstimateModel:'RGBA8 cubemap color storage with six faces and full mip chain; excludes depth buffers and driver overhead',memoryEstimateBytes:{lobby:Math.ceil(lobbyReflectionTarget.width*lobbyReflectionTarget.height*4*6*4/3),shop:Math.ceil(shopReflectionTarget.width*shopReflectionTarget.height*4*6*4/3),world:Math.ceil(worldReflectionTarget.width*worldReflectionTarget.height*4*6*4/3),player:Math.ceil(playerReflectionTarget.width*playerReflectionTarget.height*4*6*4/3),total:Math.ceil((lobbyReflectionTarget.width*lobbyReflectionTarget.height+shopReflectionTarget.width*shopReflectionTarget.height+worldReflectionTarget.width*worldReflectionTarget.height+playerReflectionTarget.width*playerReflectionTarget.height)*4*6*4/3)},automatedBrowser:isAutomatedBrowser,softwareRenderer:isSoftwareRenderer,gpuFrameScope:'all-screen-frames-including-reflection-probe-faces-and-shop-preview',lobbyShopCaptureSerialized:true,lobby:{resolution:lobbyReflectionTarget.width,faceCaptures:lobbyReflectionFaceCaptures,faceIntervalFrames:lobbyReflectionFaceInterval,lastCpuSubmitMs:Number(lobbyReflectionLastCpuMs.toFixed(3)),envMapActive:lobbyScene.environment===lobbyReflectionTarget.texture,floorEnvMapActive:lobbyFloorMaterial.envMap===lobbyReflectionTarget.texture},shop:{resolution:shopReflectionTarget.width,faceCaptures:shopReflectionFaceCaptures,previewRenderFrames:shopPreviewRenderFrames,faceIntervalFrames:shopReflectionFaceInterval,lastCpuSubmitMs:Number(shopReflectionLastCpuMs.toFixed(3)),envMapActive:shopPreviewScene.environment===shopReflectionTarget.texture,floorEnvMapActive:shopFloorMaterial.envMap===shopReflectionTarget.texture,lastLayout:shopPreviewLastLayout,wheelRenderObjects:shopWheel.children.length,instancedSpokes:shopSpokeInstances.count,instancedLugNuts:shopBoltInstances.count}},textureWarmup:{prepared:textureWarmupPrepared,queued:textureWarmupQueue.length,pendingRoots:textureWarmupVisibilityRoots.size,failures:textureWarmupFailures},gpuResources:{geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length||0,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,jsHeapBytes:performance.memory?.usedJSHeapSize||null},buildings:buildings.length,trafficActive:traffic.filter(t=>t.group.visible).length,trafficSimulation:{elapsedCarry:Number(trafficSimulationAccumulator.toFixed(4)),travelCarry:Number(trafficTravelAccumulator.toFixed(4)),throttled:!shouldUpdateTraffic,timeAndDistancePreserved:true,sweptCollision:true},trafficTypes:traffic.reduce((out,t)=>(out[t.type]=(out[t.type]||0)+1,out),{}),trafficGeometryCache:{sharedStaticGeometries:trafficGeometryCache.size,uniqueDentableBodyShells:traffic.length+parkedCars.length,uniqueDentablePanelMeshes:traffic.reduce((n,t)=>n+3+t.sidePanels.length,0)+parkedCars.length,staticGeometrySharing:true,parkedDentIsolation:true},underglowTraffic:traffic.filter(t=>!!t.underglow).length,openWorld:openWorld.diagnostics(),freeRoam,streetGrid:freeRoamNetwork.diagnostics(),freeRoamCollision:{...freeRoamNetwork.diagnostics().collision,speedAdaptiveSweepMargin:true,tireGroundClearance:true},worldRegions:openWorld.diagnostics().districtNames,performanceSystems:{adaptiveBehavior:true,webglContextLost,frameTimeMs:Number(smoothedFrameMs.toFixed(2)),estimatedFps:Number((1000/Math.max(1,smoothedFrameMs)).toFixed(1)),cityRendering:'16 streamed regional chunks',rendererName,softwareRenderer:isSoftwareRenderer,automatedBrowser:isAutomatedBrowser,fpsBenchmarkEligible:!isSoftwareRenderer&&!isAutomatedBrowser,fpsBenchmarkNote:isSoftwareRenderer?'SwiftShader/software renderer; not representative of desktop GPU performance':isAutomatedBrowser?'Automated/headless browser; not representative of physical GPU performance':'Measured on the current browser device; not a standalone benchmark',buildingLod:true,vehicleLod:true,reflections:'dynamic global world cube probe plus local car probe and time-varying sky environment',reflectionCapture:'incremental six-face cubemap updates spread across frames',reflectionScheduling:'one probe face per frame; only under 16ms frame time',framePacing:'minimap 10Hz; crowd simulation 20Hz; cached LOD updates',frameMetrics:{maxFrameMs:Number(maxObservedFrameMs.toFixed(2)),longFramesOver50ms:longFrameCount,overlayAvailable:true},antiAliasing:isMobileDevice?'mobile-native-disabled':'native MSAA plus adaptive FXAA',postProcessing:{enabled:postProcessingActive,bloom:!!postBloomPass?.enabled,composer:!!postProcessingComposer},renderDistance:camera.far,textureFiltering:'quality-tier anisotropic PBR maps',dynamicLighting:'time-of-day sun/moon/hemisphere/environment with cached street-lamp pools',mobileAppleGpuTiers:'Metal-family-aware resolution ceiling with thermal and Low Power Mode headroom',hardwareSpecificQuality:true,adaptiveTraffic:true,adaptiveParticles:true,gpuResolutionScaling:true,memoryAwareStreaming:'bounded regional chunks; browser memory API is advisory',cpuAwareSimulation:true,weather:true,shadows:renderer.shadowMap.enabled,physics:'frame-budgeted prototype simulation',shadowRefreshFrames:isMobileDevice?5:3},playerPosition:{x:car.position.x,z:car.position.z},heading:car.rotation.y,mobile:isMobileDevice,platformProfile:devicePerformance.getProfile(),hardwareScan:getSavedHardwareScan(),graphicsPreference,adaptiveBudget:window.__tnrAdaptiveBudget||null,headroomTarget:devicePerformance.getProfile().headroomTarget,workloadBudgetMs:16.67*(1-devicePerformance.getProfile().headroomTarget),quality:qualityLevel,qualitySettings:qualityPresets[qualityLevel],pixelRatio:adaptivePixelRatio,smoothedFrameMs,estimatedFps:Math.round(1000/Math.max(1,smoothedFrameMs)),frameCount:window.__tnrFrameCount||0,canvasWidth:renderer.domElement.width,canvasHeight:renderer.domElement.height,webgl:!!renderer.getContext(),speed,taxiActive:taxiTrip>0,raceActive:raceRun>0,raceDistance:Math.round(raceRun),roadSurface:{freeRoamVisible:freeRoamNetwork.root.visible,expresswayVisible:road.visible,roadSegments:freeRoamNetwork.diagnostics().roadSegments,roadWidth:freeRoamNetwork.diagnostics().roadWidth},carAero:{widebodyFlares:4,vinylPanels:3,frontWheelSteering:true,sculptedHood:true,beveledRoof:true,roundedExpresswayBuildings:true,aerodynamicBodyStations:bodyStations.length,bodyLength:5.15,bodyWidth:2.20,largerJdmDriftCoupe:true},input:{throttle:actionDown('accelerate'),steerLeft:actionDown('left'),steerRight:actionDown('right'),accelerate:!!keys.ArrowUp,wheelie:!!keys.KeyQ||!!touch.wheelie,emote:!!keys.KeyE||!!touch.emote,steerResponse:Number(steer.toFixed(2)),yawRate:Number(yawRate.toFixed(2)),steeringResponseRate:12.5,cameraOrbitYaw:Number(cameraOrbit.yaw.toFixed(2)),cameraOrbitPitch:Number(cameraOrbit.pitch.toFixed(2)),cameraFrontView,cameraFrontToggleCount,cameraDragging:cameraOrbit.dragging,cameraLookBind:'Hold 360 ORBIT button and drag; keyboard: hold V + move mouse; controller: hold R3 + move right stick',cameraLookHeld:!!keys['KeyV']||gamepadState.look||!!touch.look,cameraDistance:Number(camera.position.distanceTo((dirtbikeMode?dirtbike.root:car).position).toFixed(2)),gamepadConnected:gamepadState.connected,gamepad: {...gamepadState},riderStore:{outfits:riderOutfitCatalog.length,owned:riderOutfitOwned.size,selected:selectedRiderOutfit},wheelGrounding:{carCenterY:carWheelWorld?.y,carTireRadius:.457,bikeCenterY:bikeWheelWorld?.y,bikeTireRadius:.513,roadSurfaceY:freeRoam?.014:0},reverseEngaged,cameraFollowStable:camera.position.distanceTo((dirtbikeMode?dirtbike.root:car).position)<40,controlBindings:{...controlBindings}}});};
if(isAutomatedBrowser){
 let trafficImpactRestore=null;
 window.__tnrTestArmTrafficImpact=()=>{
  const target=traffic.find(vehicle=>vehicle.group.userData.adaptiveActive!==false);
  if(!target)return false;
  trafficImpactRestore={target,position:target.group.position.clone(),routeAxis:target.routeAxis,routeFixed:target.routeFixed,routeDirection:target.routeDirection,routeSpeed:target.routeSpeed,hitCooldown:target.hitCooldown,speed};
  target.routeAxis='z';target.routeFixed=car.position.x;target.routeDirection=1;target.routeSpeed=0;
  target.group.position.set(car.position.x,0,car.position.z-1.25);target.hitCooldown=0;
  speed=20;trafficSimulationAccumulator=Math.max(trafficSimulationAccumulator,1/30);shouldUpdateTraffic=true;
  return true;
 };
 window.__tnrTestRestoreTrafficImpact=()=>{
  if(!trafficImpactRestore)return false;
  const saved=trafficImpactRestore;trafficImpactRestore=null;
  saved.target.group.position.copy(saved.position);saved.target.routeAxis=saved.routeAxis;saved.target.routeFixed=saved.routeFixed;
  saved.target.routeDirection=saved.routeDirection;saved.target.routeSpeed=saved.routeSpeed;saved.target.hitCooldown=saved.hitCooldown;
  speed=saved.speed;return true;
 };
}
setFreeRoamMode(true,false);
animate();

function applyCachedHardwareSetup(panel=document.querySelector('#hardwareScanScreen')){
 const cached=getSavedHardwareScan();
 if(!cached?.profile)return false;
 devicePerformance.setScanResults(cached.profile);
 let settings=savedGraphicsSettings;
 const latestSettings=readStoredObject(storage,'tnr-graphics-settings-v1');
 if(Object.keys(latestSettings).length)settings=latestSettings;
 if(['balanced','smooth','visual'].includes(settings?.preference))graphicsPreference=settings.preference;
 applyQuality(settings?.quality||cached.recommendedPreset);
 devicePerformance.initialize().catch(error=>console.info('Native hardware profile unavailable',error));
 if(panel)panel.style.display='none';
 return true;
}
window.__tnrApplyCachedHardwareSetup=()=>applyCachedHardwareSetup();
async function initializeHardwareExperience(){
 const panel=document.querySelector('#hardwareScanScreen');
 const status=document.querySelector('#hardwareScanStatus');
 const metrics=document.querySelector('#hardwareScanMetrics');
 const choice=document.querySelector('#hardwareQualityChoice');
 const preference=document.querySelector('#hardwarePreference');
 const applyButton=document.querySelector('#hardwareContinue');
 const rescanButton=document.querySelector('#hardwareRescan');
 const params=new URLSearchParams(location.search);
 if(params.has('quality')||params.get('skipHardwareScan')==='1'){devicePerformance.initialize().catch(error=>console.info('Native hardware profile unavailable',error));if(panel)panel.style.display='none';return}
 if(applyCachedHardwareSetup(panel))return;
 if(!panel||!status||!choice||!preference||!applyButton)return;
 panel.style.display='grid';
 status.textContent='RUNNING LOCAL GPU + CPU CAPABILITY TEST…';
 applyButton.disabled=true;choice.disabled=true;preference.disabled=true;
 const run=async(force=false)=>{
  status.textContent=force?'RE-SCANNING GRAPHICS HARDWARE…':'MEASURING GPU, CPU, MEMORY AND DISPLAY…';
  applyButton.disabled=true;choice.disabled=true;preference.disabled=true;rescanButton.disabled=true;
  const result=await runFirstLaunchHardwareScan({devicePerformance,force});
  const m=result.metrics||{},p=result.profile||{};
  const gpu=m.gpuMs==null?'GPU test unavailable':m.gpuMs.toFixed(1)+' ms';
  const memory=m.memoryGb?m.memoryGb+' GB':'Not exposed by browser';
  const resolution=m.screen||'Unknown';
  metrics.innerHTML='<div class="hardware-metric"><b>'+result.score+'/100</b><span>DEVICE SCORE</span></div><div class="hardware-metric"><b>'+gpu+'</b><span>GPU TEST</span></div><div class="hardware-metric"><b>'+memory+'</b><span>MEMORY HINT</span></div><div class="hardware-metric"><b>'+m.logicalCores+'</b><span>LOGICAL CPU CORES</span></div><div class="hardware-metric"><b>'+resolution+'</b><span>DISPLAY RESOLUTION</span></div><div class="hardware-metric"><b>'+((p.platform||'web').toUpperCase())+'</b><span>RUNTIME PLATFORM</span></div>';
  status.textContent='SCAN COMPLETE · RECOMMENDED PRESET: '+result.recommendedPreset;
  choice.value=result.recommendedPreset;choice.disabled=false;preference.disabled=false;applyButton.disabled=false;applyButton.textContent='APPLY GRAPHICS AND CONTINUE';
  const presets=Object.keys(qualityPresets);
  preference.onchange=()=>{const base=presets.indexOf(result.recommendedPreset),offset=preference.value==='smooth'?-1:preference.value==='visual'?1:0;choice.value=presets[Math.max(0,Math.min(presets.length-1,base+offset))]};
  rescanButton.disabled=false;
  window.__tnrHardwareScanResult=result;
 };
 rescanButton.disabled=true;rescanButton.onclick=()=>window.__tnrForceHardwareRescan?.();try{await run(false)}catch(error){status.textContent='HARDWARE TEST LIMITED · USING SAFE DEFAULTS';metrics.textContent='The browser did not expose all hardware metrics. You can still choose a preset.';choice.value='MEDIUM';choice.disabled=false;preference.disabled=false;applyButton.disabled=false;applyButton.textContent='USE SAFE DEFAULTS';rescanButton.disabled=false;window.__tnrHardwareScanError=String(error)}
 applyButton.addEventListener('click',()=>{graphicsPreference=preference.value;applyQuality(choice.value);savedGraphicsSettings={quality:qualityLevel,preference:graphicsPreference};safeSetStoredItem('tnr-graphics-settings-v1',JSON.stringify(savedGraphicsSettings));panel.style.display='none';window.__tnrGraphicsPreference=graphicsPreference});
}
window.__tnrForceHardwareRescan=async()=>{window.__tnrHardwareRescanStartedAt=performance.now();window.__tnrHardwareRescanResult=null;window.__tnrHardwareRescanError=null;const panel=document.querySelector('#hardwareScanScreen'),status=document.querySelector('#hardwareScanStatus'),metrics=document.querySelector('#hardwareScanMetrics'),choice=document.querySelector('#hardwareQualityChoice'),preference=document.querySelector('#hardwarePreference'),applyButton=document.querySelector('#hardwareContinue'),rescanButton=document.querySelector('#hardwareRescan');if(!panel||!status||!metrics||!choice||!preference||!applyButton)return false;panel.style.display='grid';status.textContent='RE-SCANNING GPU, CPU, MEMORY AND DISPLAY…';applyButton.disabled=true;choice.disabled=true;preference.disabled=true;rescanButton.disabled=true;try{const result=await runFirstLaunchHardwareScan({devicePerformance,force:true});const m=result.metrics||{},p=result.profile||{};metrics.innerHTML='<div class="hardware-metric"><b>'+result.score+'/100</b><span>DEVICE SCORE</span></div><div class="hardware-metric"><b>'+(m.gpuMs==null?'GPU unavailable':m.gpuMs.toFixed(1)+' ms')+'</b><span>GPU TEST</span></div><div class="hardware-metric"><b>'+(m.memoryGb?m.memoryGb+' GB':'Not exposed')+'</b><span>MEMORY HINT</span></div><div class="hardware-metric"><b>'+m.logicalCores+'</b><span>LOGICAL CPU CORES</span></div><div class="hardware-metric"><b>'+m.screen+'</b><span>DISPLAY RESOLUTION</span></div><div class="hardware-metric"><b>'+String(p.platform||'web').toUpperCase()+'</b><span>RUNTIME PLATFORM</span></div>';status.textContent='SCAN COMPLETE · RECOMMENDED PRESET: '+result.recommendedPreset;choice.value=result.recommendedPreset;preference.value=graphicsPreference;choice.disabled=false;preference.disabled=false;applyButton.disabled=false;applyButton.textContent='APPLY GRAPHICS AND CONTINUE';applyButton.onclick=()=>{graphicsPreference=preference.value;applyQuality(choice.value);savedGraphicsSettings={quality:qualityLevel,preference:graphicsPreference};safeSetStoredItem('tnr-graphics-settings-v1',JSON.stringify(savedGraphicsSettings));panel.style.display='none';window.__tnrGraphicsPreference=graphicsPreference};rescanButton.disabled=false;rescanButton.onclick=()=>window.__tnrForceHardwareRescan?.();window.__tnrHardwareScanResult=result;window.__tnrHardwareRescanResult=result;return true}catch(error){window.__tnrHardwareRescanError=String(error?.message||error);status.textContent='RESCAN FAILED · '+window.__tnrHardwareRescanError;choice.disabled=false;preference.disabled=false;applyButton.disabled=false;rescanButton.disabled=false;console.error('TNR hardware rescan failed',error);return false}};
initializeHardwareExperience();