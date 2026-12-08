import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const smoke=readFileSync(new URL('./smoke.mjs',import.meta.url),'utf8');

for(const id of ['loadingScreen','loadingTip','loadPercent','loadingFill','profileScreen','profileForm','profileError']){
 assert.match(html,new RegExp('id=["\\']'+id+'["\\']'),`Missing startup UI element: ${id}`);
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
assert.match(main,/hemisphereLight\.intensity=\(\.34\+daylight\*1\.3\)/,'Sky/ground bounce must respond to day/night');
assert.match(main,/scene\.environmentIntensity=qualityPresets\[qualityLevel\]\.reflections\*\(1\.05\+daylight\*\.9\+twilight\*\.12\)/,'Image-based global illumination must track daylight and twilight');
assert.match(smoke,/timeout:0/,'Browser screenshot capture must not fail solely on Playwright screenshot timeout');
console.log('Startup/loading lifecycle and global-illumination contracts passed');
