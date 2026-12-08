import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { closestPointOnSweptSegment } from '../src/swept-segment.js';

const crossing = closestPointOnSweptSegment(-10, 0, 10, 0, 0, 1);
assert.equal(crossing.teleported, false);
assert.equal(crossing.projection, .5);
assert.equal(crossing.x, 0);
assert.equal(crossing.z, 0);
assert.equal(crossing.distanceSq, 1);
assert.equal(closestPointOnSweptSegment(0, 0, 10, 0, -2, 0).projection, 0);
assert.equal(closestPointOnSweptSegment(0, 0, 10, 0, 12, 0).projection, 1);
assert.equal(closestPointOnSweptSegment(4, 7, 4, 7, 5, 9).distanceSq, 5);
const wrap = closestPointOnSweptSegment(-400, 0, 400, 0, 0, 0, 10000);
assert.equal(wrap.teleported, true);
assert.equal(wrap.x, 400);
assert.equal(wrap.distanceSq, 160000);
const invalid = closestPointOnSweptSegment(NaN, 0, 4, 5, 0, 0);
assert.equal(invalid.teleported, true);
assert.equal(invalid.valid, false);
assert.equal(invalid.distanceSq, Infinity);

const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
assert.match(main, /sweptTraffic\.valid\?closestTrafficX-car\.position\.x:Infinity/,
  'invalid swept samples must not fall through to a false-positive endpoint hit');
assert.match(main, /closestPointOnSweptSegment\(previousTrafficX,previousTrafficZ,t\.group\.position\.x,t\.group\.position\.z,car\.position\.x,car\.position\.z,10000\)/);
assert.match(main, /if\(t\.hitCooldown<=0&&Math\.abs\(speed\)>2&&Math\.abs\(dx\)<2\.55&&Math\.abs\(dz\)<2\.55\)/);
assert.match(main, /if\(distanceSq<6\.5025\)[\s\S]*?damagePlayerCar\(impact,force\);damageTrafficCar\(t,impact,force\)/);
assert.match(main, /t\.hitCooldown=1\.2/);
assert.match(main, /pedestrianSweep=closestPointOnSweptSegment\(previousPedestrianX,previousPedestrianZ,g\.position\.x,g\.position\.z,car\.position\.x,car\.position\.z,10000\)/);
assert.match(main, /propSweep=closestPointOnSweptSegment\(previousPropX,previousPropZ,g\.position\.x,g\.position\.z,car\.position\.x,car\.position\.z,10000\)/);
assert.match(main, /pedestrianDx\*2\.4/);
assert.match(main, /propDx\*2/);

console.log('TRAFFIC SWEPT-COLLISION REGRESSION TESTS PASSED');
