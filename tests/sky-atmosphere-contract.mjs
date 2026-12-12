import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

// Keep the sky's translucent cloud veil and horizon glow deliberately subtle.
for (const fragment of [
  "cloud.addColorStop(.28,'rgba(174,204,232,.025)')",
  "cloud.addColorStop(.52,'rgba(205,222,239,.065)')",
  "horizonGlow.addColorStop(.55,'rgba(36,111,166,.10)')",
  "horizonGlow.addColorStop(1,'rgba(255,57,125,.14)')"
]) {
  assert.ok(source.includes(fragment), 'missing haze-control setting: ' + fragment);
}

// Fog remains dark-blue and bounded across every quality preset. These limits
// reduce the milky distance wash without disabling atmospheric depth entirely.
for (const fragment of [
  "scene.fog=new THREE.FogExp2(0x07162a,0.00032);",
  "LOW:{pixel:.82,shadow:512,fog:.00036,",
  "MEDIUM:{pixel:1,shadow:1024,fog:.00030,",
  "HIGH:{pixel:1.2,shadow:1536,fog:.000255,",
  "'VERY HIGH':{pixel:1.45,shadow:2048,fog:.000218,",
  "ULTIMATE:{pixel:2.1,shadow:3072,fog:.000188,"
]) {
  assert.ok(source.includes(fragment), 'missing atmospheric fog limit: ' + fragment);
}

console.log('Sky cloud opacity, horizon glow, and all five atmospheric fog limits passed.');
