import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
const root=process.cwd(),manifest=JSON.parse(await readFile(join(root,'src/district-asset-manifest.json'),'utf8'));
const openWorldSource=await readFile(join(root,'src/open-world.js'),'utf8');
assert.match(openWorldSource,/const facadeStyleByDistrict = new Map\(districts\.map\(\(district,index\)=>\[district\.id,index%4\]\)\)/,'district facades must share four style groups to cap resident texture memory');
assert.match(openWorldSource,/getParent:asset=>chunks\.find\(chunk=>chunk\.district\.id===asset\.districtId\)\?\.root\|\|scene/,'streamed GLBs must be children of their moving district chunk');
assert.match(openWorldSource,/root\.position\.z = -districts\.indexOf\(district\) \* CHUNK_LENGTH/,'district roots must have correct world transforms before their procedural build completes');
assert.match(openWorldSource,/for\(const chunk of chunks\)\{if\(!chunk\.loaded\)continue;if\(chunk\.streamingVisible\)visibleDistricts\.push/,'district GLBs must not attach to a chunk before its base scene is built');
assert.match(openWorldSource,/root\.userData\.tnrInitialPosition = \{x:root\.position\.x,y:root\.position\.y,z:root\.position\.z\}/,'each chunk must retain its original transform for late-loading asset offsets');
assert.match(openWorldSource,/getLocalPosition:\(asset,parent\)=>\{[\s\S]*?const initial=parent\.userData\.tnrInitialPosition[\s\S]*?z:\(asset\.position\?\.z\|\|0\)-initial\.z/,'manifest world coordinates must convert to stable chunk-local offsets even after recycling');
assert.match(openWorldSource,/const textureKey = 'facade-style-' \+ styleIndex \+ \(warm \? '-warm' : '-cool'\)/,'warm/cool facade variants must be shared by style rather than duplicated for every district');
assert.match(openWorldSource,/facadeAtlasVariantBudget:8/,'runtime diagnostics must expose the eight-atlas budget');
const expected=["shinjuku","akihabara","asakusa","rail","bay","roppongi","ikebukuro","odaiba","ueno","yokohama","hakone","fuji","kyoto","osaka","hokkaido","okinawa"];
assert.deepEqual(Object.keys(manifest.districts),expected,'all streamed districts must have local assets');
for(const [district,entry] of Object.entries(manifest.districts)){
 assert.equal(entry.assets.length,1);const asset=entry.assets[0];
 assert.ok(asset.url.startsWith('./assets/districts/'+district+'/'));assert.ok(Number.isFinite(asset.position.z));
 const path=join(root,'public',asset.url.slice(2));await access(path);const bytes=await readFile(path);const deployedPath=join(root,'dist',asset.url.slice(2));await access(deployedPath);const deployedBytes=await readFile(deployedPath);assert.deepEqual(deployedBytes,bytes,district+' deployed asset must match its source GLB');
 assert.equal(bytes.toString('ascii',0,4),'glTF',district+' must be a binary GLB');
 assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
 assert.equal(bytes.readUInt32LE(16),0x4e4f534a);
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+length).trim());
 assert.ok(doc.meshes?.length&&doc.accessors?.length>=3&&doc.buffers?.[0]?.byteLength>0);
 assert.ok(asset.estimatedBytes>=bytes.length);
}
console.log('DISTRICT GLB ASSET VALIDATION PASSED ('+expected.length+' districts)');
