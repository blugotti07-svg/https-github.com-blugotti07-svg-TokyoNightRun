"""Generate a repeatable, isolated wet-night test block in Unreal Editor 5.7.

Import the texture files listed in Scripts/README.md before running for the
full PBR graph. Without them, clearly named parameter nodes remain unassigned
and the material uses a neutral fallback. This script runs only in UE Editor.
"""
import unreal
import math
import os
import struct
import zlib

ASSET_TOOLS = unreal.AssetToolsHelpers.get_asset_tools()
MATERIAL_DIR = "/Game/Materials"
TEXTURE_DIR = "/Game/Textures/Asphalt05"
MAP_PACKAGE = "/Game/Maps/TNR_WetNight_Test"

# These imported assets are optional during the first editor pass.
TEXTURES = {
    "BaseColor": TEXTURE_DIR + "/T_Asphalt05_BaseColor",
    "Normal": TEXTURE_DIR + "/T_Asphalt05_Normal_DX",
    "Roughness": TEXTURE_DIR + "/T_Asphalt05_Roughness",
    "PuddleMask": TEXTURE_DIR + "/T_TNR_PuddleMask",
    "TireWearMask": TEXTURE_DIR + "/T_TNR_TireWearMask",
}
MASK_SOURCE_DIR = os.path.join(unreal.Paths.project_saved_dir(), "TNRGeneratedMasks")

GENERATED_LABELS = {
    "Road_Dry", "Road_Damp", "Road_Puddled",
    "Sidewalk_Left", "Sidewalk_Right",
    "Storefront_Facade", "Storefront_Window_Left", "Storefront_Window_Right",
    "Storefront_Sign", "Storefront_Awning", "Storefront_Trim",
    "Vending_Machine", "Streetlight_Pole_A", "Streetlight_Pole_B",
    "Streetlight_Arm_A", "Streetlight_Arm_B", "Streetlight_A", "Streetlight_B",
    "Storefront_Fill", "WetRoad_Comparison_Camera", "Moving_Headlight_Test_Rig",
}


def ensure_folder(path):
    unreal.EditorAssetLibrary.make_directory(path)


def expression(material, cls, x, y):
    return unreal.MaterialEditingLibrary.create_material_expression(material, cls, x, y)


def scalar(material, name, value, x, y):
    node = expression(material, unreal.MaterialExpressionScalarParameter, x, y)
    node.set_editor_property("parameter_name", name)
    node.set_editor_property("default_value", value)
    return node


def constant(material, value, x, y):
    node = expression(material, unreal.MaterialExpressionConstant, x, y)
    node.set_editor_property("r", value)
    return node


def texture_parameter(material, name, asset_path, x, y, srgb):
    node = expression(material, unreal.MaterialExpressionTextureSampleParameter2D, x, y)
    node.set_editor_property("parameter_name", name)
    node.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_COLOR if srgb
                             else unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
    texture = unreal.EditorAssetLibrary.load_asset(asset_path)
    if texture:
        node.set_editor_property("texture", texture)
    return node


def connect(source, output, target, input_name):
    unreal.MaterialEditingLibrary.connect_material_expressions(source, output, target, input_name)



def write_gray_png(path, pixels, width, height):
    """Write an 8-bit grayscale PNG using Python standard library only."""
    def chunk(kind, data):
        payload = kind + data
        return struct.pack(">I", len(data)) + payload + struct.pack(">I", zlib.crc32(payload) & 0xffffffff)
    raw = b"".join(bytes([0]) + bytes(pixels[row * width:(row + 1) * width])
                   for row in range(height))
    png = (bytes([137, 80, 78, 71, 13, 10, 26, 10]) +
           chunk(b"IHDR", struct.pack(">2I5B", width, height, 8, 0, 0, 0, 0)) +
           chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))
    with open(path, "wb") as stream:
        stream.write(png)


def _find_source_map(source_dir, role, preferred_names):
    """Find one map by semantic filename tokens; reject ambiguous matches."""
    files = [name for name in os.listdir(source_dir)
             if os.path.isfile(os.path.join(source_dir, name))]
    by_lower = {name.lower(): name for name in files}
    for name in preferred_names:
        if name.lower() in by_lower:
            return os.path.join(source_dir, by_lower[name.lower()])

    matches = []
    for name in files:
        lower = name.lower()
        stem, ext = os.path.splitext(lower)
        if ext not in (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".exr"):
            continue
        if "asphalt_05" not in stem and "asphalt05" not in stem:
            continue
        if role == "BaseColor" and any(token in stem for token in ("diff", "color", "albedo")):
            matches.append(name)
        elif role == "NormalDX" and ("nor_dx" in stem or "normal_dx" in stem):
            matches.append(name)
        elif role == "Roughness" and ("rough" in stem):
            matches.append(name)

    if len(matches) > 1:
        # Prefer 2K maps, then PNG/JPEG; remaining ties are genuinely ambiguous.
        matches.sort(key=lambda n: (("2k" not in n.lower()), (not n.lower().endswith(".png")), n.lower()))
        best_key = ("2k" not in matches[0].lower(), not matches[0].lower().endswith(".png"))
        tied = [n for n in matches if
                ("2k" not in n.lower(), not n.lower().endswith(".png")) == best_key]
        if len(tied) > 1:
            unreal.log_warning("Ambiguous " + role + " source maps: " + ", ".join(tied) +
                               ". Using " + matches[0])
    return os.path.join(source_dir, matches[0]) if matches else None


def import_asphalt_source_maps():
    """Import Poly Haven maps from Saved/TNRAsphalt05 using tolerant filename discovery."""
    source_dir = os.path.join(unreal.Paths.project_saved_dir(), "TNRAsphalt05")
    os.makedirs(source_dir, exist_ok=True)
    candidates = {
        "T_Asphalt05_BaseColor": ("BaseColor",
            ("asphalt_05_diff_2k.jpg", "asphalt_05_diff_2k.png",
             "asphalt_05_diff_2k.exr")),
        "T_Asphalt05_Normal_DX": ("NormalDX",
            ("asphalt_05_nor_dx_2k.png", "asphalt_05_nor_dx_2k.jpg",
             "asphalt_05_nor_dx_2k.exr")),
        "T_Asphalt05_Roughness": ("Roughness",
            ("asphalt_05_rough_2k.png", "asphalt_05_rough_2k.jpg",
             "asphalt_05_rough_2k.exr")),
    }
    tasks = []
    selected = {}
    for asset_name, (role, preferred) in candidates.items():
        source = _find_source_map(source_dir, role, preferred)
        if not source:
            unreal.log_warning("SOURCE MAP NOT FOUND: " + asset_name +
                               ". Place the Poly Haven 2K map in " + source_dir +
                               ". Accepted patterns: " + role)
            continue
        selected[asset_name] = source
        unreal.log("SOURCE MAP FOUND: " + asset_name + " <- " + os.path.basename(source))
        task = unreal.AssetImportTask()
        task.set_editor_property("filename", source)
        task.set_editor_property("destination_path", TEXTURE_DIR)
        task.set_editor_property("destination_name", asset_name)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", True)
        task.set_editor_property("save", True)
        tasks.append(task)
    if tasks:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)

    settings = {
        "T_Asphalt05_BaseColor": (True, unreal.TextureCompressionSettings.TC_DEFAULT),
        "T_Asphalt05_Normal_DX": (False, unreal.TextureCompressionSettings.TC_NORMALMAP),
        "T_Asphalt05_Roughness": (False, unreal.TextureCompressionSettings.TC_MASKS),
    }
    imported = []
    for asset_name, (srgb, compression) in settings.items():
        texture = unreal.EditorAssetLibrary.load_asset(TEXTURE_DIR + "/" + asset_name)
        if texture:
            texture.set_editor_property("srgb", srgb)
            texture.set_editor_property("compression_settings", compression)
            unreal.EditorAssetLibrary.save_loaded_asset(texture)
            imported.append(asset_name)
        elif asset_name in selected:
            unreal.log_error("IMPORT FAILED: " + asset_name + " was discovered but is not loadable")
    missing = [name for name in settings if name not in imported]
    unreal.log("ASPHALT INTAKE REPORT: imported=" + str(imported) +
               "; unavailable_or_missing=" + str(missing) +
               "; source_folder=" + source_dir)
    return imported


def generate_surface_masks():
    """Create deterministic, non-uniform puddle islands and paired tire paths."""
    width = height = 512
    os.makedirs(MASK_SOURCE_DIR, exist_ok=True)
    puddles = bytearray(width * height)
    tire = bytearray(width * height)
    for py in range(height):
        for px in range(width):
            # Multi-frequency warped field creates uneven connected islands.
            warp = (math.sin(px * 0.037 + math.sin(py * 0.019) * 2.4) +
                    math.cos(py * 0.031 - math.sin(px * 0.014) * 2.0) +
                    0.42 * math.sin((px + py) * 0.071))
            gutter = (math.exp(-((py - 52.0) / 19.0) ** 2) +
                      math.exp(-((py - 460.0) / 24.0) ** 2)) * 1.25
            seam = math.exp(-((px - 258.0) / 13.0) ** 2) * 0.28
            p = max(0.0, min(1.0, (warp + gutter + seam - 0.72) * 0.56))
            puddles[py * width + px] = int(p * 255)

            # Two broken, gently wandering wheel paths; never reuse puddle noise.
            path_values = []
            for center in (174.0, 338.0):
                centerline = center + math.sin(py * 0.024 + center) * 5.0
                width_px = 13.0 + 2.5 * math.sin(py * 0.043 + center)
                stripe = max(0.0, 1.0 - abs(px - centerline) / width_px)
                breaks = 0.35 + 0.65 * (0.5 + 0.5 * math.sin(py * 0.11 + center * 0.07))
                path_values.append(stripe * breaks)
            tire[py * width + px] = int(max(path_values) * 255)

    puddle_path = os.path.join(MASK_SOURCE_DIR, "T_TNR_PuddleMask.png")
    tire_path = os.path.join(MASK_SOURCE_DIR, "T_TNR_TireWearMask.png")
    write_gray_png(puddle_path, puddles, width, height)
    write_gray_png(tire_path, tire, width, height)

    tasks = []
    for source, asset_name in [(puddle_path, "T_TNR_PuddleMask"),
                               (tire_path, "T_TNR_TireWearMask")]:
        task = unreal.AssetImportTask()
        task.set_editor_property("filename", source)
        task.set_editor_property("destination_path", TEXTURE_DIR)
        task.set_editor_property("destination_name", asset_name)
        task.set_editor_property("automated", True)
        task.set_editor_property("replace_existing", True)
        task.set_editor_property("save", True)
        tasks.append(task)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(tasks)
    for asset_name in ("T_TNR_PuddleMask", "T_TNR_TireWearMask"):
        texture = unreal.EditorAssetLibrary.load_asset(TEXTURE_DIR + "/" + asset_name)
        if texture:
            texture.set_editor_property("srgb", False)
            texture.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
            unreal.EditorAssetLibrary.save_loaded_asset(texture)
    unreal.log("Generated and imported independent 512x512 puddle and tire-wear masks.")


def create_wet_asphalt():
    ensure_folder(MATERIAL_DIR)
    path = MATERIAL_DIR + "/M_TNR_WetAsphalt"

    # Rebuild from a clean graph every run; deleting the generated test master
    # avoids silently accumulating stale expression nodes on repeated runs.
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        unreal.EditorAssetLibrary.delete_asset(path)
    material = ASSET_TOOLS.create_asset(
        "M_TNR_WetAsphalt", MATERIAL_DIR, unreal.Material, unreal.MaterialFactoryNew())
    if not material:
        raise RuntimeError("Could not create M_TNR_WetAsphalt")

    uv = expression(material, unreal.MaterialExpressionTextureCoordinate, -1400, -700)
    uv.set_editor_property("u_tiling", 4.0)
    uv.set_editor_property("v_tiling", 4.0)
    base = texture_parameter(material, "TNR_AsphaltBaseColor", TEXTURES["BaseColor"], -1100, -350, True)
    normal = texture_parameter(material, "TNR_AsphaltNormal", TEXTURES["Normal"], -1100, -100, False)
    dry_rough = texture_parameter(material, "TNR_AsphaltRoughness", TEXTURES["Roughness"], -1100, 150, False)
    puddle_mask = texture_parameter(material, "TNR_PuddleMask", TEXTURES["PuddleMask"], -1100, 500, False)
    tire_mask = texture_parameter(material, "TNR_TireWearMask", TEXTURES["TireWearMask"], -1100, 750, False)
    for sample in (base, normal, dry_rough, puddle_mask, tire_mask):
        connect(uv, "", sample, "Coordinates")

    wetness = scalar(material, "TNR_Wetness", 0.0, -850, 900)
    puddle_amount = scalar(material, "TNR_PuddleAmount", 0.0, -850, 1080)
    rain = scalar(material, "TNR_RainIntensity", 0.0, -850, 1260)

    # Rain affects film response without forcing a fully glossy road.
    rain_scale = expression(material, unreal.MaterialExpressionLinearInterpolate, -550, 850)
    connect(constant(material, 0.65, -800, 760), "", rain_scale, "A")
    connect(constant(material, 1.0, -800, 820), "", rain_scale, "B")
    connect(rain, "", rain_scale, "Alpha")
    film_alpha = expression(material, unreal.MaterialExpressionMultiply, -300, 900)
    connect(wetness, "", film_alpha, "A")
    connect(rain_scale, "", film_alpha, "B")

    rough_fallback = constant(material, 0.84, -800, 300)
    wet_target = constant(material, 0.48, -800, 420)
    puddle_target = constant(material, 0.26, -800, 540)
    has_roughness = unreal.EditorAssetLibrary.load_asset(TEXTURES["Roughness"]) is not None
    dry_source = dry_rough if has_roughness else rough_fallback

    film = expression(material, unreal.MaterialExpressionLinearInterpolate, 0, 350)
    connect(dry_source, "R" if has_roughness else "", film, "A")
    connect(wet_target, "", film, "B")
    connect(film_alpha, "", film, "Alpha")

    puddle_strength = expression(material, unreal.MaterialExpressionMultiply, -250, 620)
    connect(puddle_mask, "R", puddle_strength, "A")
    connect(puddle_amount, "", puddle_strength, "B")
    final_rough = expression(material, unreal.MaterialExpressionLinearInterpolate, 300, 350)
    connect(film, "", final_rough, "A")
    connect(puddle_target, "", final_rough, "B")
    connect(puddle_strength, "", final_rough, "Alpha")

    # Tire tracks subtly alter roughness and albedo independently of puddles.
    tire_strength = expression(material, unreal.MaterialExpressionMultiply, -250, 820)
    connect(tire_mask, "R", tire_strength, "A")
    connect(constant(material, -0.12, -500, 1000), "", tire_strength, "B")
    tire_rough = expression(material, unreal.MaterialExpressionAdd, 560, 350)
    connect(final_rough, "", tire_rough, "A")
    connect(tire_strength, "", tire_rough, "B")
    clamp_rough = expression(material, unreal.MaterialExpressionClamp, 800, 350)
    connect(tire_rough, "", clamp_rough, "Input")
    clamp_rough.set_editor_property("min", 0.22)
    clamp_rough.set_editor_property("max", 0.90)

    if unreal.EditorAssetLibrary.load_asset(TEXTURES["BaseColor"]):
        unreal.MaterialEditingLibrary.connect_material_property(
            base, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
    else:
        fallback_color = expression(material, unreal.MaterialExpressionConstant3Vector, -100, -350)
        fallback_color.set_editor_property("constant", unreal.LinearColor(0.075, 0.082, 0.09, 1.0))
        unreal.MaterialEditingLibrary.connect_material_property(
            fallback_color, "", unreal.MaterialProperty.MP_BASE_COLOR)

    if unreal.EditorAssetLibrary.load_asset(TEXTURES["Normal"]):
        unreal.MaterialEditingLibrary.connect_material_property(
            normal, "RGB", unreal.MaterialProperty.MP_NORMAL)
    unreal.MaterialEditingLibrary.connect_material_property(
        clamp_rough, "", unreal.MaterialProperty.MP_ROUGHNESS)

    unreal.MaterialEditingLibrary.recompile_material(material)
    unreal.EditorAssetLibrary.save_loaded_asset(material)
    return material


def destroy_previous_test_actors():
    for actor in unreal.EditorLevelLibrary.get_all_level_actors():
        if actor.get_actor_label() in GENERATED_LABELS:
            unreal.EditorLevelLibrary.destroy_actor(actor)


def spawn_cube(mesh, name, location, scale, material=None):
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.StaticMeshActor, location, unreal.Rotator())
    actor.set_actor_label(name)
    actor.tags = [unreal.Name("TNR_WetNightGenerated")]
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
    light.tags = [unreal.Name("TNR_WetNightGenerated")]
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

    destroy_previous_test_actors()
    cube = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube")
    if not cube:
        raise RuntimeError("Could not load /Engine/BasicShapes/Cube")

    for label, y, wet, puddle in [
        ("Dry", -900.0, 0.0, 0.0),
        ("Damp", 0.0, 0.55, 0.0),
        ("Puddled", 900.0, 0.85, 0.8),
    ]:
        road = spawn_cube(cube, "Road_" + label, unreal.Vector(0.0, y, -20.0),
                          unreal.Vector(24.0, 5.0, 0.2), material)
        mid = road.static_mesh_component.create_dynamic_material_instance(0)
        mid.set_scalar_parameter_value("TNR_Wetness", wet)
        mid.set_scalar_parameter_value("TNR_PuddleAmount", puddle)
        mid.set_scalar_parameter_value("TNR_RainIntensity", 0.6 if wet else 0.0)

    spawn_cube(cube, "Sidewalk_Left", unreal.Vector(0, -1500, 15),
               unreal.Vector(24, 1.0, 0.35))
    spawn_cube(cube, "Sidewalk_Right", unreal.Vector(0, 1500, 15),
               unreal.Vector(24, 1.0, 0.35))
    # Compact Japanese neighborhood storefront massing for reflection tests.
    spawn_cube(cube, "Storefront_Facade", unreal.Vector(900, 2100, 500),
               unreal.Vector(7, 1.5, 5))
    spawn_cube(cube, "Storefront_Trim", unreal.Vector(900, 1910, 790),
               unreal.Vector(7.1, 0.16, 0.16))
    spawn_cube(cube, "Storefront_Window_Left", unreal.Vector(500, 1935, 440),
               unreal.Vector(1.7, 0.12, 2.1))
    spawn_cube(cube, "Storefront_Window_Right", unreal.Vector(1120, 1935, 440),
               unreal.Vector(1.7, 0.12, 2.1))
    spawn_cube(cube, "Storefront_Sign", unreal.Vector(900, 1900, 720),
               unreal.Vector(3.0, 0.18, 0.55))
    spawn_cube(cube, "Storefront_Awning", unreal.Vector(900, 1815, 625),
               unreal.Vector(3.6, 0.8, 0.12))
    spawn_cube(cube, "Vending_Machine", unreal.Vector(1450, 1830, 220),
               unreal.Vector(0.62, 0.55, 2.2))

    # Two complete pole-and-arm silhouettes; spotlight illumination remains
    # separately controlled so reflection tests can isolate each source.
    for suffix, x, y in [("A", -500, -350), ("B", 800, 700)]:
        spawn_cube(cube, "Streetlight_Pole_" + suffix,
                   unreal.Vector(x, y, 430), unreal.Vector(0.10, 0.10, 4.3))
        spawn_cube(cube, "Streetlight_Arm_" + suffix,
                   unreal.Vector(x + 72, y, 810), unreal.Vector(0.95, 0.075, 0.075))


    spawn_point_light("Streetlight_A", unreal.Vector(-500, -350, 650),
                      9000.0, unreal.LinearColor(1.0, 0.78, 0.58), 1800.0)
    spawn_point_light("Streetlight_B", unreal.Vector(800, 700, 650),
                      9000.0, unreal.LinearColor(1.0, 0.82, 0.68), 1800.0)
    spawn_point_light("Storefront_Fill", unreal.Vector(900, 1500, 300),
                      2500.0, unreal.LinearColor(0.55, 0.72, 1.0), 1200.0)

    rig_class = unreal.load_class(None, "/Script/TokyoNightRunUE.TNRHeadlightTestRig")
    if not rig_class:
        unreal.log_warning("TNRHeadlightTestRig unavailable; compile the UE 5.7 editor target and rerun.")
    else:
        rig = unreal.EditorLevelLibrary.spawn_actor_from_class(
            rig_class, unreal.Vector(-1800, 0, 0), unreal.Rotator())
        rig.set_actor_label("Moving_Headlight_Test_Rig")
        rig.tags = [unreal.Name("TNR_WetNightGenerated")]
        rig.set_editor_property("path_center", unreal.Vector(0, 0, 0))
        rig.set_editor_property("travel_distance", 1800.0)
        rig.set_editor_property("travel_speed", 0.22)

    camera = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.CineCameraActor, unreal.Vector(3600, -2800, 1150),
        unreal.Rotator(-12.0, 35.0, 0.0))
    camera.set_actor_label("WetRoad_Comparison_Camera")
    camera.tags = [unreal.Name("TNR_WetNightGenerated")]

    unreal.EditorLevelLibrary.save_current_level()
    unreal.EditorAssetLibrary.save_directory(MATERIAL_DIR, only_if_is_dirty=False)
    unreal.EditorAssetLibrary.save_directory("/Game/Maps", only_if_is_dirty=False)


if __name__ == "__main__":
    import_asphalt_source_maps()
    generate_surface_masks()
    material = create_wet_asphalt()
    build_level(material)
    unreal.log("Wet-night test block regenerated. Inspect the material graph and shader compile output.")
