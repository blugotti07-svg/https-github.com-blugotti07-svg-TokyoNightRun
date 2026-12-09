"""Create a first-pass wet-night lighting/material test block in UE 5.7.

Run from Unreal Editor's Python console after enabling the Python Editor Script
Plugin and Editor Scripting Utilities. This script creates real .uasset/.umap
content inside the project; it does not run in ordinary CPython.

Generated content:
  /Game/Materials/M_TNR_WetAsphalt
  /Game/Maps/TNR_WetNight_Test

The material graph is intentionally a first-pass roughness test. It uses
constant albedo/roughness values until free PBR texture maps are imported.
The moving headlight actor class must be compiled before running the script.
"""
import unreal

ASSET_TOOLS = unreal.AssetToolsHelpers.get_asset_tools()
MATERIAL_DIR = "/Game/Materials"
MAP_PACKAGE = "/Game/Maps/TNR_WetNight_Test"


def ensure_folder(path):
    unreal.EditorAssetLibrary.make_directory(path)


def make_scalar(material, name, default, x, y):
    node = unreal.MaterialEditingLibrary.create_material_expression(
        material, unreal.MaterialExpressionScalarParameter, x, y)
    node.set_editor_property("parameter_name", name)
    node.set_editor_property("default_value", default)
    return node


def make_constant(material, value, x, y):
    node = unreal.MaterialEditingLibrary.create_material_expression(
        material, unreal.MaterialExpressionConstant, x, y)
    node.set_editor_property("r", value)
    return node


def make_lerp(material, x, y):
    return unreal.MaterialEditingLibrary.create_material_expression(
        material, unreal.MaterialExpressionLinearInterpolate, x, y)


def create_wet_asphalt():
    ensure_folder(MATERIAL_DIR)
    path = MATERIAL_DIR + "/M_TNR_WetAsphalt"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        material = unreal.EditorAssetLibrary.load_asset(path)
    else:
        material = ASSET_TOOLS.create_asset(
            "M_TNR_WetAsphalt", MATERIAL_DIR,
            unreal.Material, unreal.MaterialFactoryNew())

    dry_rough = make_constant(material, 0.84, -700, 100)
    wet_rough = make_constant(material, 0.48, -700, 260)
    puddle_rough = make_constant(material, 0.26, -700, 420)
    wetness = make_scalar(material, "TNR_Wetness", 0.0, -900, 500)
    puddles = make_scalar(material, "TNR_PuddleAmount", 0.0, -900, 700)
    rain = make_scalar(material, "TNR_RainIntensity", 0.0, -900, 900)

    film_lerp = make_lerp(material, -300, 180)
    puddle_lerp = make_lerp(material, 40, 180)

    # Film wetness is still controllable in drizzle; rain intensity scales it
    # from 65% to 100% rather than acting as an unused UI parameter.
    rain_scale = make_lerp(material, -600, 520)
    rain_scale_min = make_constant(material, 0.65, -850, 620)
    rain_scale_max = make_constant(material, 1.0, -850, 780)
    wetness_multiply = unreal.MaterialEditingLibrary.create_material_expression(
        material, unreal.MaterialExpressionMultiply, -300, 520)
    for expression, output, input_name in [
        (rain_scale_min, "", "A"),
        (rain_scale_max, "", "B"),
        (rain, "", "Alpha"),
    ]:
        unreal.MaterialEditingLibrary.connect_material_expressions(
            expression, output, rain_scale, input_name)
    unreal.MaterialEditingLibrary.connect_material_expressions(
        wetness, "", wetness_multiply, "A")
    unreal.MaterialEditingLibrary.connect_material_expressions(
        rain_scale, "", wetness_multiply, "B")

    for expression, output, input_name in [
        (dry_rough, "", "A"),
        (wet_rough, "", "B"),
        (wetness_multiply, "", "Alpha"),
    ]:
        unreal.MaterialEditingLibrary.connect_material_expressions(
            expression, output, film_lerp, input_name)

    unreal.MaterialEditingLibrary.connect_material_expressions(
        film_lerp, "A", puddle_lerp, "A")
    unreal.MaterialEditingLibrary.connect_material_expressions(
        puddle_rough, "", puddle_lerp, "B")
    unreal.MaterialEditingLibrary.connect_material_expressions(
        puddles, "", puddle_lerp, "Alpha")

    # A neutral charcoal asphalt base; replace with free PBR albedo/normal maps
    # during the texture-intake pass.
    albedo = unreal.MaterialExpressionConstant3Vector
    color = unreal.MaterialEditingLibrary.create_material_expression(
        material, albedo, -250, -180)
    color.set_editor_property("constant", unreal.LinearColor(0.075, 0.082, 0.09, 1.0))

    unreal.MaterialEditingLibrary.connect_material_property(
        color, "", unreal.MaterialProperty.MP_BASE_COLOR)
    unreal.MaterialEditingLibrary.connect_material_property(
        puddle_lerp, "", unreal.MaterialProperty.MP_ROUGHNESS)
    unreal.MaterialEditingLibrary.recompile_material(material)
    unreal.EditorAssetLibrary.save_loaded_asset(material)
    return material


def spawn_cube(mesh, name, location, scale, material=None):
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.StaticMeshActor, location, unreal.Rotator())
    actor.set_actor_label(name)
    component = actor.static_mesh_component
    component.set_static_mesh(mesh)
    component.set_world_scale3d(scale)
    if material:
        component.set_material(0, material)
    return actor


def spawn_point_light(name, location, intensity, color, radius):
    light = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.PointLight, location, unreal.Rotator())
    light.set_actor_label(name)
    comp = light.get_component_by_class(unreal.PointLightComponent)
    comp.set_editor_property("intensity", intensity)
    comp.set_editor_property("light_color", color)
    comp.set_editor_property("attenuation_radius", radius)
    comp.set_editor_property("cast_shadows", False)
    return light


def build_level(material):
    ensure_folder("/Game/Maps")
    if unreal.EditorAssetLibrary.does_asset_exist(MAP_PACKAGE):
        unreal.EditorLevelLibrary.load_level(MAP_PACKAGE)
    else:
        unreal.EditorLevelLibrary.new_level(MAP_PACKAGE)

    cube = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube")
    if not cube:
        raise RuntimeError("Could not load /Engine/BasicShapes/Cube")

    # Three lanes/states share one road mesh layout; material parameter values
    # are set on separate MIDs so dry/damp/puddle comparisons are simultaneous.
    for label, y, wet, puddle in [
        ("Dry", -900.0, 0.0, 0.0),
        ("Damp", 0.0, 0.55, 0.0),
        ("Puddled", 900.0, 0.85, 0.8),
    ]:
        road = spawn_cube(cube, "Road_" + label,
                          unreal.Vector(0.0, y, -20.0),
                          unreal.Vector(24.0, 5.0, 0.2), material)
        mid = road.static_mesh_component.create_dynamic_material_instance(0)
        mid.set_scalar_parameter_value("TNR_Wetness", wet)
        mid.set_scalar_parameter_value("TNR_PuddleAmount", puddle)
        mid.set_scalar_parameter_value("TNR_RainIntensity", 0.6 if wet else 0.0)

    # Sidewalks and simple storefront blocks frame the lighting test area.
    spawn_cube(cube, "Sidewalk_Left", unreal.Vector(0, -1500, 15),
               unreal.Vector(24, 1.0, 0.35))
    spawn_cube(cube, "Sidewalk_Right", unreal.Vector(0, 1500, 15),
               unreal.Vector(24, 1.0, 0.35))
    spawn_cube(cube, "Storefront_Block", unreal.Vector(900, 2100, 500),
               unreal.Vector(7, 1.5, 5))

    spawn_point_light("Streetlight_A", unreal.Vector(-500, -350, 650),
                      9000.0, unreal.LinearColor(1.0, 0.78, 0.58), 1800.0)
    spawn_point_light("Streetlight_B", unreal.Vector(800, 700, 650),
                      9000.0, unreal.LinearColor(1.0, 0.82, 0.68), 1800.0)
    spawn_point_light("Storefront_Fill", unreal.Vector(900, 1500, 300),
                      2500.0, unreal.LinearColor(0.55, 0.72, 1.0), 1200.0)

    rig_class = unreal.load_class(None, "/Script/TokyoNightRunUE.TNRHeadlightTestRig")
    if not rig_class:
        unreal.log_warning(
            "TNRHeadlightTestRig class unavailable. Compile the C++ editor target, "
            "restart the editor, then rerun this script.")
    else:
        rig = unreal.EditorLevelLibrary.spawn_actor_from_class(
            rig_class, unreal.Vector(-1800, 0, 0), unreal.Rotator())
        rig.set_actor_label("Moving_Headlight_Test_Rig")
        rig.set_editor_property("path_center", unreal.Vector(0, 0, 0))
        rig.set_editor_property("travel_distance", 1800.0)
        rig.set_editor_property("travel_speed", 0.22)

    # Camera faces the three parallel road samples.
    camera = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.CineCameraActor, unreal.Vector(3600, -2800, 1150),
        unreal.Rotator(-12.0, 35.0, 0.0))
    camera.set_actor_label("WetRoad_Comparison_Camera")

    unreal.EditorLevelLibrary.save_current_level()
    unreal.EditorAssetLibrary.save_directory("/Game/Materials", only_if_is_dirty=False)
    unreal.EditorAssetLibrary.save_directory("/Game/Maps", only_if_is_dirty=False)


if __name__ == "__main__":
    mat = create_wet_asphalt()
    build_level(mat)
    unreal.log("Wet-night test block generation finished. Inspect assets and fix any editor warnings before visual validation.")
