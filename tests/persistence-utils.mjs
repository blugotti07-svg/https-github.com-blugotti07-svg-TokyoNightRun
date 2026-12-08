import assert from 'node:assert/strict';
import { nonNegativeInteger, readStoredInteger, readStoredObject, safeInteger } from '../src/persistence-utils.js';

const storage = values => ({ getItem(key) { if (values.throw) throw new Error('storage blocked'); return values[key] ?? null; } });
assert.deepEqual(readStoredObject(storage({'garage':'{"unlocked":true}'}),'garage'),{unlocked:true});
for (const raw of ['null','[]','"text"','17','{broken']) assert.deepEqual(readStoredObject(storage({'save':raw}),'save'),{});
assert.deepEqual(readStoredObject(storage({throw:true}),'save'),{});
assert.equal(readStoredInteger(storage({'wallet':'420'}),'wallet'),420);
for (const raw of ['NaN','Infinity','-Infinity','not-a-number']) assert.equal(readStoredInteger(storage({'wallet':raw}),'wallet'),0);
assert.equal(readStoredInteger(storage({'wallet':'-12'}),'wallet'),0);
assert.equal(nonNegativeInteger(2.9),2);
assert.equal(nonNegativeInteger(-4),0);
assert.equal(safeInteger(-250),-250);
assert.equal(safeInteger(NaN),0);
console.log('PERSISTENCE INPUT SANITIZATION TESTS PASSED');
