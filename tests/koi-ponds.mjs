import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createKoiPonds } from '../src/koi-ponds.js';

const scene=new THREE.Scene();
const ponds=createKoiPonds(THREE,scene,{mobile:true});
const expressway=ponds.root.children.filter(pond=>pond.userData.expressway);
assert.equal(expressway.length,4);
const initial=expressway[0].position.z;
ponds.update(1,{freeRoam:false,travel:-1200});
assert.ok(Math.abs(expressway[0].position.z-initial)<1e-9,'reverse travel must wrap expressway ponds back into the streaming loop');
ponds.update(1,{freeRoam:false,travel:1200});
assert.ok(Math.abs(expressway[0].position.z-initial)<1e-9,'forward travel must preserve the same loop behavior');
ponds.update(NaN,{freeRoam:false,travel:Infinity});
assert.ok(expressway.every(pond=>Number.isFinite(pond.position.z)));
ponds.update(1/60,{freeRoam:false,travel:0});
assert.ok(ponds.diagnostics().fish>=8);
console.log('KOI POND STREAMING AND INVALID-TIME SAFETY TESTS PASSED');
