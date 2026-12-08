import assert from 'node:assert/strict';
import { applyWetPaintState } from '../src/seasonal-wildlife.js';

const base={roughness:.48,clearcoat:.35,clearcoatRoughness:.22,envMapIntensity:1.4};
const paint={...base};
assert.equal(applyWetPaintState(paint,base,1),true);
assert.deepEqual(paint,{roughness:.105,clearcoat:1,clearcoatRoughness:.025,envMapIntensity:2.8});
assert.equal(applyWetPaintState(paint,base,.5),true);
assert.ok(Math.abs(paint.roughness-(.48+.105)/2)<1e-9);
assert.ok(Math.abs(paint.clearcoat-(.35+1)/2)<1e-9);
assert.equal(applyWetPaintState(paint,base,0),true);
assert.deepEqual(paint,base,'paint material must return to its original dry values after the puddle effect ends');
assert.equal(applyWetPaintState(null,base,1),false);
assert.equal(applyWetPaintState(paint,null,1),false);
assert.equal(applyWetPaintState(paint,base,NaN),true);
assert.deepEqual(paint,base,'invalid wetness must resolve to the dry baseline');
console.log('SEASONAL WET-PAINT RESTORATION TESTS PASSED');
