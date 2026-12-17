"""
Tokyo Night Run: deterministic modular Japanese streetscape asset generator.

Run in Blender 3.6+:
  blender --background --python generate_tokyo_modular_assets.py

Creates editable, bevelled mesh assets in named collections and exports an FBX
beside this script. The meshes are art-source geometry, not runtime collision.
Use simplified UCX collision meshes authored in Unreal for drivable gameplay.
"""
import bpy
import hashlib
import json
import math
import os
from mathutils import Vector

# Deterministic, editable geometry; dimensions are metres.
OUTPUT = os.path.abspath(os.path.join(os.getcwd(), "TNR_Tokyo_Modular_Assets.fbx"))
COLLECTIONS = {}

def material(name, color, metallic=0.0, roughness=0.65):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
    return mat

CONCRETE = material("TNR_Concrete", (0.31, 0.33, 0.34))
DARK = material("TNR_CharcoalMetal", (0.035, 0.045, 0.055), 0.72, 0.3)
GLASS = material("TNR_TintedGlass", (0.018, 0.055, 0.075), 0.45, 0.16)
WALL = material("TNR_WarmFacade", (0.48, 0.39, 0.31))
LIGHT = material("TNR_WarmWindow", (0.85, 0.55, 0.23), 0.05, 0.24)
ASPHALT = material("TNR_Asphalt", (0.055, 0.061, 0.066), 0.0, 0.92)
PAINT = material("TNR_RoadPaint", (0.78, 0.76, 0.68), 0.0, 0.72)
TACTILE = material("TNR_Tactile_Paving", (0.78, 0.57, 0.12), 0.0, 0.88)
METAL = material("TNR_GalvanizedSteel", (0.25, 0.28, 0.3), 0.8, 0.36)

def collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    COLLECTIONS[name] = col
    return col

def move_to(obj, col):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    col.objects.link(obj)

def cube(name, location, scale, mat, col, bevel=0.025, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if mat:
        obj.data.materials.append(mat)
    if bevel > 0:
        mod = obj.modifiers.new("Machined_Edge_Bevel", "BEVEL")
        mod.width = min(bevel, min(scale) * 0.18)
        mod.segments = segments
        mod.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Blender 4.0 requires Auto Smooth for Weighted Normal; later Blender versions
    # removed this mesh flag, so guard it for forward compatibility.
    if hasattr(obj.data, "use_auto_smooth"):
        obj.data.use_auto_smooth = True
    normal = obj.modifiers.new("Weighted_Corner_Normals", "WEIGHTED_NORMAL")
    normal.keep_sharp = True
    move_to(obj, col)
    return obj

def join_mesh_objects(col, asset_name):
    meshes = [obj for obj in col.objects if obj.type == "MESH"]
    if not meshes:
        return None
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    merged = bpy.context.object
    merged.name = asset_name
    merged.data.name = asset_name + "_Mesh"
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return merged


def polygon_awning(name, center_x, front_y, z, width, col):
    """Create a sloped, six-vertex metal canopy with a folded front fascia."""
    depth = 1.05
    rise = 0.28
    verts = [
        (center_x - width / 2, front_y + 0.12, z + rise),
        (center_x + width / 2, front_y + 0.12, z + rise),
        (center_x + width / 2, front_y - depth, z),
        (center_x - width / 2, front_y - depth, z),
        (center_x - width / 2, front_y + 0.12, z + rise - 0.12),
        (center_x + width / 2, front_y + 0.12, z + rise - 0.12),
    ]
    faces = [(0, 1, 2, 3), (0, 4, 5, 1), (3, 2, 5, 4), (0, 3, 4), (1, 5, 2)]
    mesh = bpy.data.meshes.new(name + "_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(DARK)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    col.objects.link(obj)
    # Give the fascia a crisp bevel and stable shading without adding another actor.
    bevel = obj.modifiers.new("Awning_Edge_Bevel", "BEVEL")
    bevel.width = 0.025
    bevel.segments = 2
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    if hasattr(obj.data, "use_auto_smooth"):
        obj.data.use_auto_smooth = True
    normal = obj.modifiers.new("Awning_Weighted_Normals", "WEIGHTED_NORMAL")
    normal.keep_sharp = True
    return obj

def add_rooftop_water_tank(name, x, y, z, col):
    """Add a ribbed cylindrical rooftop tank and four support legs."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.72, depth=1.55,
                                        location=(x, y, z + 0.78))
    tank = bpy.context.object
    tank.name = name + "_Cylindrical_Water_Tank"
    tank.data.materials.append(METAL)
    move_to(tank, col)
    bevel = tank.modifiers.new("Tank_Rim_Bevel", "BEVEL")
    bevel.width = 0.035
    bevel.segments = 3
    bpy.context.view_layer.objects.active = tank
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    for angle in range(0, 360, 90):
        a = math.radians(angle)
        cube(name + "_Tank_Leg", (x + math.cos(a) * 0.48,
             y + math.sin(a) * 0.48, z + 0.25), (0.10, 0.10, 0.5),
             DARK, col, 0.015, 2)
    # Horizontal reinforcement bands add a readable industrial silhouette.
    for band_z in (z + 0.35, z + 0.78, z + 1.18):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.71, minor_radius=0.035,
                                         major_segments=24, minor_segments=6,
                                         location=(x, y, band_z))
        ring = bpy.context.object
        ring.name = name + "_Tank_Reinforcement_Ring"
        ring.data.materials.append(DARK)
        move_to(ring, col)

def add_octagonal_roof_vent(name, x, y, z, radius, height, col):
    """Create a faceted eight-sided rooftop exhaust stack with a rain cap."""
    sides = 8
    verts = []
    for ring_z in (z, z + height):
        for i in range(sides):
            angle = (2.0 * math.pi * i) / sides + math.pi / 8.0
            verts.append((x + math.cos(angle) * radius,
                          y + math.sin(angle) * radius, ring_z))
    faces = []
    for i in range(sides):
        nxt = (i + 1) % sides
        faces.append((i, nxt, sides + nxt, sides + i))
    faces.append(tuple(range(sides, sides * 2)))
    mesh = bpy.data.meshes.new(name + "_Octagonal_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(METAL)
    mesh.update()
    obj = bpy.data.objects.new(name + "_Octagonal_Exhaust", mesh)
    col.objects.link(obj)
    bevel = obj.modifiers.new("Vent_Facet_Bevel", "BEVEL")
    bevel.width = 0.025
    bevel.segments = 2
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    if hasattr(obj.data, "use_auto_smooth"):
        obj.data.use_auto_smooth = True
    normal = obj.modifiers.new("Vent_Weighted_Normals", "WEIGHTED_NORMAL")
    normal.keep_sharp = True
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius * 1.22,
                                        depth=0.12, location=(x, y, z + height + 0.06))
    cap = bpy.context.object
    cap.name = name + "_Octagonal_Rain_Cap"
    cap.data.materials.append(DARK)
    move_to(cap, col)
    cap_bevel = cap.modifiers.new("Vent_Cap_Bevel", "BEVEL")
    cap_bevel.width = 0.025
    cap_bevel.segments = 2
    bpy.context.view_layer.objects.active = cap
    bpy.ops.object.modifier_apply(modifier=cap_bevel.name)



def beam_between(name, start, end, thickness, mat, col):
    """Create a rectangular steel member between two 3D points."""
    a, b = Vector(start), Vector(end)
    delta = b - a
    obj = cube(name, (a + b) * 0.5, (thickness, delta.length, thickness), mat, col, 0.012, 1)
    # The beam's local long axis is Y; align it to the complete 3D
    # direction so horizontal X-span roof rails and sloped stair stringers
    # are both oriented correctly.
    obj.rotation_euler = delta.to_track_quat("Y", "Z").to_euler()
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    return obj


def add_polygonal_bay_window(name, center_x, front_y, base_z, width, height, col):
    """Build a projecting, splayed four-sided bay window with framed glazing."""
    half = width * 0.5
    flare = 0.13
    rear_y = front_y + 0.06
    front_face_y = front_y - 0.38
    verts = [
        (center_x - half, rear_y, base_z),
        (center_x + half, rear_y, base_z),
        (center_x - half, rear_y, base_z + height),
        (center_x + half, rear_y, base_z + height),
        (center_x - half, front_face_y, base_z),
        (center_x + half, front_face_y, base_z),
        (center_x - half - flare, front_face_y, base_z + height),
        (center_x + half + flare, front_face_y, base_z + height),
    ]
    mesh = bpy.data.meshes.new(name + "_Splayed_Bay_Mesh")
    mesh.from_pydata(verts, [], [(0, 2, 6, 4), (1, 5, 7, 3),
                                 (2, 3, 7, 6), (0, 4, 5, 1)])
    mesh.materials.append(CONCRETE)
    mesh.update()
    shell = bpy.data.objects.new(name + "_Splayed_Bay_Shell", mesh)
    col.objects.link(shell)

    glass_verts = [
        (center_x - half + 0.07, front_face_y - 0.018, base_z + 0.10),
        (center_x + half - 0.07, front_face_y - 0.018, base_z + 0.10),
        (center_x - half - flare + 0.07, front_face_y - 0.018, base_z + height - 0.10),
        (center_x + half + flare - 0.07, front_face_y - 0.018, base_z + height - 0.10),
    ]
    glass_mesh = bpy.data.meshes.new(name + "_Bay_Glazing_Mesh")
    glass_mesh.from_pydata(glass_verts, [], [(0, 1, 3, 2)])
    glass_mesh.materials.append(GLASS)
    glass_mesh.update()
    glazing = bpy.data.objects.new(name + "_Bay_Glazing", glass_mesh)
    col.objects.link(glazing)

    # Glazing also wraps both splayed side faces. These separate quads
    # catch oblique street lighting and reflections instead of reading as a
    # single flat pane pasted onto a projecting concrete box.
    side_glass_verts = [
        (center_x - half + 0.07 - 0.018, rear_y - 0.012, base_z + 0.10),
        (center_x - half + 0.07 - 0.018, front_face_y - 0.018, base_z + 0.10),
        (center_x - half - flare + 0.07 - 0.018, front_face_y - 0.018, base_z + height - 0.10),
        (center_x - half + 0.07 - 0.018, rear_y - 0.012, base_z + height - 0.10),
        (center_x + half - 0.07 + 0.018, rear_y - 0.012, base_z + 0.10),
        (center_x + half - 0.07 + 0.018, front_face_y - 0.018, base_z + 0.10),
        (center_x + half + flare - 0.07 + 0.018, front_face_y - 0.018, base_z + height - 0.10),
        (center_x + half - 0.07 + 0.018, rear_y - 0.012, base_z + height - 0.10),
    ]
    side_glass_mesh = bpy.data.meshes.new(name + "_Bay_Side_Glazing_Mesh")
    side_glass_mesh.from_pydata(side_glass_verts, [], [(0, 1, 2, 3), (4, 7, 6, 5)])
    side_glass_mesh.materials.append(GLASS)
    side_glass_mesh.update()
    side_glass = bpy.data.objects.new(name + "_Bay_Side_Glazing", side_glass_mesh)
    col.objects.link(side_glass)

    # Narrow structural mullions follow the angled return faces. Keeping them
    # in the building's merged mesh avoids a per-window actor explosion.
    for side in (-1, 1):
        rear_x = center_x + side * (half - 0.035)
        front_x = center_x + side * (half + flare - 0.035)
        beam_between(name + "_Bay_Side_Mullion",
                     (rear_x, rear_y - 0.035, base_z + height * 0.52),
                     (front_x, front_face_y - 0.035, base_z + height * 0.52),
                     0.035, DARK, col)

    # A perimeter frame, center mullion and transom give the projection
    # readable manufactured detail without spawning separate runtime actors.
    beam_between(name + "_Bay_Frame_Bottom",
                 (center_x - half, front_face_y - 0.04, base_z + 0.06),
                 (center_x + half, front_face_y - 0.04, base_z + 0.06),
                 0.055, METAL, col)
    beam_between(name + "_Bay_Frame_Top",
                 (center_x - half - flare, front_face_y - 0.04, base_z + height - 0.06),
                 (center_x + half + flare, front_face_y - 0.04, base_z + height - 0.06),
                 0.055, METAL, col)
    for side in (-1, 1):
        edge_x = center_x + side * (half + flare)
        beam_between(name + "_Bay_Frame_Jamb",
                     (edge_x, front_face_y - 0.04, base_z + 0.06),
                     (edge_x, front_face_y - 0.04, base_z + height - 0.06),
                     0.055, METAL, col)
    beam_between(name + "_Bay_Center_Mullion",
                 (center_x, front_face_y - 0.045, base_z + 0.08),
                 (center_x, front_face_y - 0.045, base_z + height - 0.08),
                 0.035, DARK, col)
    beam_between(name + "_Bay_Transom",
                 (center_x - half + 0.05, front_face_y - 0.045, base_z + height * 0.55),
                 (center_x + half - 0.05, front_face_y - 0.045, base_z + height * 0.55),
                 0.035, DARK, col)


def add_polygonal_satellite_dish(name, x, y, roof_z, radius, col):
    """Create a faceted rooftop satellite dish, support yoke and feed horn."""
    sides = 24
    ring_radii = (1.0, 0.78, 0.52, 0.26, 0.08)
    verts = []
    for ring_radius in ring_radii:
        dish_depth = (1.0 - ring_radius * ring_radius) * radius * 0.24
        for index in range(sides):
            angle = (2.0 * math.pi * index) / sides
            verts.append((
                x + math.cos(angle) * radius * ring_radius,
                y + dish_depth,
                roof_z + 1.15 + math.sin(angle) * radius * ring_radius,
            ))
    faces = []
    for ring in range(len(ring_radii) - 1):
        for index in range(sides):
            nxt = (index + 1) % sides
            a = ring * sides + index
            b = ring * sides + nxt
            c = (ring + 1) * sides + nxt
            d = (ring + 1) * sides + index
            faces.append((a, d, c, b))
    center_index = len(verts)
    verts.append((x, y + radius * 0.25, roof_z + 1.15))
    last_ring = (len(ring_radii) - 1) * sides
    for index in range(sides):
        faces.append((last_ring + index,
                      center_index,
                      last_ring + (index + 1) % sides))
    mesh = bpy.data.meshes.new(name + "_Satellite_Dish_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(METAL)
    mesh.update()
    dish = bpy.data.objects.new(name + "_Polygonal_Satellite_Dish", mesh)
    col.objects.link(dish)

    # A vertical polygonal rim reinforces the dish silhouette and catches rain.
    bpy.ops.mesh.primitive_torus_add(
        major_radius=radius, minor_radius=0.028,
        major_segments=sides, minor_segments=6,
        location=(x, y, roof_z + 1.15),
        rotation=(math.radians(90), 0, 0))
    rim = bpy.context.object
    rim.name = name + "_Dish_Rim"
    rim.data.materials.append(DARK)
    move_to(rim, col)

    cube(name + "_Dish_Mast", (x, y + 0.34, roof_z + 0.58),
         (0.085, 0.085, 1.16), DARK, col, 0.012, 2)
    beam_between(name + "_Dish_Yoke",
                 (x, y + 0.31, roof_z + 0.88),
                 (x, y + 0.08, roof_z + 1.15),
                 0.075, METAL, col)
    beam_between(name + "_Dish_Feed_Arm",
                 (x, y + 0.05, roof_z + 1.15),
                 (x, y + radius * 0.42, roof_z + 1.30),
                 0.045, DARK, col)
    cube(name + "_Dish_Receiver", (x, y + radius * 0.42, roof_z + 1.30),
         (0.16, 0.12, 0.12), LIGHT, col, 0.018, 2)


def add_external_fire_escape(name, width, depth, floors, col):
    """Add multi-level steel fire-escape landings, stair treads and guardrails."""
    x = width / 2 + 0.82
    run_half = max(1.35, depth * 0.30)
    step_count = 10
    for level in range(floors - 1):
        lower_z = level * 3.15 + 0.18
        upper_z = (level + 1) * 3.15 - 0.18
        direction = 1 if level % 2 == 0 else -1
        y_start = -run_half if direction > 0 else run_half
        y_end = run_half if direction > 0 else -run_half
        landing_z = (level + 1) * 3.15 - 0.20
        cube(name + "_FireEscape_Landing", (x, y_end, landing_z),
             (1.72, 1.35, 0.14), METAL, col, 0.025, 2)
        for step in range(step_count):
            t = (step + 0.5) / step_count
            y = y_start + (y_end - y_start) * t
            z = lower_z + (upper_z - lower_z) * t
            cube(name + "_FireEscape_Tread", (x, y, z),
                 (1.18, abs(y_end-y_start) / step_count * 0.94, 0.10),
                 DARK, col, 0.018, 2)
        for side in (-1, 1):
            rail_x = x + side * 0.66
            beam_between(name + "_FireEscape_Stringer", (rail_x, y_start, lower_z - 0.12),
                         (rail_x, y_end, upper_z - 0.12), 0.085, METAL, col)
            beam_between(name + "_FireEscape_Handrail", (rail_x, y_start, lower_z + 0.98),
                         (rail_x, y_end, upper_z + 0.98), 0.075, DARK, col)
            for post in range(4):
                t = post / 3
                y = y_start + (y_end - y_start) * t
                z = lower_z + (upper_z - lower_z) * t
                cube(name + "_FireEscape_Rail_Post", (rail_x, y, z + 0.48),
                     (0.065, 0.065, 0.92), METAL, col, 0.012, 1)
        for post in range(5):
            y = y_end - 0.58 + post * 0.29
            cube(name + "_FireEscape_Landing_Baluster", (x, y, landing_z + 0.46),
                 (1.55, 0.045, 0.88), METAL, col, 0.008, 1)


def add_rooftop_solar_array(name, width, depth, roof_z, col):
    """Add tilted polygonal PV modules, mounting rails and segmented cells."""
    panel_count = max(2, min(4, int(width / 3.5)))
    spacing = 1.45
    start_x = -((panel_count - 1) * spacing) / 2
    for panel in range(panel_count):
        px = start_x + panel * spacing
        py = depth * 0.16
        panel_z = roof_z + 1.38
        # The glass panel is a thin bevelled mesh, tilted toward the street.
        body = cube(name + "_Rooftop_PV_Module", (px, py, panel_z),
                    (1.28, 0.92, 0.075), GLASS, col, 0.025, 2)
        body.rotation_euler[0] = math.radians(13)
        bpy.context.view_layer.objects.active = body
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        for rail_y in (-0.49, 0.49):
            beam_between(name + "_PV_Mount_Rail",
                         (px - 0.62, py + rail_y, roof_z + 1.08),
                         (px + 0.62, py + rail_y, roof_z + 1.36),
                         0.045, METAL, col)
        # Fine cell dividers give the panel a layered, manufactured surface.
        for cell_line in range(1, 4):
            cube(name + "_PV_Cell_Divider",
                 (px - 0.62 + cell_line * 0.31, py, panel_z + 0.041),
                 (0.018, 0.84, 0.012), METAL, col, 0.002, 1)
        cube(name + "_PV_Crossbar", (px, py, panel_z + 0.042),
             (1.20, 0.018, 0.012), METAL, col, 0.002, 1)


def add_polygonal_roof_monitor(name, center_x, center_y, roof_z, width, depth, col):
    """Build a low-profile six-facet glazed roof monitor with steel ribs."""
    rise = 0.78
    profile = [
        (-width * 0.50, 0.00),
        (-width * 0.50, rise * 0.52),
        (-width * 0.24, rise),
        ( width * 0.24, rise),
        ( width * 0.50, rise * 0.52),
        ( width * 0.50, 0.00),
    ]
    y_front = center_y - depth * 0.5
    y_back = center_y + depth * 0.5
    vertices = []
    for y in (y_front, y_back):
        vertices.extend((center_x + x, y, roof_z + z) for x, z in profile)
    faces = []
    for i in range(6):
        nxt = (i + 1) % 6
        faces.append((i, nxt, 6 + nxt, 6 + i))
    faces.extend((tuple(reversed(range(6))), tuple(range(6, 12))))
    mesh = bpy.data.meshes.new(name + "_Roof_Monitor_Glazing_Mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(GLASS)
    mesh.update()
    glazing = bpy.data.objects.new(name + "_Roof_Monitor_Glazing", mesh)
    col.objects.link(glazing)

    # Perimeter steel follows every facet, with longitudinal ribs and two
    # intermediate cross-ribs. The final building join batches these pieces.
    for y in (y_front, y_back):
        for i in range(6):
            nxt = (i + 1) % 6
            beam_between(name + "_Roof_Monitor_Perimeter",
                         (center_x + profile[i][0], y, roof_z + profile[i][1]),
                         (center_x + profile[nxt][0], y, roof_z + profile[nxt][1]),
                         0.035, METAL, col)
    for i in range(6):
        beam_between(name + "_Roof_Monitor_Longitudinal_Rib",
                     (center_x + profile[i][0], y_front, roof_z + profile[i][1]),
                     (center_x + profile[i][0], y_back, roof_z + profile[i][1]),
                     0.028, METAL, col)
    for fraction in (1.0 / 3.0, 2.0 / 3.0):
        y = y_front + depth * fraction
        for i in range(6):
            nxt = (i + 1) % 6
            beam_between(name + "_Roof_Monitor_Cross_Rib",
                         (center_x + profile[i][0], y, roof_z + profile[i][1]),
                         (center_x + profile[nxt][0], y, roof_z + profile[nxt][1]),
                         0.022, METAL, col)


def building(name, width, depth, floors, facade, col, balconies=False):
    col = collection("TNR_Building_" + name)
    height = floors * 3.15
    cube(name + "_StructuralShell", (0, 0, height / 2), (width, depth, height), facade, col, 0.06, 3)
    front = -depth / 2 - 0.035
    # Recessed glazing, substantial mullions and individual sills.
    bays = max(2, int(width / 2.35))
    bay_w = (width - 0.8) / bays
    for floor in range(floors):
        z = 1.0 + floor * 3.15
        for bay in range(bays):
            x = -width / 2 + 0.4 + bay_w * (bay + 0.5)
            cube(name + "_WindowRecess", (x, front, z + 0.55),
                 (bay_w * 0.72, 0.09, 1.55), DARK, col, 0.018, 2)
            cube(name + "_Glazing", (x, front - 0.052, z + 0.58),
                 (bay_w * 0.61, 0.035, 1.36), GLASS, col, 0.008, 1)
            cube(name + "_Sill", (x, front - 0.10, z - 0.18),
                 (bay_w * 0.82, 0.22, 0.10), CONCRETE, col, 0.018, 2)
            # Selected upper facade bays project beyond the flat wall plane,
            # adding real parallax and silhouette depth at street level.
            if floors >= 3 and floor > 0 and (bay + floor) % 4 == 1:
                add_polygonal_bay_window(name + "_Polygonal_Bay",
                                         x, front, z - 0.12,
                                         bay_w * 0.58, 1.48, col)
            cube(name + "_Mullion", (x, front - 0.085, z + 0.58),
                 (0.055, 0.08, 1.42), METAL, col, 0.008, 1)
            if balconies and floor > 0 and bay % 2 == 0:
                balcony_width = bay_w * 0.95
                balcony_y = front - 0.62
                cube(name + "_BalconySlab", (x, balcony_y, z - 0.2),
                     (balcony_width, 1.05, 0.14), CONCRETE, col, 0.025, 2)
                cube(name + "_BalconyRail", (x, front - 1.12, z + 0.28),
                     (bay_w * 0.92, 0.055, 0.72), DARK, col, 0.018, 2)
                # Individual guard posts and a continuous top rail create a
                # readable, non-boxy balcony silhouette at street-camera scale.
                for rail_post in range(7):
                    post_x = x - balcony_width * 0.43 + rail_post * balcony_width * 0.86 / 6
                    cube(name + "_Balcony_Baluster", (post_x, front - 1.12, z + 0.29),
                         (0.035, 0.045, 0.68), METAL, col, 0.006, 1)
                cube(name + "_Balcony_Top_Rail", (x, front - 1.12, z + 0.66),
                     (balcony_width * 0.96, 0.075, 0.065), METAL, col, 0.012, 2)
            # Exterior split-system condenser units add dense but batched
            # mechanical detail to service elevations, not every window bay.
            if floor > 0 and (bay + floor) % 3 == 0:
                ac_y = front - 0.24
                ac_z = z - 0.05
                cube(name + "_AC_Condenser", (x + bay_w * 0.36, ac_y, ac_z),
                     (0.48, 0.30, 0.42), METAL, col, 0.035, 3)
                cube(name + "_AC_Front_Grille", (x + bay_w * 0.36, ac_y - 0.158, ac_z),
                     (0.34, 0.018, 0.30), DARK, col, 0.018, 2)
                for grille in range(5):
                    cube(name + "_AC_Louver", (x + bay_w * 0.36,
                         ac_y - 0.174, ac_z - 0.11 + grille * 0.055),
                         (0.28, 0.012, 0.012), METAL, col, 0.003, 1)
    # Street-level folded canopy and recessed entry framing.
    polygon_awning(name + "_Angular_Storefront_Awning", 0, front - 0.05, 3.0, width * 0.78, col)
    cube(name + "_Entry_Portal_Left", (-width * 0.31, front - 0.07, 1.1), (0.16, 0.18, 2.2), DARK, col, 0.02, 2)
    cube(name + "_Entry_Portal_Right", (width * 0.31, front - 0.07, 1.1), (0.16, 0.18, 2.2), DARK, col, 0.02, 2)
    # Roof parapet, mechanical plant, access housings and vents.
    cube(name + "_RoofParapet", (0, 0, height + 0.38),
         (width + 0.12, depth + 0.12, 0.72), CONCRETE, col, 0.04, 2)
    for i in range(max(2, floors // 2)):
        x = -width * 0.28 + i * (width * 0.56 / max(1, floors // 2 - 1))
        cube(name + "_RooftopHVAC", (x, 0.1, height + 0.95),
             (1.0, 0.82, 0.72), METAL, col, 0.06, 3)
        for vent in range(3):
            cube(name + "_HVACGrille", (x - 0.28 + vent * 0.28, -0.325, height + 0.98),
                 (0.045, 0.025, 0.48), DARK, col, 0.006, 1)
    cube(name + "_RoofAccess", (width * 0.24, depth * 0.18, height + 0.9),
         (1.6, 1.4, 1.05), WALL, col, 0.035, 2)
    if floors >= 3:
        add_rooftop_solar_array(name, width, depth, height, col)
        add_polygonal_roof_monitor(name + "_Roof", -width * 0.27, -depth * 0.28,
                                   height + 0.76, min(2.2, width * 0.34),
                                   min(1.8, depth * 0.22), col)
    if floors >= 5:
        add_external_fire_escape(name, width, depth, floors, col)
        add_rooftop_water_tank(name, -width * 0.25, depth * 0.2, height + 0.72, col)
        add_octagonal_roof_vent(name, width * 0.28, -depth * 0.18, height + 0.75, 0.38, 1.1, col)
        add_polygonal_satellite_dish(name + "_Rooftop", -width * 0.10,
                                     depth * 0.18, height + 0.48, 0.68, col)
    # Merge the authored facade parts into one multi-material mesh per building
    # to avoid hundreds of tiny static-mesh actors and excessive draw submission.
    join_mesh_objects(col, name)

def road_module(col):
    cube("Road_Asphalt_Section", (0, 0, -0.12), (24, 18, 0.24), ASPHALT, col, 0.04, 2)
    for x in (-8.5, 8.5):
        cube("Raised_Curb", (x, 0, 0.12), (0.32, 18, 0.28), CONCRETE, col, 0.045, 2)
        cube("Sidewalk_Module", (x * 1.22, 0, 0.03), (2.6, 18, 0.16), CONCRETE, col, 0.035, 2)
    for x in (-1.5, 1.5):
        for y in range(-8, 9, 4):
            cube("Lane_Dash", (x, y, 0.012), (0.12, 1.8, 0.025), PAINT, col, 0.004, 1)
    # Japanese-style zebra crossing, stop line and tactile warning tiles.
    for index in range(11):
        x = -6.0 + index * 1.2
        cube("Zebra_Crossing_Stripe", (x, 6.2, 0.018),
             (0.38, 2.25, 0.035), PAINT, col, 0.012, 2)
    cube("Crosswalk_Stop_Line", (0, 4.75, 0.018),
         (13.2, 0.16, 0.035), PAINT, col, 0.012, 2)
    for side in (-1, 1):
        tile_x = side * 10.35
        cube("Tactile_Warning_Tile", (tile_x, 6.2, 0.125),
             (1.45, 2.35, 0.045), TACTILE, col, 0.025, 2)
        for row in range(6):
            for column in range(4):
                cube("Tactile_Paving_Dot",
                     (tile_x + (column - 1.5) * 0.27,
                      6.2 + (row - 2.5) * 0.31, 0.16),
                     (0.12, 0.12, 0.045), TACTILE, col, 0.025, 2)
    # Drain channel and a detailed access cover.
    cube("Drain_Frame", (-7.7, 2.0, 0.17), (0.9, 1.3, 0.06), DARK, col, 0.02, 2)
    for i in range(9):
        cube("Drain_Slot", (-7.7, 1.45 + i * 0.14, 0.205),
             (0.72, 0.045, 0.018), METAL, col, 0.006, 1)
    cube("Manhole_Rim", (6.6, -3.0, 0.17), (1.05, 1.05, 0.07), METAL, col, 0.08, 4)
    cube("Manhole_Cover", (6.6, -3.0, 0.215), (0.88, 0.88, 0.035), DARK, col, 0.12, 4)
    for i in range(5):
        cube("Manhole_Rib", (6.6, -3.32 + i * 0.16, 0.239),
             (0.62, 0.025, 0.012), METAL, col, 0.004, 1)

def utility_pole(col):
    cube("Utility_Pole", (0, 0, 5.2), (0.24, 0.24, 10.4), METAL, col, 0.04, 3)
    cube("Pole_Crossarm", (0, 0, 9.35), (2.2, 0.16, 0.18), DARK, col, 0.025, 2)
    for x in (-0.82, 0, 0.82):
        cube("Ceramic_Insulator", (x, 0, 9.62), (0.16, 0.16, 0.42), CONCRETE, col, 0.035, 3)
    # Cable spline segments are separate editable curves, sagging between spans.
    for lane in (-0.55, 0.0, 0.55):
        curve = bpy.data.curves.new("Overhead_Cable_Curve", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = 0.025
        curve.bevel_resolution = 3
        spline = curve.splines.new("BEZIER")
        spline.bezier_points.add(2)
        for point, co in zip(spline.bezier_points,
                             [(-12, lane, 9.55), (0, lane + 0.8, 8.95), (12, lane, 9.55)]):
            point.co = co
            point.handle_left_type = "AUTO"
            point.handle_right_type = "AUTO"
        obj = bpy.data.objects.new("Sagging_Overhead_Utility_Cable", curve)
        col.objects.link(obj)
        curve.materials.append(DARK)

def add_traffic_signal(col):
    """Build a Japanese intersection signal with faceted heads, visors and LED lenses."""
    cube("Traffic_Signal_Pole", (0, 0, 4.0), (0.22, 0.22, 8.0), METAL, col, 0.035, 3)
    cube("Traffic_Signal_Base_Collar", (0, 0, 0.42), (0.34, 0.34, 0.42), DARK, col, 0.045, 3)
    beam_between("Traffic_Signal_Overhang", (0, 0, 7.25), (2.0, 0, 7.25), 0.16, METAL, col)
    cube("Traffic_Signal_Bracket", (1.92, 0, 6.85), (0.14, 0.16, 0.82), DARK, col, 0.025, 2)

    signal_materials = (
        material("TNR_Signal_Red", (0.9, 0.018, 0.012), 0.08, 0.24),
        material("TNR_Signal_Amber", (1.0, 0.38, 0.015), 0.08, 0.24),
        material("TNR_Signal_Green", (0.015, 0.72, 0.16), 0.08, 0.24),
    )
    for head_index, x in enumerate((1.55, 2.0)):
        z_center = 6.35 if head_index == 0 else 6.95
        cube("Traffic_Signal_Octagonal_Housing", (x, -0.18, z_center),
             (0.48, 0.42, 1.38), DARK, col, 0.075, 4)
        for lens_index, lens_mat in enumerate(signal_materials):
            z = z_center + 0.43 - lens_index * 0.43
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=16, radius=0.145, depth=0.055,
                location=(x, -0.425, z), rotation=(math.radians(90), 0, 0))
            lens = bpy.context.object
            lens.name = ("Traffic_Signal_Red_Lens", "Traffic_Signal_Amber_Lens",
                         "Traffic_Signal_Green_Lens")[lens_index]
            lens.data.materials.append(lens_mat)
            move_to(lens, col)
            cube("Traffic_Signal_Lens_Visor", (x, -0.49, z + 0.09),
                 (0.34, 0.16, 0.10), METAL, col, 0.035, 2)
        cube("Traffic_Signal_Service_Cap", (x, -0.18, z_center + 0.76),
             (0.52, 0.46, 0.12), METAL, col, 0.035, 2)
    cube("Traffic_Signal_Cable_Gland", (0.08, -0.16, 6.85),
         (0.12, 0.12, 0.32), DARK, col, 0.02, 2)


def add_pole_transformer(col):
    """Build a compact pole-mounted distribution transformer with faceted hardware."""
    # Braced mounting frame and polygonal steel transformer can.
    beam_between("Transformer_Mount_Upper_Brace", (0.05, -0.28, 8.0), (1.2, -0.28, 8.0), 0.11, METAL, col)
    beam_between("Transformer_Mount_Lower_Brace", (0.05, -0.28, 6.85), (1.2, -0.28, 6.85), 0.11, METAL, col)
    beam_between("Transformer_Mount_Diagonal_Brace", (0.12, -0.28, 6.9), (1.05, -0.28, 7.95), 0.075, DARK, col)
    center = (0.72, -0.52, 7.42)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.48, depth=1.28,
                                        location=center, rotation=(0, 0, math.radians(15)))
    tank = bpy.context.object
    tank.name = "Transformer_Dodecagonal_Tank"
    tank.data.materials.append(DARK)
    move_to(tank, col)
    # Twelve independent cooling fins follow the tank perimeter.
    for index in range(12):
        angle = math.tau * index / 12
        x = center[0] + math.cos(angle) * 0.48
        y = center[1] + math.sin(angle) * 0.48
        fin = cube("Transformer_Radial_Cooling_Fin",
                   (x, y, center[2]), (0.075, 0.16, 1.02), METAL, col, 0.012, 1)
        fin.rotation_euler[2] = angle
        bpy.context.view_layer.objects.active = fin
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    # Three stepped octagonal bushings, terminals and insulated feed-throughs.
    for index, offset in enumerate((-0.24, 0.0, 0.24)):
        x = center[0] + offset
        for tier, (z, radius, depth) in enumerate(((8.12, 0.14, 0.12),
                                                    (8.28, 0.105, 0.18),
                                                    (8.43, 0.07, 0.14))):
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius, depth=depth,
                                                location=(x, center[1], z))
            insulator = bpy.context.object
            insulator.name = "Transformer_Porcelain_Bushing"
            insulator.data.materials.append(CONCRETE if tier < 2 else METAL)
            move_to(insulator, col)
        cube("Transformer_Terminal_Lug", (x, center[1], 8.53),
             (0.09, 0.09, 0.08), METAL, col, 0.012, 1)
    cube("Transformer_Inspection_Cover", (center[0], center[1] - 0.49, center[2]),
         (0.38, 0.055, 0.52), METAL, col, 0.025, 2)
    for z in (7.18, 7.42, 7.66):
        cube("Transformer_Cover_Bolt", (center[0], center[1] - 0.53, z),
             (0.055, 0.025, 0.055), DARK, col, 0.008, 1)
    cube("Transformer_Lightning_Arrester", (1.26, -0.52, 7.96),
         (0.12, 0.12, 0.54), CONCRETE, col, 0.035, 4)
    cube("Transformer_Lower_Drip_Shield", (center[0], center[1], 6.76),
         (1.02, 0.82, 0.10), DARK, col, 0.025, 2)



def add_polygonal_utility_cabinet(col):
    """Detailed Japanese roadside power/telecom cabinet with faceted hardware."""
    name = "TNR_Roadside_Utility_Cabinet"
    x, y, z = -5.45, -1.75, 0.98
    cube("Utility_Cabinet_Main_Housing", (x, y, z),
         (0.92, 0.68, 1.62), DARK, col, 0.075, 4)
    cube("Utility_Cabinet_Recessed_Door", (x, y - 0.354, z + 0.015),
         (0.72, 0.035, 1.42), METAL, col, 0.035, 3)
    cube("Utility_Cabinet_Door_Inset", (x, y - 0.379, z + 0.015),
         (0.62, 0.018, 1.30), DARK, col, 0.025, 2)
    # Twelve-sided cap and footing break up the silhouette without a costly actor count.
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.53, depth=0.12,
                                        location=(x, y, z + 0.86))
    cap = bpy.context.object
    cap.name = "Utility_Cabinet_Dodecagonal_Rain_Cap"
    cap.data.materials.append(METAL)
    move_to(cap, col)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.56, depth=0.16,
                                        location=(x, y, 0.16))
    footing = bpy.context.object
    footing.name = "Utility_Cabinet_Octagonal_Pedestal"
    footing.data.materials.append(CONCRETE)
    move_to(footing, col)
    cube("Utility_Cabinet_Concrete_Pad", (x, y, 0.055),
         (1.28, 1.02, 0.11), CONCRETE, col, 0.035, 2)
    # Deep louver blades, shadow gaps and a rain hood.
    for index in range(9):
        lz = z - 0.43 + index * 0.105
        blade = cube("Utility_Cabinet_Louver_Blade", (x - 0.17, y - 0.405, lz),
                     (0.34, 0.045, 0.045), METAL, col, 0.012, 2)
        blade.rotation_euler[0] = math.radians(-12)
    cube("Utility_Cabinet_Louver_Rain_Hood", (x - 0.17, y - 0.43, z + 0.07),
         (0.43, 0.07, 0.075), DARK, col, 0.018, 2)
    # Twelve-sided meter bezel, inset face, status lamp and lock barrel.
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.135, depth=0.055,
                                        location=(x + 0.20, y - 0.414, z + 0.43),
                                        rotation=(math.radians(90), 0, 0))
    meter = bpy.context.object
    meter.name = "Utility_Cabinet_Dodecagonal_Meter_Bezel"
    meter.data.materials.append(METAL)
    move_to(meter, col)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.092, depth=0.02,
                                        location=(x + 0.20, y - 0.45, z + 0.43),
                                        rotation=(math.radians(90), 0, 0))
    face = bpy.context.object
    face.name = "Utility_Cabinet_Meter_Glass"
    face.data.materials.append(GLASS)
    move_to(face, col)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.035, depth=0.025,
                                        location=(x + 0.20, y - 0.468, z + 0.43),
                                        rotation=(math.radians(90), 0, 0))
    lamp = bpy.context.object
    lamp.name = "Utility_Cabinet_Status_Indicator"
    lamp.data.materials.append(LIGHT)
    move_to(lamp, col)
    cube("Utility_Cabinet_Lock_Bar", (x + 0.26, y - 0.42, z - 0.18),
         (0.035, 0.045, 0.17), DARK, col, 0.012, 2)
    cube("Utility_Cabinet_Lock_Handle", (x + 0.21, y - 0.46, z - 0.18),
         (0.12, 0.035, 0.035), METAL, col, 0.012, 2)
    # Corner fasteners and side-mounted polygonal junction housing.
    for bx in (x - 0.29, x + 0.29):
        for bz in (z - 0.59, z + 0.62):
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.025, depth=0.018,
                                                location=(bx, y - 0.438, bz),
                                                rotation=(math.radians(90), 0, 0))
            bolt = bpy.context.object
            bolt.name = "Utility_Cabinet_Octagonal_Fastener"
            bolt.data.materials.append(METAL)
            move_to(bolt, col)
    cube("Utility_Cabinet_Side_Junction_Box", (x + 0.49, y + 0.02, z - 0.12),
         (0.16, 0.34, 0.52), METAL, col, 0.035, 3)
    for index in range(5):
        cube("Utility_Cabinet_Side_Vent", (x + 0.58, y - 0.10, z - 0.28 + index * 0.075),
             (0.025, 0.18, 0.025), DARK, col, 0.006, 1)
    join_mesh_objects(col, name)


def add_polygonal_streetlight(col):
    """Build a faceted Japanese streetlight with a tapered pole and octagonal LED head."""
    name = "TNR_Streetlight_01"
    x, y, base_z = 8.2, 2.8, 0.0
    # Twelve-sided tapered shaft: dense silhouette without a high actor count.
    sides = 12
    rings = ((0.18, 0.22), (0.145, 1.15), (0.105, 5.9), (0.085, 7.15))
    verts = []
    for radius, height in rings:
        for i in range(sides):
            angle = 2.0 * math.pi * i / sides
            verts.append((x + math.cos(angle) * radius,
                          y + math.sin(angle) * radius, base_z + height))
    faces = []
    for ring in range(len(rings) - 1):
        for i in range(sides):
            nxt = (i + 1) % sides
            a, b = ring * sides + i, ring * sides + nxt
            faces.append((a, b, sides + b, sides + a))
            sides_offset = (ring + 1) * sides
            next_offset = (ring + 2) * sides
            faces[-1] = (ring * sides + i, ring * sides + nxt,
                         sides_offset + nxt, sides_offset + i)
    faces.append(tuple(range(sides)))
    top_offset = (len(rings) - 1) * sides
    faces.append(tuple(top_offset + i for i in range(sides)))
    mesh = bpy.data.meshes.new(name + "_Tapered_12Sided_Pole_Mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(METAL)
    mesh.update()
    pole = bpy.data.objects.new(name + "_Tapered_Pole", mesh)
    col.objects.link(pole)

    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.31, depth=0.22,
                                        location=(x, y, 0.14))
    footing = bpy.context.object
    footing.name = name + "_Dodecagonal_Base_Flange"
    footing.data.materials.append(DARK)
    move_to(footing, col)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.235, depth=0.12,
                                        location=(x, y, 0.30))
    collar = bpy.context.object
    collar.name = name + "_Octagonal_Service_Collar"
    collar.data.materials.append(METAL)
    move_to(collar, col)

    # Angled cantilever and paired gussets make the arm read as engineered steel.
    beam_between(name + "_Cantilever_Arm", (x, y, 7.02),
                 (x + 1.45, y - 0.08, 7.28), 0.105, DARK, col)
    beam_between(name + "_Arm_Gusset", (x + 0.22, y - 0.01, 6.99),
                 (x + 0.66, y - 0.04, 7.26), 0.065, METAL, col)
    beam_between(name + "_Head_Bracket", (x + 1.24, y - 0.08, 7.27),
                 (x + 1.38, y - 0.08, 7.02), 0.075, METAL, col)

    # Octagonal LED housing, inset diffuser, rim and radial heat-sink fins.
    head_x, head_y, head_z = x + 1.42, y - 0.08, 6.92
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.34, depth=0.28,
                                        location=(head_x, head_y, head_z))
    housing = bpy.context.object
    housing.name = name + "_Octagonal_LED_Housing"
    housing.data.materials.append(DARK)
    move_to(housing, col)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.285, depth=0.045,
                                        location=(head_x, head_y, head_z - 0.16))
    diffuser = bpy.context.object
    diffuser.name = name + "_Frosted_LED_Diffuser"
    diffuser.data.materials.append(LIGHT)
    move_to(diffuser, col)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.31, minor_radius=0.025,
                                     major_segments=8, minor_segments=6,
                                     location=(head_x, head_y, head_z - 0.13))
    rim = bpy.context.object
    rim.name = name + "_Octagonal_Lens_Rim"
    rim.data.materials.append(METAL)
    move_to(rim, col)
    for index in range(8):
        angle = 2.0 * math.pi * index / 8
        beam_between(name + "_Radial_HeatSink_Fin",
                     (head_x + math.cos(angle) * 0.13,
                      head_y + math.sin(angle) * 0.13, head_z + 0.14),
                     (head_x + math.cos(angle) * 0.29,
                      head_y + math.sin(angle) * 0.29, head_z + 0.14),
                     0.035, METAL, col)
    for bolt_index in range(4):
        angle = 2.0 * math.pi * bolt_index / 4
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.022, depth=0.018,
            location=(head_x + math.cos(angle) * 0.255,
                      head_y + math.sin(angle) * 0.255, head_z - 0.19))
        bolt = bpy.context.object
        bolt.name = name + "_SixSided_Lens_Fastener"
        bolt.data.materials.append(METAL)
        move_to(bolt, col)
    join_mesh_objects(col, name)



def add_polygonal_japanese_vending_machine(col):
    """Build a detailed Tokyo vending machine with glass, shelves and 20 cans."""
    name = "TNR_Japanese_Vending_Machine_01"
    x, y, z = -3.85, -2.35, 1.0
    # Main folded-steel enclosure and inset front service panel.
    cube("Vending_Machine_Main_Cabinet", (x, y, z),
         (0.94, 0.78, 1.96), DARK, col, 0.055, 4)
    cube("Vending_Machine_Front_Frame", (x, y - 0.405, z + 0.04),
         (0.84, 0.045, 1.78), METAL, col, 0.035, 3)
    cube("Vending_Machine_Display_Backplate", (x, y - 0.435, z + 0.30),
         (0.76, 0.025, 1.13), DARK, col, 0.018, 2)
    cube("Vending_Machine_Glass_Display", (x, y - 0.458, z + 0.31),
         (0.73, 0.018, 1.08), GLASS, col, 0.012, 2)
    # Five faceted product bays across four rows, each with a visible shelf lip.
    for row in range(4):
        row_z = z + 0.68 + row * 0.245
        cube("Vending_Machine_Shelf", (x, y - 0.482, row_z - 0.105),
             (0.69, 0.035, 0.025), METAL, col, 0.006, 1)
        for column in range(5):
            can_x = x - 0.275 + column * 0.1375
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=0.047, depth=0.145,
                location=(can_x, y - 0.505, row_z),
                rotation=(math.radians(90), 0, 0))
            can = bpy.context.object
            can.name = "Vending_Machine_Twelve_Sided_Product_Can"
            can.data.materials.append((LIGHT, METAL, PAINT, CONCRETE)[(row + column) % 4])
            move_to(can, col)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=0.049, depth=0.012,
                location=(can_x, y - 0.586, row_z),
                rotation=(math.radians(90), 0, 0))
            lid = bpy.context.object
            lid.name = "Vending_Machine_Can_Rim"
            lid.data.materials.append(METAL)
            move_to(lid, col)
    # Upper illuminated header with a stepped octagonal trim.
    cube("Vending_Machine_Lightbox_Header", (x, y - 0.438, z + 0.89),
         (0.74, 0.035, 0.19), LIGHT, col, 0.018, 2)
    cube("Vending_Machine_Header_Trim", (x, y - 0.463, z + 0.89),
         (0.78, 0.025, 0.23), METAL, col, 0.022, 2)
    # Payment interface: recessed screen, coin return, bill slot and buttons.
    panel_x = x + 0.365
    cube("Vending_Machine_Control_Panel", (panel_x, y - 0.45, z - 0.02),
         (0.105, 0.035, 1.22), DARK, col, 0.012, 2)
    cube("Vending_Machine_Digital_Display", (panel_x, y - 0.475, z + 0.43),
         (0.075, 0.018, 0.13), GLASS, col, 0.008, 2)
    cube("Vending_Machine_Coin_Slot", (panel_x, y - 0.48, z + 0.20),
         (0.055, 0.018, 0.025), METAL, col, 0.004, 1)
    cube("Vending_Machine_Bill_Acceptor", (panel_x, y - 0.48, z + 0.08),
         (0.06, 0.018, 0.045), METAL, col, 0.004, 1)
    cube("Vending_Machine_Coin_Return", (panel_x, y - 0.48, z - 0.16),
         (0.07, 0.018, 0.075), METAL, col, 0.008, 2)
    for button_index in range(4):
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8, radius=0.018, depth=0.014,
            location=(panel_x, y - 0.49, z + 0.28 - button_index * 0.075),
            rotation=(math.radians(90), 0, 0))
        button = bpy.context.object
        button.name = "Vending_Machine_Octagonal_Selection_Button"
        button.data.materials.append(LIGHT)
        move_to(button, col)
    # Lower retrieval hatch and polygonal hinge/lock hardware.
    cube("Vending_Machine_Product_Retrieval_Hatch", (x - 0.12, y - 0.465, z - 0.63),
         (0.53, 0.035, 0.25), METAL, col, 0.025, 3)
    cube("Vending_Machine_Retrieval_Recess", (x - 0.12, y - 0.49, z - 0.63),
         (0.43, 0.018, 0.15), DARK, col, 0.018, 2)
    for side in (-1, 1):
        for level in range(3):
            cube("Vending_Machine_Side_Vent", (x + side * 0.478, y + 0.05, z - 0.35 + level * 0.11),
                 (0.018, 0.34, 0.035), METAL, col, 0.006, 1)
    for corner_x in (-0.39, 0.39):
        for corner_z in (-0.82, 0.84):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.018, depth=0.018,
                location=(x + corner_x, y - 0.49, z + corner_z),
                rotation=(math.radians(90), 0, 0))
            fastener = bpy.context.object
            fastener.name = "Vending_Machine_Octagonal_Fastener"
            fastener.data.materials.append(METAL)
            move_to(fastener, col)
    join_mesh_objects(col, name)


def add_polygonal_storm_drain(col):
    """Build a cast-iron Tokyo curb drain with a recessed channel and serviceable grate."""
    # Recessed basin and perimeter frame.
    cube("Storm_Drain_Recessed_Channel", (0.0, 0.0, 0.035), (1.55, 0.92, 0.07), DARK, col, 0.025, 2)
    cube("Storm_Drain_Frame_Front", (0.0, -0.48, 0.105), (1.68, 0.10, 0.15), METAL, col, 0.018, 2)
    cube("Storm_Drain_Frame_Back", (0.0, 0.48, 0.105), (1.68, 0.10, 0.15), METAL, col, 0.018, 2)
    cube("Storm_Drain_Frame_Left", (-0.79, 0.0, 0.105), (0.10, 0.86, 0.15), METAL, col, 0.018, 2)
    cube("Storm_Drain_Frame_Right", (0.79, 0.0, 0.105), (0.10, 0.86, 0.15), METAL, col, 0.018, 2)
    # Twenty individually bevelled steel grate ribs leave drainage gaps between them.
    for index in range(20):
        x = -0.70 + index * (1.40 / 19.0)
        rib = cube("Storm_Drain_Grate_Rib_{:02d}".format(index + 1),
                   (x, 0.0, 0.145), (0.038, 0.78, 0.075), METAL, col, 0.009, 2)
    # Eight-sided recessed fasteners and inspection markers at the frame corners.
    for x in (-0.70, 0.70):
        for y in (-0.39, 0.39):
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.035, depth=0.018,
                                                location=(x, y, 0.19))
            bolt = bpy.context.object
            bolt.name = "Storm_Drain_Octagonal_Frame_Fastener"
            bolt.data.materials.append(DARK)
            move_to(bolt, col)
    # Side outlet collars suggest a real connection to the stormwater network.
    for x in (-0.82, 0.82):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.10, depth=0.07,
                                            location=(x, 0.0, 0.055),
                                            rotation=(0.0, math.pi / 2.0, 0.0))
        collar = bpy.context.object
        collar.name = "Storm_Drain_Dodecagonal_Side_Outlet"
        collar.data.materials.append(DARK)
        move_to(collar, col)
    join_mesh_objects(col, "TNR_Polygonal_Storm_Drain_01")


def add_polygonal_manhole_cover(col):
    """Build a detailed Japanese roadway inspection cover with concentric rings and radial relief."""
    # Thick 32-sided cast-iron plate and raised polygonal seating rim.
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.66, depth=0.105,
                                        location=(0.0, 0.0, 0.085))
    plate = bpy.context.object
    plate.name = "Manhole_ThirtyTwo_Sided_Cast_Iron_Plate"
    plate.data.materials.append(DARK)
    move_to(plate, col)
    bevel = plate.modifiers.new("Manhole_Plate_Edge_Bevel", "BEVEL")
    bevel.width = 0.018
    bevel.segments = 3
    bpy.context.view_layer.objects.active = plate
    bpy.ops.object.modifier_apply(modifier=bevel.name)

    for radius, minor, z in ((0.68, 0.035, 0.12), (0.54, 0.018, 0.145),
                             (0.34, 0.014, 0.145)):
        bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=minor,
                                         major_segments=32, minor_segments=8,
                                         location=(0.0, 0.0, z))
        ring = bpy.context.object
        ring.name = "Manhole_Concentric_Raised_Rim"
        ring.data.materials.append(METAL)
        move_to(ring, col)

    # Thirty-two radial anti-slip ribs and a segmented central inspection medallion.
    for index in range(32):
        angle = (2.0 * math.pi * index) / 32.0
        start = Vector((math.cos(angle) * 0.16, math.sin(angle) * 0.16, 0.148))
        end = Vector((math.cos(angle) * 0.49, math.sin(angle) * 0.49, 0.148))
        rib = beam_between("Manhole_Radial_AntiSlip_Rib_{:02d}".format(index + 1),
                           start, end, 0.018, METAL, col)
        rib.rotation_euler[2] += angle
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.22, depth=0.018,
                                        location=(0.0, 0.0, 0.151))
    medallion = bpy.context.object
    medallion.name = "Manhole_Sixteen_Sided_Center_Medallion"
    medallion.data.materials.append(METAL)
    move_to(medallion, col)

    # Recessed fastener pockets and twelve-sided stainless fasteners.
    for index in range(12):
        angle = (2.0 * math.pi * index) / 12.0
        x, y = math.cos(angle) * 0.585, math.sin(angle) * 0.585
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.026, depth=0.014,
                                            location=(x, y, 0.15))
        bolt = bpy.context.object
        bolt.name = "Manhole_Dodecagonal_Retaining_Fastener"
        bolt.data.materials.append(DARK)
        move_to(bolt, col)

    # Small raised grip bosses at alternating points around the outer ring.
    for index in range(16):
        angle = (2.0 * math.pi * index) / 16.0
        x, y = math.cos(angle) * 0.505, math.sin(angle) * 0.505
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.018, depth=0.012,
                                            location=(x, y, 0.151))
        boss = bpy.context.object
        boss.name = "Manhole_Octagonal_Grip_Boss"
        boss.data.materials.append(DARK)
        move_to(boss, col)
    join_mesh_objects(col, "TNR_Polygonal_Manhole_Cover_01")




def add_polygonal_japanese_bus_shelter(col):
    """Build a detailed modular Japanese curbside shelter with glazing, bench and route furniture."""
    # Broad folded roof, drip edges and under-roof structural rails.
    cube("Bus_Shelter_Folded_Roof_Canopy", (0.0, 0.0, 2.68),
         (4.75, 1.82, 0.14), DARK, col, 0.045, 3)
    for y in (-0.82, 0.82):
        cube("Bus_Shelter_Roof_Fascia", (0.0, y, 2.59),
             (4.58, 0.075, 0.16), METAL, col, 0.018, 2)
    cube("Bus_Shelter_Rear_Roof_Gutter", (0.0, 0.89, 2.52),
         (4.52, 0.075, 0.10), METAL, col, 0.012, 2)
    for x in (-1.75, -0.9, 0.0, 0.9, 1.75):
        cube("Bus_Shelter_Roof_Rib", (x, 0.0, 2.585),
             (0.045, 1.55, 0.045), METAL, col, 0.008, 1)
        cube("Bus_Shelter_Underside_LED_Diffuser", (x, -0.42, 2.565),
             (0.22, 0.025, 0.025), LIGHT, col, 0.006, 1)

    # Four hollow-looking octagonal support columns with machined base plates and caps.
    for x in (-2.12, 2.12):
        for y in (-0.70, 0.70):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.075, depth=2.52,
                location=(x, y, 1.30))
            post = bpy.context.object
            post.name = "Bus_Shelter_Octagonal_Support_Post"
            post.data.materials.append(METAL)
            move_to(post, col)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.16, depth=0.12,
                location=(x, y, 0.08))
            foot = bpy.context.object
            foot.name = "Bus_Shelter_Octagonal_Foot_Plate"
            foot.data.materials.append(DARK)
            move_to(foot, col)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=0.115, depth=0.09,
                location=(x, y, 2.58))
            cap = bpy.context.object
            cap.name = "Bus_Shelter_Dodecagonal_Post_Cap"
            cap.data.materials.append(DARK)
            move_to(cap, col)
            for angle_index in range(4):
                angle = math.pi * 0.5 * angle_index
                bpy.ops.mesh.primitive_cylinder_add(
                    vertices=8, radius=0.018, depth=0.018,
                    location=(x + math.cos(angle) * 0.115,
                              y + math.sin(angle) * 0.115, 0.15))
                bolt = bpy.context.object
                bolt.name = "Bus_Shelter_Octagonal_Anchor_Bolt"
                bolt.data.materials.append(METAL)
                move_to(bolt, col)

    # Rear and side laminated-glass wind screens with individual mullions.
    for index, x in enumerate((-1.38, 0.0, 1.38)):
        cube("Bus_Shelter_Tinted_Rear_Glass_Panel",
             (x, 0.695, 1.48), (1.30, 0.035, 1.62), GLASS, col, 0.012, 2)
        for edge in (-0.65, 0.65):
            cube("Bus_Shelter_Rear_Glazing_Mullion",
                 (x + edge, 0.665, 1.48), (0.035, 0.075, 1.72),
                 METAL, col, 0.008, 1)
    for x in (-2.10, 2.10):
        cube("Bus_Shelter_Tinted_Side_Glass_Panel",
             (x, 0.0, 1.43), (0.035, 1.22, 1.52), GLASS, col, 0.012, 2)
        for y in (-0.60, 0.0, 0.60):
            cube("Bus_Shelter_Side_Glazing_Mullion",
                 (x, y, 1.43), (0.075, 0.035, 1.62),
                 METAL, col, 0.008, 1)

    # Cantilever braces and perimeter rails strengthen the shelter silhouette.
    for x in (-1.90, 1.90):
        beam_between("Bus_Shelter_Roof_Cantilever_Brace",
                     (x, 0.65, 2.30), (x, -0.45, 2.62), 0.065, METAL, col)
    for x in (-1.6, -0.8, 0.0, 0.8, 1.6):
        cube("Bus_Shelter_Rear_Transom_Rail",
             (x, 0.66, 2.27), (0.045, 0.075, 0.06), DARK, col, 0.008, 1)

    # Slatted stainless bench, individual legs, backrest and end brackets.
    for index in range(5):
        y = -0.12 + index * 0.105
        cube("Bus_Shelter_Bench_Slat",
             (0.0, y, 0.57), (2.95, 0.082, 0.075), METAL, col, 0.012, 2)
    for x in (-1.22, 0.0, 1.22):
        cube("Bus_Shelter_Bench_Support_Leg",
             (x, 0.08, 0.31), (0.075, 0.075, 0.48), DARK, col, 0.012, 2)
        cube("Bus_Shelter_Bench_Backrest_Bracket",
             (x, 0.38, 0.84), (0.055, 0.055, 0.62), DARK, col, 0.008, 1)
    for index in range(3):
        cube("Bus_Shelter_Bench_Backrest_Slat",
             (0.0, 0.40, 0.77 + index * 0.14),
             (2.95, 0.065, 0.075), METAL, col, 0.012, 2)

    # Route map case, backlit timetable panel, and passenger information screen.
    cube("Bus_Shelter_Route_Map_Frame",
         (-1.52, -0.57, 1.62), (0.58, 0.10, 1.02), DARK, col, 0.025, 3)
    cube("Bus_Shelter_Route_Map_Glass",
         (-1.52, -0.632, 1.62), (0.49, 0.018, 0.91), GLASS, col, 0.008, 1)
    for index in range(6):
        cube("Bus_Shelter_Route_Map_Line",
             (-1.52, -0.646, 1.96 - index * 0.12),
             (0.34 if index % 2 else 0.40, 0.008, 0.012),
             LIGHT if index == 0 else PAINT, col, 0.002, 1)
    cube("Bus_Shelter_Digital_Timetable_Housing",
         (1.48, -0.60, 1.78), (0.72, 0.12, 0.52), DARK, col, 0.025, 3)
    cube("Bus_Shelter_Digital_Timetable_Display",
         (1.48, -0.668, 1.79), (0.61, 0.018, 0.39), LIGHT, col, 0.012, 2)
    for index in range(4):
        cube("Bus_Shelter_Display_Status_Indicator",
             (1.28 + index * 0.13, -0.681, 1.56),
             (0.045, 0.012, 0.025), METAL, col, 0.004, 1)

    # Freestanding route marker above the roof, with a faceted sign housing.
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.055, depth=0.95,
                                        location=(1.86, -0.58, 3.14))
    mast = bpy.context.object
    mast.name = "Bus_Shelter_Dodecagonal_Route_Sign_Mast"
    mast.data.materials.append(METAL)
    move_to(mast, col)
    cube("Bus_Shelter_Route_Sign_Housing",
         (1.86, -0.60, 3.52), (0.78, 0.16, 0.46), DARK, col, 0.035, 3)
    cube("Bus_Shelter_Route_Sign_Inset",
         (1.86, -0.69, 3.52), (0.62, 0.025, 0.30), LIGHT, col, 0.012, 2)
    for x in (1.57, 1.72, 1.86, 2.00, 2.15):
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8, radius=0.018, depth=0.018,
            location=(x, -0.712, 3.52))
        fastener = bpy.context.object
        fastener.name = "Bus_Shelter_Octagonal_Sign_Fastener"
        fastener.data.materials.append(METAL)
        move_to(fastener, col)

    # Lower protective kick plates, drainage slots and tactile boarding marker.
    for x in (-1.55, -0.78, 0.0, 0.78, 1.55):
        cube("Bus_Shelter_Lower_Kick_Plate",
             (x, 0.66, 0.24), (0.70, 0.055, 0.20), DARK, col, 0.012, 2)
    for index in range(12):
        x = -0.66 + index * 0.12
        cube("Bus_Shelter_Roof_Drainage_Slot",
             (x, 0.94, 2.51), (0.055, 0.012, 0.045), DARK, col, 0.004, 1)
    cube("Bus_Shelter_Tactile_Boarding_Pad",
         (0.0, -1.08, 0.025), (1.25, 0.48, 0.05), TACTILE, col, 0.012, 2)
    for index in range(8):
        x = -0.48 + index * 0.137
        for y in (-1.22, -1.02, -0.82):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4,
                                                  radius=0.035,
                                                  location=(x, y, 0.075))
            dot = bpy.context.object
            dot.name = "Bus_Shelter_Tactile_Paving_Dome"
            dot.data.materials.append(PAINT)
            move_to(dot, col)

    # Separate machined corner brackets and maintenance access fasteners.
    for x in (-1.95, 1.95):
        for z in (2.38, 2.52):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=0.024, depth=0.018,
                location=(x, -0.72, z), rotation=(math.radians(90), 0, 0))
            screw = bpy.context.object
            screw.name = "Bus_Shelter_Dodecagonal_Maintenance_Screw"
            screw.data.materials.append(DARK)
            move_to(screw, col)
    join_mesh_objects(col, "TNR_Japanese_Bus_Shelter_01")



def add_polygonal_pedestrian_signal(col):
    """Create a Japanese pedestrian crossing signal with faceted housings and tactile controls."""
    # Eight-sided steel mast, base shoe, access hatch and anchor hardware.
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.105, depth=4.55,
                                        location=(0.0, 0.0, 2.30))
    mast = bpy.context.object
    mast.name = "Pedestrian_Signal_Octagonal_Mast"
    mast.data.materials.append(METAL)
    move_to(mast, col)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.23, depth=0.24,
                                        location=(0.0, 0.0, 0.14))
    base = bpy.context.object
    base.name = "Pedestrian_Signal_Dodecagonal_Base_Collar"
    base.data.materials.append(DARK)
    move_to(base, col)
    cube("Pedestrian_Signal_Mast_Access_Hatch",
         (0.0, -0.104, 0.78), (0.12, 0.035, 0.36), DARK, col, 0.012, 2)
    for x in (-0.055, 0.055):
        for z in (0.65, 0.91):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.018, depth=0.018,
                location=(x, -0.128, z), rotation=(math.radians(90), 0, 0))
            bolt = bpy.context.object
            bolt.name = "Pedestrian_Signal_Octagonal_Base_Fastener"
            bolt.data.materials.append(METAL)
            move_to(bolt, col)

    # Cantilever arm and twelve-sided joint collars.
    beam_between("Pedestrian_Signal_Cantilever_Arm",
                 (0.0, 0.0, 4.18), (0.0, -0.82, 4.18), 0.085, METAL, col)
    for y in (-0.08, -0.74):
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.13, depth=0.12,
                                            location=(0.0, y, 4.18),
                                            rotation=(math.radians(90), 0, 0))
        collar = bpy.context.object
        collar.name = "Pedestrian_Signal_Dodecagonal_Arm_Collar"
        collar.data.materials.append(DARK)
        move_to(collar, col)

    # Main octagonal signal cabinet with separate front and rear service covers.
    cube("Pedestrian_Signal_Octagonal_Cabinet",
         (0.0, -0.93, 3.66), (0.86, 0.34, 1.30), DARK, col, 0.10, 4)
    cube("Pedestrian_Signal_Front_Bezel",
         (0.0, -1.115, 3.69), (0.68, 0.045, 1.08), METAL, col, 0.045, 3)
    cube("Pedestrian_Signal_Recessed_Lens",
         (0.0, -1.145, 3.69), (0.55, 0.025, 0.91), GLASS, col, 0.035, 3)
    # Two stylized raised walk/don't-walk pictograms, each built from faceted primitives.
    cube("Pedestrian_Signal_Stop_Icon_Panel",
         (0.0, -1.165, 3.91), (0.36, 0.018, 0.34), PAINT, col, 0.025, 2)
    cube("Pedestrian_Signal_Walk_Icon_Panel",
         (0.0, -1.165, 3.48), (0.36, 0.018, 0.34), LIGHT, col, 0.025, 2)
    for z in (3.91, 3.48):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6,
                                              radius=0.105, location=(0.0, -1.19, z))
        icon = bpy.context.object
        icon.name = "Pedestrian_Signal_Faceted_Icon_Core"
        icon.scale = (0.70, 0.24, 1.0)
        icon.data.materials.append(METAL if z > 3.7 else DARK)
        move_to(icon, col)
    for x in (-0.31, 0.31):
        cube("Pedestrian_Signal_Lens_Gasket",
             (x, -1.14, 3.69), (0.035, 0.05, 1.02), DARK, col, 0.012, 2)

    # Deep rain hoods, top cap, drainage lip and side vent slots.
    cube("Pedestrian_Signal_Top_Rain_Hood",
         (0.0, -1.18, 4.30), (0.94, 0.48, 0.12), METAL, col, 0.045, 3)
    cube("Pedestrian_Signal_Lower_Drip_Lip",
         (0.0, -1.18, 3.03), (0.88, 0.42, 0.07), DARK, col, 0.025, 2)
    for x in (-0.39, 0.39):
        for index in range(5):
            cube("Pedestrian_Signal_Side_Vent_Slot",
                 (x, -0.94, 3.35 + index * 0.12),
                 (0.025, 0.13, 0.035), DARK, col, 0.006, 1)
    for x in (-0.36, 0.36):
        for z in (3.12, 4.20):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=0.025, depth=0.025,
                location=(x, -1.205, z), rotation=(math.radians(90), 0, 0))
            screw = bpy.context.object
            screw.name = "Pedestrian_Signal_Dodecagonal_Bezel_Screw"
            screw.data.materials.append(DARK)
            move_to(screw, col)

    # Accessible push-button station, speaker grille and raised tactile symbols.
    cube("Pedestrian_Signal_Push_Button_Housing",
         (0.0, -0.18, 1.32), (0.42, 0.22, 0.48), DARK, col, 0.055, 3)
    cube("Pedestrian_Signal_Push_Button_Face",
         (0.0, -0.302, 1.39), (0.30, 0.035, 0.27), METAL, col, 0.045, 3)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.095, depth=0.055,
                                        location=(0.0, -0.342, 1.39),
                                        rotation=(math.radians(90), 0, 0))
    button = bpy.context.object
    button.name = "Pedestrian_Signal_Dodecagonal_Actuator"
    button.data.materials.append(LIGHT)
    move_to(button, col)
    cube("Pedestrian_Signal_Braille_Plate",
         (0.0, -0.30, 1.15), (0.30, 0.035, 0.09), METAL, col, 0.012, 2)
    for x in (-0.075, -0.025, 0.025, 0.075):
        for z in (1.13, 1.17):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4,
                                                  radius=0.012,
                                                  location=(x, -0.326, z))
            dot = bpy.context.object
            dot.name = "Pedestrian_Signal_Braille_Dot"
            dot.data.materials.append(DARK)
            move_to(dot, col)
    cube("Pedestrian_Signal_Audio_Grille",
         (0.0, -0.30, 1.02), (0.28, 0.035, 0.09), DARK, col, 0.012, 2)
    for index in range(7):
        cube("Pedestrian_Signal_Audio_Perforation",
             (-0.105 + index * 0.035, -0.322, 1.02),
             (0.012, 0.008, 0.045), METAL, col, 0.002, 1)

    # Pole-mounted street-name plate and reflective banding.
    cube("Pedestrian_Signal_Street_Name_Bracket",
         (0.0, -0.02, 2.85), (0.62, 0.10, 0.08), METAL, col, 0.012, 2)
    cube("Pedestrian_Signal_Street_Name_Plate",
         (0.0, -0.10, 2.97), (0.78, 0.07, 0.25), DARK, col, 0.035, 3)
    cube("Pedestrian_Signal_Street_Name_Inset",
         (0.0, -0.143, 2.97), (0.66, 0.018, 0.15), LIGHT, col, 0.018, 2)
    for z in (2.02, 2.10):
        cube("Pedestrian_Signal_Reflective_Mast_Band",
             (0.0, -0.107, z), (0.22, 0.012, 0.035), LIGHT, col, 0.006, 1)

    join_mesh_objects(col, "TNR_Polygonal_Pedestrian_Signal_01")


def add_polygonal_japanese_fire_hydrant(col):
    """Build a compact Japanese street hydrant with faceted cast-metal fittings."""
    name = "TNR_Japanese_Fire_Hydrant_01"
    x, y, ground = 5.25, -3.65, 0.0

    def cylinder(part, radius, depth, z, vertices=24, mat=METAL,
                 location_x=x, location_y=y):
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=vertices, radius=radius, depth=depth,
            location=(location_x, location_y, z))
        obj = bpy.context.object
        obj.name = name + "_" + part
        obj.data.materials.append(mat)
        move_to(obj, col)
        bevel = obj.modifiers.new("Hydrant_Cast_Edge_Bevel", "BEVEL")
        bevel.width = min(0.025, radius * 0.12)
        bevel.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bevel.name)
        if hasattr(obj.data, "use_auto_smooth"):
            obj.data.use_auto_smooth = True
        normal = obj.modifiers.new("Hydrant_Weighted_Normals", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
        return obj

    # Stepped octagonal plinth and twelve-sided barrel create a readable silhouette.
    cylinder("Octagonal_Base_Foot", 0.43, 0.16, ground + 0.12, 8, DARK)
    cylinder("Dodecagonal_Base_Collar", 0.36, 0.19, ground + 0.29, 12, METAL)
    cylinder("Main_Cast_Barrel", 0.285, 0.92, ground + 0.82, 24, PAINT)
    cylinder("Upper_Dodecagonal_Crown", 0.34, 0.18, ground + 1.34, 12, METAL)
    cylinder("Domed_Top_Cap", 0.29, 0.20, ground + 1.52, 16, PAINT)
    cylinder("Top_Operating_Nut", 0.105, 0.19, ground + 1.70, 8, DARK)
    cylinder("Top_Operating_Stem", 0.055, 0.13, ground + 1.86, 12, METAL)

    # Raised circumferential cast ribs and gasket rings catch wet highlights.
    for index, z in enumerate((0.43, 0.57, 1.10, 1.24, 1.43)):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.292 if z < 1.30 else 0.345,
            minor_radius=0.026, major_segments=24, minor_segments=8,
            location=(x, y, ground + z))
        ring = bpy.context.object
        ring.name = name + "_Barrel_Raised_Ring_" + str(index)
        ring.data.materials.append(DARK if index in (1, 3) else METAL)
        move_to(ring, col)

    # Two opposing hose outlets use faceted flanges, necks and removable caps.
    for side in (-1, 1):
        outlet_x = x + side * 0.37
        cylinder("Hose_Outlet_Dodecagonal_Flange", 0.19, 0.11,
                 ground + 0.91, 12, METAL, outlet_x, y)
        neck = cylinder("Hose_Outlet_Faceted_Neck", 0.125, 0.29,
                        ground + 0.91, 16, DARK, outlet_x + side * 0.12, y)
        neck.rotation_euler[1] = math.radians(90)
        bpy.context.view_layer.objects.active = neck
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
        cap_x = outlet_x + side * 0.29
        cylinder("Hose_Outlet_Cap", 0.145, 0.10, ground + 0.91,
                 12, PAINT, cap_x, y)
        for bolt in range(8):
            angle = math.radians(bolt * 45)
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.022, depth=0.035,
                location=(cap_x, y + math.cos(angle) * 0.112,
                          ground + 0.91 + math.sin(angle) * 0.112),
                rotation=(math.radians(90), 0, 0))
            fastener = bpy.context.object
            fastener.name = name + "_Outlet_Dodecagonal_Fastener"
            fastener.data.materials.append(METAL)
            move_to(fastener, col)

    # Front inspection plate, four fasteners, and a raised identification badge.
    cube(name + "_Front_Inspection_Plate",
         (x, y - 0.292, ground + 0.86), (0.24, 0.035, 0.34),
         DARK, col, 0.025, 3)
    cube(name + "_Raised_Identification_Badge",
         (x, y - 0.316, ground + 0.88), (0.15, 0.018, 0.16),
         LIGHT, col, 0.018, 2)
    for side in (-1, 1):
        for height in (0.74, 0.98):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.018, depth=0.028,
                location=(x + side * 0.095, y - 0.32, ground + height),
                rotation=(math.radians(90), 0, 0))
            screw = bpy.context.object
            screw.name = name + "_Inspection_Dodecagonal_Screw"
            screw.data.materials.append(METAL)
            move_to(screw, col)

    # Small polygonal drain plug and anti-slip service lugs complete the casting.
    cylinder("Lower_Drain_Plug", 0.075, 0.08, ground + 0.38, 8, DARK)
    for angle in range(0, 360, 45):
        a = math.radians(angle)
        cube(name + "_Base_AntiSlip_Lug",
             (x + math.cos(a) * 0.38, y + math.sin(a) * 0.38, ground + 0.18),
             (0.10, 0.07, 0.045), METAL, col, 0.008, 1)

    join_mesh_objects(col, name)



def add_polygonal_japanese_bollard(col):
    """Build a heavy Japanese sidewalk bollard with faceted castings and reflective bands."""
    name = "TNR_Polygonal_Street_Bollard_01"
    x, y, ground = 6.35, -4.15, 0.0

    def vertical_cylinder(part, radius, depth, z, sides, mat):
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=sides, radius=radius, depth=depth,
            location=(x, y, ground + z))
        obj = bpy.context.object
        obj.name = name + "_" + part
        obj.data.materials.append(mat)
        move_to(obj, col)
        bevel = obj.modifiers.new("Bollard_Cast_Edge_Bevel", "BEVEL")
        bevel.width = min(0.018, radius * 0.10)
        bevel.segments = 2
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bevel.name)
        if hasattr(obj.data, "use_auto_smooth"):
            obj.data.use_auto_smooth = True
        normal = obj.modifiers.new("Bollard_Weighted_Normals", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
        return obj

    # Wide octagonal ground shoe and a twelve-sided locking collar.
    vertical_cylinder("Octagonal_Ground_Shoe", 0.30, 0.12, 0.08, 8, DARK)
    vertical_cylinder("Dodecagonal_Base_Flange", 0.245, 0.12, 0.19, 12, METAL)
    vertical_cylinder("Tapered_Cast_Socket", 0.19, 0.18, 0.34, 16, DARK)
    vertical_cylinder("Main_ThirtyTwo_Sided_Post", 0.125, 0.86, 0.86, 32, METAL)
    vertical_cylinder("Upper_Dodecagonal_Crown", 0.155, 0.13, 1.34, 12, DARK)
    vertical_cylinder("Sixteen_Sided_Cap", 0.145, 0.12, 1.46, 16, METAL)
    vertical_cylinder("Top_Reflector_Housing", 0.11, 0.07, 1.555, 16, LIGHT)

    # Three raised reflective bands are separated by dark weather grooves.
    for index, z in enumerate((0.72, 0.94, 1.16)):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.128, minor_radius=0.018,
            major_segments=32, minor_segments=8,
            location=(x, y, ground + z))
        ring = bpy.context.object
        ring.name = name + "_Reflective_TwelveFacet_Band_" + str(index)
        ring.data.materials.append(LIGHT)
        move_to(ring, col)
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.127, minor_radius=0.009,
            major_segments=32, minor_segments=6,
            location=(x, y, ground + z - 0.035))
        groove = bpy.context.object
        groove.name = name + "_Band_Recess_Groove_" + str(index)
        groove.data.materials.append(DARK)
        move_to(groove, col)

    # Twelve radial gussets stiffen the socket and create readable low-angle detail.
    for index in range(12):
        angle = math.radians(index * 30)
        rib = cube(
            name + "_Socket_Radial_Gusset",
            (x + math.cos(angle) * 0.175, y + math.sin(angle) * 0.175, ground + 0.36),
            (0.075, 0.045, 0.16), METAL, col, 0.012, 2)
        rib.rotation_euler[2] = angle
        bpy.context.view_layer.objects.active = rib
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    # Eight recessed-looking base fasteners and a twelve-sided service plug.
    for index in range(8):
        angle = math.radians(index * 45)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=8, radius=0.026, depth=0.035,
            location=(x + math.cos(angle) * 0.235,
                      y + math.sin(angle) * 0.235, ground + 0.155))
        bolt = bpy.context.object
        bolt.name = name + "_Octagonal_Anchor_Bolt"
        bolt.data.materials.append(DARK)
        move_to(bolt, col)
    vertical_cylinder("Dodecagonal_Service_Plug", 0.052, 0.035, 0.43, 12, DARK)

    # The cap has a raised crown and small machined rain lip.
    vertical_cylinder("Crown_Rain_Lip", 0.165, 0.035, 1.405, 16, DARK)
    vertical_cylinder("Top_Crown_Boss", 0.065, 0.035, 1.61, 12, METAL)
    join_mesh_objects(col, name)



def add_polygonal_rooftop_hvac_condenser(col):
    """Build a detailed rooftop HVAC condenser with a guarded axial fan and service hardware."""
    name = "TNR_Polygonal_Rooftop_HVAC_Condenser_01"
    x, y, z = -5.8, 4.4, 0.0
    # Weather-resistant folded cabinet with a chamfered service-side shell.
    body = cube(name + "_Chamfered_Cabinet", (x, y, z + 0.82),
                (2.15, 1.05, 1.64), CONCRETE, col, 0.085, 4)
    cube(name + "_Lower_Drain_Pan", (x, y, z + 0.12),
         (2.22, 1.12, 0.16), DARK, col, 0.035, 3)
    cube(name + "_Upper_Rain_Cap", (x, y, z + 1.68),
         (2.24, 1.14, 0.12), METAL, col, 0.045, 3)

    # Raised access panel, perimeter gasket, handle and twelve fasteners.
    cube(name + "_Service_Door_Gasket", (x + 0.73, y - 0.536, z + 0.78),
         (0.48, 0.035, 0.88), DARK, col, 0.035, 3)
    cube(name + "_Service_Door", (x + 0.73, y - 0.562, z + 0.78),
         (0.40, 0.025, 0.80), METAL, col, 0.025, 3)
    cube(name + "_Door_Handle", (x + 0.73, y - 0.585, z + 0.82),
         (0.055, 0.035, 0.22), DARK, col, 0.012, 2)
    for side in (-1, 1):
        for height in (0.43, 0.67, 0.91, 1.15, 1.39, 1.58):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=8, radius=0.022, depth=0.028,
                location=(x + 0.73 + side * 0.17, y - 0.585, z + height),
                rotation=(math.radians(90), 0, 0))
            bolt = bpy.context.object
            bolt.name = name + "_Service_Door_Octagonal_Bolt"
            bolt.data.materials.append(DARK)
            move_to(bolt, col)

    # Axial fan is recessed behind a twelve-segment protective shroud.
    fan_x, fan_y, fan_z = x - 0.43, y - 0.57, z + 0.91
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.47, minor_radius=0.055,
        major_segments=48, minor_segments=10,
        location=(fan_x, fan_y, fan_z),
        rotation=(math.radians(90), 0, 0))
    shroud = bpy.context.object
    shroud.name = name + "_FortyEightSegment_Fan_Shroud"
    shroud.data.materials.append(DARK)
    move_to(shroud, col)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.39, minor_radius=0.018,
        major_segments=48, minor_segments=6,
        location=(fan_x, fan_y - 0.012, fan_z),
        rotation=(math.radians(90), 0, 0))
    inner_ring = bpy.context.object
    inner_ring.name = name + "_Inner_Guard_Ring"
    inner_ring.data.materials.append(METAL)
    move_to(inner_ring, col)

    # Radial grille bars are separate editable mesh members before final merge.
    for index in range(16):
        angle = math.radians(index * 22.5)
        # Keep these narrow rotated grille bars unbevelled: Blender's bevel
        # modifier can collapse the tiny end faces into zero-area polygons
        # after the bars are rotated and joined into the exported FBX.
        bar = cube(name + "_Fan_Guard_Radial_Bar",
                   (fan_x + math.sin(angle) * 0.235, fan_y - 0.025,
                    fan_z + math.cos(angle) * 0.235),
                   (0.018, 0.025, 0.76), METAL, col, 0.0, 1)
        bar.rotation_euler[1] = angle
        bpy.context.view_layer.objects.active = bar
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    # Seven swept fan blades use tapered polygon faces rather than flat decals.
    for index in range(7):
        angle = math.radians(index * (360.0 / 7.0))
        blade_verts = []
        for radius, width, sweep in ((0.09, 0.075, 0.00),
                                     (0.39, 0.13, 0.16)):
            for side in (-1, 1):
                a = angle + sweep + side * width
                blade_verts.append((fan_x + math.sin(a) * radius,
                                    fan_y + 0.035,
                                    fan_z + math.cos(a) * radius))
        mesh = bpy.data.meshes.new(name + "_Swept_Fan_Blade_Mesh")
        mesh.from_pydata(blade_verts, [], [(0, 2, 3, 1)])
        mesh.materials.append(METAL)
        mesh.update()
        blade = bpy.data.objects.new(name + "_Swept_Fan_Blade", mesh)
        col.objects.link(blade)
        solid = blade.modifiers.new("Fan_Blade_Sheet_Thickness", "SOLIDIFY")
        solid.thickness = 0.018
        bevel = blade.modifiers.new("Fan_Blade_Edge_Bevel", "BEVEL")
        bevel.width = 0.008
        bevel.segments = 2
        bpy.context.view_layer.objects.active = blade
        bpy.ops.object.modifier_apply(modifier=solid.name)
        bpy.ops.object.modifier_apply(modifier=bevel.name)

    # Polygonal hub, bearing cap and central retaining fastener.
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.13, depth=0.10,
                                        location=(fan_x, fan_y - 0.045, fan_z),
                                        rotation=(math.radians(90), 0, 0))
    hub = bpy.context.object
    hub.name = name + "_Sixteen_Sided_Fan_Hub"
    hub.data.materials.append(DARK)
    move_to(hub, col)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.055, depth=0.12,
                                        location=(fan_x, fan_y - 0.11, fan_z),
                                        rotation=(math.radians(90), 0, 0))
    cap = bpy.context.object
    cap.name = name + "_Dodecagonal_Bearing_Cap"
    cap.data.materials.append(METAL)
    move_to(cap, col)

    # Deep side louvers, condenser coil fins and service conduit.
    for side in (-1, 1):
        side_x = x + side * 1.085
        for row in range(11):
            cube(name + "_Side_Louver_Blade",
                 (side_x, y - 0.36 + row * 0.072, z + 0.42),
                 (0.035, 0.055, 0.72), DARK, col, 0.012, 2)
        for fin in range(18):
            cube(name + "_Condenser_Coil_Fin",
                 (side_x + side * 0.026, y - 0.39 + fin * 0.045, z + 1.18),
                 (0.018, 0.018, 0.38), METAL, col, 0.004, 1)
    cube(name + "_Refrigerant_Service_Conduit",
         (x - 0.93, y + 0.555, z + 0.50),
         (0.07, 0.07, 0.76), DARK, col, 0.018, 2)
    for foot_x in (-0.82, 0.82):
        for foot_y in (-0.38, 0.38):
            cube(name + "_Vibration_Isolator_Foot",
                 (x + foot_x, y + foot_y, z + 0.08),
                 (0.22, 0.22, 0.16), DARK, col, 0.025, 2)
    join_mesh_objects(col, name)


def unwrap_meshes_for_export():
    """Create usable UV0 islands on every mesh, including custom polygon parts."""
    mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    for obj in mesh_objects:
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(island_margin=0.025)
        bpy.ops.object.mode_set(mode="OBJECT")
        if not obj.data.uv_layers:
            raise RuntimeError("UV unwrap did not create UV0 for " + obj.name)
        obj.data.uv_layers.active.name = "UVMap"
    bpy.ops.object.select_all(action="DESELECT")


def main():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for c in list(bpy.data.collections):
        if c.name != bpy.context.scene.collection.name:
            bpy.data.collections.remove(c)
    col = collection("TNR_Architecture_Modular")
    building("Shop_Apartment_05F", 10, 8, 5, WALL, col, True)
    building("Narrow_Retail_03F", 7, 6, 3, CONCRETE, col, False)
    building("Office_Tower_08F", 14, 10, 8, WALL, col, False)
    road = collection("TNR_Road_Infrastructure")
    road_module(road)
    join_mesh_objects(road, "TNR_Road_Module_01")
    storm_drain = collection("TNR_Storm_Drain")
    add_polygonal_storm_drain(storm_drain)
    manhole = collection("TNR_Manhole_Cover")
    add_polygonal_manhole_cover(manhole)
    utility = collection("TNR_Street_Utilities")
    utility_pole(utility)
    join_mesh_objects(utility, "TNR_Utility_Pole_01")
    transformer = collection("TNR_Pole_Transformer")
    add_pole_transformer(transformer)
    join_mesh_objects(transformer, "TNR_Pole_Transformer_01")
    cabinet = collection("TNR_Roadside_Utility_Cabinet")
    add_polygonal_utility_cabinet(cabinet)
    signals = collection("TNR_Traffic_Signals")
    add_traffic_signal(signals)
    join_mesh_objects(signals, "TNR_Traffic_Signal_01")
    streetlight = collection("TNR_Streetlight")
    add_polygonal_streetlight(streetlight)
    vending_machine = collection("TNR_Vending_Machine")
    add_polygonal_japanese_vending_machine(vending_machine)
    bus_shelter = collection("TNR_Japanese_Bus_Shelter")
    add_polygonal_japanese_bus_shelter(bus_shelter)
    pedestrian_signal = collection("TNR_Pedestrian_Signal")
    add_polygonal_pedestrian_signal(pedestrian_signal)
    fire_hydrant = collection("TNR_Japanese_Fire_Hydrant")
    add_polygonal_japanese_fire_hydrant(fire_hydrant)
    street_bollard = collection("TNR_Polygonal_Street_Bollard")
    add_polygonal_japanese_bollard(street_bollard)
    rooftop_hvac = collection("TNR_Rooftop_HVAC_Condenser")
    add_polygonal_rooftop_hvac_condenser(rooftop_hvac)
    # Validate authored source geometry before exporting. Fail CI on missing
    # modules, degenerate dimensions, missing rooftop detail or missing cables.
    expected_meshes = (
        "Shop_Apartment_05F", "Narrow_Retail_03F", "Office_Tower_08F",
        "TNR_Road_Module_01", "TNR_Utility_Pole_01", "TNR_Traffic_Signal_01", "TNR_Pole_Transformer_01",
        "TNR_Roadside_Utility_Cabinet", "TNR_Streetlight_01",
        "TNR_Japanese_Vending_Machine_01", "TNR_Japanese_Bus_Shelter_01", "TNR_Polygonal_Pedestrian_Signal_01", "TNR_Polygonal_Storm_Drain_01",
        "TNR_Polygonal_Manhole_Cover_01", "TNR_Japanese_Fire_Hydrant_01",
        "TNR_Polygonal_Street_Bollard_01", "TNR_Polygonal_Rooftop_HVAC_Condenser_01",
    )
    objects = {obj.name: obj for obj in bpy.context.scene.objects}
    for asset_name in expected_meshes:
        if asset_name not in objects:
            raise RuntimeError("Missing required mesh asset: " + asset_name)
        obj = objects[asset_name]
        minimum_polygons = 900 if asset_name == "TNR_Japanese_Bus_Shelter_01" else (500 if asset_name == "TNR_Polygonal_Pedestrian_Signal_01" else (650 if asset_name == "TNR_Polygonal_Rooftop_HVAC_Condenser_01" else (450 if asset_name == "TNR_Polygonal_Street_Bollard_01" else (350 if asset_name == "TNR_Japanese_Fire_Hydrant_01" else (200 if asset_name == "TNR_Polygonal_Manhole_Cover_01" else 40)))))
        if obj.type != "MESH" or len(obj.data.polygons) < minimum_polygons:
            raise RuntimeError(
                "Asset is not detailed enough ({} polygons; expected at least {}): {}".format(
                    len(obj.data.polygons) if obj.type == "MESH" else 0,
                    minimum_polygons,
                    asset_name,
                )
            )
        if min(obj.dimensions) <= 0.001:
            raise RuntimeError("Degenerate mesh bounds: " + asset_name)
    cable_count = sum(1 for obj in bpy.context.scene.objects
                      if obj.type == "CURVE" and "Sagging_Overhead_Utility_Cable" in obj.name)
    if cable_count < 3:
        raise RuntimeError("Expected three editable sagging utility cables.")
    if "Shop_Apartment_05F" not in objects or len(objects["Shop_Apartment_05F"].data.polygons) < 300:
        raise RuntimeError("Shop facade is missing its high-detail geometry.")
    if len(objects["Office_Tower_08F"].data.polygons) < 300:
        raise RuntimeError("Office tower is missing its high-detail geometry.")

    # Blender's FBX exporter does not accept CURVE in object_types on
    # Blender 4.x. Convert the beveled utility cables to mesh geometry first,
    # then export a predictable mesh-only interchange file.
    cable_curves = [obj for obj in bpy.context.scene.objects if obj.type == "CURVE"]
    bpy.ops.object.select_all(action="DESELECT")
    for cable in cable_curves:
        cable.select_set(True)
    if cable_curves:
        bpy.context.view_layer.objects.active = cable_curves[0]
        bpy.ops.object.convert(target="MESH")
    exported_cables = [obj for obj in bpy.context.scene.objects
                       if obj.type == "MESH" and "Sagging_Overhead_Utility_Cable" in obj.name]
    if len(exported_cables) < 3:
        raise RuntimeError("Utility cable curve-to-mesh conversion failed.")

    # UV0 is required for the UE PBR material pass (asphalt maps, facade
    # roughness/normal detail and weather masks); unwrap custom polygon meshes too.
    unwrap_meshes_for_export()

    # Export all authored mesh assets with stable object names.
    bpy.ops.object.select_all(action="SELECT")
    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    result = bpy.ops.export_scene.fbx(filepath=OUTPUT, use_selection=True,
                                      apply_scale_options="FBX_SCALE_ALL",
                                      object_types={"MESH"},
                                      mesh_smooth_type="FACE",
                                      add_leaf_bones=False,
                                      bake_anim=False)
    if "FINISHED" not in result or not os.path.isfile(OUTPUT) or os.path.getsize(OUTPUT) < 50000:
        raise RuntimeError("FBX export failed or produced an implausibly small file.")
    manifest = {
        "assetBatch": "TNR_Tokyo_Modular_Assets",
        "generator": "generate_tokyo_modular_assets.py",
        "blenderVersion": bpy.app.version_string,
        "units": "metres",
        "fbxFile": os.path.basename(OUTPUT),
        "fbxBytes": os.path.getsize(OUTPUT),
        "fbxSha256": hashlib.sha256(open(OUTPUT, "rb").read()).hexdigest(),
        "assets": [
            {
                "name": obj.name,
                "type": obj.type,
                "vertices": len(obj.data.vertices) if obj.type == "MESH" else 0,
                "polygons": len(obj.data.polygons) if obj.type == "MESH" else 0,
                "uvLayers": [layer.name for layer in obj.data.uv_layers] if obj.type == "MESH" else [],
                "materials": [slot.material.name for slot in obj.material_slots if slot.material],
                "bounds": [round(float(v), 4) for v in obj.dimensions],
            }
            for obj in sorted(bpy.context.scene.objects, key=lambda item: item.name)
            if obj.type in {"MESH", "CURVE"}
        ],
    }
    manifest_path = os.path.splitext(OUTPUT)[0] + ".manifest.json"
    with open(manifest_path, "w", encoding="utf-8") as stream:
        json.dump(manifest, stream, indent=2)
        stream.write("\n")
    print("TNR_ASSET_EXPORT_OK:", OUTPUT)
    print("TNR_ASSET_MANIFEST_OK:", manifest_path)
    print("Import in UE as source geometry; author simplified collision separately.")

if __name__ == "__main__":
    main()
