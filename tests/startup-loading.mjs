import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const smoke=readFileSync(new URL('./smoke.mjs',import.meta.url),'utf8');

for(const id of ['loadingScreen','loadingTip','loadPercent','loadingFill','profileScreen','profileForm','profileError']){
 assert.match(html,new RegExp(`id=["']${id}["']`),`Missing startup UI element: ${id}`);
}
assert.match(html,/window\.addEventListener\(["']tnr-game-ready["']/,'Loading flow must observe the game-ready event');
assert.match(html,/window\.__tnrStartupProgress\?\.\(\)/,'Loading progress must read texture warmup state safely');
assert.match(html,/texturesPrepared/,'Loading progress must use prepared texture counts');
assert.match(html,/requestAnimationFrame\(updateLoadingFrame\)/,'Loading progress must animate without a fixed interval');
assert.match(html,/setTimeout\(\(\)=>\{loadingScreen\.style\.display=["']none["']/,'Successful startup must dismiss the loading overlay');
assert.match(html,/60000/,'Startup watchdog must bound a stalled load');
assert.match(html,/STARTUP TIMED OUT/,'Stalled startup must show a visible failure state');
assert.match(main,/window\.__tnrStartupProgress=\(\)=>/,'Game must expose texture warmup diagnostics');
assert.match(main,/tnr-game-ready/,'Game must announce readiness after successful initialization');
assert.match(main,/ambientFill/,'Global illumination must include ambient fill');
assert.match(main,/hemisphereLight\.intensity=\(\.16\+daylight\*1\.48\)/,'Sky/ground bounce must preserve strong day/night contrast');
assert.match(main,/scene\.fog=new THREE\.FogExp2\(0x101b2c,0\.00032\)/,'World fog must not wash out visibility');
assert.match(main,/fog:\.00048/,'Lowest graphics tier must retain clear visibility');
assert.match(main,/snowOn\?1\.04:1/,'Snowfall must remain enabled without restoring dense white fog');
assert.match(main,/night\*\.86/,'Night sky must be visibly darker than daytime');
assert.match(main,/scene\.environmentIntensity=qualityPresets\[qualityLevel\]\.reflections\*\(1\.05\+daylight\*\.9\+twilight\*\.12\)/,'Image-based global illumination must track daylight and twilight');
assert.match(smoke,/timeout:0/,'Browser screenshot capture must not fail solely on Playwright screenshot timeout');
console.log('Startup/loading lifecycle and global-illumination contracts passed');
