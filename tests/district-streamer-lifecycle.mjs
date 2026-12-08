import assert from 'node:assert/strict';
import { createDistrictAssetStreamer } from '../src/district-asset-streamer.js';
import * as THREE from 'three';

function makeHarness(maxResidentBytes, assetIds, textureImage={width:1,height:1}) {
  const disposed = { geometries: 0, materials: 0, textures: 0 };
  const errors = [];
  const makeScene = () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0], 3));
    geometry.addEventListener('dispose', () => disposed.geometries++);
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0], 3));
    lineGeometry.addEventListener('dispose', () => disposed.geometries++);
    const sharedTexture = new THREE.Texture(textureImage);
    sharedTexture.addEventListener('dispose', () => disposed.textures++);
    const uniformTexture = new THREE.Texture(textureImage);
    uniformTexture.addEventListener('dispose', () => disposed.textures++);
    const boneTexture = new THREE.Texture(textureImage);
    boneTexture.addEventListener('dispose', () => disposed.textures++);
    const material = new THREE.MeshBasicMaterial({ map: sharedTexture });
    material.uniforms = { uAtlas: { value: uniformTexture } };
    material.addEventListener('dispose', () => disposed.materials++);
    const lineMaterial = new THREE.LineBasicMaterial({ map: sharedTexture });
    lineMaterial.addEventListener('dispose', () => disposed.materials++);
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.skeleton = { boneTexture };
    root.add(mesh);
    root.add(new THREE.Line(lineGeometry, lineMaterial));
    return root;
  };
  let requestIndex = 0;
  const loader = { load(_url, onLoad) { requestIndex++; onLoad({ scene: makeScene() }); } };
  const streamer = createDistrictAssetStreamer(THREE, new THREE.Scene(), {
    maxResidentBytes, loader, onError: (error, asset) => errors.push({ message:error.message, id:asset.id })
  });
  const registered = streamer.registerDistrict('district', { assets: assetIds.map(id => ({
    id, url:'/'+id+'.glb', estimatedBytes:1, position:{x:0,y:0,z:0}
  })) });
  assert.equal(registered.length, assetIds.length, 'all harness assets must be registered before streaming');
  streamer.update({x:0,z:0}, ['district'], ['district']);
  return { streamer, disposed, errors, requests:() => requestIndex };
}

// An asset removed from the wanted set must leave the priority queue immediately.
// Re-entering before an unrelated request completes must enqueue it exactly once.
{
  const pending=[];
  let requests=0;
  const streamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
    maxConcurrent:1,maxResidentBytes:1024,
    loader:{load(url,onLoad){requests++;pending.push({url,onLoad})}}
  });
  streamer.registerDistrict('first',{assets:[{id:'block',url:'/first/block.glb',estimatedBytes:1}]});
  streamer.registerDistrict('second',{assets:[{id:'block',url:'/second/block.glb',estimatedBytes:1}]});
  streamer.update({x:0,z:0},['first','second']);
  assert.equal(requests,1,'the concurrency limit should leave the second district queued');
  assert.equal(streamer.diagnostics().queuedAssets,1);
  streamer.update({x:0,z:0},['first']);
  assert.equal(streamer.diagnostics().queuedAssets,0,'an unwanted queued district must be removed, not left as a stale queue reference');
  streamer.update({x:0,z:0},['first','second']);
  assert.equal(streamer.diagnostics().queuedAssets,1,'rapid re-entry must enqueue the district once rather than duplicating its queue entry');
  pending[0].onLoad({scene:new THREE.Group()});
  assert.equal(requests,2,'the queued district should start exactly one request when the active slot frees');
  assert.equal(streamer.diagnostics().queuedAssets,0);
  assert.equal(streamer.diagnostics().activeLoads,1);
  pending[1].onLoad({scene:new THREE.Group()});
  assert.equal(streamer.diagnostics().loadedAssets,2,'both district assets should attach after their requests complete');
  streamer.dispose();
}

// A single asset larger than the entire budget must be disposed immediately.
{
  const h=makeHarness(1, ['oversized']);
  const d=h.streamer.diagnostics();
  assert.equal(h.requests(),1);
  assert.equal(d.failedCount,1);
  assert.equal(d.residentBytes,0);
  assert.equal(d.cacheEntries,0);
  assert.equal(h.disposed.geometries,2,'over-budget GLB mesh and line geometry must be disposed');
  assert.equal(h.disposed.materials,2,'over-budget GLB mesh and line materials must be disposed');
  assert.equal(h.disposed.textures,3,'shared map, shader-uniform and skeleton bone textures must each be disposed exactly once');
  assert.match(h.errors[0].message,/resident-memory budget/);
  h.streamer.dispose();
}

// Shader uniform and skinned-mesh bone textures must be included in the
// decoded-memory estimate, not only ordinary material map properties.
{
  const h=makeHarness(80, ['uniform-and-bone-textures']);
  const d=h.streamer.diagnostics();
  assert.equal(d.failedCount,1,'map + uniform + bone textures must exceed the 80-byte fixture budget');
  assert.equal(d.residentBytes,0);
  assert.equal(h.disposed.textures,3,'rejected map, shader-uniform and skeleton textures must all be released');
  h.streamer.dispose();
}

// A second asset that cannot fit beside a still-referenced first asset must
// also be disposed; the streamer must not evict geometry still in use.
{
  const h=makeHarness(100, ['resident','rejected']);
  const d=h.streamer.diagnostics();
  assert.equal(h.requests(),2);
  assert.equal(d.loadedAssets,1);
  assert.equal(d.failedCount,1);
  assert.equal(d.cacheEntries,1);
  assert.ok(d.residentBytes<=100);
  assert.equal(h.disposed.geometries,2,'only the rejected second GLB mesh and line geometries should be disposed');
  assert.equal(h.disposed.materials,2,'only the rejected second GLB mesh and line materials should be disposed');
  assert.equal(h.disposed.textures,3,'only the rejected second GLB map, uniform and skeleton textures should be disposed');
  h.streamer.dispose();
}

// Unknown image dimensions receive a conservative resident-memory estimate instead
// of silently counting the texture as zero bytes.
{
  const h=makeHarness(2*1024*1024, ['unknown-texture-size'], {});
  const d=h.streamer.diagnostics();
  assert.equal(d.failedCount,1,'an unresolved 4 MiB texture must be rejected by a 2 MiB budget');
  assert.equal(d.residentBytes,0);
  assert.equal(h.disposed.textures,3,'all rejected unresolved map, uniform and skeleton textures must be disposed');
  h.streamer.dispose();
}

// InterleavedBufferAttribute storage lives under attribute.data.array; it must
// count toward the resident budget even when attribute.array is absent.
{
  let disposedGeometry=0;
  const geometry={attributes:{position:{data:{array:new Float32Array(30)}}},dispose(){disposedGeometry++}};
  const material={dispose(){}};
  const mesh={geometry,material};
  const root={traverse(callback){callback(mesh)},clone(){return root}};
  const streamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
    loader:{load(url,onLoad){onLoad({scene:root})}},maxResidentBytes:64
  });
  streamer.registerDistrict('interleaved',{assets:[{id:'mesh',url:'/interleaved.glb'}]});
  streamer.update({x:0,z:0},['interleaved']);
  assert.equal(streamer.diagnostics().failedCount,1,'120 bytes of interleaved vertex storage must exceed a 64-byte budget');
  assert.equal(streamer.diagnostics().residentBytes,0);
  assert.equal(disposedGeometry,1,'over-budget interleaved geometry must be disposed');
  streamer.dispose();
}

// A late completion after district unload must dispose its unreferenced GLTF
// resources, then allow a fresh generation of the same URL to attach.
{
  const pending=[];
  const disposed={geometry:0,material:0,texture:0};
  const makeGltfScene=()=>{
    const root=new THREE.Group();
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
    geometry.addEventListener('dispose',()=>disposed.geometry++);
    const texture=new THREE.DataTexture(new Uint8Array(4),1,1);
    texture.addEventListener('dispose',()=>disposed.texture++);
    const material=new THREE.MeshBasicMaterial({map:texture});
    material.addEventListener('dispose',()=>disposed.material++);
    root.add(new THREE.Mesh(geometry,material));
    return root;
  };
  const lateStreamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
    loader:{load(url,onLoad){pending.push(onLoad)}},maxConcurrent:1,maxResidentBytes:1024*1024
  });
  lateStreamer.registerDistrict('late',{assets:[{id:'block',url:'/late/block.glb'}]});
  lateStreamer.update({x:0,z:0},['late']);
  assert.equal(pending.length,1);
  lateStreamer.unloadDistrict('late');
  pending[0]({scene:makeGltfScene()});
  assert.equal(lateStreamer.diagnostics().residentBytes,0,'late stale completion must never enter the cache');
  assert.deepEqual(disposed,{geometry:1,material:1,texture:1},'late stale GLTF resources must all be disposed');
  lateStreamer.update({x:0,z:0},['late']);
  assert.equal(pending.length,2,'re-entered district should launch a fresh request after stale completion');
  pending[1]({scene:makeGltfScene()});
  assert.equal(lateStreamer.diagnostics().loadedAssets,1,'fresh generation should attach after stale request is released');
  lateStreamer.dispose();
  assert.deepEqual(disposed,{geometry:2,material:2,texture:2},'final cache disposal must release the fresh generation resources');
}

// A stale network failure after unload must not pollute the active failure count.
{
  const pending=[];
  const streamer=createDistrictAssetStreamer(THREE,new THREE.Scene(),{
    loader:{load(url,onLoad,onProgress,onError){pending.push({onLoad,onError})}},
    maxConcurrent:1,maxResidentBytes:1024*1024
  });
  streamer.registerDistrict('stale-error',{assets:[{id:'block',url:'/stale-error/block.glb'}]});
  streamer.update({x:0,z:0},['stale-error']);
  assert.equal(pending.length,1);
  streamer.unloadDistrict('stale-error');
  pending[0].onError(new Error('stale request failed after unload'));
  assert.equal(streamer.diagnostics().failedCount,0,'stale load errors must not count as active district asset failures');
  assert.equal(streamer.diagnostics().residentBytes,0);
  streamer.dispose();
}

// Streamed district GLBs must remain children of the moving chunk root.
{
  const scene=new THREE.Scene(),chunkRoot=new THREE.Group();
  chunkRoot.position.set(0,0,-200);chunkRoot.userData.tnrInitialPosition={x:0,y:0,z:-200};scene.add(chunkRoot);
  const root=new THREE.Group();
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
  const material=new THREE.MeshBasicMaterial();root.add(new THREE.Mesh(geometry,material));
  const streamer=createDistrictAssetStreamer(THREE,scene,{
    loader:{load(url,onLoad){onLoad({scene:root})}},maxResidentBytes:1024*1024,
    getParent:()=>chunkRoot,
    getLocalPosition:(asset,parent)=>{const initial=parent.userData.tnrInitialPosition;return{x:(asset.position?.x||0)-initial.x,y:(asset.position?.y||0)-initial.y,z:(asset.position?.z||0)-initial.z}}
  });
  streamer.registerDistrict('moving',{assets:[{id:'block',url:'/moving/block.glb',position:{x:0,y:0,z:-200}}]});
  // Simulate the district moving before its first GLB request completes.
  chunkRoot.position.z=-400;
  streamer.update({x:0,z:-400},['moving']);
  const streamedRoot=chunkRoot.children.find(child=>child.name==='DistrictAsset:moving:block');
  assert.ok(streamedRoot,'streamed GLB root must be parented to its district chunk');
  assert.equal(streamedRoot.position.z,0,'manifest world position must convert to chunk-local offset');
  chunkRoot.updateMatrixWorld(true);streamedRoot.updateMatrixWorld(true);
  assert.equal(streamedRoot.getWorldPosition(new THREE.Vector3()).z,-400,'late-loaded GLB must attach at the current recycled chunk position');
  chunkRoot.position.z=-600;chunkRoot.updateMatrixWorld(true);streamedRoot.updateMatrixWorld(true);
  assert.equal(streamedRoot.getWorldPosition(new THREE.Vector3()).z,-600,'streamed GLB must keep following its district as the chunk recycles');
  streamer.dispose();
  assert.equal(chunkRoot.children.length,0,'unloading must detach the streamed GLB from its owning chunk');
}

console.log('DISTRICT STREAMER OVERSIZE, SHARED TEXTURE, STALE-LIFECYCLE AND MOVING-CHUNK TESTS PASSED');
