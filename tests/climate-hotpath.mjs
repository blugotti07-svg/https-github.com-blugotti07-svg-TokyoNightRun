import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/climate-system.js', import.meta.url), 'utf8');
const updateStart = source.indexOf('function update(dt,');
const updateEnd = source.indexOf('function diagnostics()', updateStart);
assert.ok(updateStart >= 0 && updateEnd > updateStart, 'climate update function must remain discoverable');
const update = source.slice(updateStart, updateEnd);

assert.match(update, /if\s*\(seasonParticles\.visible\)\s*\{[\s\S]*?for\s*\(let i=0;i<activeCount;i\+\+\)/,
  'seasonal particle integration must be skipped while its Points object is hidden');
assert.match(update, /if\s*\(isFoggy\s*\|\|\s*mist\.material\.opacity\s*>\s*\.01\)\s*\{[\s\S]*?for\s*\(let i=0;i<mistCount;i\+\+\)/,
  'mist integration must run only while fog is active or fading out');
assert.match(update, /geometry\.attributes\.position\.needsUpdate=true\s*;?\s*\}/,
  'seasonal particle buffers must be uploaded only after visible particle integration');
assert.match(update, /mistGeo\.attributes\.position\.needsUpdate=true\s*;?\s*\}/,
  'mist buffers must be uploaded only after active mist integration');
assert.match(update, /mist\.material\.opacity=T\.MathUtils\.damp\(mist\.material\.opacity,isFoggy\?0\.2:0,\.6,dt\)/,
  'mist opacity must continue fading smoothly even when its simulation is skipped');
console.log('CLIMATE HIDDEN-PARTICLE AND FOG HOT-PATH TESTS PASSED');
