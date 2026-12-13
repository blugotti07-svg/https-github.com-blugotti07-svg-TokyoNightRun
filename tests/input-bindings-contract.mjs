import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

assert.match(source, /if\(code==='KeyG'&&!e\.repeat\)setHighBeam\(!highBeamActive\)/,
  'G must remain assigned to the high-beam toggle');
assert.doesNotMatch(source, /if\(e\.code==='KeyG'\)startRace\(\)/,
  'G must not trigger a race while toggling high beams');
assert.match(source, /document\.querySelector\('#race'\)\.addEventListener\('click',startRace\)/,
  'the visible race button must remain wired to the race action');
assert.match(source, /if\(e\.code==='KeyT'\)window\.startTaxi\(\)/,
  'the taxi keyboard shortcut must remain available');

console.log('INPUT BINDING CONTRACT PASSED: no conflicting high-beam/race shortcut.');
