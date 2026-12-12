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

// Crosswalk paint must sit wholly above the y=0 expressway surface.
const stripe = world.match(/box\(root, 5\.5, (\.[\d]+), \.45, curb, x, (\.[\d]+), z, false\)/);
assert.ok(stripe, 'crosswalk stripe geometry must remain explicit');
const stripeHeight = Number(stripe[1]);
const stripeCenterY = Number(stripe[2]);
assert.ok(stripeCenterY - stripeHeight / 2 > 0, 'crosswalk paint must not intersect the road plane');

console.log('Road-surface contract passed: shoulder edge is flush and crosswalk paint clears the asphalt plane.');
