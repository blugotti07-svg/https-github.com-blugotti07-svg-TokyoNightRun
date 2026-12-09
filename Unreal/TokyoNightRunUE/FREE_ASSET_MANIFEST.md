# Tokyo Night Run — free asset acquisition manifest

**Budget rule:** free assets only. No paid Fab packs, paid source kits, subscriptions, or assets with unclear redistribution rights.

This is an acquisition plan, not a claim that assets have already been downloaded or imported. Record each exact source, version, license and file hash before adding third-party files.

## City architecture and streets

| Source | Intended use | License and integration decision |
|---|---|---|
| [Quaternius Downtown City MegaKit](https://quaternius.com/packs/downtowncitymegakit.html) | Modular buildings, street pieces and storefront blockout | Creator page identifies CC0 and 300+ models, but says only 60–70% of the pack is free. Use only the free download portion. It is described as Boston/NYC-style, so rebuild facades, signs, rooflines and materials for Japan. |
| [Kenney City Kit Roads](https://kenney.nl/assets/city-kit-roads) | Road segments, intersections, sidewalks and traffic-control blockout | Creator page identifies CC0. Use as layout geometry; author Japanese lane arrows, stop lines, crosswalks, curb paint and signage separately. |
| [Kenney City Kit Commercial](https://kenney.nl/assets/city-kit-commercial) | Commercial building massing and skyline variation | Creator page identifies CC0. Use selectively as structure; rebuild facade materials and details for contemporary Japanese districts. |
| [Kenney City Kit Industrial](https://kenney.nl/assets/city-kit-industrial) | Warehouse, docks and industrial outskirts | Creator page identifies CC0. Use as industrial foundations with custom Japanese props and materials. |

## Surface materials

| Source | Intended use | License and integration decision |
|---|---|---|
| [Poly Haven license](https://polyhaven.com/license) | Asphalt, concrete, brick, metal, pavement and HDRIs | Poly Haven states all assets are CC0. Select individual assets at suitable resolution and build UE material instances with platform-specific texture sizes. |
| [Asphalt 05](https://polyhaven.com/a/asphalt_05) | Weathered road candidate | CC0 stated on asset page; inspect scale and roughness before use. |
| [Concrete](https://polyhaven.com/a/concrete) | Sidewalks, retaining walls and building concrete | CC0 stated on asset page; create tiling variants and avoid visible repetition. |

## Vehicle mesh candidates — not production-approved

- [JDM and drift car CC0 collection](https://mint.gg/free-3d-models/collection/jdm-and-drift-cars) lists seven generic Japanese-inspired vehicles as CC0 GLB models, roughly 18k–20k triangles each.
- These are single GLB presentation meshes, not verified Chaos Vehicles. The collection description does not establish a skeletal rig, wheel pivots, suspension, steering animation, interior detail, collision setup or Unreal physics assets.
- Treat them as visual donor meshes only until each individual model page and downloaded file is inspected. Do not connect them to the garage as drivable vehicles merely because a GLB imports.
- Verify each candidate's individual license, mesh separation, transforms, scale, wheel geometry, UVs, materials, normals and hidden geometry. Build a separate wheel set, collision primitives, skeletal rig/physics asset, four Chaos wheel classes and torque curve in Unreal.
- If no free hero-car mesh passes inspection, create original vehicle meshes in Blender rather than substituting low-poly toy cars or an unrigged static model.

## Intake checks

For every downloaded asset, record creator and exact source page; license snapshot and pack-level limitations; filename, version/date and SHA-256; source format and import settings; triangle/material counts and texture dimensions; collision strategy, Nanite/LOD suitability and mobile fallback; and commercial distribution approval.

Do not commit large binary packs to Git history by default. Check repository limits and license terms before using Git LFS or an external asset cache. Keep generated Unreal .uasset and .umap content in the project only after import and validation in UE 5.7.

## UE 5.7 integration order

1. Import one free road kit and a small building set; verify scale, pivots, materials and collision.
2. Create a representative street block with Japanese road markings, storefront signage, rooftop equipment, utility poles, vending machines and district-specific facade variants.
3. Import and inspect one candidate vehicle mesh; decide whether it can be rigged to Chaos or must be rebuilt.
4. Build one complete playable car Blueprint with wheel animation, collision, suspension, steering, braking and damage hooks.
5. Connect garage preview and selection to actual vehicle assets only after the vehicle Blueprint can spawn and drive.
6. Expand the district kit and World Partition map only after the representative block and vehicle pass editor tests.

## Acceptance criteria

- No paid or unclear-license assets.
- No unrigged static mesh presented as a fully drivable car.
- No placeholder garage selection presented as a working vehicle swap.
- No claim of UE 5.7 import, compile, visual quality or device performance until verified in the editor and on target hardware.