# Tokyo Night Run UE 5.7 foundation

This is a source-controlled Unreal Engine 5.7 C++ project foundation alongside the existing Three.js/Vite prototype.

## Included

- UE 5.7 project descriptor and Game/Editor targets.
- PCG and Chaos Vehicles plugins enabled.
- C++ game mode and an asset-agnostic `AWheeledVehiclePawn` base with throttle, steering, brake and handbrake bindings.
- Physics sub-stepping, async loading, Lumen GI/reflections and Virtual Shadow Maps defaults.

## First editor setup

1. Open `TokyoNightRunUE.uproject` in Unreal Engine 5.7 and allow C++ modules to compile.
2. Create a World Partition map (File > New Level > Open World) and save it as `/Game/Maps/TNR_Tokyo_WP`. World Partition is a per-world setting; the project descriptor alone cannot convert an existing map.
3. In World Settings, verify World Partition streaming is enabled. Set an appropriate Runtime Hash (start with Runtime Spatial Hash) and tune grid size/Loading Range for the district scale.
4. Create Data Layers for district content (for example Shibuya, Shinjuku, Akihabara, docks and outskirts). Keep road collision and essential navigation in always-loaded or appropriately prioritized layers.
5. Create PCG graphs for building parcels, storefronts, lamps, signs, foliage and street clutter. Use partitioned PCG generation and assign generated actors to the matching Data Layer and HLOD layer. Enable collision generation for buildings and other drivable blockers.
6. Create a vehicle Blueprint derived from `TNRVehiclePawn`. Assign a skeletal vehicle mesh, physics asset, four wheel classes, axle positions, torque curve and wheel animation blueprint. Configure the legacy input mappings in Project Settings or replace them with Enhanced Input assets.
7. Set the new World Partition map as the editor startup map and test streaming with the World Partition window before importing the complete city.

## Asset migration contract

- Keep render meshes and collision meshes separate; use simplified convex collision for buildings and authored road/terrain collision.
- Use Nanite for suitable static architecture, not as a substitute for collision.
- Use HLOD for distant building groups and data layers for district lifecycle.
- Keep high-detail hero cars and near-field traffic out of broad PCG scatter graphs.
- Profile GPU memory, texture streaming pool, actor count, physics bodies and Chaos vehicle traces per district.

## Validation status

The scaffold is committed as source only. It has not been compiled in Unreal Editor in this environment. PCG graphs, World Partition map assets, vehicle skeletal meshes, physics assets, wheel Blueprints and torque curves must be authored/imported in the UE 5.7 editor; they are not fabricated as text files.
