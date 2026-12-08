/**
 * CPU terrain query layer for the browser prototype.
 * Heightfields use bilinear height interpolation; indexed triangle meshes use
 * an XZ spatial grid and barycentric vertical-ray tests. All coordinates are
 * world-space metres. Collision data is independent from render geometry.
 */
export function createTerrainCollision({ cellSize = 32, maxTrianglesPerCell = 4096 } = {}) {
  cellSize = Number.isFinite(Number(cellSize)) && Number(cellSize) > 0 ? Number(cellSize) : 32;
  maxTrianglesPerCell = Number.isFinite(Number(maxTrianglesPerCell)) && Number(maxTrianglesPerCell) > 0
    ? Math.max(1, Math.floor(Number(maxTrianglesPerCell)))
    : 4096;
  const heightfields = new Map();
  const meshes = new Map();
  const worldCells = new Map();
  let triangleTests = 0;
  let heightfieldSamples = 0;

  function addHeightfield(id, { originX = 0, originZ = 0, spacing = 1, width, height, heights, grips, surface = 'terrain' }) {
    if (!id || !Number.isInteger(width) || !Number.isInteger(height) || width < 2 || height < 2 || !heights || heights.length !== width * height || !Number.isFinite(originX) || !Number.isFinite(originZ) || !Number.isFinite(spacing) || !(spacing > 0) || (grips && grips.length !== width * height)) {
      throw new TypeError('Heightfield requires an id, dimensions >= 2, positive spacing and width*height samples.');
    }
    for (let i = 0; i < heights.length; i++) if (!Number.isFinite(Number(heights[i]))) throw new TypeError('Heightfield samples must be finite numbers.');
    const field = { id, originX, originZ, spacing, width, height, heights, grips, surface };
    heightfields.set(id, field);
    return () => {
      if (heightfields.get(id) !== field) return false;
      return heightfields.delete(id);
    };
  }

  function addTriangleMesh(id, { positions, indices, surface = 'mesh', grip = 1, transform = null }) {
    if (!id || !positions || positions.length < 9 || positions.length % 3 !== 0) throw new TypeError('Triangle mesh positions must contain xyz vertices.');
    const vertexCount = positions.length / 3;
    const triangles = [];
    const indexCount = indices?.length || vertexCount;
    if (indexCount % 3 !== 0) throw new TypeError('Triangle mesh indices must be a multiple of three.');
    const getIndex = i => indices ? indices[i] : i;
    const getVertex = i => {
      const k = i * 3;
      const p = { x: Number(positions[k]), y: Number(positions[k + 1]), z: Number(positions[k + 2]) };
      const transformed = transform ? transform(p) : p;
      const result = transformed || p;
      if (![result.x, result.y, result.z].every(Number.isFinite)) throw new TypeError('Triangle mesh vertices must be finite world-space coordinates.');
      return result;
    };
    const safeGrip = Number.isFinite(Number(grip)) ? Math.max(0, Math.min(2, Number(grip))) : 1;
    const cellBuckets = new Map();
    const cellKey = (x, z) => Math.floor(x / cellSize) + ':' + Math.floor(z / cellSize);
    for (let i = 0; i < indexCount; i += 3) {
      const ia = getIndex(i), ib = getIndex(i + 1), ic = getIndex(i + 2);
      if ([ia, ib, ic].some(v => !Number.isInteger(v) || v < 0 || v >= vertexCount)) throw new RangeError('Triangle mesh index is out of range.');
      const a = getVertex(ia), b = getVertex(ib), c = getVertex(ic);
      const minX = Math.min(a.x, b.x, c.x), maxX = Math.max(a.x, b.x, c.x);
      const minZ = Math.min(a.z, b.z, c.z), maxZ = Math.max(a.z, b.z, c.z);
      const triangle = { a, b, c, minX, maxX, minZ, maxZ, surface, grip: safeGrip };
      const triIndex = triangles.push(triangle) - 1;
      for (let gx = Math.floor(minX / cellSize); gx <= Math.floor(maxX / cellSize); gx++) {
        for (let gz = Math.floor(minZ / cellSize); gz <= Math.floor(maxZ / cellSize); gz++) {
          const key = gx + ':' + gz;
          let bucket = cellBuckets.get(key);
          if (!bucket) cellBuckets.set(key, bucket = []);
          if (bucket.length >= maxTrianglesPerCell) throw new RangeError('Triangle mesh exceeds per-cell collision budget.');
          bucket.push(triIndex);
        }
      }
    }
    for (const [key, indices] of cellBuckets) {
      const existing = worldCells.get(key) || [];
      const replacedCount = existing.reduce((count, reference) => count + (reference.meshId === id ? 1 : 0), 0);
      if (existing.length - replacedCount + indices.length > maxTrianglesPerCell) throw new RangeError('World terrain exceeds per-cell collision budget.');
    }
    if (meshes.has(id)) removeTriangleMesh(id);
    const cellKeys = new Set(cellBuckets.keys());
    const meshRecord = { id, triangles, cellKeys, surface, grip: safeGrip };
    meshes.set(id, meshRecord);
    for (const [key, indices] of cellBuckets) {
      let bucket = worldCells.get(key);
      if (!bucket) worldCells.set(key, bucket = []);
      for (const triangleIndex of indices) bucket.push({ meshId: id, triangleIndex });
    }
    return () => meshes.get(id) === meshRecord ? removeTriangleMesh(id) : false;
  }

  function sampleHeightfield(field, x, z) {
    const gx = (x - field.originX) / field.spacing;
    const gz = (z - field.originZ) / field.spacing;
    if (gx < 0 || gz < 0 || gx > field.width - 1 || gz > field.height - 1) return null;
    const x0 = Math.min(field.width - 2, Math.floor(gx));
    const z0 = Math.min(field.height - 2, Math.floor(gz));
    const tx = gx - x0, tz = gz - z0;
    const at = (ix, iz) => Number(field.heights[iz * field.width + ix]);
    const h00 = at(x0, z0), h10 = at(x0 + 1, z0), h01 = at(x0, z0 + 1), h11 = at(x0 + 1, z0 + 1);
    const h0 = h00 + (h10 - h00) * tx, h1 = h01 + (h11 - h01) * tx;
    const height = h0 + (h1 - h0) * tz;
    const dx = ((h10 - h00) * (1 - tz) + (h11 - h01) * tz) / field.spacing;
    const dz = ((h01 - h00) * (1 - tx) + (h11 - h10) * tx) / field.spacing;
    const inv = 1 / Math.hypot(dx, 1, dz);
    const gripIndex = z0 * field.width + x0;
    heightfieldSamples++;
    return { height, normal: { x: -dx * inv, y: inv, z: -dz * inv }, grip: field.grips ? (Number.isFinite(Number(field.grips[gripIndex])) ? Math.max(0, Math.min(2, Number(field.grips[gripIndex]))) : 1) : 1, surface: field.surface, contact: true, source: 'heightfield' };
  }

  function sampleTriangle(triangle, x, z) {
    const { a, b, c } = triangle;
    const v0x = b.x - a.x, v0z = b.z - a.z;
    const v1x = c.x - a.x, v1z = c.z - a.z;
    const v2x = x - a.x, v2z = z - a.z;
    const den = v0x * v1z - v1x * v0z;
    if (Math.abs(den) < 1e-9) return null;
    const v = (v2x * v1z - v1x * v2z) / den;
    const w = (v0x * v2z - v2x * v0z) / den;
    const u = 1 - v - w;
    if (u < -1e-6 || v < -1e-6 || w < -1e-6) return null;
    const height = u * a.y + v * b.y + w * c.y;
    const ab = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const ac = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
    let nx = ab.y * ac.z - ab.z * ac.y, ny = ab.z * ac.x - ab.x * ac.z, nz = ab.x * ac.y - ab.y * ac.x;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const inv = 1 / Math.max(1e-9, Math.hypot(nx, ny, nz));
    return { height, normal: { x: nx * inv, y: ny * inv, z: nz * inv }, grip: triangle.grip, surface: triangle.surface, contact: true, source: 'triangle-mesh' };
  }

  function sample(x, z, { minHeight = -Infinity, maxHeight = Infinity } = {}) {
    let best = null;
    for (const field of heightfields.values()) {
      const hit = sampleHeightfield(field, x, z);
      if (hit && hit.height >= minHeight && hit.height <= maxHeight && (!best || hit.height > best.height)) best = hit;
    }
    const key = Math.floor(x / cellSize) + ':' + Math.floor(z / cellSize);
    const bucket = worldCells.get(key);
    if (bucket) for (const reference of bucket) {
        const mesh = meshes.get(reference.meshId);
        if (!mesh) continue;
        const triangle = mesh.triangles[reference.triangleIndex];
        if (x < triangle.minX - 1e-6 || x > triangle.maxX + 1e-6 || z < triangle.minZ - 1e-6 || z > triangle.maxZ + 1e-6) continue;
        triangleTests++;
        const hit = sampleTriangle(triangle, x, z);
        if (hit && hit.height >= minHeight && hit.height <= maxHeight && (!best || hit.height > best.height)) best = hit;
      }
    return best;
  }

  function removeTriangleMesh(id) {
    const mesh = meshes.get(id);
    if (!mesh) return false;
    for (const key of mesh.cellKeys) {
      const bucket = worldCells.get(key);
      if (!bucket) continue;
      const remaining = bucket.filter(reference => reference.meshId !== id);
      if (remaining.length) worldCells.set(key, remaining);
      else worldCells.delete(key);
    }
    meshes.delete(id);
    return true;
  }

  return {
    addHeightfield, addTriangleMesh, sample,
    removeHeightfield: id => heightfields.delete(id),
    removeTriangleMesh,
    clear() { heightfields.clear(); meshes.clear(); worldCells.clear(); triangleTests = 0; heightfieldSamples = 0; },
    diagnostics: () => ({ heightfieldCount: heightfields.size, triangleMeshCount: meshes.size, triangleCount: [...meshes.values()].reduce((n, m) => n + m.triangles.length, 0), indexedWorldCells: worldCells.size, triangleTests, heightfieldSamples, spatialCellSize: cellSize })
  };
}
