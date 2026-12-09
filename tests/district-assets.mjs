import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
const root=process.cwd(),manifest=JSON.parse(await readFile(join(root,'src/district-asset-manifest.json'),'utf8'));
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
const surfaceLibrary=await readFile(join(root,'src/surface-library.js'),'utf8');
const openWorld=await readFile(join(root,'src/open-world.js'),'utf8');
assert.ok(surfaceLibrary.includes('Aggregate glints, old tar repairs and rubber deposits'),'road atlas must include multi-scale aggregate and repair variation');
assert.ok(surfaceLibrary.includes('Long, low-contrast tire polishing'),'road atlas must include tire-polished rubber deposits');
assert.ok(surfaceLibrary.includes('normalFromHeight(asphaltHeight,.85)'),'asphalt must retain a generated tangent-space normal map');
assert.ok(openWorld.includes('const heroTowerGeometry = options.mobile ? towerGeometry : new T.ExtrudeGeometry'),'close-range buildings must use a desktop-only denser shared hero mesh');
assert.ok(openWorld.includes('heroDistance=options.mobile?52:88')&&openWorld.includes("distance < heroDistance ? 'hero'"),'hero geometry must be limited to near-field buildings with a tighter mobile radius');
assert.ok(openWorld.includes("hero:buildingLods.filter(l=>l.tier==='hero').length"),'streaming diagnostics must report hero LOD residency');
console.log('DISTRICT GLB ASSET VALIDATION PASSED ('+expected.length+' districts)');
