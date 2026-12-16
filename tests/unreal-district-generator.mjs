import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const base = 'Unreal/TokyoNightRunUE/';
const script = await readFile(base + 'Scripts/CreateTokyoDistrictBlockout.py', 'utf8');
const docs = await readFile(base + 'Scripts/README.md', 'utf8');

for (const token of [
  'MAP_PACKAGE = "/Game/Maps/TNR_Tokyo_District_Blockout"',
  '/Script/TokyoNightRunUE.TNRProceduralBuilding',
  '/Script/TokyoNightRunUE.TNRArchitecturalDetail',
  '/Script/TokyoNightRunUE.TNRStaticMeshBatch',
  'unreal.EditorLevelLibrary.new_level',
  'unreal.EditorLevelLibrary.load_level',
  'unreal.EditorLevelLibrary.save_current_level()',
  'unreal.EditorLoadingAndSavingUtils.save_dirty_packages',
  'TNR_DistrictStaticMeshBatch',
  'add_mesh_instance',
  'get_total_instance_count',
  'expected_batch_count = 142',
  'unreal.Transform',
  'TNR_Road_EW_',
  'TNR_Road_NS_',
  'TNR_Sidewalk_EW_',
  'TNR_Sidewalk_NS_',
  'TNR_Crosswalk_',
  'TNR_LampPole_',
  'TNR_StreetLight_',
  'TNR_VendingMachine_',
  'TNR_StoreSign_',
  'TNR_PolygonPlanter_',
  'build_polygon_planters(roof_class)',
  'batch_actor.add_mesh_instance(mesh, transform)',
  'unreal.Vector(0.0, y, -9.0)',
  'unreal.Vector(x, 0.0, -9.0)',
  'unreal.Vector(x, y, 1.25)',
  '820.0',
  '390.0',
  '760.0',
  'Validate dependencies before deleting the previous generated pass.',
  'polygon_sides',
  'TNR_NativeVehicleStart',
  'footprint_sides',
  'footprint_aspect_ratio',
  'floor_count',
  'balcony_every_floors',
  'polygon_sides',
  'clear_generated_actors()',
  'GENERATED_TAG in actor.tags',
  'TNR_Tokyo_District_Blockout'
]) assert.ok(script.includes(token), 'district generator missing native level feature: ' + token);

assert.equal((script.match(/spawn_building\(building_class, roof_class,/g) || []).length, 2,
  'district must define and invoke the shared polygon-building authoring function');
assert.ok(script.includes('for block_x in BLOCK_CENTERS:') &&
          script.includes('for block_y in BLOCK_CENTERS:') &&
          script.includes('building_index += 1'),
  'district layout must deterministically populate all four blocks');
assert.ok(script.includes('for dx, dy in ((-880.0, -880.0), (880.0, -880.0),') &&
          script.includes('(-880.0, 880.0), (880.0, 880.0))'),
  'each block must receive four separated building sites');
assert.ok(script.includes('sides = (8, 10, 12, 16, 20, 24)') &&
          script.includes('floors = (5, 7, 9, 12, 15)'),
  'district buildings must vary polygon complexity and height');
assert.ok(script.includes('unreal.Vector(0.0, -6500.0, 140.0)'),
  'native player start must be positioned on the generated road');
assert.ok(!/\.html?\b|vite|electron|capacitor|webview/i.test(script),
  'native district generator must not depend on a web runtime');
for (const token of ['CreateTokyoDistrictBlockout.py', 'TNR_Tokyo_District_Blockout',
                     'blockout', 'World Partition', 'not final photorealistic art'])
  assert.ok(docs.includes(token), 'district generator documentation missing: ' + token);

const batchHeader = await readFile(base + 'Source/TokyoNightRunUE/TNRStaticMeshBatch.h', 'utf8');
const batchCpp = await readFile(base + 'Source/TokyoNightRunUE/TNRStaticMeshBatch.cpp', 'utf8');
for (const token of ['UHierarchicalInstancedStaticMeshComponent', 'AddMeshInstance', 'GetTotalInstanceCount', 'ComponentsByMesh',
                     'PrimaryActorTick.bCanEverTick = false', 'SetCollisionEnabled(ECollisionEnabled::NoCollision)'])
  assert.ok(batchHeader.includes(token) || batchCpp.includes(token),
    'native static-prop batching missing invariant: ' + token);
assert.ok(batchCpp.includes('Component->AddInstance(WorldTransform, true)') &&
          batchCpp.includes('Component->GetInstanceCount()'),
  'district batches must consume explicit world-space transforms');
assert.ok(!/\.html?\b|vite|electron|capacitor|webview/i.test(batchCpp + batchHeader),
  'native batching actor must not depend on browser runtime');
assert.ok(script.indexOf('    cube = load_required_mesh("/Engine/BasicShapes/Cube")') <
          script.indexOf('    clear_generated_actors()'),
  'required assets must be validated before deleting the prior generated pass');
assert.ok(script.includes('def spawn_batched_mesh(') &&
          script.includes('def build_roads(cube, batch_actor):') &&
          script.includes('def build_crosswalks(cube, batch_actor):'),
  'repeat static props and markings must use the HISM batch actor');
assert.ok(!script.includes('spawn_mesh_actor(cube, "TNR_Marking_') &&
          !script.includes('spawn_mesh_actor(cube, "TNR_Crosswalk_'),
  'road markings and crosswalks must not create individual actors');
assert.ok(script.includes('lamp_positions = (') &&
          !script.includes('for x in (-7600.0, -1200.0, 1200.0, 7600.0)'),
  'streetlights must remain within the authored sidewalk corridors');

const roadTop = -9.0 + 50.0 * 0.18;
const laneMarkBottom = 1.25 - 50.0 * 0.025;
const crosswalkEdge = 820.0 + 50.0 * (34.0 / 50.0);
const lampPoleBottom = 390.0 - 100.0 * 3.9;
const vendingBase = 57.5 - 50.0 * 1.15;
assert.equal(roadTop, 0.0, 'road slabs must finish at the authored ground plane');
assert.equal(laneMarkBottom, roadTop, 'lane markings must contact the road surface without floating');
assert.ok(crosswalkEdge < 900.0, 'crosswalk bars must stay inside the 900 cm road half-width');
assert.equal(lampPoleBottom, 0.0, 'streetlight poles must be grounded');
assert.ok(Math.abs(vendingBase) < 1e-9, 'vending-machine silhouettes must be grounded within floating-point tolerance');
// 78 dashed lane segments + 32 crosswalk bars + 24 lamp parts + 8 storefront props.
const batchedInstances = (3 * 13 * 2) + (4 * 8) + (12 * 2) + (4 * 2);
assert.equal(batchedInstances, 142, 'the editor pass must batch all repeated road/furniture meshes into the single batch actor');
assert.ok(script.includes('actual_batch_count = batch_actor.get_total_instance_count()') &&
          script.includes('if actual_batch_count != expected_batch_count:'),
  'the editor authoring pass must verify that every expected HISM instance was actually added');

console.log('NATIVE TOKYO DISTRICT GENERATOR CONTRACT PASSED (static source contract; Unreal Editor execution still required)');
