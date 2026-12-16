import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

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
  onAssetLoaded = null
} = {}) {
  let concurrency = Math.max(1,Math.floor(maxConcurrent));
  const assets = new Map();
  const districtAssets = new Map();
  // Keep full manifests out of the per-frame hot path; visit only wanted or active assets.
  const activeAssetKeys = new Set();
  const candidateAssetKeys = new Set();
  const queue = [];
  let queueHead = 0, queueNeedsSort = false;
  let priorityAnchor = { x: 0, z: 0 };
  const visibleDistrictSet = new Set(), preloadDistrictSet = new Set();
  const cache = new Map();
  let active = 0, residentBytes = 0, residentTextureBytes = 0, residentGeometryBytes = 0, peakResidentBytes = 0, peakTextureBytes = 0, requestCount = 0, loadedCount = 0, evictedCount = 0, failedCount = 0, loadedTextureCount = 0, unresolvedTextureCount = 0;
  const loadDurations = new Float32Array(120); let loadDurationCount = 0, loadDurationIndex = 0, lastLoadMs = 0, maxLoadMs = 0;
  function estimateSceneMemory(root) {
    const geometries = new Set(), textures = new Set();
    root?.traverse?.(object => {
      if (object.geometry) geometries.add(object.geometry);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) if (material) for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    });
    let geometryBytes = 0, textureBytes = 0, unresolvedTextures = 0;
    const countedAttributeStorage = new Set();
    const countAttributeStorage = attribute => {
      // InterleavedBufferAttributes share their backing InterleavedBuffer.
      // Count that storage once, and include InstancedMesh per-instance buffers.
      const storage = attribute?.data || attribute;
      if (!storage || countedAttributeStorage.has(storage)) return;
      countedAttributeStorage.add(storage);
      geometryBytes += storage.array?.byteLength || 0;
    };
    for (const geometry of geometries) {
      for (const attribute of Object.values(geometry.attributes || {})) countAttributeStorage(attribute);
      if (geometry.index) countAttributeStorage(geometry.index);
      for (const attribute of Object.values(geometry.morphAttributes || {}).flat()) countAttributeStorage(attribute);
    }
    root?.traverse?.(object => {
      countAttributeStorage(object.instanceMatrix);
      countAttributeStorage(object.instanceColor);
      if (object.skeleton?.boneTexture) textures.add(object.skeleton.boneTexture);
    });
    for (const texture of textures) {
      const image = texture.image || texture.source?.data;
      const width = Number(image?.width || image?.videoWidth || 0), height = Number(image?.height || image?.videoHeight || 0);
      if (width && height) textureBytes += width * height * 4 * (texture.generateMipmaps === false ? 1 : 1.34); else unresolvedTextures++;
    }
    return { geometryBytes, textureBytes, textureCount: textures.size, unresolvedTextureCount: unresolvedTextures, geometryCount: geometries.size };
  }
  function recordLoadDuration(ms) {
    lastLoadMs = Math.max(0, ms); maxLoadMs = Math.max(maxLoadMs, lastLoadMs);
    loadDurations[loadDurationIndex] = lastLoadMs; loadDurationIndex = (loadDurationIndex + 1) % loadDurations.length;
    loadDurationCount = Math.min(loadDurations.length, loadDurationCount + 1);
  }
  function loadLatencyStats() {
    const values = Array.from(loadDurations.subarray(0, loadDurationCount)).sort((a,b)=>a-b);
    const at = p => values.length ? values[Math.min(values.length - 1, Math.ceil(values.length * p) - 1)] : 0;
    return { samples: values.length, lastMs: Number(lastLoadMs.toFixed(1)), p50Ms: Number(at(.5).toFixed(1)), p95Ms: Number(at(.95).toFixed(1)), maxMs: Number(maxLoadMs.toFixed(1)) };
  }
  let player = { x: 0, z: 0 };
  const districtOffsets = new Map();
  let disposed = false;

  function distanceTo(asset) {
    const dx = (asset.position?.x || 0) - player.x, dz = (asset.position?.z || 0) + (districtOffsets.get(asset.districtId) || 0) - player.z;
    return Math.hypot(dx, dz);
  }
  function enqueueAsset(asset) {
    activeAssetKeys.add(asset.id);
    asset.queued = true;
    asset.queueVersion++;
    asset.priority = distanceTo(asset);
    asset.error = null; asset.retryAfter = 0;
    queue.push({ asset, version: asset.queueVersion });
    queueNeedsSort = true;
  }
  function refillSet(target, values) {
    target.clear();
    if (values) for (const value of values) target.add(value);
    return values != null;
  }
  function failAsset(asset, error) {
    asset.loading = false;
    asset.error = error;
    asset.retryCount++;
    asset.retryAfter = performance.now() + Math.min(30000, 1000 * (2 ** Math.min(asset.retryCount - 1, 5)));
    asset.retryExhausted = asset.retryCount >= 5;
    try { onError(error, asset); }
    catch (callbackError) { console.warn('District asset error callback failed:', asset.id, callbackError); }
  }
  function disposeInstanceSkeletons(root) {
    // SkeletonUtils.clone gives each streamed character independent bones and
    // GPU bone textures. Those per-instance textures are not owned by the
    // shared GLTF cache entry, so release them when the instance unloads.
    const skeletons = new Set();
    root?.traverse?.(object => {
      if (object.isSkinnedMesh && object.skeleton) skeletons.add(object.skeleton);
    });
    for (const skeleton of skeletons) skeleton.dispose?.();
  }

  function disposeObject(root) {
    const geometries = new Set(), materials = new Set(), textures = new Set();
    root?.traverse?.(object => {
      // GLTF scenes can contain Mesh, Line, Points, and Sprite renderables.
      // Release every renderable's resources, not only mesh resources.
      if (object.geometry) geometries.add(object.geometry);
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of objectMaterials) {
        if (!material || materials.has(material)) continue;
        materials.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      }
      // Skeleton bone textures are GPU resources too, but are not material maps.
      if (object.skeleton?.boneTexture?.isTexture) textures.add(object.skeleton.boneTexture);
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
      disposeObject(entry.scene); evictedCount++;
    }
  }
  function attach(asset, entry) {
    if (asset.cancelled || disposed) return;
    if (!asset.root) { asset.root = new T.Group(); asset.root.name = 'DistrictAsset:' + asset.id; scene.add(asset.root); }
    asset.root.position.set(asset.position?.x||0,asset.position?.y||0,(asset.position?.z||0)+(districtOffsets.get(asset.districtId)||0));
    const instance=cloneSkeleton(entry.scene);
    asset.root.userData.tnrStreamVisible=!!asset.visibleWanted;
    asset.root.add(instance);
    try{onAssetLoaded?.(instance,asset,asset.root)}catch(error){console.warn('District asset texture preparation callback failed:',asset.id,error)}
    asset.root.visible=asset.root.userData.tnrStreamVisible&&!asset.root.userData.tnrTextureWarmupPending;
    asset.root.updateMatrixWorld(true);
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
    // Re-rank only after meaningful travel or queue membership changes.
    // This avoids sorting the entire waiting queue on every render frame.
    if (queueNeedsSort) {
      // Compact consumed entries before sorting the pending queue in place.
      // Avoid a full queue.slice() allocation whenever the player travels far
      // enough to refresh load priorities.
      if (queueHead > 0) {
        queue.splice(0, queueHead);
        queueHead = 0;
      }
      queue.sort((a, b) => a.asset.priority - b.asset.priority);
      queueNeedsSort = false;
      priorityAnchor.x = player.x;
      priorityAnchor.z = player.z;
    }
    while (active < concurrency && queueHead < queue.length) {
      const queuedEntry = queue[queueHead++];
      const asset = queuedEntry.asset;
      if (queuedEntry.version !== asset.queueVersion || !asset.queued) continue;
      asset.queued = false;
      if (asset.cancelled || asset.loaded || asset.loading) continue;
      const cached = cache.get(asset.url);
      if (cached) { attach(asset, cached); continue; }
      active++; requestCount++; asset.loading = true;
      const requestGeneration = asset.generation, requestStartedAt = performance.now();
      let requestSettled = false;
      const finishRequest = () => {
        if (requestSettled) return false;
        requestSettled = true;
        active = Math.max(0, active - 1);
        recordLoadDuration(performance.now() - requestStartedAt);
        return true;
      };
      try {
        loader.load(asset.url, gltf => {
          if (!finishRequest()) { disposeObject(gltf?.scene); return; }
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
          evictUntilBudget(bytes);
          if (bytes > maxResidentBytes || residentBytes + bytes > maxResidentBytes) {
            failAsset(asset, new Error('Asset exceeds district resident-memory budget.'));
            pump(); return;
          }
          const entry = { scene: gltf.scene, bytes, geometryBytes:memory.geometryBytes,
            textureBytes:memory.textureBytes, textureCount:memory.textureCount,
            geometryCount:memory.geometryCount, refs:0, lastUsed:performance.now() };
          cache.set(asset.url, entry);
          residentBytes += bytes; residentTextureBytes += memory.textureBytes; residentGeometryBytes += memory.geometryBytes;
          peakResidentBytes = Math.max(peakResidentBytes, residentBytes);
          peakTextureBytes = Math.max(peakTextureBytes, residentTextureBytes);
          loadedTextureCount += Math.max(0,memory.textureCount-memory.unresolvedTextureCount); unresolvedTextureCount += memory.unresolvedTextureCount;
          asset.retryCount = 0; asset.retryAfter = 0; asset.retryExhausted = false;
          attach(asset, entry);
          pump();
        }, undefined, error => {
          if (!finishRequest()) return;
          failedCount++;
          if (asset.generation === requestGeneration) failAsset(asset, error);
          pump();
        });
      } catch (error) {
        if (finishRequest()) {
          failedCount++;
          if (asset.generation === requestGeneration) failAsset(asset, error);
          pump();
        }
      }
    }
    if (queueHead >= 64 && queueHead * 2 >= queue.length) {
      queue.splice(0, queueHead);
      queueHead = 0;
    }
    if (queueHead === queue.length) { queue.length = 0; queueHead = 0; }
  }
  function registerDistrict(id, manifest) {
    const records = Array.isArray(manifest) ? manifest : manifest?.assets;
    if (!id || !Array.isArray(records)) throw new TypeError('District manifest requires an id and assets array.');
    const registered = [];
    for (const record of records) {
      if (!record?.id || !record.url) throw new TypeError('Every district asset needs an id and url.');
      const key = id + ':' + record.id;
      if (assets.has(key)) continue;
      const asset = { ...record, id: key, districtId: id, position: record.position || { x: 0, z: 0 }, priority: Infinity, loaded: false, loading: false, cancelled: false, queued:false, queueVersion:0, generation:0, retryCount:0, retryAfter:0, retryExhausted:false, root: null, cacheUrl: null };
      assets.set(key, asset);
      let districtKeys = districtAssets.get(id);
      if (!districtKeys) districtAssets.set(id, districtKeys = new Set());
      districtKeys.add(key);
      registered.push(key);
    }
    return registered;
  }
  function update(position = player, visibleDistricts = null, preloadDistricts = null) {
    player.x = position.x || 0; player.z = position.z || 0;
    const moved = Math.hypot(player.x - priorityAnchor.x, player.z - priorityAnchor.z) >= 24;
    if (moved) {
      queueNeedsSort = true;
      for (const key of activeAssetKeys) {
        const asset = assets.get(key);
        if (asset?.queued) asset.priority = distanceTo(asset);
      }
    }
    const hasVisibleFilter = refillSet(visibleDistrictSet, visibleDistricts);
    refillSet(preloadDistrictSet, preloadDistricts);
    candidateAssetKeys.clear();
    for (const key of activeAssetKeys) candidateAssetKeys.add(key);
    const addDistrictAssets = districtId => {
      for (const key of districtAssets.get(districtId) || []) candidateAssetKeys.add(key);
    };
    if (hasVisibleFilter) {
      for (const id of visibleDistrictSet) addDistrictAssets(id);
    } else {
      for (const id of districtAssets.keys()) addDistrictAssets(id);
    }
    for (const id of preloadDistrictSet) addDistrictAssets(id);
    for (const key of candidateAssetKeys) {
      const asset = assets.get(key);
      if (!asset) { activeAssetKeys.delete(key); continue; }
      const visibleWanted = !hasVisibleFilter || visibleDistrictSet.has(asset.districtId);
      const wanted = visibleWanted || preloadDistrictSet.has(asset.districtId);
      asset.visibleWanted = visibleWanted;
      if (asset.root) {
        asset.root.userData.tnrStreamVisible = visibleWanted;
        asset.root.visible = visibleWanted && !asset.root.userData.tnrTextureWarmupPending;
      }
      if (wanted && asset.cancelled && !asset.loading) asset.cancelled = false;
      if (wanted && !asset.loaded && !asset.loading && !asset.cancelled && !asset.queued &&
          !asset.retryExhausted && (!asset.retryAfter || performance.now() >= asset.retryAfter)) enqueueAsset(asset);
      if (!wanted) {
        if (asset.loaded || asset.loading || asset.queued) unloadAsset(asset);
        else activeAssetKeys.delete(key);
      }
    }
    candidateAssetKeys.clear();
    pump();
  }
  function unloadAsset(asset) {
    asset.cancelled = true;
    asset.generation++;
    if (asset.queued) { asset.queued = false; asset.queueVersion++; }
    if (asset.root) {
      scene.remove(asset.root);
      disposeInstanceSkeletons(asset.root);
      asset.root.clear();
      asset.root = null;
    }
    for(const id of asset.collisionIds||[])terrainCollision?.removeTriangleMesh?.(id);
    asset.collisionIds=[];
    if (asset.cacheUrl) {
      const entry = cache.get(asset.cacheUrl);
      if (entry) { entry.refs = Math.max(0, entry.refs - 1); entry.lastUsed = performance.now(); }
    }
    asset.loaded = false; asset.loading = false; asset.cacheUrl = null;
    activeAssetKeys.delete(asset.id);
  }
  function unloadDistrict(id) {
    for (const key of districtAssets.get(id) || []) {
      const asset = assets.get(key);
      if (asset) unloadAsset(asset);
    }
    for (let i = queue.length - 1; i >= queueHead; i--) if (queue[i].asset.districtId === id) { queue.splice(i, 1); queueNeedsSort = true; }
  }
  function setDistrictOffset(id, offsetZ) {
    if (!id || !Number.isFinite(offsetZ)) throw new TypeError('District offset requires an id and finite Z offset.');
    if (districtOffsets.get(id) === offsetZ) return offsetZ;
    districtOffsets.set(id, offsetZ);
    // Only touch this district's assets. open-world updates offsets while
    // chunks scroll, so scanning every registered district here multiplies
    // per-frame work by the number of chunks. Three.js updates world matrices
    // during the normal scene traversal; forcing them here is redundant.
    for (const key of districtAssets.get(id) || []) {
      const asset = assets.get(key);
      if (!asset?.root) continue;
      asset.root.position.z = (asset.position?.z || 0) + offsetZ;
    }
    return offsetZ;
  }
  function loadDistrict(id) {
    for (const key of districtAssets.get(id) || []) {
      const asset = assets.get(key);
      if (!asset) continue;
      asset.cancelled = false;
      asset.retryCount = 0; asset.retryAfter = 0; asset.retryExhausted = false;
      if (!asset.loaded && !asset.loading && !asset.queued) enqueueAsset(asset);
    }
    pump();
  }
  function setConcurrency(value){concurrency=Math.max(1,Math.min(6,Math.floor(Number(value)||1)));pump();return concurrency;}
  function dispose() {
    disposed = true;
    queue.length = 0; queueHead = 0;
    for (const asset of assets.values()) unloadAsset(asset);
    for (const entry of cache.values()) disposeObject(entry.scene);
    cache.clear(); assets.clear(); districtAssets.clear(); districtOffsets.clear(); activeAssetKeys.clear(); candidateAssetKeys.clear(); residentBytes = 0; residentTextureBytes = 0; residentGeometryBytes = 0;
  }
  return {
    registerDistrict, update, loadDistrict, unloadDistrict, dispose, setConcurrency, setDistrictOffset,
    diagnostics: () => ({ registeredAssets: assets.size, queuedAssets: [...assets.values()].filter(asset => asset.queued).length, activeLoads: active, loadedAssets: [...assets.values()].filter(a => a.loaded).length, residentBytes, residentTextureBytes, residentGeometryBytes, peakResidentBytes, peakTextureBytes, memoryBudgetBytes: maxResidentBytes, cacheEntries: cache.size, requestCount, loadedCount, failedCount, evictedCount, loadedTextureCount, unresolvedTextureCount, loadLatency:loadLatencyStats(), boundedConcurrency: concurrency, boundedMemory: residentBytes <= maxResidentBytes, districtOffsets: Object.fromEntries(districtOffsets) })
  };
}
