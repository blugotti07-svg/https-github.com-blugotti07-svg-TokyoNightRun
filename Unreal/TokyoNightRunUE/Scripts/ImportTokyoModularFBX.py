"""Import the generated Tokyo FBX batch into Unreal as separate static meshes.

Run from the Unreal Editor Python environment after placing the generated FBX at
Saved/TNR_Tokyo_Modular_Assets.fbx, or set TNR_SOURCE_FBX to an explicit path.
This is an import step only: it does not create a playable World Partition map,
materials, production collision, LODs, Nanite settings, or lighting.
"""
from __future__ import annotations

import json
import os
from pathlib import Path

import unreal


DESTINATION = "/Game/TokyoNightRun/Environment/SourceBatch"
REPORT_NAME = "TNR_Import_Report.json"


def log(message: str) -> None:
    unreal.log("[TNR FBX Import] " + str(message))


def set_if_supported(obj, property_name: str, value) -> bool:
    """Set a reflected property only when this engine build exposes it."""
    try:
        if hasattr(obj, property_name):
            obj.set_editor_property(property_name, value)
            return True
    except Exception as exc:  # keep the report explicit about version differences
        log("Could not set {}: {}".format(property_name, exc))
    return False


def main() -> int:
    project_dir = Path(unreal.Paths.project_dir())
    source_path = Path(os.environ.get(
        "TNR_SOURCE_FBX",
        str(project_dir / "Saved" / "TNR_Tokyo_Modular_Assets.fbx"),
    )).expanduser().resolve()
    report_path = Path(os.environ.get(
        "TNR_IMPORT_REPORT",
        str(project_dir / "Saved" / REPORT_NAME),
    )).expanduser().resolve()

    if not source_path.is_file() or source_path.suffix.lower() != ".fbx":
        raise RuntimeError("Set TNR_SOURCE_FBX to the generated .fbx file; missing: {}".format(source_path))

    import_ui = unreal.FbxImportUI()
    set_if_supported(import_ui, "import_mesh", True)
    set_if_supported(import_ui, "import_as_skeletal", False)
    set_if_supported(import_ui, "automated_import_should_detect_type", False)
    set_if_supported(import_ui, "import_materials", False)
    set_if_supported(import_ui, "import_textures", False)

    static_data = getattr(import_ui, "static_mesh_import_data", None)
    if static_data:
        set_if_supported(static_data, "combine_meshes", False)
        set_if_supported(static_data, "generate_lightmap_u_vs", True)
        set_if_supported(static_data, "auto_generate_collision", False)
        set_if_supported(static_data, "remove_degenerates", True)

    task = unreal.AssetImportTask()
    set_if_supported(task, "filename", str(source_path))
    set_if_supported(task, "destination_path", DESTINATION)
    set_if_supported(task, "automated", True)
    set_if_supported(task, "replace_existing", True)
    set_if_supported(task, "replace_existing_settings", True)
    set_if_supported(task, "save", True)
    set_if_supported(task, "options", import_ui)

    log("Importing {} into {}".format(source_path, DESTINATION))
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])

    imported_paths = list(getattr(task, "imported_object_paths", []) or [])
    if not imported_paths:
        raise RuntimeError("Unreal FBX import returned no asset paths.")

    assets = []
    failures = []
    for object_path in imported_paths:
        asset = unreal.load_asset(object_path)
        if not isinstance(asset, unreal.StaticMesh):
            failures.append("{} did not resolve to a StaticMesh".format(object_path))
            continue
        bounds = asset.get_bounds()
        extent = bounds.box_extent
        extents = [float(extent.x), float(extent.y), float(extent.z)]
        # Thin road markings, glass and panels may be planar; only a zero-volume
        # point/empty mesh is rejected here. Thickness is not required on every axis.
        if max(extents) <= 0.0:
            failures.append("{} has empty/degenerate bounds".format(object_path))
            continue
        try:
            triangles = int(asset.get_num_triangles(0))
            uv_channels = int(asset.get_num_tex_coords(0))
        except Exception as exc:
            failures.append("{} could not report render-data QA: {}".format(object_path, exc))
            continue
        if triangles <= 0 or uv_channels <= 0:
            failures.append("{} has no triangles or UV channels".format(object_path))
            continue
        assets.append({
            "objectPath": object_path,
            "assetName": asset.get_name(),
            "boundsExtentCm": [round(value, 3) for value in extents],
            "lod0Triangles": triangles,
            "lod0UvChannels": uv_channels,
            "collisionPolicy": "not generated; author simplified collision separately",
            "nanitePolicy": "not enabled by this source-import script",
        })

    if failures:
        raise RuntimeError("Imported asset validation failed: " + "; ".join(failures))
    if not assets:
        raise RuntimeError("No valid StaticMesh assets were imported.")

    report = {
        "engineVersion": unreal.SystemLibrary.get_engine_version(),
        "sourceFbx": str(source_path),
        "destination": DESTINATION,
        "importedStaticMeshCount": len(assets),
        "assets": assets,
        "limitations": [
            "This is not a playable level or World Partition map.",
            "Create and validate simplified collision separately from render geometry.",
            "Create mobile LODs/material variants and profile before enabling high-detail rendering.",
            "Nanite is intentionally not enabled automatically; validate mesh suitability and platform fallback first.",
            "Author materials, lighting, streaming cells and gameplay placement in the Unreal Editor.",
        ],
    }
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    log("TNR_UNREAL_FBX_IMPORT_OK: {} StaticMesh assets".format(len(assets)))
    log("Import report: {}".format(report_path))
    return 0


if __name__ == "__main__":
    main()
