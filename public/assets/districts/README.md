# District GLB bundles

The browser prototype now exposes a bounded GLB loader through `createOpenWorld(..., { districtAssetManifests })` and `openWorld.registerDistrictAssets(districtId, manifest)`.

Each manifest entry describes one real GLB bundle:

- `id`: stable asset identifier within the district.
- `url`: path to a GLB served by Vite's public folder or a trusted CDN.
- `estimatedBytes`: conservative decoded-resident estimate used by the memory budget.
- `position`: world-space `{ x, y, z }` placement in metres.
- `collision: true`: opt into triangle-mesh collision extraction. Use a simplified collision mesh, not the high-poly render mesh.
- `surface` and `grip`: optional surface classification and friction scalar.

Example:

```json
{
  "assets": [
    {
      "id": "shinjuku-block-01",
      "url": "/assets/districts/shinjuku/block-01.glb",
      "estimatedBytes": 12582912,
      "position": { "x": 0, "y": 0, "z": -200 },
      "collision": true,
      "surface": "district-asphalt",
      "grip": 0.96
    }
  ]
}
```

The loader prioritizes assets by distance, caps concurrent requests, enforces an estimated decoded-memory budget, caches shared GLBs by URL and unloads district render/collision instances together. Network requests already in flight may finish after cancellation; stale results are prevented from attaching to the world.

**Current content status:** this directory is a manifest specification. The game still uses procedural district geometry until actual optimized GLB bundles are authored and added.
