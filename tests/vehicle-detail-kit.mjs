import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addVehicleDetailKit } from '../src/vehicle-detail-kit.js';

const vehicle = new THREE.Group();
const kit = addVehicleDetailKit(THREE, vehicle, {
  width: 1.82,
  length: 3.68,
  floorY: 0.5,
  cabinY: 0.84,
  seatZ: 0.16
});

assert.ok(kit, 'vehicle detail kit should be created');
assert.equal(kit.name, 'TNR structural underbody and cabin');
assert.equal(vehicle.userData.vehicleDetailKit, true, 'kit should be registered on the vehicle');

const meshes = [];
kit.traverse(object => {
  if (object.isMesh) meshes.push(object);
});
assert.equal(meshes.length, 8, 'vehicle details should be merged into eight material batches to protect draw-call budgets');
assert.ok(meshes.every(mesh => mesh.userData.lodDetail && mesh.userData.vehicleDetail), 'all added detail must participate in vehicle LOD');
assert.ok(meshes.some(mesh => mesh.geometry.boundingBox.min.y < 0.35), 'structural underbody should exist below the cabin floor');
assert.ok(meshes.some(mesh => mesh.geometry.boundingBox.max.y > 1.05), 'upper cabin details should be visible through the glass');
assert.equal(addVehicleDetailKit(THREE, vehicle), kit, 'repeated initialization must be idempotent');
assert.equal(vehicle.children.filter(child => child.userData.vehicleDetailKit).length, 1, 'only one detail kit may be attached');
const clone = vehicle.clone(true);
assert.equal(clone.userData.vehicleDetailKit, true, 'vehicle detail metadata must remain clone-safe for ambient meet display cars');
assert.ok(clone.children.some(child => child.userData.vehicleDetailKit), 'cloned meet cars must retain their detailed cabin and underbody');

console.log(`Vehicle detail kit passed: ${meshes.length} shared-geometry detail meshes, idempotent initialization.`);
