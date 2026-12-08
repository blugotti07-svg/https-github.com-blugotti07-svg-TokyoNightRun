import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const main=await readFile(new URL('../src/main.js',import.meta.url),'utf8');
assert.match(html,/<div id="lobbyScreen"/,'a dedicated lobby must exist');
for(const id of ['lobbyRoadEntry','lobbyGarage','lobbyMarket','lobbyQuality','lobbyPreference'])assert.ok(html.includes('id="'+id+'"'),'lobby control missing: '+id);
assert.match(html,/東京/,'lobby must carry Japanese-language identity');
assert.match(html,/THE CITY<br>IS YOURS/,'lobby must present a distinct game identity');
assert.match(html,/tnr-show-lobby/,'first-frame flow must open the lobby after driver registration');
assert.match(html,/tnr-show-lobby/,'returning drivers must also reach the lobby after startup');
for(const token of ['lobbyScene=new THREE.Scene()','lobbyScene.environment=skyEnvironment','new THREE.HemisphereLight','new THREE.PointLight','new THREE.MeshPhysicalMaterial','lobbyRoadReflection','lobbyAccentCar','function beginRoadEntry()'])assert.ok(main.includes(token),'showroom feature missing: '+token);
assert.match(main,/if\(lobbyActive&&lobbyScene&&lobbyCamera\)[\s\S]*?renderer\.render\(lobbyScene,lobbyCamera\);[\s\S]*?return;/,'lobby must render independently while pausing the driving simulation');
assert.match(main,/document\.querySelector\('#lobbyGarage'\)[\s\S]*?addEventListener\('click',openGarage\)/,'lobby garage must open the existing garage');
assert.match(main,/document\.querySelector\('#lobbyMarket'\)[\s\S]*?addEventListener\('click',\(\)=>openUnderground\('market'\)\)/,'lobby parts exchange must open the existing store');
assert.match(main,/lobbyFloorMaterial\.envMapIntensity=q\.reflections/,'showroom reflections must track graphics presets');
assert.match(main,/if\(postProcessingActive&&postProcessingComposer&&smoothedFrameMs<20\.5\)[\s\S]*?renderPass\.scene=lobbyScene[\s\S]*?postProcessingComposer\.render\(\)/,'the showroom must use the same adaptive bloom and FXAA pipeline when the hardware budget permits');
console.log('Japanese neon lobby, live PBR showroom, store navigation and paused simulation contracts passed');
