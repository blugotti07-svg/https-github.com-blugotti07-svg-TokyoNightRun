"""Import the generated FBX into a clean Blender scene and verify geometry survived."""
import bpy
import hashlib
import json
import math
import os
import sys

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
fbx_path = os.path.abspath(args[0] if args else "TNR_Tokyo_Modular_Assets.fbx")
if not os.path.isfile(fbx_path):
    raise RuntimeError("Generated FBX not found: " + fbx_path)

manifest_path = os.path.splitext(fbx_path)[0] + ".manifest.json"
if not os.path.isfile(manifest_path):
    raise RuntimeError("Geometry provenance manifest not found: " + manifest_path)
with open(manifest_path, "r", encoding="utf-8") as stream:
    manifest = json.load(stream)
actual_hash = hashlib.sha256(open(fbx_path, "rb").read()).hexdigest()
if manifest.get("fbxSha256") != actual_hash:
    raise RuntimeError("FBX SHA-256 does not match its source manifest.")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
result = bpy.ops.import_scene.fbx(filepath=fbx_path, use_anim=False)
if "FINISHED" not in result:
    raise RuntimeError("Blender FBX importer did not finish.")

objects = {obj.name: obj for obj in bpy.context.scene.objects}
required = (
    "Shop_Apartment_05F",
    "Narrow_Retail_03F",
    "Office_Tower_08F",
    "TNR_Road_Module_01",
    "TNR_Utility_Pole_01",
    "TNR_Traffic_Signal_01",
    "TNR_Pole_Transformer_01",
    "TNR_Roadside_Utility_Cabinet",
    "TNR_Streetlight_01",
    "TNR_Japanese_Vending_Machine_01",
    "TNR_Japanese_Bus_Shelter_01",
    "TNR_Polygonal_Pedestrian_Signal_01",
    "TNR_Polygonal_Storm_Drain_01",
    "TNR_Polygonal_Manhole_Cover_01",
    "TNR_Japanese_Fire_Hydrant_01",
    "TNR_Polygonal_Street_Bollard_01",
    "TNR_Polygonal_Rooftop_HVAC_Condenser_01",
)
for name in required:
    obj = objects.get(name)
    if obj is None:
        raise RuntimeError("FBX is missing required imported asset: " + name)
    minimum_polygons = 900 if name == "TNR_Japanese_Bus_Shelter_01" else (500 if name == "TNR_Polygonal_Pedestrian_Signal_01" else (650 if name == "TNR_Polygonal_Rooftop_HVAC_Condenser_01" else (450 if name == "TNR_Polygonal_Street_Bollard_01" else (350 if name == "TNR_Japanese_Fire_Hydrant_01" else (300 if name in ("Shop_Apartment_05F", "Office_Tower_08F") else 80)))))
    if obj.type != "MESH" or len(obj.data.polygons) < minimum_polygons:
        raise RuntimeError("Imported asset has missing/under-detailed polygon geometry: " + name)
    if min(obj.dimensions) <= 0.001:
        raise RuntimeError("Imported asset has degenerate dimensions: " + name)

    if not obj.data.uv_layers:
        raise RuntimeError("Imported asset is missing UV coordinates: " + name)
    if len(obj.data.vertices) < minimum_polygons:
        raise RuntimeError("Imported asset vertex count is unexpectedly low: " + name)
    if not obj.data.materials or any(slot is None for slot in obj.data.materials):
        raise RuntimeError("Imported asset has an empty material slot: " + name)
    if any(poly.material_index >= len(obj.data.materials) for poly in obj.data.polygons):
        raise RuntimeError("Imported polygon references a missing material slot: " + name)
    if any(not math.isfinite(component) for vertex in obj.data.vertices
           for component in vertex.co):
        raise RuntimeError("Imported asset contains non-finite vertex coordinates: " + name)
    invalid_normals = [(poly.index, tuple(poly.normal), float(poly.area))
                       for poly in obj.data.polygons
                       if any(not math.isfinite(component) for component in poly.normal)]
    degenerate_faces = [
        (poly.index, tuple(round(float(v), 6) for v in poly.normal),
         float(poly.area),
         [tuple(round(float(c), 6) for c in obj.data.vertices[index].co)
          for index in poly.vertices])
        for poly in obj.data.polygons if poly.area <= 1e-10
    ]
    if invalid_normals or degenerate_faces:
        print("GEOMETRY_DIAGNOSTIC", name,
              "invalid_normals=", invalid_normals[:12],
              "degenerate_faces=", degenerate_faces[:12],
              "polygon_count=", len(obj.data.polygons))
        raise RuntimeError("Imported asset contains invalid normals or degenerate polygons: " + name)
    uv_data = obj.data.uv_layers.active.data
    if len(uv_data) != len(obj.data.loops):
        raise RuntimeError("Imported UV loop count does not match mesh loops: " + name)
    if any(not math.isfinite(component) for uv in uv_data for component in uv.uv):
        raise RuntimeError("Imported asset contains non-finite UV coordinates: " + name)

total_polygons = sum(len(obj.data.polygons) for obj in objects.values() if obj.type == "MESH")
if total_polygons <= 69217:
    raise RuntimeError("Expected street bollard, hydrant, manhole, bus shelter and pedestrian signal geometry to increase the validated baseline; got " + str(total_polygons))
if total_polygons < 2500:
    raise RuntimeError("FBX polygon count unexpectedly low: " + str(total_polygons))
cable_meshes = [obj for obj in objects.values()
                if obj.type == "MESH" and "Sagging_Overhead_Utility_Cable" in obj.name]
if len(cable_meshes) < 3:
    raise RuntimeError("FBX is missing converted overhead utility cable meshes.")

print("TNR_FBX_IMPORT_QA_OK")
print("Imported objects:", len(objects))
print("Imported mesh polygons:", total_polygons)
print("FBX:", fbx_path)
