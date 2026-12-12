import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

// Keep the sky's translucent cloud veil and horizon glow deliberately subtle.
assert.match(source, /rgba\\(174,204,232,\\.025\\)/);
assert.match(source, /rgba\\(205,222,239,\\.065\\)/);
assert.match(source, /rgba\\(36,111,166,\\.10\\)/);
assert.match(source, /rgba\\(255,57,125,\\.14\\)/);

// Fog remains dark-blue and bounded across every quality preset. These limits
// reduce the milky distance wash without disabling atmospheric depth entirely.
assert.match(source, /FogExp2\\(0x07162a,0\\.00032\\)/);
for (const [preset, density] of [
  ['LOW', '.00036'],
  ['MEDIUM', '.00030'],
  ['HIGH', '.000255'],
  ['VERY HIGH', '.000218'],
  ['ULTIMATE', '.000188']
]) {
  const escaped = preset.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');
  assert.match(source, new RegExp(escaped + ':[^\\n]*fog:' + density.replace('.', '\\\\.' ) + ','),
    preset + ' fog density must stay within the haze-reduction profile');
}

console.log('Sky cloud opacity, horizon glow, and all five atmospheric fog limits passed.');
