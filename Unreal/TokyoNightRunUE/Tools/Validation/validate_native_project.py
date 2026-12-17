#!/usr/bin/env python3
"""Static readiness checks for the Unreal 5.9 source project.

This does not invoke UnrealBuildTool, Blender, the cooker, or a target device.
Use --require-playable-map only on a workstation where the authored .umap exists.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
PROJECT = ROOT / "Unreal" / "TokyoNightRunUE"


def require(condition: bool, message: str, errors: list[str]) -> None:
    if not condition:
        errors.append(message)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--require-playable-map", action="store_true")
    args = parser.parse_args()
    errors: list[str] = []
    warnings: list[str] = []

    descriptor_path = PROJECT / "TokyoNightRunUE.uproject"
    descriptor = {}
    try:
        descriptor = json.loads(descriptor_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        errors.append(f"Cannot parse Unreal project descriptor: {exc}")

    modules = descriptor.get("Modules", [])
    plugins = {item.get("Name") for item in descriptor.get("Plugins", [])}
    require(descriptor.get("EngineAssociation") == "5.9",
            "Project EngineAssociation must be 5.9.", errors)
    require(any(m.get("Name") == "TokyoNightRunUE" and m.get("Type") == "Runtime"
                for m in modules),
            "Runtime module TokyoNightRunUE is missing.", errors)
    require({"ChaosVehiclesPlugin", "PCG"}.issubset(plugins),
            "Chaos Vehicles and PCG plugins must be enabled.", errors)

    build_cs = PROJECT / "Source" / "TokyoNightRunUE" / "TokyoNightRunUE.Build.cs"
    build_text = build_cs.read_text(encoding="utf-8") if build_cs.exists() else ""
    for module in ("ChaosVehicles", "ChaosVehiclesCore", "PhysicsCore", "EnhancedInput", "PCG"):
        require(f'"{module}"' in build_text,
                f"Build.cs is missing dependency {module}.", errors)

    for target_name, target_type in (
        ("TokyoNightRunUE.Target.cs", "Game"),
        ("TokyoNightRunUEEditor.Target.cs", "Editor"),
    ):
        target_path = PROJECT / "Source" / target_name
        target_text = target_path.read_text(encoding="utf-8") if target_path.exists() else ""
        require(f"TargetType.{target_type}" in target_text,
                f"{target_name} must declare TargetType.{target_type}.", errors)
        require("TokyoNightRunUE" in target_text,
                f"{target_name} must include the TokyoNightRunUE module.", errors)

    required_configs = (
        PROJECT / "Config" / "DefaultEngine.ini",
        PROJECT / "Config" / "DefaultInput.ini",
        PROJECT / "Config" / "DefaultScalability.ini",
        PROJECT / "Config" / "DefaultDeviceProfiles.ini",
    )
    for path in required_configs:
        require(path.is_file(), f"Required Unreal config is missing: {path.relative_to(ROOT)}", errors)

    device_profiles = PROJECT / "Config" / "DefaultDeviceProfiles.ini"
    profile_text = device_profiles.read_text(encoding="utf-8") if device_profiles.exists() else ""
    for profile in ("Windows DeviceProfile", "Android DeviceProfile", "IOS DeviceProfile"):
        require(f"[{profile}]" in profile_text,
                f"Missing platform profile [{profile}].", errors)

    generator = PROJECT / "Tools" / "Blender" / "generate_tokyo_modular_assets.py"
    try:
        source = generator.read_text(encoding="utf-8")
        compile(source, str(generator), "exec")
        for token in ("polygon_awning(name +", "add_external_fire_escape(name", "FireEscape_Tread", "FireEscape_Handrail", "use_auto_smooth", "add_rooftop_water_tank(name", "Zebra_Crossing_Stripe", "Tactile_Paving_Dot",
                      "join_mesh_objects", "add_octagonal_roof_vent", "add_rooftop_solar_array", "Balcony_Baluster", "_AC_Condenser", "_PV_Cell_Divider", "add_polygonal_bay_window", "_Splayed_Bay_Shell", "_Bay_Glazing", "_Bay_Side_Glazing", "_Bay_Side_Mullion", "_Bay_Center_Mullion", "add_polygonal_satellite_dish", "_Satellite_Dish_Mesh", "_Dish_Receiver", "faces.append((a, d, c, b))", "add_polygonal_roof_monitor", "_Roof_Monitor_Glazing", "_Roof_Monitor_Perimeter", "_Roof_Monitor_Longitudinal_Rib", "_Roof_Monitor_Cross_Rib", "unwrap_meshes_for_export", "bpy.ops.uv.smart_project", "bpy.ops.object.convert(target=\"MESH\")", "fbxSha256", "bpy.ops.export_scene.fbx",
                      "add_traffic_signal", "TNR_Traffic_Signal_01", "Traffic_Signal_Red_Lens",
                      "add_pole_transformer", "TNR_Pole_Transformer_01", "Transformer_Dodecagonal_Tank",
                      "add_polygonal_utility_cabinet", "TNR_Roadside_Utility_Cabinet",
                      "Utility_Cabinet_Dodecagonal_Rain_Cap", "Utility_Cabinet_Louver_Blade",
                      "Utility_Cabinet_Meter_Glass", "Utility_Cabinet_Side_Junction_Box",
                      "def add_polygonal_streetlight", "TNR_Streetlight_01",
                      "Octagonal_LED_Housing",
                      "Frosted_LED_Diffuser",
                      "def add_polygonal_japanese_vending_machine",
                      "TNR_Japanese_Vending_Machine_01",
                      "Vending_Machine_Twelve_Sided_Product_Can",
                      "Vending_Machine_Octagonal_Selection_Button",
                      "Vending_Machine_Product_Retrieval_Hatch",
                      "def add_polygonal_storm_drain",
                      "TNR_Polygonal_Storm_Drain_01",
                      "Storm_Drain_Grate_Rib_",
                      "Storm_Drain_Octagonal_Frame_Fastener",
                      "def add_polygonal_manhole_cover",
                      "TNR_Polygonal_Manhole_Cover_01",
                      "Manhole_Radial_AntiSlip_Rib_",
                      "def add_polygonal_japanese_bus_shelter",
                      "TNR_Japanese_Bus_Shelter_01",
                      "Bus_Shelter_Octagonal_Support_Post",
                      "Bus_Shelter_Tinted_Rear_Glass_Panel",
                      "Bus_Shelter_Bench_Slat",
                      "Bus_Shelter_Digital_Timetable_Display",
                      "def add_polygonal_pedestrian_signal",
                      "TNR_Polygonal_Pedestrian_Signal_01",
                      "Pedestrian_Signal_Octagonal_Mast",
                      "Pedestrian_Signal_Dodecagonal_Actuator",
                      "Pedestrian_Signal_Braille_Dot",
                      "Pedestrian_Signal_Audio_Perforation",
                      "Manhole_Dodecagonal_Retaining_Fastener",
                      "def add_polygonal_japanese_fire_hydrant",
                      "TNR_Japanese_Fire_Hydrant_01",
                      "Dodecagonal_Base_Collar",
                      "Hose_Outlet_Dodecagonal_Flange",
                      "Inspection_Dodecagonal_Screw",
                      "def add_polygonal_japanese_bollard",
                      "TNR_Polygonal_Street_Bollard_01",
                      "Main_ThirtyTwo_Sided_Post",
                      "Dodecagonal_Base_Flange",
                      "Reflective_TwelveFacet_Band_",
                      "Octagonal_Anchor_Bolt", "def add_polygonal_rooftop_hvac_condenser", "TNR_Polygonal_Rooftop_HVAC_Condenser_01", "FortyEightSegment_Fan_Shroud", "Swept_Fan_Blade", "Side_Louver_Blade", "Condenser_Coil_Fin"):
            require(token in source, f"Geometry generator is missing {token}.", errors)
    except (OSError, SyntaxError) as exc:
        errors.append(f"Geometry generator static validation failed: {exc}")

    fbx_validator = PROJECT / "Tools" / "Blender" / "validate_tokyo_fbx_import.py"
    try:
        validator_source = fbx_validator.read_text(encoding="utf-8")
        compile(validator_source, str(fbx_validator), "exec")
        for asset in ("TNR_Traffic_Signal_01", "TNR_Pole_Transformer_01",
                      "TNR_Roadside_Utility_Cabinet",
                      "TNR_Polygonal_Storm_Drain_01", "TNR_Polygonal_Manhole_Cover_01", "TNR_Japanese_Bus_Shelter_01", "TNR_Polygonal_Pedestrian_Signal_01", "TNR_Japanese_Fire_Hydrant_01", "TNR_Polygonal_Street_Bollard_01", "TNR_Polygonal_Rooftop_HVAC_Condenser_01"):
            require(asset in validator_source,
                    f"Clean FBX re-import validator does not require {asset}.", errors)
        require("total_polygons <= 69217" in validator_source,
                "Clean FBX re-import must enforce the post-hydrant polygon baseline.", errors)
        for token in ("not obj.data.uv_layers", "not obj.data.materials",
                      "poly.material_index", "math.isfinite", "poly.area <= 1e-10",
                      "len(uv_data) != len(obj.data.loops)"):
            require(token in validator_source,
                    f"Clean FBX re-import must validate {token}.", errors)
    except (OSError, SyntaxError) as exc:
        errors.append(f"FBX import validator static validation failed: {exc}")

    package_script = PROJECT / "Build-TokyoNightRunUE.bat"
    package_text = package_script.read_text(encoding="utf-8") if package_script.exists() else ""
    for token in ("Shipping", "-clientconfig=%CONFIG%", "Get-FileHash", "manifest.json",
                  "TNR_Tokyo_WP.umap"):
        require(token in package_text,
                f"Windows package helper is missing release safeguard {token}.", errors)

    world_map = PROJECT / "Content" / "Maps" / "TNR_Tokyo_WP.umap"
    if not world_map.is_file():
        message = "Playable World Partition map is not present; native packaging remains blocked."
        if args.require_playable_map:
            errors.append(message)
        else:
            warnings.append(message)

    print("Tokyo Night Run Unreal 5.9 source validation")
    for warning in warnings:
        print(f"WARNING: {warning}")
    for error in errors:
        print(f"ERROR: {error}")
    if errors:
        print(f"FAILED: {len(errors)} error(s), {len(warnings)} warning(s)")
        return 1
    print(f"PASSED: static source contracts; {len(warnings)} warning(s)")
    print("NOT TESTED: Unreal Editor compile, Blender execution, FBX import, package, launch, gameplay, hardware.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
