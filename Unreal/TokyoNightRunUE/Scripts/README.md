# Unreal Editor automation scripts

## Wet-night test block (UE 5.7)

### Free texture intake

Use the official Poly Haven **Asphalt 05** material (CC0):
https://polyhaven.com/a/asphalt_05

Download the 2K maps for the first test pass to keep iteration light. Place the files in `Saved/TNRAsphalt05/` inside the Unreal project. The importer scans filenames case-insensitively and accepts common extensions (`.jpg`, `.jpeg`, `.png`, `.tif`, `.tiff`, `.exr`) when the Asphalt 05 stem and map role are recognizable:

- Base color: filename contains `diff`, `color`, or `albedo` (preferred alias: `asphalt_05_diff_2k.jpg`)
- DirectX normal: filename contains `nor_dx` or `normal_dx` (preferred alias: `asphalt_05_nor_dx_2k.png`)
- Roughness: filename contains `rough` (preferred alias: `asphalt_05_rough_2k.png`)

When multiple matches exist, the importer prefers 2K and then PNG, and logs a warning if the best candidates remain tied. It deliberately does not treat an OpenGL normal map as DirectX; supply the DirectX normal variant to avoid inverted green-channel detail. Check the Unreal Output Log for `SOURCE MAP FOUND`, `SOURCE MAP NOT FOUND`, and the final `ASPHALT INTAKE REPORT`. A discovered file that fails to import is reported as an error. Missing source maps remain optional and use explicit material fallbacks where available; the log report identifies which maps were actually imported. The two project-authored masks are generated and imported automatically on every run. If you already imported source maps manually, keep their asset names matching the paths below.

| Imported asset path | Source map | UE texture setting |
|---|---|---|
| `/Game/Textures/Asphalt05/T_Asphalt05_BaseColor` | Diffuse / Base Color | sRGB on |
| `/Game/Textures/Asphalt05/T_Asphalt05_Normal_DX` | Normal (DX) | sRGB off; Compression Settings = Normalmap |
| `/Game/Textures/Asphalt05/T_Asphalt05_Roughness` | Rough | sRGB off; Masks / grayscale |
| `/Game/Textures/Asphalt05/T_TNR_PuddleMask` | Authored grayscale mask | sRGB off; Masks / grayscale |
| `/Game/Textures/Asphalt05/T_TNR_TireWearMask` | Authored grayscale mask | sRGB off; Masks / grayscale |

The first three are official Poly Haven source maps. The two TNR masks are generated independently by the script as 512×512 grayscale PNGs: irregular puddle islands with gutter/seam bias, and two broken tire paths. The material samples all five maps with a shared tiled UV coordinate; puddle and tire masks independently influence roughness.

Poly Haven also offers Worn Asphalt and Asphalt Pit Lane as free CC0 alternatives for later variation:
- https://polyhaven.com/a/worn_asphalt
- https://polyhaven.com/a/asphalt_pit_lane

### Generate the small comparison block

1. Build the `TokyoNightRunUEEditor` target in Unreal Engine 5.7 so `TNRHeadlightTestRig` is reflected and loadable.
2. Enable **Python Editor Script Plugin** and **Editor Scripting Utilities**.
3. Download the three 2K source maps into `Saved/TNRAsphalt05/`. The generator imports them when present, generates/imports both TNR masks, and uses fallback albedo/roughness if the source maps are missing.
4. Run `CreateWetNightTestBlock.py` from the Unreal Editor Python console.
5. Inspect `/Game/Materials/M_TNR_WetAsphalt` and `/Game/Maps/TNR_WetNight_Test`; check the material graph, shader compile output and saved level.
6. Press Play and inspect the three road states with the moving headlight rig. Keep camera exposure fixed when comparing dry, damp and puddled surfaces.

### Rerun behavior

The script deletes and recreates only its generated wet-asphalt master material, then removes known test actors by label before rebuilding the level. Do not use the generated master as a parent for unrelated production materials until this workflow is changed to preserve dependencies. The test block remains intentionally small.

The script creates editor assets; it does not run in ordinary CPython. API compatibility and visual output must still be confirmed in the actual UE 5.7 editor. A successful Python syntax check is not an editor compile or a visual test.

## Native Tokyo district blockout (UE 5.7)

This is the first repeatable native city-layout authoring pass. It creates
`/Game/Maps/TNR_Tokyo_District_Blockout` directly in Unreal Editor; it does
not create HTML, a browser scene, or a downloadable build.

1. Build the `TokyoNightRunUEEditor` target with Unreal Engine 5.7.
2. Open the project in the UE 5.7 Editor and enable Python Editor Script Plugin
   and Editor Scripting Utilities.
3. Run `Scripts/CreateTokyoDistrictBlockout.py` from the Unreal Editor Python
   console.
4. Inspect the generated roads, raised sidewalks, central crosswalks, street
   lights, vending-machine/sign silhouettes, four hollow faceted polygon planters, and the four city blocks.
5. Check that all 16 procedural buildings compile their 8-, 10-, 12-, 16-, 20-
   and 24-sided footprints, floor counts, balconies, and rooftop polygon detail.
6. Press Play and verify the native vehicle spawns at
   `TNR_NativeVehicleStart`; inspect collision, road alignment, lighting,
   streaming and frame time before expanding the blockout.

The generator is deterministic and idempotent: it tags its own actors, removes
only actors carrying that tag when rerun, and saves the level and generated
packages. It intentionally creates a **blockout** with engine primitive road
and street-furniture meshes. It is not final photorealistic art, does not
generate a World Partition container, and does not satisfy the shipping map
gate `Content/Maps/TNR_Tokyo_WP.umap`. Convert/expand it into the production
World Partition map in the UE Editor, replace placeholder primitives with
licensed PBR assets, and visually inspect the result before attempting a
Shipping package. The Node regression checks validate the authoring contract,
not Unreal Python API execution or visual output.


### District batching and alignment pass

The district generator uses the native `ATNRStaticMeshBatch` actor to place repeated cube/cylinder props through one Hierarchical Instanced Static Mesh component per source mesh. Lane dashes, crosswalk bars, lamp poles/arms, vending-machine silhouettes and store signs no longer each require their own actor. The batch actor has no tick and its decorative instances have collision disabled; interactive props must remain separate actors or use a dedicated collision-enabled batch.

Road slabs now have their top surface at world Z=0; lane markings and crosswalk bars sit just above that surface. Crosswalks are positioned inside the carriageway rather than on the sidewalk. Lamp poles are placed on the generated sidewalk corridors and their cylinder bases are grounded using the engine cylinder's half-height. Missing required meshes/classes are validated before the script clears the previous generated pass, preventing a missing dependency from wiping a previously generated layout.

These are source-level/editor-authoring improvements. The editor script still needs to be executed in Unreal Engine 5.7, then inspected for component registration, instance placement, collision, lighting, map save and runtime frame time. The Node regression test checks source contracts only; it is not an Unreal compile or visual verification.


### Faceted balcony support geometry

Selected long facade bays now receive paired eight-sided balcony support piers. Each pier is generated directly into the building trim mesh, bounded to the balcony span, set back beneath the front rail, and extended down into the storey below. This adds structural depth without spawning actors, adding runtime ticks, or expanding the single convex building collision hull. The geometry regression suite includes the default building's added polygon-quad budget and source checks for the support placement.


### Stepped polygon base plinth

The procedural building now has a two-tier faceted base plinth. Two nested contours at 1.035× and 1.018× the footprint create distinct vertical faces and annular ledges at 28 cm and 56 cm. The base is real trim-mesh geometry, follows every supported chamfered footprint, and adds 80 quads to the default ten-sided building. Regression checks assert both tier construction and the added topology budget.
