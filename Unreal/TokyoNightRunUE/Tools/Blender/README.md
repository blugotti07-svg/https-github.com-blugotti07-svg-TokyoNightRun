# Blender source geometry pipeline

This folder contains deterministic source-generation tooling for the Unreal-native Tokyo streetscape. It creates editable, bevelled hard-surface geometry and exports an FBX for import into Unreal Engine 5.7.

## Generate the first asset batch

1. Install Blender 3.6 or newer on the content-authoring workstation.
2. Open a terminal in this folder.
3. Run:

   ```powershell
   blender --background --python generate_tokyo_modular_assets.py
   ```

4. The script creates `TNR_Tokyo_Modular_Assets.fbx` and `TNR_Tokyo_Modular_Assets.manifest.json` in the current working directory. The FBX manifest records the Blender version, file hash, asset bounds, polygon/vertex counts and material slots.
5. Import the FBX into Unreal under a source-controlled content path such as `Content/Environment/Source/TokyoModular`.

The batch contains three different building massing/facade variants, recessed glazing, mullions, sills, balconies, folded polygon storefront awnings, ribbed rooftop water tanks, faceted octagonal exhaust stacks, rooftop HVAC and access housings, a road section with lane markings, curbs, sidewalk, drain and manhole detail, plus a utility pole, crossarm, insulators and three sagging overhead cable curves. The editable curves are converted to beveled mesh geometry for FBX export because Blender 4.x's FBX exporter does not accept `CURVE` in its `object_types` option. Mesh-based modules are batched into multi-material meshes to reduce actor/draw-submission overhead; cable curves remain editable source curves.

## Automated source-geometry QA

The generator performs pre-export assertions for required modules, mesh polygon counts, non-degenerate dimensions, high-detail facade geometry and all three cable curves. It writes a SHA-256 manifest beside the FBX. CI installs Blender, runs the generator headlessly, re-imports the FBX into a clean scene, and verifies the five principal meshes and aggregate polygon count. The FBX and manifest are uploaded as a 30-day CI artifact for inspection. This verifies source geometry generation and FBX round-trip only; it does not replace Unreal import, collision, material, Nanite/LOD, World Partition or in-game visual QA.

## Geometry policy

- These are art-source render meshes. Do not use their bevelled render geometry as vehicle collision.
- Author simple, stable collision separately in Unreal: road/sidewalk collision slabs, convex building blockers, and simple pole/prop collision.
- Use Nanite selectively for suitable static architectural meshes. Keep small moving props and platform-constrained assets on conventional LODs.
- Build HLODs for district-scale distant architecture and use instancing for repeated street furniture.
- Create UVs/lightmap UVs and material instances as part of the UE import/asset-prep pass. The generator assigns simple source materials; it is not a final texture-baking pipeline.
- Validate scale, pivots, normals, collision, LODs, draw calls and GPU memory in Unreal before adding assets to a streamed district.
- Preserve separate asset groups when splitting the FBX into individual UE assets. Do not combine all buildings into one indivisible world mesh.

## Visual QA checklist

- Inspect silhouette and bevel shading under neutral studio lighting.
- Check window recess depth and avoid z-fighting between facade, glass and mullions.
- Check cable curvature and pole span placement.
- Verify road paint and drain/manhole details do not create collision snags.
- Drive over the imported road section at low and high speed.
- Check LOD transitions and HLOD silhouette from a moving vehicle camera.
- Compare PC Ultimate and mobile LOD/material variants.

## Scope and limitations

The script is a reproducible geometry source generator, not a completed city map and not a packaged game. CI now executes it in Blender and validates a clean-scene FBX re-import. Unreal import, material setup, collision, Nanite/LOD/HLOD configuration, World Partition placement and in-game visual/gameplay inspection remain separate required gates.
