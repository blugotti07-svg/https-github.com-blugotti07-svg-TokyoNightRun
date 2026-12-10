import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const main = await readFile(new URL('../desktop/main.cjs', import.meta.url), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

assert.match(main, /app\.getGPUFeatureStatus\(\)/, 'desktop startup must capture Chromium GPU feature status');
assert.match(main, /app\.getGPUInfo\('complete'\)/, 'desktop startup must capture detailed GPU adapter information');
assert.match(main, /tnrDesktopGpu/, 'GPU report must be exposed to the game renderer for diagnostics');
assert.match(main, /gpu-diagnostics\.jsonl/, 'GPU and crash reports must be saved in the user data directory');
assert.match(main, /render-process-gone/, 'renderer crashes must be recorded');
assert.match(main, /child-process-gone/, 'GPU process exits must be recorded');
assert.doesNotMatch(main, /appendSwitch\(['"](?:disable-gpu|disable-software-rasterizer|use-gl|use-angle)['"]/, 'desktop must not force software rendering or override GPU selection');
assert.equal(packageJson.scripts['test:desktop-gpu'], 'node tests/desktop-gpu-policy.mjs');
assert.match(packageJson.scripts['test:smoke'], /tests\/desktop-gpu-policy\.mjs/);

console.log('Desktop GPU diagnostics, crash reporting and normal hardware-selection policy passed');
