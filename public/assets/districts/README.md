# District GLB source assets for Unreal migration

These GLB bundles are retained as source geometry for import into the native Unreal Engine 5.7 project. They are **not** a public web asset library, are not loaded by a browser game, and are not copied into a browser distribution.

The 16 district folders contain four regional mesh variants reused across the district set. Before use in Unreal, import the source GLBs into a staging folder, inspect scale/orientation/materials, create Nanite-ready render meshes where appropriate, and author separate simplified collision meshes. Do not assume a GLB is production-ready or that it already exists as a UE `.uasset`.

The old Three.js manifest remains as migration metadata only. Unreal World Partition/Data Layers and native asset references are the runtime authority.

Validation: `npm run test:assets` checks each GLB header, embedded JSON, mesh accessors, file presence and migration-manifest coverage. It does not prove Unreal import or visual correctness.
