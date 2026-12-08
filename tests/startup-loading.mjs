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
assert.match(main,/scene\.fog=new THREE\.FogExp2\(0x101b2c,0\)/,'World fog must be fully disabled to preserve clear driving visibility');
assert.match(main,/fog:\.000075/,'Quality presets retain their fog metadata while the rendered scene remains clear');
assert.match(main,/scene\.fog\.density=0/,'Quality and weather changes must never reintroduce atmospheric fog');
assert.match(main,/snowFlakes\.forEach\(layer=>layer\.points\.visible=snowOn\)/,'Snowfall particles must remain enabled independently of fog density');
assert.match(main,/scene\.fog\.density=qualityPresets\[qualityLevel\]\.fog/,'Weather updates must preserve the selected clear-visibility fog preset');
assert.match(main,/night\*\.86/,'Night sky must be visibly darker than daytime');
assert.match(main,/scene\.environmentIntensity=qualityPresets\[qualityLevel\]\.reflections\*\(1\.05\+daylight\*\.9\+twilight\*\.12\)/,'Image-based global illumination must track daylight and twilight');
assert.match(main,/if\(brake\)\{if\(speed>\.12\)speed=Math\.max\(0,speed-8\.5\*dt\);else speed=Math\.max\(-5\.5,speed-3\.4\*dt\)\}/,'S must brake first and then engage a capped reverse speed');
assert.match(main,/reverseEngaged=speed<-.18/,'Reverse gear state must follow signed vehicle speed');
assert.match(main,/reverseLightsActive:reverseEngaged/,'White reverse lamps must illuminate while backing up');
assert.doesNotMatch(main,/reverseEngaged=true;speed=-Math\.max\(4/,'Obstacle contacts must not force an instant reverse gear');


assert.match(main,/realisticBurnoutMode&&hand&&gas&&Math\.abs\(speed\)<2\.2/,'Realistic burnout must require throttle and handbrake near standstill');
assert.match(main,/input\.driveTorque=gas&&\(!burnoutActive\|\|!front\)/,'Burnout must spin the driven rear wheels rather than all four wheels');
assert.match(html,/id="realisticBurnoutMode"/,'Driving settings must expose the realistic burnout toggle');
assert.match(main,/tnr-realistic-burnout-v1/,'Realistic burnout setting must persist on the device');
assert.match(main,/Math\.sign\(speed\|\|1\).*surfaceGrip/,'Steering response must invert naturally while reversing');
assert.match(main,/carWheels\.filter\(w=>!w\.userData\.suspension\?\.front\)/,'Burnout smoke must emit from both rear tires');
assert.match(main,/burnoutActive&&!s\.front\?wheelSpin/,'Only rear wheels should spin freely during a burnout');

assert.match(smoke,/timeout:0/,'Browser screenshot capture must not fail solely on Playwright screenshot timeout');
console.log('Startup/loading lifecycle and global-illumination contracts passed');
