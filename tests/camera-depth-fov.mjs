import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const world=readFileSync(new URL('../src/open-world.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.match(source,/new THREE\.PerspectiveCamera\(isMobileDevice\?74:78/,'desktop and mobile camera FOV defaults are configured');
assert.match(source,/cameraFovLimits=\{min:60,max:92,default:isMobileDevice\?74:78/,'FOV has safe user-adjustable bounds');
assert.match(source,/cameraOrbit=\{yaw:0,pitch:\.16,distance:THREE\.MathUtils\.clamp\(Number\(savedCameraView\.distance\)\|\|13\.5,8,18\)/,'chase camera depth is persisted and bounded');
assert.match(source,/fovControl\.addEventListener\('input'/,'FOV slider updates projection');
assert.match(source,/cameraDepthControl\.addEventListener\('input'/,'camera depth slider updates follow distance');
assert.match(source,/cameraFov:Number\(camera\.fov\.toFixed\(1\)\)/,'camera diagnostics expose active FOV');
assert.match(html,/id="fovControl" type="range" min="60" max="92"/,'FOV control exists in the game UI');
assert.match(html,/id="cameraDepthControl" type="range" min="8" max="18"/,'depth control exists in the game UI');
assert.equal((html.match(/id="fovControl"/g)||[]).length,1,'FOV control ID is unique');
assert.match(source,/paint\.envMap=playerReflectionTarget\.texture/,'live local cube probe is assigned to vehicle paint');
assert.match(source,/glass\.envMap=playerReflectionTarget\.texture/,'live local cube probe is assigned to vehicle glass');
assert.match(source,/playerProbeAssignedToPaint:paint\.envMap===playerReflectionTarget\.texture/,'diagnostics verify paint reflection assignment');
assert.match(source,/playerProbeAssignedToGlass:glass\.envMap===playerReflectionTarget\.texture/,'diagnostics verify glass reflection assignment');
assert.match(source,/renderDistance:2200/,'ultimate preset extends camera draw distance');
assert.match(source,/fog:\.00021/,'ultimate preset preserves visibility while retaining subtle distant atmospheric depth');
assert.match(source,/renderDistance:1550/,'high preset extends camera draw distance');
assert.match(source,/worldProbeFacesCaptured:worldReflectionFace/,'diagnostics expose world reflection probe progress');
console.log('Camera depth/FOV/reflection source contract passed');

assert.match(source,/openWorld\.setWeather\(wetness,rainOn\)/,'district materials receive live weather wetness');
assert.match(source,/worldProbeFeedsSceneEnvironment:scene\.environment===worldReflectionTarget\.texture/,'world probe feeds the scene environment');
assert.match(world,/DistrictWetRoadAndSidewalkPuddles/,'streamed districts add instanced reflective puddles');
assert.match(world,/districtPuddleMaterial\.opacity=wet\*\(raining\?\.3:\.19\)/,'district puddles respond to wetness and rain');
assert.match(world,/sidewalk\.clearcoat=T\.MathUtils\.lerp\(\.02,\.48,wet\)/,'wet sidewalks gain a clear reflective film');
assert.match(world,/shopGlass\.envMapIntensity=3\.5\+wet\*1\.05/,'shop windows strengthen environment reflections when wet');
assert.match(world,/districtPuddleInstances:districtPuddleMeshes\.length\*26/,'district puddle batches are reported in diagnostics');

assert.match(world,/puddleMesh\.visible=districtPuddleMaterial\.opacity>\.035/,'newly streamed puddle batches inherit current weather visibility');

assert.match(world,/asphalt\.clearcoat=T\.MathUtils\.lerp\(\.025,\.88,wet\)/,'wet streamed asphalt gains clearcoat reflections');

assert.match(world,/buildingDensityTargetPerChunk:24/,'district building density target is reported');
assert.match(world,/makeTower\(root, random, district, x, z, district\.id === 'asakusa', \.62\)/,'street-level mid-rise blocks add layered urban density');
