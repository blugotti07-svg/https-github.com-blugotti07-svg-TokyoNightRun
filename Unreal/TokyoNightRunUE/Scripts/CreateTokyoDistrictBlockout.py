"""Create a repeatable native Tokyo neighborhood blockout in Unreal Editor 5.7.

This produces an editor-authored test level at /Game/Maps/TNR_Tokyo_District_Blockout.
It is deliberately a blockout, not the production World Partition map and not a
shipping-ready art pass. Run after building the native Unreal Editor target.
"""
import unreal

MAP_PACKAGE = "/Game/Maps/TNR_Tokyo_District_Blockout"
GENERATED_TAG = unreal.Name("TNR_TokyoBlockout")
ROAD_HALF_WIDTH = 900.0
CITY_EXTENT = 6500.0
BLOCK_CENTERS = (-3250.0, 3250.0)


def log(message):
    unreal.log("[TNR District] " + str(message))


def ensure_folder(path):
    unreal.EditorAssetLibrary.make_directory(path)


def load_required_class(path):
    actor_class = unreal.load_class(None, path)
    if not actor_class:
        raise RuntimeError("Required native actor class is not loaded: " + path)
    return actor_class


def load_required_mesh(path):
    mesh = unreal.EditorAssetLibrary.load_asset(path)
    if not mesh:
        raise RuntimeError("Required engine mesh is unavailable: " + path)
    return mesh


def mark_generated(actor, label):
    actor.set_actor_label(label)
    actor.tags = [GENERATED_TAG]
    return actor


def clear_generated_actors():
    removed = 0
    for actor in unreal.EditorLevelLibrary.get_all_level_actors():
        if GENERATED_TAG in actor.tags:
            unreal.EditorLevelLibrary.destroy_actor(actor)
            removed += 1
    log("Removed " + str(removed) + " actors from the previous generated pass.")


def spawn_mesh_actor(mesh, label, location, scale, rotation=None):
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.StaticMeshActor, location, rotation or unreal.Rotator())
    if not actor:
        raise RuntimeError("Could not spawn mesh actor: " + label)
    mark_generated(actor, label)
    component = actor.static_mesh_component
    component.set_static_mesh(mesh)
    component.set_world_scale3d(scale)
    component.set_collision_profile_name("BlockAll")
    component.set_cast_shadow(True)
    return actor


def spawn_batched_mesh(batch_actor, mesh, label, location, scale):
    transform = unreal.Transform(location, unreal.Quat(), scale)
    batch_actor.add_mesh_instance(mesh, transform)
    log("Batched static mesh instance: " + label)


def spawn_light(label, location, intensity, radius, color):
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.PointLight, location, unreal.Rotator())
    if not actor:
        raise RuntimeError("Could not spawn point light: " + label)
    mark_generated(actor, label)
    component = actor.get_component_by_class(unreal.PointLightComponent)
    component.set_editor_property("intensity", intensity)
    component.set_editor_property("attenuation_radius", radius)
    component.set_editor_property("light_color", color)
    component.set_editor_property("cast_shadows", False)
    return actor


def spawn_building(building_class, roof_class, x, y, index):
    sides = (8, 10, 12, 16, 20, 24)[index % 6]
    floors = (5, 7, 9, 12, 15)[index % 5]
    radius = (360.0, 410.0, 470.0, 520.0)[index % 4]
    aspect = (0.72, 0.9, 1.0, 1.24, 1.5)[index % 5]
    rotation = (index * 23) % 180 - 90
    building_height = floors * 320.0
    actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        building_class, unreal.Vector(x, y, 0.0),
        unreal.Rotator(0.0, rotation, 0.0))
    if not actor:
        raise RuntimeError("Could not spawn procedural building " + str(index))
    mark_generated(actor, "TNR_PolygonBuilding_{:02d}".format(index))
    actor.set_editor_property("footprint_sides", sides)
    actor.set_editor_property("footprint_radius", radius)
    actor.set_editor_property("footprint_aspect_ratio", aspect)
    actor.set_editor_property("footprint_rotation_degrees", rotation * 0.35)
    actor.set_editor_property("floor_count", floors)
    actor.set_editor_property("floor_height", 320.0)
    actor.set_editor_property("balcony_every_floors", 3 if index % 3 else 2)
    actor.set_editor_property("balcony_depth", 72.0 + (index % 3) * 18.0)
    actor.set_actor_scale3d(unreal.Vector(1.0, 1.0, 1.0))

    if roof_class and index % 2 == 0:
        roof = unreal.EditorLevelLibrary.spawn_actor_from_class(
            roof_class, unreal.Vector(x + 70.0, y - 40.0, building_height + 12.0),
            unreal.Rotator(0.0, rotation * 0.5, 0.0))
        if roof:
            mark_generated(roof, "TNR_RooftopPlant_{:02d}".format(index))
            roof.set_editor_property("polygon_sides", max(8, min(24, sides)))
            roof.set_editor_property("polygon_aspect_ratio", aspect)
            roof.set_actor_scale3d(unreal.Vector(1.4, 1.4, 1.0))
    return actor


def build_roads(cube, batch_actor):
    # Three north/south and three east/west carriageways form four city blocks.
    for row, y in enumerate((-CITY_EXTENT, 0.0, CITY_EXTENT)):
        spawn_mesh_actor(cube, "TNR_Road_EW_{:02d}".format(row),
                         unreal.Vector(0.0, y, -9.0),
                         unreal.Vector(CITY_EXTENT / 50.0, ROAD_HALF_WIDTH / 50.0, 0.18))
    for column, x in enumerate((-CITY_EXTENT, 0.0, CITY_EXTENT)):
        spawn_mesh_actor(cube, "TNR_Road_NS_{:02d}".format(column),
                         unreal.Vector(x, 0.0, -9.0),
                         unreal.Vector(ROAD_HALF_WIDTH / 50.0, CITY_EXTENT / 50.0, 0.18))

    # Raised sidewalks follow both edges of each road. Junction overlaps are intentional.
    for row, y in enumerate((-CITY_EXTENT, 0.0, CITY_EXTENT)):
        for side, sign in enumerate((-1.0, 1.0)):
            spawn_mesh_actor(cube, "TNR_Sidewalk_EW_{}_{}".format(row, side),
                unreal.Vector(0.0, y + sign * (ROAD_HALF_WIDTH + 210.0), 8.0),
                unreal.Vector(CITY_EXTENT / 50.0, 210.0 / 50.0, 0.12))
    for column, x in enumerate((-CITY_EXTENT, 0.0, CITY_EXTENT)):
        for side, sign in enumerate((-1.0, 1.0)):
            spawn_mesh_actor(cube, "TNR_Sidewalk_NS_{}_{}".format(column, side),
                unreal.Vector(x + sign * (ROAD_HALF_WIDTH + 210.0), 0.0, 8.0),
                unreal.Vector(210.0 / 50.0, CITY_EXTENT / 50.0, 0.12))

    # Center lines are broken into short segments to avoid a continuous painted stripe.
    for road_y in (-CITY_EXTENT, 0.0, CITY_EXTENT):
        for segment in range(13):
            x = -6000.0 + segment * 1000.0
            spawn_batched_mesh(batch_actor, cube, "TNR_Marking_EW_{}_{}".format(int(road_y), segment),
                unreal.Vector(x, road_y, 1.25), unreal.Vector(220.0 / 50.0, 9.0 / 50.0, 0.025))
    for road_x in (-CITY_EXTENT, 0.0, CITY_EXTENT):
        for segment in range(13):
            y = -6000.0 + segment * 1000.0
            spawn_batched_mesh(batch_actor, cube, "TNR_Marking_NS_{}_{}".format(int(road_x), segment),
                unreal.Vector(road_x, y, 1.25), unreal.Vector(9.0 / 50.0, 220.0 / 50.0, 0.025))


def build_crosswalks(cube, batch_actor):
    # Eight bars on each approach of the central junction.
    for approach in range(4):
        for stripe in range(8):
            offset = (stripe - 3.5) * 95.0
            if approach < 2:
                x = offset
                y = (-1.0 if approach == 0 else 1.0) * 820.0
                scale = unreal.Vector(62.0 / 50.0, 34.0 / 50.0, 0.025)
            else:
                x = (-1.0 if approach == 2 else 1.0) * 820.0
                y = offset
                scale = unreal.Vector(34.0 / 50.0, 62.0 / 50.0, 0.025)
            spawn_batched_mesh(batch_actor, cube, "TNR_Crosswalk_{}_{}".format(approach, stripe),
                unreal.Vector(x, y, 1.25), scale)


def build_polygon_planters(roof_class):
    # Small hollow, chamfered polygon housings read as raised street planters.
    # The center junction sidewalks are wide enough for these low-profile forms.
    for index, (x, y) in enumerate(((-1260.0, -1260.0), (1260.0, -1260.0),
                                    (-1260.0, 1260.0), (1260.0, 1260.0))):
        planter = unreal.EditorLevelLibrary.spawn_actor_from_class(
            roof_class, unreal.Vector(x, y, 0.0), unreal.Rotator(0.0, index * 17.0, 0.0))
        if not planter:
            raise RuntimeError("Could not spawn polygon street planter " + str(index))
        mark_generated(planter, "TNR_PolygonPlanter_{:02d}".format(index))
        planter.set_editor_property("polygon_sides", (8, 12, 16, 20)[index])
        planter.set_editor_property("polygon_aspect_ratio", (0.9, 1.0, 1.15, 0.82)[index])
        planter.set_actor_scale3d(unreal.Vector(0.35, 0.35, 0.35))


def build_street_furniture(cube, cylinder, batch_actor):
    # Twelve poles sit on actual sidewalk corridors, not outside the district
    # or inside the carriageway. Engine cylinder half-height is 100 cm.
    lamp_positions = (
        (-1110.0, -1110.0), (1110.0, -1110.0),
        (-1110.0, 1110.0), (1110.0, 1110.0),
        (-2200.0, -1110.0), (2200.0, -1110.0),
        (-2200.0, 1110.0), (2200.0, 1110.0),
        (-1110.0, -2200.0), (1110.0, -2200.0),
        (-1110.0, 2200.0), (1110.0, 2200.0))
    for lamp_index, (pole_x, pole_y) in enumerate(lamp_positions):
        spawn_batched_mesh(batch_actor, cylinder, "TNR_LampPole_{:02d}".format(lamp_index),
            unreal.Vector(pole_x, pole_y, 390.0), unreal.Vector(0.12, 0.12, 3.9))
        spawn_batched_mesh(batch_actor, cube, "TNR_LampArm_{:02d}".format(lamp_index),
            unreal.Vector(pole_x + 115.0, pole_y, 760.0), unreal.Vector(2.3, 0.07, 0.07))
        spawn_light("TNR_StreetLight_{:02d}".format(lamp_index),
            unreal.Vector(pole_x + 230.0, pole_y, 760.0),
            4200.0, 1900.0, unreal.LinearColor(0.78, 0.86, 1.0, 1.0))

    # Storefront silhouettes are instanced too; their bases sit on the sidewalk.
    for index, (x, y) in enumerate(((-4700.0, -4700.0), (4700.0, -4700.0),
                                    (-4700.0, 4700.0), (4700.0, 4700.0))):
        spawn_batched_mesh(batch_actor, cube, "TNR_VendingMachine_{:02d}".format(index),
            unreal.Vector(x, y, 57.5), unreal.Vector(0.48, 0.38, 1.15))
        spawn_batched_mesh(batch_actor, cube, "TNR_StoreSign_{:02d}".format(index),
            unreal.Vector(x + 160.0, y, 150.0), unreal.Vector(1.8, 0.12, 0.45))


def main():
    ensure_folder("/Game/Maps")
    if unreal.EditorAssetLibrary.does_asset_exist(MAP_PACKAGE):
        if not unreal.EditorLevelLibrary.load_level(MAP_PACKAGE):
            raise RuntimeError("Could not load existing district blockout map.")
    else:
        if not unreal.EditorLevelLibrary.new_level(MAP_PACKAGE):
            raise RuntimeError("Could not create district blockout map.")

    # Validate dependencies before deleting the previous generated pass.
    cube = load_required_mesh("/Engine/BasicShapes/Cube")
    cylinder = load_required_mesh("/Engine/BasicShapes/Cylinder")
    building_class = load_required_class("/Script/TokyoNightRunUE.TNRProceduralBuilding")
    roof_class = load_required_class("/Script/TokyoNightRunUE.TNRArchitecturalDetail")
    batch_class = load_required_class("/Script/TokyoNightRunUE.TNRStaticMeshBatch")

    clear_generated_actors()
    batch_actor = unreal.EditorLevelLibrary.spawn_actor_from_class(
        batch_class, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator())
    if not batch_actor:
        raise RuntimeError("Could not create the static-mesh instance batch actor.")
    mark_generated(batch_actor, "TNR_DistrictStaticMeshBatch")

    build_roads(cube, batch_actor)
    build_crosswalks(cube, batch_actor)
    build_street_furniture(cube, cylinder, batch_actor)
    expected_batch_count = 142
    actual_batch_count = batch_actor.get_total_instance_count()
    if actual_batch_count != expected_batch_count:
        raise RuntimeError("Static-mesh batch count mismatch: expected " +
                           str(expected_batch_count) + ", got " + str(actual_batch_count))
    log("Validated " + str(actual_batch_count) + " repeated static-mesh instances in two HISM components.")
    build_polygon_planters(roof_class)

    building_index = 0
    for block_x in BLOCK_CENTERS:
        for block_y in BLOCK_CENTERS:
            for dx, dy in ((-880.0, -880.0), (880.0, -880.0),
                           (-880.0, 880.0), (880.0, 880.0)):
                spawn_building(building_class, roof_class,
                    block_x + dx, block_y + dy, building_index)
                building_index += 1

    player_start = unreal.EditorLevelLibrary.spawn_actor_from_class(
        unreal.PlayerStart, unreal.Vector(0.0, -6500.0, 140.0), unreal.Rotator(0.0, 90.0, 0.0))
    if not player_start:
        raise RuntimeError("Could not place the native vehicle PlayerStart.")
    mark_generated(player_start, "TNR_NativeVehicleStart")

    if not unreal.EditorLevelLibrary.save_current_level():
        raise RuntimeError("Unreal Editor did not save the generated district level.")
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
    log("Saved " + MAP_PACKAGE + " with batched markings, crosswalks and street furniture; 6 roads, sidewalks, 16 polygon buildings, rooftop details, street lights and a PlayerStart.")
    log("This is a native blockout map only. Convert/expand it to the production World Partition map and visually inspect it before packaging.")


main()
