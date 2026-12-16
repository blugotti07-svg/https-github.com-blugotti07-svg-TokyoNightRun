# Blender source geometry pipeline

This folder contains deterministic source-generation tooling for the Unreal-native Tokyo streetscape. It creates editable, bevelled hard-surface geometry and exports an FBX for import into Unreal Engine 5.7.

## Generate the first asset batch

1. Install Blender 3.6 or newer on the content-authoring workstation.
2. Open a terminal in this folder.
3. Run:

   ```powershell
   blender --background --python generate_tokyo_modular_assets.py
   ```

4. The script creates `TNR_Tokyo_Modular_Assets.fbx` in the current Blender project directory (when run from a saved .blend) or the resolved Blender working directory.
5. Import the FBX into Unreal under a source-controlled content path such as `Content/Environment/Source/TokyoModular`.

The batch contains three different building massing/facade variants, recessed glazing, mullions, sills, balconies, rooftop HVAC and access housings, a road section with lane markings, curbs, sidewalk, drain and manhole detail, plus a utility pole, crossarm, insulators and sagging overhead cable curves.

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

The script is a reproducible geometry source generator, not a completed city map and not a packaged game. It has been syntax-checked with Python, but it must still be executed in Blender and its FBX inspected/imported in Unreal Editor. No claim of a generated FBX, successful UE import, final visual quality or gameplay readiness is made until those steps are performed.
