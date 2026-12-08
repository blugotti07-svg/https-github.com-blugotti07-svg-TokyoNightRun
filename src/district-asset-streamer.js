import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Distance-prioritized GLB district loader with bounded concurrency and an
 * LRU byte budget. Manifests must describe actual .glb assets; this module
 * does not fabricate assets or assume network requests can be cancelled.
 */
export function createDistrictAssetStreamer(T, scene, {
  maxConcurrent = 2,
  maxResidentBytes = 384 * 1024 * 1024,
  loader = new GLTFLoader(),
  onError = (error, asset) => console.warn('District asset failed:', asset?.id, error),
  terrainCollision = null,
  onAssetLoaded = null,
  getParent = () => scene,
  getLocalPosition = asset => asset.position || { x:0, y:0, z:0 }
} = {}) {
  const requestedConcurrency=Number(maxConcurrent),requestedBudget=Number(maxResidentBytes);
  let concurrency=Math.max(1,Math.min(6,Math.floor(Number.isFinite(requestedConcurrency)&&requestedConcurrency>0?requestedConcurrency:2)));
  maxResidentBytes=Number.isFinite(requestedBudget)&&requestedBudget>0?Math.max(1,Math.floor(requestedBudget)):384*1024*1024;
  const assets = new Map();
  const queue = [];
  const cache = new Map();
  const inFlightUrls = new Set();
  let active = 0, residentBytes = 0, residentTextureBytes = 0, residentGeometryBytes = 0, peakResidentBytes = 0, peakTextureBytes = 0, requestCount = 0, loadedCount = 0, evictedCount = 0, failedCount = 0, loadedTextureCount = 0, unresolvedTextureCount = 0;
  const loadDurations = new Float32Array(120); let loadDurationCount = 0, loadDurationIndex = 0, lastLoadMs = 0, maxLoadMs = 0;
  function estimateSceneMemory(root) {
    const geometries = new Set(), textures = new Set(), geometryBuffers = new Set();
    root?.traverse?.(object => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.skeleton?.boneTexture?.isTexture) textures.add(object.skeleton.boneTexture);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) if (material) {
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
        for (const uniform of Object.values(material.uniforms || {})) {
          const value = uniform?.value;
          if (value?.isTexture) textures.add(value);
          else if (Array.isArray(value)) for (const item of value) if (item?.isTexture) textures.add(item);
        }
      }
    });
    let geometryBytes = 0, textureBytes = 0, unresolvedTextures = 0;
    const countAttributeStorage = attribute => {
      const array = attribute?.data?.array || attribute?.array;
      if (!array) return;
      const storage = array.buffer || array;
      if (geometryBuffers.has(storage)) return;
      geometryBuffers.add(storage);
      geometryBytes += Number(storage.byteLength || array.byteLength || 0);
    };
    for (const geometry of geometries) {
      for (const attribute of Object.values(geometry.attributes || {})) countAttributeStorage(attribute);
      if (geometry.index) countAttributeStorage(geometry.index);
      for (const attribute of Object.values(geometry.morphAttributes || {}).flat()) countAttributeStorage(attribute);
    }
    for (const texture of textures) {
      const image = texture.image || texture.source?.data;
      const width = Number(image?.width || image?.naturalWidth || image?.videoWidth || 0), height = Number(image?.height || image?.naturalHeight || image?.videoHeight || 0);
      if (width && height) textureBytes += width * height * 4 * (texture.generateMipmaps === false ? 1 : 1.34);
      else { textureBytes += Number(image?.data?.byteLength || image?.byteLength || 0) || 4 * 1024 * 1024; unresolvedTextures++; }
    }
    return { geometryBytes, textureBytes, textureCount: textures.size, unresolvedTextureCount: unresolvedTextures, geometryCount: geometries.size };
  }
  function recordLoadDuration(ms) {
    lastLoadMs = Math.max(0, ms); maxLoadMs = Math.max(maxLoadMs, lastLoadMs);
    loadDurations[loadDurationIndex] = lastLoadMs; loadDurationIndex = (loadDurationIndex + 1) % loadDurations.length;
    loadDurationCount = Math.min(loadDurations.length, loadDurationCount + 1);
  }
  function reportError(error, asset) {
    try { onError(error, asset); } catch (callbackError) { console.warn('District asset error callback failed:', asset?.id, callbackError); }
  }
  function loadLatencyStats() {
    const values = Array.from(loadDurations.subarray(0, loadDurationCount)).sort((a,b)=>a-b);
    const at = p => values.length ? values[Math.min(values.length - 1, Math.ceil(values.length * p) - 1)] : 0;
    return { samples: values.length, lastMs: Number(lastLoadMs.toFixed(1)), p50Ms: Number(at(.5).toFixed(1)), p95Ms: Number(at(.95).toFixed(1)), maxMs: Number(maxLoadMs.toFixed(1)) };
  }
  let player = { x: 0, z: 0 };
  let disposed = false;

  function assetTransform(asset) {
    const parent = getParent(asset) || scene;
    const local = getLocalPosition(asset, parent) || asset.position || { x:0, y:0, z:0 };
    return { parent, local };
  }
  function distanceTo(asset) {
    const { parent, local } = assetTransform(asset);
    const dx = (parent.position?.x || 0) + (local.x || 0) - player.x;
    const dz = (parent.position?.z || 0) + (local.z || 0) - player.z;
    return Math.hypot(dx, dz);
  }
  function disposeObject(root) {
    const geometries = new Set(), materials = new Set(), textures = new Set();
    root?.traverse?.(object => {
      // GLB scenes may contain Mesh, SkinnedMesh, Line, LineSegments or Points.
      // Dispose every renderable geometry/material type, not only Mesh objects.
      if (object.geometry) geometries.add(object.geometry);
      if (object.skeleton?.boneTexture?.isTexture) textures.add(object.skeleton.boneTexture);
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of objectMaterials) {
        if (!material || materials.has(material)) continue;
        materials.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
        for (const uniform of Object.values(material.uniforms || {})) {
          const value = uniform?.value;
          if (value?.isTexture) textures.add(value);
          else if (Array.isArray(value)) for (const item of value) if (item?.isTexture) textures.add(item);
        }
      }
    });
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose?.();
    for (const geometry of geometries) geometry.dispose?.();
  }
  function evictUntilBudget(required = 0) {
    if (residentBytes + required <= maxResidentBytes) return;
    const candidates = [...cache.entries()].filter(([, entry]) => entry.refs === 0).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    for (const [url, entry] of candidates) {
      if (residentBytes + required <= maxResidentBytes) break;
      cache.delete(url); residentBytes = Math.max(0, residentBytes - entry.bytes);
      residentTextureBytes = Math.max(0, residentTextureBytes - (entry.textureBytes || 0));
      residentGeometryBytes = Math.max(0, residentGeometryBytes - (entry.geometryBytes || 0));
      loadedTextureCount = Math.max(0, loadedTextureCount - Math.max(0,(entry.textureCount || 0)-(entry.unresolvedTextureCount || 0)));
      unresolvedTextureCount = Math.max(0, unresolvedTextureCount - (entry.unresolvedTextureCount || 0));
      disposeObject(entry.scene); evictedCount++;
    }
  }
  function releaseUnreferencedEntry(url, entry) {
    if (!entry || entry.refs > 0 || cache.get(url) !== entry) return false;
    cache.delete(url);
    residentBytes = Math.max(0, residentBytes - entry.bytes);
    residentTextureBytes = Math.max(0, residentTextureBytes - (entry.textureBytes || 0));
    residentGeometryBytes = Math.max(0, residentGeometryBytes - (entry.geometryBytes || 0));
    loadedTextureCount = Math.max(0, loadedTextureCount - Math.max(0, (entry.textureCount || 0) - (entry.unresolvedTextureCount || 0)));
    unresolvedTextureCount = Math.max(0, unresolvedTextureCount - (entry.unresolvedTextureCount || 0));
    disposeObject(entry.scene);
    return true;
  }
  function attach(asset, entry) {
    if (asset.cancelled || disposed) return;
    const { parent, local } = assetTransform(asset);
    if (!asset.root) { asset.root = new T.Group(); asset.root.name = 'DistrictAsset:' + asset.id; asset.root.position.set(local.x||0,local.y||0,local.z||0); parent.add(asset.root); }
    else if (asset.root.parent !== parent) { asset.root.parent?.remove(asset.root); parent.add(asset.root); asset.root.position.set(local.x||0,local.y||0,local.z||0); }
    const instance=entry.scene.clone(true);
    asset.root.userData.tnrStreamVisible=!!asset.visibleWanted;
    asset.root.add(instance);
    try{onAssetLoaded?.(instance,asset,asset.root)}catch(error){console.warn('District asset texture preparation callback failed:',asset.id,error)}
    asset.root.visible=asset.root.userData.tnrStreamVisible&&!asset.root.userData.tnrTextureWarmupPending;
    parent.updateMatrixWorld?.(true);asset.root.updateMatrixWorld(true);
    if(asset.collision===true&&terrainCollision?.addTriangleMesh){
      instance.updateMatrixWorld(true);asset.collisionIds=[];let meshIndex=0;
      const vertex=new T.Vector3();
      instance.traverse(object=>{
        if(!object.isMesh||!object.geometry?.attributes?.position)return;
        const source=object.geometry.attributes.position,positions=new Float32Array(source.count*3);
        for(let i=0;i<source.count;i++){vertex.fromBufferAttribute(source,i).applyMatrix4(object.matrixWorld);positions[i*3]=vertex.x;positions[i*3+1]=vertex.y;positions[i*3+2]=vertex.z;}
        const id=asset.id+':collision:'+meshIndex++;
        terrainCollision.addTriangleMesh(id,{positions,indices:object.geometry.index?.array||null,surface:asset.surface||'district-mesh',grip:Number.isFinite(asset.grip)?asset.grip:.95});
        asset.collisionIds.push(id);
      });
    }
    asset.loaded = true; asset.loading = false; asset.lastDistance = distanceTo(asset);
    entry.refs++; entry.lastUsed = performance.now(); asset.cacheUrl = asset.url;
    loadedCount++;
  }
  function pump() {
    if (disposed) return;
    queue.sort((a, b) => a.priority - b.priority);
    let deferredInFlight = 0;
    while (active < concurrency && queue.length && deferredInFlight < queue.length) {
      const asset = queue.shift();
      asset.queued = false;
      if (asset.cancelled || asset.loaded || asset.loading) continue;
      const cached = cache.get(asset.url);
      if (cached) {
        deferredInFlight = 0;
        try { attach(asset, cached); }
        catch (error) {
          if (asset.root) { asset.root.parent?.remove(asset.root); asset.root.clear(); asset.root = null; }
          for (const id of asset.collisionIds || []) terrainCollision?.removeTriangleMesh?.(id);
          asset.collisionIds = []; asset.loading = false; asset.loaded = false; asset.failed = true; asset.error = error;
          releaseUnreferencedEntry(asset.url, cached);
          failedCount++; reportError(error,asset);
        }
        continue;
      }
      if (inFlightUrls.has(asset.url)) {
        asset.queued = true; queue.push(asset); deferredInFlight++;
        continue;
      }
      deferredInFlight = 0;
      inFlightUrls.add(asset.url);
      active++; requestCount++; asset.loading = true;
      const requestGeneration = asset.generation, requestStartedAt = performance.now();
      try {
      loader.load(asset.url, gltf => {
        active = Math.max(0,active-1); inFlightUrls.delete(asset.url);
        recordLoadDuration(performance.now() - requestStartedAt);
        // A district may have streamed out (or the scene may have been
        // disposed) while this request was in flight. Never cache stale
        // results: a newer generation may already be loading the same URL.
        if (disposed || asset.generation !== requestGeneration || asset.cancelled) {
          disposeObject(gltf?.scene);
          pump();
          return;
        }
        const memory = estimateSceneMemory(gltf?.scene);
        const bytes = Math.max(1, asset.estimatedBytes || 0, memory.geometryBytes + memory.textureBytes);
        if (bytes > maxResidentBytes) {
          disposeObject(gltf?.scene);
          asset.loading = false; asset.failed = true; asset.error = new Error('Asset exceeds district resident-memory budget.');
          failedCount++; reportError(asset.error, asset); pump(); return;
        }
        evictUntilBudget(bytes);
        if (residentBytes + bytes > maxResidentBytes) {
          disposeObject(gltf?.scene);
          asset.loading = false; asset.failed = true; asset.error = new Error('Asset exceeds district resident-memory budget.');
          failedCount++; reportError(asset.error, asset); pump(); return;
        }
        const entry = { scene: gltf.scene, bytes, geometryBytes:memory.geometryBytes,
          textureBytes:memory.textureBytes, textureCount:memory.textureCount, unresolvedTextureCount:memory.unresolvedTextureCount,
          geometryCount:memory.geometryCount, refs:0, lastUsed:performance.now() };
        cache.set(asset.url, entry);
        residentBytes += bytes; residentTextureBytes += memory.textureBytes; residentGeometryBytes += memory.geometryBytes;
        peakResidentBytes = Math.max(peakResidentBytes, residentBytes);
        peakTextureBytes = Math.max(peakTextureBytes, residentTextureBytes);
        loadedTextureCount += Math.max(0,memory.textureCount-memory.unresolvedTextureCount); unresolvedTextureCount += memory.unresolvedTextureCount;
        try { attach(asset, entry); }
        catch (error) {
          if (asset.root) { asset.root.parent?.remove(asset.root); asset.root.clear(); asset.root = null; }
          for (const id of asset.collisionIds || []) terrainCollision?.removeTriangleMesh?.(id);
          asset.collisionIds = []; asset.loading = false; asset.loaded = false; asset.failed = true; asset.error = error;
          releaseUnreferencedEntry(asset.url, entry);
          failedCount++; reportError(error,asset); pump(); return;
        }
        pump();
      }, undefined, error => {
        active = Math.max(0,active-1); inFlightUrls.delete(asset.url);
        recordLoadDuration(performance.now() - requestStartedAt);
        if (asset.generation === requestGeneration && !disposed) { failedCount++; asset.loading = false; asset.failed = true; asset.error = error; reportError(error, asset); }
        pump();
      });
      } catch (error) {
        inFlightUrls.delete(asset.url);
        active = Math.max(0, active - 1);
        recordLoadDuration(performance.now() - requestStartedAt);
        if (asset.generation === requestGeneration && !disposed) { failedCount++; asset.loading = false; asset.failed = true; asset.error = error; reportError(error, asset); }
        pump();
      }
    }
  }
  function registerDistrict(id, manifest) {
    const records = Array.isArray(manifest) ? manifest : manifest?.assets;
    if (!id || !Array.isArray(records)) throw new TypeError('District manifest requires an id and assets array.');
    const registered = [];
    for (const record of records) {
      if (!record?.id || !record.url) throw new TypeError('Every district asset needs an id and url.');
      const key = id + ':' + record.id;
      if (assets.has(key)) continue;
      const asset = { ...record, id: key, districtId: id, position: record.position || { x: 0, z: 0 }, priority: Infinity, loaded: false, loading: false, cancelled: false, queued:false, failed:false, generation:0, root: null, cacheUrl: null };
      assets.set(key, asset); registered.push(key);
    }
    return registered;
  }
  function update(position = player, visibleDistricts = null, preloadDistricts = null) {
    player = { x: position.x || 0, z: position.z || 0 };
    const visible = visibleDistricts ? new Set(visibleDistricts) : null;
    const preload = preloadDistricts ? new Set(preloadDistricts) : null;
    for (const asset of assets.values()) {
      const visibleWanted = !visible || visible.has(asset.districtId);
      const wanted = visibleWanted || !!preload?.has(asset.districtId);
      if (!wanted && asset.failed) asset.failed = false;
      asset.visibleWanted=visibleWanted;
      if(asset.root){asset.root.userData.tnrStreamVisible=visibleWanted;asset.root.visible=visibleWanted&&!asset.root.userData.tnrTextureWarmupPending;}
      asset.priority = wanted ? distanceTo(asset) : Infinity;
      if(wanted&&asset.cancelled&&!asset.loading)asset.cancelled=false;
      if (wanted && !asset.loaded && !asset.loading && !asset.cancelled && !asset.queued && !asset.failed) {asset.queued=true;queue.push(asset);}
      if (!wanted && (asset.loaded || asset.loading || asset.queued)) unloadAsset(asset);
    }
    pump();
  }
  function unloadAsset(asset) {
    asset.cancelled = true;
    asset.generation++;
    // Remove queued references immediately. Leaving them behind lets a quick
    // district re-entry enqueue the same asset twice while another load is active.
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i] === asset) queue.splice(i, 1);
    asset.queued = false;
    if (asset.root) { asset.root.parent?.remove(asset.root); asset.root.clear(); asset.root = null; }
    for(const id of asset.collisionIds||[])terrainCollision?.removeTriangleMesh?.(id);
    asset.collisionIds=[];
    if (asset.cacheUrl) {
      const entry = cache.get(asset.cacheUrl);
      if (entry) { entry.refs = Math.max(0, entry.refs - 1); entry.lastUsed = performance.now(); }
    }
    asset.loaded = false; asset.loading = false; asset.cacheUrl = null;
  }
  function unloadDistrict(id) {
    for (const asset of assets.values()) if (asset.districtId === id) unloadAsset(asset);
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].districtId === id) queue.splice(i, 1);
  }
  function loadDistrict(id) {
    for (const asset of assets.values()) if (asset.districtId === id) { asset.cancelled = false; asset.failed = false; asset.priority = distanceTo(asset); if (!asset.loaded && !asset.loading && !asset.queued) {asset.queued=true;queue.push(asset);} }
    pump();
  }
  function setConcurrency(value){concurrency=Math.max(1,Math.min(6,Math.floor(Number(value)||1)));pump();return concurrency;}
  function dispose() {
    disposed = true;
    queue.length = 0; active = 0; inFlightUrls.clear();
    for (const asset of assets.values()) unloadAsset(asset);
    for (const entry of cache.values()) disposeObject(entry.scene);
    cache.clear(); assets.clear(); residentBytes = 0; residentTextureBytes = 0; residentGeometryBytes = 0; loadedTextureCount = 0; unresolvedTextureCount = 0;
  }
  return {
    registerDistrict, update, loadDistrict, unloadDistrict, dispose, setConcurrency,
    diagnostics: () => ({ registeredAssets: assets.size, queuedAssets: queue.length, activeLoads: active, loadedAssets: [...assets.values()].filter(a => a.loaded).length, residentBytes, residentTextureBytes, residentGeometryBytes, peakResidentBytes, peakTextureBytes, memoryBudgetBytes: maxResidentBytes, cacheEntries: cache.size, requestCount, loadedCount, failedCount, evictedCount, loadedTextureCount, unresolvedTextureCount, loadLatency:loadLatencyStats(), boundedConcurrency: concurrency, boundedMemory: residentBytes <= maxResidentBytes })
  };
}
