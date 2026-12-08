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
console.log('DISTRICT GLB ASSET VALIDATION PASSED ('+expected.length+' districts)');

const openWorld=await readFile(join(root,'src/open-world.js'),'utf8');
assert.match(openWorld,/function makeParkedCar\(/,'urban districts must include parked vehicle dressing');
assert.match(openWorld,/function makeAmbientPedestrian\(/,'urban districts must include pedestrians beyond the central road');
assert.match(openWorld,/for\(let i=0;i<6;i\+\+\)\s*\{\s*const z=-18-i\*31/,'storefronts must form a denser continuous commercial strip');
assert.match(openWorld,/for\(let i=0;i<3;i\+\+\)\{makeParkedCar/,'parked cars must be distributed along each urban district');
assert.match(openWorld,/for\(let i=0;i<5;i\+\+\)\{makeAmbientPedestrian/,'ambient pedestrians must be distributed along each urban district');
assert.match(openWorld,/ambientPedestrians,parkedCars/,'city density diagnostics must expose pedestrian and parked-car counts');

assert.match(openWorld,/vehicleVariant=\['kei-hatchback','compact-sedan','city-wagon'\]/,'parked traffic dressing must include varied city vehicle silhouettes');
assert.match(openWorld,/parkedPlate/,'parked vehicles must have registration plates and front/rear trim');
assert.match(openWorld,/parkedRubber/,'parked vehicles must use distinct rubber and wheel materials');
assert.match(openWorld,/outfitVariant=slot%8/,'district pedestrians must expose varied clothing silhouettes');
assert.match(openWorld,/const hairstyle=/,'pedestrians must have distinct hair silhouettes');
assert.match(openWorld,/Warm interior wall and counter silhouettes/,'storefront glazing must reveal interior dressing');
assert.match(openWorld,/alternating fabric panels/,'storefront awnings must have fabric-like striping');

assert.match(openWorld,/gait\.legs\[0\]\.rotation\.x=swing/,'ambient pedestrians must animate a natural alternating walk cycle');
assert.match(openWorld,/if\(!chunk\.root\.visible\)continue/,'pedestrian gait must pause outside visible streamed chunks');
assert.match(openWorld,/ambientPedestrianActors=pedestrianActors/,'streamed chunks must own their pedestrian animation actors');
