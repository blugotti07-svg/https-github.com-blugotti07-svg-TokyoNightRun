import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
const root=process.cwd(),manifest=JSON.parse(await readFile(join(root,'src/district-asset-manifest.json'),'utf8'));
const openWorldSource=await readFile(join(root,'src/open-world.js'),'utf8');
const mainSource=await readFile(join(root,'src/main.js'),'utf8');
assert.match(mainSource,/textureWarmupPendingSet=new WeakSet\(\)/,'texture warmup must distinguish queued textures from already prepared textures');
assert.match(mainSource,/if\(pending&&visibilityRoot\)\{[\s\S]*?visibilityRoot\.visible=false;textureWarmupVisibilityRoots\.add\(visibilityRoot\)\}/,'streamed assets must stay hidden until their texture maps finish prewarming');
assert.match(mainSource,/finally\{textureWarmupPendingSet\.delete\(texture\)\}/,'shared texture warmup must release pending state after success or failure');
assert.match(mainSource,/pendingRoots:textureWarmupVisibilityRoots\.size/,'runtime diagnostics must expose outstanding texture-warmup roots');
assert.match(mainSource,/object\.skeleton\?\.boneTexture\?\.isTexture/,'streamed skinned-mesh bone textures must be included in texture warmup');
assert.match(mainSource,/material\.uniforms\|\|\{\}/,'shader uniform textures must be included in texture warmup');
assert.match(mainSource,/webglcontextrestored[\s\S]*?textureWarmupQueue\.length=0[\s\S]*?textureWarmupSet=new WeakSet\(\)[\s\S]*?queueTextureWarmup\(scene,scene\)/,'context restoration must reset and rewarm GPU textures before scene roots are shown again');
assert.match(openWorldSource,/const facadeStyleByDistrict = new Map\(districts\.map\(\(district,index\)=>\[district\.id,index%4\]\)\)/,'district facades must share four style groups to cap resident texture memory');
assert.match(openWorldSource,/getParent:asset=>chunks\.find\(chunk=>chunk\.district\.id===asset\.districtId\)\?\.root\|\|scene/,'streamed GLBs must be children of their moving district chunk');
assert.match(openWorldSource,/root\.position\.z = -districts\.indexOf\(district\) \* CHUNK_LENGTH/,'district roots must have correct world transforms before their procedural build completes');
assert.match(openWorldSource,/for\(const chunk of chunks\)\{if\(!chunk\.loaded\)continue;if\(chunk\.streamingVisible\)visibleDistricts\.push/,'district GLBs must not attach to a chunk before its base scene is built');
assert.match(openWorldSource,/root\.userData\.tnrInitialPosition = \{x:root\.position\.x,y:root\.position\.y,z:root\.position\.z\}/,'each chunk must retain its original transform for late-loading asset offsets');
assert.match(openWorldSource,/getLocalPosition:\(asset,parent\)=>\{[\s\S]*?const initial=parent\.userData\.tnrInitialPosition[\s\S]*?z:\(asset\.position\?\.z\|\|0\)-initial\.z/,'manifest world coordinates must convert to stable chunk-local offsets even after recycling');
assert.match(openWorldSource,/const textureKey = 'facade-style-' \+ styleIndex \+ \(warm \? '-warm' : '-cool'\)/,'warm/cool facade variants must be shared by style rather than duplicated for every district');
assert.match(openWorldSource,/facadeAtlasVariantBudget:8/,'runtime diagnostics must expose the eight-atlas budget');
const expected=["shinjuku","akihabara","asakusa","rail","bay","roppongi","ikebukuro","odaiba","ueno","yokohama","hakone","fuji","kyoto","osaka","hokkaido","okinawa"];
const uniqueBundleHashes=new Set();
assert.deepEqual(Object.keys(manifest.districts),expected,'all streamed districts must have local assets');
for(const [district,entry] of Object.entries(manifest.districts)){
 assert.equal(entry.assets.length,1);const asset=entry.assets[0];
 assert.ok(asset.url.startsWith('./assets/districts/'+district+'/'));assert.ok(Number.isFinite(asset.position.z));
 const path=join(root,'public',asset.url.slice(2));await access(path);const bytes=await readFile(path);const deployedPath=join(root,'dist',asset.url.slice(2));await access(deployedPath);const deployedBytes=await readFile(deployedPath);assert.deepEqual(deployedBytes,bytes,district+' deployed asset must match its source GLB');
 assert.equal(bytes.toString('ascii',0,4),'glTF',district+' must be a binary GLB');
 assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
 assert.equal(bytes.readUInt32LE(16),0x4e4f534a);
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+length).trim());
 const binaryOffset=20+length,binaryLength=bytes.readUInt32LE(binaryOffset);
 assert.equal(bytes.readUInt32LE(binaryOffset+4),0x004e4942,district+' must contain a binary GLB buffer chunk');
 assert.equal(binaryOffset+8+binaryLength,bytes.length,district+' binary chunk must fit exactly inside the GLB');
 assert.equal(doc.buffers?.[0]?.byteLength,binaryLength,district+' buffer declaration must match its embedded bytes');
 assert.ok(doc.meshes?.length&&doc.accessors?.length>=3&&doc.buffers?.[0]?.byteLength>0);
 assert.ok((doc.buffers||[]).every(buffer=>!buffer.uri),'district bundles must not rely on external buffer URLs');
 assert.ok((doc.images||[]).every(image=>!image.uri),'district bundles must not rely on external image URLs');
 const componentBytes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4},componentCount={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16};
 for(const view of doc.bufferViews||[])assert.ok((view.byteOffset||0)+view.byteLength<=binaryLength,district+' buffer view must stay within its embedded binary chunk');
 for(const accessor of doc.accessors||[]){
  const view=doc.bufferViews?.[accessor.bufferView],elementBytes=componentBytes[accessor.componentType]*componentCount[accessor.type],stride=view?.byteStride||elementBytes;
  assert.ok(view&&elementBytes>0&&Number.isInteger(accessor.count)&&accessor.count>0,district+' accessor must reference a valid buffer view');
  assert.ok((accessor.byteOffset||0)+(accessor.count-1)*stride+elementBytes<=view.byteLength,district+' accessor data must stay within its buffer view');
 }
 for(const mesh of doc.meshes||[])for(const primitive of mesh.primitives||[]){
  const position=doc.accessors?.[primitive.attributes?.POSITION];
  assert.equal(position?.type,'VEC3',district+' render primitive must have three-dimensional positions');
  if(Number.isInteger(primitive.indices))assert.equal(doc.accessors[primitive.indices].count%3,0,district+' triangle index count must be divisible by three');
 }
 uniqueBundleHashes.add(createHash('sha256').update(bytes).digest('hex'));
 assert.ok(asset.estimatedBytes>=bytes.length);
}
assert.equal(uniqueBundleHashes.size,4,'the 16 districts should reuse four verified regional GLB mesh variants');
console.log('DISTRICT GLB ASSET VALIDATION PASSED ('+expected.length+' districts)');
