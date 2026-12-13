import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const world=readFileSync(new URL('../src/open-world.js',import.meta.url),'utf8');
const footprintBlock=world.slice(world.indexOf('const towerFootprints = ['),world.indexOf('function makeTowerFootprint'));
const geometryBlock=world.slice(world.indexOf('function makeTowerGeometry'),world.indexOf('const facadeTextures'));
const makeTowerBlock=world.slice(world.indexOf('function makeTower('),world.indexOf('function makeTorii'));

for(const name of ['chamfered','faceted','courtyard','skewed-hex']){
  assert.ok(footprintBlock.includes(`name:'${name}'`),`missing shared ${name} tower footprint`);
}
assert.equal((footprintBlock.match(/name:'/g)||[]).length,4,'tower footprint library must stay bounded to four shared variants');
assert.match(footprintBlock,/concave:true/,'the library must include a concave architectural footprint');
assert.match(geometryBlock,/bevelEnabled:!footprint\.concave&&high/,'concave footprints must avoid beveling that can distort inward corners');
assert.match(geometryBlock,/new T\.ExtrudeGeometry\(makeTowerFootprint\(footprint\.points\)/,'tower footprints must be real extruded polygon meshes');
assert.match(world,/high:makeTowerGeometry\(footprint,'high'\)[\s\S]*medium:makeTowerGeometry\(footprint,'medium'\)[\s\S]*low:makeTowerGeometry\(footprint,'low'/,'each footprint must have high, medium, and low shared geometry tiers');
assert.match(makeTowerBlock,/Math\.floor\(random\(\)\*towerGeometryVariants\.length\)/,'building placement must deterministically select a footprint variant');
assert.match(makeTowerBlock,/footprintGeometry\.high/,'new buildings must use the selected polygon geometry');
assert.match(makeTowerBlock,/high:footprintGeometry\.high,medium:footprintGeometry\.medium,low:footprintGeometry\.low/,'LOD swaps must preserve the selected footprint silhouette');
assert.doesNotMatch(makeTowerBlock,/new T\.ExtrudeGeometry/,'tower creation must not allocate unique extruded geometry per building');

console.log('Tower polygon contract passed: four shared architectural footprints retain three LOD tiers without per-building geometry allocation.');
