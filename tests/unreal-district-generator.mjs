import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const base = 'Unreal/TokyoNightRunUE/';
const script = await readFile(base + 'Scripts/CreateTokyoDistrictBlockout.py', 'utf8');
const docs = await readFile(base + 'Scripts/README.md', 'utf8');

for (const token of [
  'MAP_PACKAGE = "/Game/Maps/TNR_Tokyo_District_Blockout"',
  '/Script/TokyoNightRunUE.TNRProceduralBuilding',
  '/Script/TokyoNightRunUE.TNRArchitecturalDetail',
  'unreal.EditorLevelLibrary.new_level',
  'unreal.EditorLevelLibrary.load_level',
  'unreal.EditorLevelLibrary.save_current_level()',
  'unreal.EditorLoadingAndSavingUtils.save_dirty_packages',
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

console.log('NATIVE TOKYO DISTRICT GENERATOR CONTRACT PASSED (static source contract; Unreal Editor execution still required)');
