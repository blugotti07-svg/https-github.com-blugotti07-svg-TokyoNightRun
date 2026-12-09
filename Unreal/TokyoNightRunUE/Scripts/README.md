# Unreal Editor automation scripts

## Wet-night test block (UE 5.7)

### Free texture intake

Use the official Poly Haven **Asphalt 05** material (CC0):
https://polyhaven.com/a/asphalt_05

Download the 2K maps for the first test pass to keep iteration light. Place the downloaded files in `Saved/TNRAsphalt05/` inside the Unreal project using these filenames:

- `asphalt_05_diff_2k.jpg` (or `.png`)
- `asphalt_05_nor_dx_2k.png` (or `.jpg`)
- `asphalt_05_rough_2k.png` (or `.jpg`)

The generator imports any of these files it finds and applies the appropriate sRGB/compression settings. The two project-authored masks are generated and imported automatically on every run. If you already imported the source maps manually, keep their asset names matching the paths below.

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
