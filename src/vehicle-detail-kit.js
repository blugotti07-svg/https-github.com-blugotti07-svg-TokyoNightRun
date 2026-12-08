import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Shared, clone-safe vehicle completion kit.
 * Merges detail parts by material into eight meshes per vehicle so realistic
 * interiors and underbodies do not create dozens of draw calls on mobile.
 */
const geometryCaches = new WeakMap();
const materialCaches = new WeakMap();

function getCaches(THREE) {
  let geometries = geometryCaches.get(THREE);
  if (!geometries) {
    geometries = new Map();
    geometryCaches.set(THREE, geometries);
  }
  let materials = materialCaches.get(THREE);
  if (!materials) {
    materials = {
      undertray: new THREE.MeshStandardMaterial({ color: 0x111820, metalness: 0.48, roughness: 0.72 }),
      alloy: new THREE.MeshStandardMaterial({ color: 0x66727e, metalness: 0.86, roughness: 0.34 }),
      exhaust: new THREE.MeshStandardMaterial({ color: 0x78828b, metalness: 0.94, roughness: 0.26 }),
      interior: new THREE.MeshStandardMaterial({ color: 0x171d27, metalness: 0.12, roughness: 0.86 }),
      seat: new THREE.MeshStandardMaterial({ color: 0x252b35, metalness: 0.06, roughness: 0.91 }),
      stitch: new THREE.MeshStandardMaterial({ color: 0x9d304b, metalness: 0.18, roughness: 0.74 }),
      screen: new THREE.MeshStandardMaterial({ color: 0x102d3a, emissive: 0x087a9b, emissiveIntensity: 0.8, metalness: 0.12, roughness: 0.28 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0b1119, metalness: 0.38, roughness: 0.42 })
    };
    materialCaches.set(THREE, materials);
  }
  return { geometries, materials };
}

export function addVehicleDetailKit(THREE, vehicle, {
  width = 1.82,
  length = 3.68,
  floorY = 0.48,
  cabinY = 0.82,
  seatZ = 0.18,
  detailLevel = 'full'
} = {}) {
  if (!THREE || !vehicle?.add) return null;
  if (vehicle.userData.vehicleDetailKit) return vehicle.children.find(child => child.userData.vehicleDetailKit) || null;

  const { geometries, materials } = getCaches(THREE);
  const kit = new THREE.Group();
  kit.name = 'TNR structural underbody and cabin';
  kit.userData.vehicleDetailKit = true;
  const parts = [];
  const geometry = (kind, dimensions, create) => {
    const key = kind + ':' + dimensions.join(',');
    if (!geometries.has(key)) geometries.set(key, create());
    return geometries.get(key);
  };
  const box = (w, h, d) => geometry('box', [w, h, d], () => new THREE.BoxGeometry(w, h, d));
  const cylinder = (r1, r2, h, radial) => geometry('cylinder', [r1, r2, h, radial], () => new THREE.CylinderGeometry(r1, r2, h, radial));
  const torus = (r, tube, radial, tubular) => geometry('torus', [r, tube, radial, tubular], () => new THREE.TorusGeometry(r, tube, radial, tubular));
  const transform = new THREE.Object3D();
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, scale = null) => {
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz);
    transform.scale.set(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
    transform.updateMatrix();
    parts.push({ geometry: geo, material: mat, matrix: transform.matrix.clone() });
  };

  // Structural underside: floor pan, crossmembers, transmission tunnel, sump and exhaust.
  add(box(width * 0.78, 0.105, length * 0.82), materials.undertray, 0, 0.285, 0);
  add(box(width * 0.84, 0.095, 0.16), materials.alloy, 0, 0.235, -length * 0.31);
  add(box(width * 0.84, 0.095, 0.16), materials.alloy, 0, 0.235, length * 0.31);
  add(box(0.24, 0.12, length * 0.55), materials.undertray, 0, 0.345, 0.02);
  add(box(0.62, 0.12, 0.48), materials.alloy, 0, 0.205, -length * 0.34);
  add(cylinder(0.052, 0.052, length * 0.62, 12), materials.exhaust, width * 0.2, 0.245, 0.05, Math.PI / 2);
  add(cylinder(0.105, 0.105, 0.38, 16), materials.exhaust, width * 0.2, 0.25, length * 0.34, Math.PI / 2);
  for (const side of [-1, 1]) {
    add(box(0.12, 0.16, length * 0.68), materials.undertray, side * width * 0.37, 0.31, 0);
    add(box(0.16, 0.09, 0.34), materials.alloy, side * width * 0.31, 0.23, -length * 0.34);
  }

  // Cabin floor and two bucket seats with cushions, backs, headrests and stitching.
  add(box(width * 0.72, 0.065, length * 0.52), materials.interior, 0, floorY, 0.18);
  for (const side of [-1, 1]) {
    const x = side * width * 0.205;
    add(box(0.39, 0.12, 0.48), materials.seat, x, cabinY - 0.16, seatZ + 0.12);
    add(box(0.39, 0.48, 0.15), materials.seat, x, cabinY + 0.105, seatZ - 0.075, -0.12);
    add(box(0.245, 0.19, 0.13), materials.seat, x, cabinY + 0.42, seatZ - 0.19);
    add(box(0.29, 0.018, 0.018), materials.stitch, x, cabinY + 0.12, seatZ - 0.006);
    add(box(0.035, 0.34, 0.045), materials.stitch, x - 0.16, cabinY + 0.11, seatZ - 0.07);
    add(box(0.035, 0.34, 0.045), materials.stitch, x + 0.16, cabinY + 0.11, seatZ - 0.07);
  }

  // Dashboard, instrument binnacle, center display/console, shifter, pedals and wheel.
  add(box(width * 0.78, 0.16, 0.22), materials.interior, 0, cabinY + 0.18, -length * 0.245);
  add(box(0.58, 0.13, 0.12), materials.glass, 0, cabinY + 0.265, -length * 0.25);
  add(box(0.34, 0.16, 0.035), materials.screen, 0, cabinY + 0.19, -length * 0.205);
  add(box(0.27, 0.13, 0.58), materials.interior, 0, cabinY - 0.025, 0.16);
  add(box(0.17, 0.1, 0.2), materials.alloy, 0, cabinY + 0.045, 0.02);
  add(box(0.09, 0.17, 0.08), materials.interior, 0, cabinY - 0.03, -length * 0.15);
  add(box(0.12, 0.035, 0.12), materials.alloy, 0, cabinY + 0.055, -length * 0.15);
  add(torus(0.16, 0.018, 8, 28), materials.alloy, 0, cabinY + 0.105, -length * 0.205);
  add(cylinder(0.035, 0.035, 0.24, 10), materials.alloy, 0, cabinY + 0.015, -length * 0.205, -0.72);
  for (const side of [-1, 1]) {
    add(box(0.055, 0.29, length * 0.4), materials.interior, side * width * 0.39, cabinY - 0.015, 0.12);
    add(box(0.08, 0.055, 0.12), materials.alloy, side * width * 0.39, cabinY + 0.12, 0.12);
    add(box(0.13, 0.045, 0.12), materials.glass, side * width * 0.39, cabinY - 0.055, seatZ + 0.32);
  }

  // Merge all components by material: eight draw calls instead of one per part.
  const profileKey = [width, length, floorY, cabinY, seatZ].map(value => Number(value).toFixed(4)).join(',');
  for (const [materialName, material] of Object.entries(materials)) {
    const mergedKey = 'vehicle-detail-kit:' + profileKey + ':' + materialName;
    let merged = geometries.get(mergedKey);
    if (!merged) {
      const pieces = parts.filter(part => part.material === material).map(part => part.geometry.clone().applyMatrix4(part.matrix));
      if (!pieces.length) continue;
      merged = mergeGeometries(pieces, false);
      pieces.forEach(piece => piece.dispose());
      if (!merged) throw new Error('TOKYO NIGHT RUN: failed to merge vehicle detail geometry for ' + materialName);
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      geometries.set(mergedKey, merged);
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.lodDetail = true;
    mesh.userData.vehicleDetail = true;
    kit.add(mesh);
  }

  vehicle.add(kit);
  vehicle.userData.vehicleDetailKit = true;
  vehicle.userData.vehicleDetailKitVersion = 2;
  vehicle.userData.vehicleDetailMeshCount = kit.children.length;
  kit.userData.vehicleDetailKit = true;
  kit.userData.drawCallBudget = kit.children.length;
  vehicle.userData.vehicleDetailLevel = detailLevel;
  return kit;
}
