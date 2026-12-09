# Unreal Editor automation scripts

## Create the wet-night test block

1. Build the `TokyoNightRunUEEditor` target in Unreal Engine 5.7 so the new `TNRHeadlightTestRig` class is reflected and loadable.
2. Open the project in Unreal Editor and enable **Python Editor Script Plugin** and **Editor Scripting Utilities**.
3. Open the Python console (or run the script from an Editor Utility) and execute `CreateWetNightTestBlock.py`.
4. Inspect `/Game/Materials/M_TNR_WetAsphalt` and `/Game/Maps/TNR_WetNight_Test`. Confirm the material graph compiles and the map saves.
5. Press Play. The headlight rig should traverse the road sample lanes; inspect the fixed camera and viewport.
6. Replace the placeholder constant albedo with free PBR asphalt textures and add authored puddle/tire-path masks before treating the material as production-ready.

The script uses engine basic-shape meshes and editor-generated assets; it does not download or bundle third-party paid content. The generated block is a greybox test fixture, not a finished Japanese street scene. Editor Python API names can vary across UE point releases, so validate the script in UE 5.7 and address any reported API mismatch before accepting the generated assets.
