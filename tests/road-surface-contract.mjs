import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const world = readFileSync(new URL('../src/open-world.js', import.meta.url), 'utf8');

// The 22 m expressway road ends at x = +/-11 m. The 1.1 m shoulders
// must begin at that edge, not overlap the asphalt ribbon.
assert.match(main, /new THREE\.PlaneGeometry\(22,900\)/);
assert.match(main, /for\(const sx of \[-11\.55,11\.55\]\)/);
const shoulder = main.match(/new THREE\.Mesh\(new THREE\.BoxGeometry\(1\.1,\.12,900\),roadShoulderMat\);shoulder\.position\.set\(sx,(-?[\d.]+),-390\)/);
assert.ok(shoulder, 'expressway shoulder dimensions and height must remain explicit');
const shoulderCenterY = Number(shoulder[1]);
assert.ok(shoulderCenterY + .12 / 2 > 0, 'shoulder top should meet the road elevation');
assert.equal(11.55 - 1.1 / 2, 11, 'shoulder inner edge must meet, not overlap, the road edge');

// Crosswalk paint is split at the two road elevations: side-street asphalt
// is y=-.025 and the expressway is y=0. Each paint segment must clear its own
// supporting surface, and the three clipped intervals must cover each stripe.
assert.match(world, /const stripeLeft = x - 2\.75, stripeRight = x \+ 2\.75/);
assert.match(world, /Math\.min\(stripeRight, -11\) - stripeLeft/);
assert.match(world, /Math\.min\(stripeRight, 11\) - Math\.max\(stripeLeft, -11\)/);
assert.match(world, /stripeRight - Math\.max\(stripeLeft, 11\)/);
assert.match(world, /leftWidth, \.014, \.45, curb, stripeLeft \+ leftWidth \/ 2, -\.016/);
assert.match(world, /centerWidth, \.014, \.45, curb, Math\.max\(stripeLeft, -11\) \+ centerWidth \/ 2, \.008/);
assert.match(world, /rightWidth, \.014, \.45, curb, Math\.max\(stripeLeft, 11\) \+ rightWidth \/ 2, -\.016/);
const stripeHeight = .014, sideStripeCenterY = -.016, roadStripeCenterY = .008;
assert.ok(sideStripeCenterY - stripeHeight / 2 > -.025, 'side-street paint must clear its asphalt plane');
assert.ok(roadStripeCenterY - stripeHeight / 2 > 0, 'expressway paint must clear its asphalt plane');
for (let x = -95; x < 100; x += 13) {
  const left = x - 2.75, right = x + 2.75;
  const segments = [
    [left, Math.max(0, Math.min(right, -11) - left)],
    [Math.max(left, -11), Math.max(0, Math.min(right, 11) - Math.max(left, -11))],
    [Math.max(left, 11), Math.max(0, right - Math.max(left, 11))]
  ].filter(([, width]) => width > 0);
  const covered = segments.reduce((sum, [, width]) => sum + width, 0);
  assert.ok(Math.abs(covered - 5.5) < 1e-9, 'clipped stripe segments must preserve full stripe width');
  for (const [start, width] of segments) assert.ok(start >= left && start + width <= right + 1e-9);
  assert.ok(segments.every((segment, index) => index === 0 || segments[index - 1][0] + segments[index - 1][1] <= segment[0] + 1e-9), 'stripe segments must not overlap');
}

// Polygonal storm-drain frames use one shared extruded outline with a real
// aperture; the separate cross-bars must not require per-drain geometry.
const drainGeometry = world.slice(world.indexOf('const drainFrameShape='), world.indexOf('const steel ='));
const drainPlacement = world.slice(world.indexOf('// Storm-water grates sit beside the curb'), world.indexOf('// Restrained broken center markings'));
assert.match(drainGeometry,/const drainFrameOuter=\[\[-\.38,-\.5\],\[\.38,-\.5\],\[\.5,-\.38\],\[\.5,\.38\],\[\.38,\.5\],\[-\.38,\.5\],\[-\.5,\.38\],\[-\.5,-\.38\]\]/,'drain frame must use a symmetric eight-vertex clipped polygon');
const outerMatch=world.match(/const drainFrameOuter=(\[[^\n]+\]);/);
const apertureMatch=world.match(/const drainAperturePoints=(\[[^\n]+\]);/);
assert.ok(outerMatch&&apertureMatch,'both drain polygon contours must remain explicit');
const parsePolygon=match=>JSON.parse(match[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_m,prefix,sign,digits)=>prefix+sign+'0.'+digits));
const polygonArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1]},0)/2;
const drainOuter=parsePolygon(outerMatch),drainAperture=parsePolygon(apertureMatch);
assert.equal(drainOuter.length,8,'drain frame must retain eight clipped-corner vertices');
assert.equal(drainAperture.length,4,'drain aperture must remain a four-sided opening');
assert.ok(polygonArea(drainOuter)>0&&polygonArea(drainAperture)<0,'outer contour and aperture must use opposite winding for stable hole triangulation');
assert.match(drainGeometry,/const drainAperturePoints=/,'drain frame must define a polygonal open aperture');
assert.match(drainGeometry,/drainFrameShape\.holes\.push\(drainFrameAperture\)/,'drain frame aperture must be a true shape hole, not a painted decal');
assert.match(drainGeometry,/new T\.ExtrudeGeometry\(drainFrameShape/,'drain frame must be an extruded polygon');
assert.match(drainGeometry,/drainFrameGeometry\.rotateX\(Math\.PI\/2\)/,'drain frame must be oriented flat on the road');
assert.match(drainPlacement,/new T\.Mesh\(drainFrameMeshGeometry,drainMat\)/,'all grates must reuse the shared polygon frame');
assert.doesNotMatch(drainPlacement,/new T\.(BoxGeometry|ExtrudeGeometry)/,'drain placement must not allocate unique geometry per grate');

console.log('Road-surface contract passed: shoulders meet the expressway edge, crosswalk paint follows both road elevations, and polygonal drain frames reuse a true aperture geometry.');
