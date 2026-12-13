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

const pagodaGeometry=world.slice(world.indexOf('const pagodaRoofShape='),world.indexOf('const facadeTextures'));
const pagodaBuilder=world.slice(world.indexOf('function addPagodaRoof'),world.indexOf('const facadeTextures'));
const districtLandmarks=world.slice(world.indexOf("if (district.id === 'asakusa')"),world.indexOf("if (district.id === 'rail')"));
const kyotoLandmark=world.slice(world.indexOf("if (district.id === 'kyoto')"),world.indexOf("if (district.id === 'osaka')"));
assert.equal((pagodaGeometry.match(/\],\[/g)||[]).length,23,'pagoda roof outline must retain its 24-point notched-eave polygon');
assert.match(pagodaGeometry,/\[0,-\.4\].*\[\.4,0\].*\[0,\.4\].*\[-\.4,0\]/,'pagoda eaves must include four recessed cardinal notches');
assert.match(pagodaGeometry,/new T\.ExtrudeGeometry\(pagodaRoofShape/,'pagoda roofs must use a real extruded polygon');
assert.match(pagodaGeometry,/const pagodaRoofGeometry=/,'pagoda roof buffer geometry must be created once and shared');
assert.match(pagodaBuilder,/new T\.Mesh\(pagodaRoofGeometry,pagodaRoofMaterial\)/,'layered roof meshes must share geometry and material');
assert.match(pagodaBuilder,/width\*\.68/,'roof must include a raised smaller ridge cap');
assert.match(districtLandmarks,/addPagodaRoof\(pagoda,width\*\.96,4\+floor\*3\.3\)/,'Asakusa pagoda must use layered polygon eaves');
assert.match(kyotoLandmark,/addPagodaRoof\(pagoda,width\*\.96,3\.7\+floor\*3\)/,'Kyoto pagoda must use layered polygon eaves');
assert.doesNotMatch(districtLandmarks,/new T\.ConeGeometry/,'Asakusa pagoda roof must not regress to a cone');
assert.doesNotMatch(kyotoLandmark,/new T\.ConeGeometry/,'Kyoto pagoda roof must not regress to a cone');

console.log('Polygon contract passed: four shared tower footprints and layered 16-point pagoda eaves retain LODs and shared geometry.');
