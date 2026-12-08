import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const climate = await readFile(new URL('../src/climate-system.js', import.meta.url), 'utf8');
const effects = await readFile(new URL('../src/street-effects.js', import.meta.url), 'utf8');

// Weather selection must keep precipitation, snow layers and the active road
// mode synchronized, including accumulated snow after snowfall stops.
assert.match(main, /function setWeather\(mode\)[\s\S]*?rainOn=mode==='rain';snowOn=mode==='snow'/);
assert.match(main, /rain\.visible=rainOn&&qualityPresets\[qualityLevel\]\.rain/);
assert.match(main, /snowFlakes\.forEach\(layer=>layer\.points\.visible=snowOn\)/);
assert.match(main, /snowRoad\.visible=!freeRoam&&\(snowOn\|\|snowAccumulation>\.05\)/);
assert.match(main, /wetness=THREE\.MathUtils\.clamp\(wetness\+\(rainOn\?\.055:-\.018\)\*dt,0,1\)/);
assert.match(main, /roadMat\.roughness=THREE\.MathUtils\.lerp\(\.72,\.12,wetness\)/);
assert.match(main, /roadMat\.clearcoat=THREE\.MathUtils\.lerp\(\.08,\.96,wetness\)/);
assert.match(main, /roadMat\.envMapIntensity=1\.15\+wetness\*1\.75/);
assert.match(main, /if\(rainOn&&activeRainCount>0\)[\s\S]*?p\.needsUpdate=true/);
assert.match(climate, /seasonParticles\.visible=calendar\.season==='winter'\?weather==='snow':weather!=='snow'/);
assert.match(climate, /fogMaterial\.opacity=windshield\?fogAmount:0;frostMaterial\.opacity=windshield\?frostAmount:0/);
assert.match(climate, /if\(isFoggy\|\|mist\.material\.opacity>\.01\)/);
assert.match(effects, /flagNormalUpdateInterval=mobile\?3:2/);

// Reflection pipeline contracts: procedural sky is the fallback environment,
// cube-map captures are face-budgeted, and render state is restored even on error.
assert.match(main, /tex\.mapping=THREE\.EquirectangularReflectionMapping/);
assert.match(main, /scene\.background=skyEnvironment;scene\.environment=skyEnvironment/);
assert.match(main, /new THREE\.CubeCamera\(\.1,180,playerReflectionTarget\)/);
assert.match(main, /new THREE\.CubeCamera\(\.1,520,worldReflectionTarget\)/);
assert.match(main, /function renderReflectionFace\(cubeCamera,target,face,captureScene=scene\)[\s\S]*?renderer\.render\(captureScene,cubeCamera\.children\[face\]\)[\s\S]*?finally\{try\{renderer\.setRenderTarget\(previousTarget\)\}finally\{renderer\.xr\.enabled=xrEnabled\}\}/);
assert.match(main, /function setPlayerReflectionEnvironment\(texture\)[\s\S]*?paint\.envMap=texture;paint\.needsUpdate=true;[\s\S]*?pane\.material\.envMap=texture/);
assert.match(main, /worldReflectionFaceInterval=isSoftwareRenderer\?Infinity:isMobileDevice\?120:90/);
assert.match(main, /playerReflectionFaceInterval=isSoftwareRenderer\?Infinity:isMobileDevice\?30:24/);
assert.match(main, /lobbyReflectionTarget\.texture\.mapping=THREE\.CubeReflectionMapping/);
assert.match(main, /lobbyReflectionFaceInterval=isAutomatedBrowser\?4:isMobileDevice\?36:24/);
assert.match(main, /lobbyFloorMaterial\.envMap=lobbyReflectionTarget\.texture/);
assert.match(main, /shopReflectionFaceInterval=isAutomatedBrowser\?4:isMobileDevice\?30:18/);
assert.match(main,/function claimLobbyShopReflectionCapture\(\)[\s\S]*?lobbyShopReflectionCaptureFrame===frame/,'lobby and shop cubemap captures must share a one-face-per-frame gate');
assert.match(main,/function animate\(\)[\s\S]*?lobbyShopCaptureFrameToken\+\+;/,'reflection capture frame identity must advance at RAF entry, before rendering can fail');
assert.match(main,/function claimLobbyShopReflectionCapture\(\)\{const frame=lobbyShopCaptureFrameToken/,'lobby and shop capture serialization must use the RAF identity rather than the completed-frame counter');
assert.match(main,/if\(shopPreviewIsVisible\(\)\)\{shopPreviewClock\+=\.012/,'lobby rendering must not animate the hidden shop preview');
assert.match(main,/if\(shopPreviewIsVisible\(\)\)\{shopPreviewClock\+=dt/,'gameplay rendering must not animate the hidden shop preview');
assert.match(main,/canvasStyle\.clipPath!==clipPath/,'shop canvas clipping styles must update only when the stage bounds change');
assert.match(main,/if\(!claimLobbyShopReflectionCapture\(\)\)\{shopReflectionFrames=shopReflectionFaceInterval-1;return\}/,'a deferred shop face must retry without losing its capture cadence');
assert.match(main,/updateShopReflectionProbe\(\);updateLobbyReflectionProbe\(\)/,'the visible shop preview must receive capture priority over the lobby probe');
assert.match(main,/reflectionCaptureMetrics:\{memoryEstimateModel:'RGBA8 cubemap color storage with six faces and full mip chain; excludes depth buffers and driver overhead'[\s\S]*?gpuFrameScope:'all-screen-frames-including-reflection-probe-faces-and-shop-preview'/,'reflection diagnostics must include estimated cubemap memory and full-frame GPU timing scope');
assert.match(main,/lobbyReflectionFaceCaptures\+\+;[\s\S]*?shopReflectionFaceCaptures\+\+;/,'both reflection probes must expose actual completed face counts');
assert.match(main,/envMapActive:lobbyScene\.environment===lobbyReflectionTarget\.texture[\s\S]*?envMapActive:shopPreviewScene\.environment===shopReflectionTarget\.texture/,'runtime diagnostics must confirm completed cubemaps are assigned to both preview scenes');
assert.match(main,/function refreshShopPreviewLayout\(\)[\s\S]*?shopPreviewLayoutAt<100/,'shop stage geometry reads must be throttled to 10 Hz');
assert.match(main, /shopWheel=new THREE\.Group\(\)/);
assert.match(main,/shopPreviewCamera\.position\.set\(1\.4,1\.05,2\.9\)/,'shop preview camera must frame the enlarged forged wheel at a readable scale');
assert.match(main,/shopFrontLight=new THREE\.PointLight\(0xeaf4ff,24,9,1\.7\)/,'wheel preview must have a front fill light for visible metal response');
assert.match(main,/shopWheel\.scale\.setScalar\(1\.35\)/,'forged wheel preview must fill the wide shop stage without clipping');
assert.match(main,/new THREE\.InstancedMesh\(new THREE\.BoxGeometry\(\.075,\.73,\.055\),shopMetalMaterial,10\)/,'shop forged-wheel spokes must use one instanced draw instead of ten individual meshes');
assert.match(main,/new THREE\.InstancedMesh\(new THREE\.CylinderGeometry\(\.025,\.025,\.035,10\),shopAccentMaterial,10\)/,'shop lug nuts must use one instanced draw instead of ten individual meshes');
assert.match(main,/instancedSpokes:shopSpokeInstances\.count,instancedLugNuts:shopBoltInstances\.count/,'shop preview diagnostics must expose instanced wheel detail counts');
assert.match(main, /shopMetalMaterial=new THREE\.MeshPhysicalMaterial\(\{color:0xd2e0ee,metalness:.92,roughness:.18/);
assert.match(main, /renderer\.setScissorTest\(true\);renderer\.setViewport\(x,y,w,h\);renderer\.setScissor\(x,y,w,h\)/);
assert.match(main,/const x=rect\.left-canvasRect\.left,y=canvasRect\.bottom-rect\.bottom,w=rect\.width,h=rect\.height/,'shop preview viewport must use logical CSS coordinates because Three.js applies device pixel ratio internally');
assert.match(main,/zIndex:'1301'[\s\S]*?pointerEvents:'none',clipPath\}/,'shared renderer canvas must be clipped to the preview and layered above modal backdrops');
assert.match(main,/zIndex:'1302'/,'preview label must remain above the clipped shared renderer canvas');
assert.ok((await readFile(new URL('../index.html', import.meta.url), 'utf8')).includes('id="marketReflectionStage"'));
assert.match(main, /clones=source\.map\(material=>\{const clone=material\.clone\(\);if\('envMapIntensity' in clone\)clone\.envMapIntensity=Math\.max\(clone\.envMapIntensity\|\|0,1\.8\);return clone\}\)/, 'showroom reflection materials must be independent and tuned for readable environment reflections');
assert.match(main,/function renderReflectionFaceWithSkyEnvironment\([\s\S]*?const previousEnvironment=captureScene\.environment;[\s\S]*?captureScene\.environment=skyEnvironment;[\s\S]*?finally\{captureScene\.environment=previousEnvironment\}/,'each cubemap face must restore the previously completed environment immediately after capture');
assert.match(main,/const floorVisible=lobbyFloor\.visible,shadowVisible=lobbyShadow\.visible,carVisible=lobbyCar\.visible;[\s\S]*?lobbyCar\.visible=false;[\s\S]*?lobbyCar\.visible=carVisible/,'lobby capture must exclude the reflective car and restore its visibility');
assert.match(main,/renderReflectionFaceWithSkyEnvironment\(lobbyReflectionCamera/,'lobby probe must preserve its last completed reflection while the next cubemap is captured');
assert.match(main,/renderReflectionFaceWithSkyEnvironment\(shopReflectionCamera/,'shop probe must preserve its last completed reflection while the next cubemap is captured');
assert.doesNotMatch(main,/else lobbyScene\.environment=captured\?skyEnvironment/,'incomplete lobby probe cycles must not blank the live environment');
assert.doesNotMatch(main,/else shopPreviewScene\.environment=captured\?skyEnvironment/,'incomplete shop probe cycles must not blank the live environment');
assert.match(main, /shopWheel\.traverse\(object=>\{if\(!object\.isMesh\)return;const materials=Array\.isArray\(object\.material\)\?object\.material:\[object\.material\];for\(const material of materials\)if\(material&&material!==shopTireMaterial\)\{material\.envMap=shopReflectionTarget\.texture/);
assert.match(main, /if\(lobbyScene\)\{lobbyReflectionFace=0;lobbyReflectionFrames=0;lobbyScene\.environment=skyEnvironment/);
assert.match(main, /scene\.environment=skyEnvironment;setPlayerReflectionEnvironment\(null\)/,
  'WebGL context restoration must reset the reflection environment and rebuild the player probe');

console.log('WEATHER, WET-ROAD AND REFLECTION SOURCE-CONTRACT TESTS PASSED');
