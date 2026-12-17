import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const base=join(process.cwd(),'Unreal/TokyoNightRunUE');
const p=JSON.parse(await readFile(join(base,'TokyoNightRunUE.uproject'),'utf8'));
assert.equal(p.EngineAssociation,'5.9');assert.ok(p.Modules?.some(x=>x.Name==='TokyoNightRunUE'));
for(const name of ['ChaosVehiclesPlugin','PCG'])assert.ok(p.Plugins?.some(x=>x.Name===name&&x.Enabled));
const build=await readFile(join(base,'Source/TokyoNightRunUE/TokyoNightRunUE.Build.cs'),'utf8');
for(const name of ['Core','CoreUObject','Engine','InputCore','ChaosVehicles','ChaosVehiclesCore','Chaos','PhysicsCore','PCG'])assert.ok(build.includes('"'+name+'"'),'missing dependency '+name);
const pawn=await readFile(join(base,'Source/TokyoNightRunUE/TNRVehiclePawn.cpp'),'utf8');
for(const name of ['Throttle','Steering','Brake','Handbrake'])assert.ok(pawn.includes('"'+name+'"'),'missing input '+name);
assert.ok(pawn.includes('EnableStreamingSource'));
assert.ok(pawn.includes('UChaosWheeledVehicleMovementComponent') && pawn.includes('bUseAutoReverse = true'), 'S/brake must engage Chaos automatic reverse at low speed');
assert.ok(pawn.indexOf('bUseAutoReverse = true') < pawn.indexOf('void ATNRVehiclePawn::BeginPlay()'), 'automatic reverse must be configured before the vehicle physics component initializes');
const input=await readFile(join(base,'Config/DefaultInput.ini'),'utf8');
for(const key of ['Gamepad_RightTriggerAxis','Gamepad_LeftTriggerAxis','Gamepad_LeftX','Gamepad_FaceButton_Bottom'])assert.ok(input.includes(key),'missing controller mapping '+key);
assert.ok(input.includes('bUseMouseForTouch=True'));
const saveHeader=await readFile(join(base,'Source/TokyoNightRunUE/TNRSaveGame.h'),'utf8');
for(const field of ['Coins','SelectedVehicleId','OwnedVehicleIds','LastDistrictId','GraphicsQuality'])assert.ok(saveHeader.includes(field),'missing save field '+field);
const lifecycle=await readFile(join(base,'Source/TokyoNightRunUE/TNRPlatformSubsystem.cpp'),'utf8');
for(const hook of ['ApplicationWillEnterBackgroundDelegate','ApplicationHasEnteredForegroundDelegate','SaveGameToSlot','LoadGameFromSlot','OnApplicationSuspended.Broadcast','OnApplicationResumed.Broadcast'])assert.ok(lifecycle.includes(hook),'missing lifecycle/save integration '+hook);
const profiles=await readFile(join(base,'Config/DefaultDeviceProfiles.ini'),'utf8');
for(const platform of ['[Windows DeviceProfile]','[Android DeviceProfile]','[IOS DeviceProfile]'])assert.ok(profiles.includes(platform),'missing device profile '+platform);
assert.ok(profiles.includes('r.MobileHDR=0')&&profiles.includes('r.Streaming.PoolSize=512'));
const scalability=await readFile(join(base,'Config/DefaultScalability.ini'),'utf8');
for(const group of ['[ViewDistanceQuality@0]','[ViewDistanceQuality@3]','[ShadowQuality@0]','[ShadowQuality@3]','[TextureQuality@0]','[TextureQuality@3]'])assert.ok(scalability.includes(group),'missing scalability tier '+group);
const config=await readFile(join(base,'Config/DefaultEngine.ini'),'utf8');
assert.ok(config.includes('GlobalDefaultGameMode=/Script/TokyoNightRunUE.TNRGameMode')&&config.includes('bSubstepping=True'));
for(const setting of ['r.DynamicGlobalIlluminationMethod=1','r.ReflectionMethod=1','r.Shadow.Virtual.Enable=1','r.Nanite.ProjectEnabled=True','r.VirtualTextures=True','r.TextureStreaming=True','r.Streaming.PoolSize=3072'])assert.ok(config.includes(setting),'missing renderer baseline '+setting);
const buildScript=await readFile(join(base,'Build-TokyoNightRunUE.bat'),'utf8');
assert.ok(buildScript.includes('Build.bat')&&buildScript.includes('TokyoNightRunUEEditor'));
assert.ok(buildScript.includes('TNR_Tokyo_WP.umap')&&buildScript.includes('RunUAT.bat'),'packaging must require the authored playable map');
assert.ok(buildScript.includes('CONFIG=Shipping') && buildScript.includes('Get-FileHash') && buildScript.includes('manifest.json'), 'Windows Shipping package must emit SHA-256 manifest');
const wetRoadHeader=await readFile(join(base,'Source/TokyoNightRunUE/TNRWetRoadController.h'),'utf8');
const wetRoadCpp=await readFile(join(base,'Source/TokyoNightRunUE/TNRWetRoadController.cpp'),'utf8');
for(const api of ['SetWeatherTargets','RefreshWetRoadMaterials','GetCurrentWetness','TNR_Wetness','TNR_PuddleAmount','TNR_RainIntensity'])assert.ok(wetRoadHeader.includes(api)||wetRoadCpp.includes(api),'missing wet-road API/parameter '+api);
for(const behavior of ['TActorIterator','ActorHasTag','CreateAndSetMaterialInstanceDynamic','FInterpTo','SetScalarParameterValue','SetActorTickEnabled(false)'])assert.ok(wetRoadCpp.includes(behavior),'missing wet-road runtime behavior '+behavior);

const geometryGenerator=await readFile(join(base,'Tools/Blender/generate_tokyo_modular_assets.py'),'utf8');
for(const token of ['add_rooftop_solar_array','Balcony_Baluster','_AC_Condenser','_PV_Cell_Divider','add_polygonal_bay_window','_Splayed_Bay_Shell','_Bay_Glazing','_Bay_Side_Glazing','_Bay_Side_Mullion','_Bay_Center_Mullion','add_polygonal_satellite_dish','_Satellite_Dish_Mesh','_Dish_Receiver','faces.append((a, d, c, b))','add_polygonal_roof_monitor','add_polygonal_roof_monitor(name + "_Roof"','_Roof_Monitor_Glazing','_Roof_Monitor_Perimeter','_Roof_Monitor_Longitudinal_Rib','_Roof_Monitor_Cross_Rib','delta.to_track_quat'])assert.ok(geometryGenerator.includes(token),'missing polygon-dense streetscape geometry feature '+token);

const wetNightSpec=await readFile(join(base,'WET_NIGHT_MATERIAL_AND_LIGHTING_SPEC.md'),'utf8');
for(const term of ['TNR_RainIntensity','TNR_Wetness','TNR_PuddleAmount','FinalRough','PuddleMask','moving-headlight','Surface Cache','Hit Lighting','16.67 ms','UE 5.9 editor compile/load success'])assert.ok(wetNightSpec.includes(term),'missing wet-night material/test contract '+term);
assert.ok(wetNightSpec.includes('Never set the whole wet road to zero roughness'));

const headlightHeader=await readFile(join(base,'Source/TokyoNightRunUE/TNRHeadlightTestRig.h'),'utf8');
const headlightCpp=await readFile(join(base,'Source/TokyoNightRunUE/TNRHeadlightTestRig.cpp'),'utf8');
for(const token of ['LeftHeadlight','RightHeadlight','TravelDistance','TravelSpeed','PathCenter'])assert.ok(headlightHeader.includes(token),'missing headlight rig property '+token);
for(const token of ['USpotLightComponent','SetIntensity','SetOuterConeAngle','SetAttenuationRadius','SetActorLocation','SetActorRotation'])assert.ok(headlightCpp.includes(token),'missing moving headlight behavior '+token);
const editorScript=await readFile(join(base,'Scripts/CreateWetNightTestBlock.py'),'utf8');
for(const token of ['M_TNR_WetAsphalt','TNR_Wetness','TNR_PuddleAmount','TNR_RainIntensity','TNR_WetNight_Test','Streetlight_A','Streetlight_B','TNRHeadlightTestRig','save_current_level'])assert.ok(editorScript.includes(token),'missing editor test-block authoring step '+token);

const wetNightScript=await readFile(join(base,'Scripts/CreateWetNightTestBlock.py'),'utf8');
for(const token of ['MaterialExpressionMultiply','rain_scale','film_alpha','TNR_RainIntensity','TNR_Wetness','TNR_PuddleAmount','TNR_WetNight_Test','TNR_PuddleMask','TNR_TireWearMask'])assert.ok(wetNightScript.includes(token),'missing wet-night graph wiring '+token);
assert.ok(!wetNightScript.includes('rain_gate'),'stale disconnected rain graph node remains');

for(const token of ['add_traffic_signal','TNR_Traffic_Signals','TNR_Traffic_Signal_01','Traffic_Signal_Octagonal_Housing','Traffic_Signal_Red_Lens','Traffic_Signal_Amber_Lens','Traffic_Signal_Green_Lens','Traffic_Signal_Lens_Visor','Traffic_Signal_Service_Cap','vertices=16'])assert.ok(geometryGenerator.includes(token),'missing detailed polygonal Japanese traffic signal feature '+token);

for(const token of ['add_pole_transformer','TNR_Pole_Transformer','TNR_Pole_Transformer_01','Transformer_Dodecagonal_Tank','Transformer_Radial_Cooling_Fin','Transformer_Porcelain_Bushing','Transformer_Terminal_Lug','Transformer_Inspection_Cover','Transformer_Lightning_Arrester','vertices=12','vertices=8'])assert.ok(geometryGenerator.includes(token),'missing polygon-detailed distribution transformer feature '+token);

for(const token of ['add_polygonal_pedestrian_signal','TNR_Polygonal_Pedestrian_Signal_01','Pedestrian_Signal_Octagonal_Mast','Pedestrian_Signal_Dodecagonal_Actuator','Pedestrian_Signal_Braille_Dot','Pedestrian_Signal_Audio_Perforation'])assert.ok(geometryGenerator.includes(token),'missing polygon-detailed Japanese pedestrian crossing signal '+token);

for(const token of ['add_polygonal_japanese_bus_shelter','TNR_Japanese_Bus_Shelter_01','Bus_Shelter_Octagonal_Support_Post','Bus_Shelter_Tinted_Rear_Glass_Panel','Bus_Shelter_Bench_Slat','Bus_Shelter_Digital_Timetable_Display'])assert.ok(geometryGenerator.includes(token),'missing detailed Japanese bus shelter geometry '+token);

for(const token of ['add_polygonal_utility_cabinet','TNR_Roadside_Utility_Cabinet','Utility_Cabinet_Dodecagonal_Rain_Cap','Utility_Cabinet_Octagonal_Pedestal','Utility_Cabinet_Louver_Blade','Utility_Cabinet_Dodecagonal_Meter_Bezel','Utility_Cabinet_Meter_Glass','Utility_Cabinet_Status_Indicator','Utility_Cabinet_Octagonal_Fastener','Utility_Cabinet_Side_Junction_Box'])assert.ok(geometryGenerator.includes(token),'missing detailed polygonal roadside cabinet feature '+token);

console.log('UNREAL 5.9 SOURCE CONTRACT VALIDATION PASSED (static source check; local editor build script present)');

const sakuraHeader=await readFile(join(base,'Source/TokyoNightRunUE/TNRCherryBlossomTree.h'),'utf8');
const sakuraCpp=await readFile(join(base,'Source/TokyoNightRunUE/TNRCherryBlossomTree.cpp'),'utf8');
for(const token of ['BranchSwayDegrees','WindStrength','GustFrequency','PetalCount','PetalGravity','PetalWindDrift'])assert.ok(sakuraHeader.includes(token),'missing sakura tuning property '+token);
for(const token of ['UInstancedStaticMeshComponent','UpdateBranchSway','UpdatePetals','FMath::Sin','FMath::Exp','PetalGravity','PetalWindDrift','UpdateInstanceTransform','SetCollisionEnabled(ECollisionEnabled::NoCollision)'])assert.ok(sakuraCpp.includes(token),'missing sakura motion/efficient petal simulation '+token);
assert.ok(sakuraCpp.includes('BuildPetals()')&&sakuraCpp.includes('ResetPetal(Index, false)'));

for(const token of ['delete_asset(path)','destroy_previous_test_actors()','TNR_AsphaltBaseColor','TNR_AsphaltNormal','TNR_AsphaltRoughness','TNR_PuddleMask','TNR_TireWearMask','TNR_WetNightGenerated','MaterialExpressionClamp'])assert.ok(editorScript.includes(token),'missing repeatable PBR generator feature '+token);
const scriptReadme=await readFile(join(base,'Scripts/README.md'),'utf8');
for(const token of ['polyhaven.com/a/asphalt_05','T_Asphalt05_BaseColor','T_Asphalt05_Normal_DX','T_Asphalt05_Roughness','T_TNR_PuddleMask','T_TNR_TireWearMask','CC0'])assert.ok(scriptReadme.includes(token),'missing PBR texture intake instruction '+token);

for(const token of ['generate_surface_masks()','write_gray_png','T_TNR_PuddleMask.png','T_TNR_TireWearMask.png','AssetImportTask','TC_MASKS','Storefront_Window_Left','Storefront_Window_Right','Storefront_Sign','Storefront_Awning','Vending_Machine','Streetlight_Pole_A','Streetlight_Pole_B'])assert.ok(wetNightScript.includes(token),'missing generated mask/storefront detail '+token);

for(const token of ['import_asphalt_source_maps()','Saved/TNRAsphalt05','_find_source_map','asphalt_05_diff_2k.jpg','asphalt_05_nor_dx_2k.png','asphalt_05_rough_2k.png','SOURCE MAP FOUND','SOURCE MAP NOT FOUND','ASPHALT INTAKE REPORT','TextureCoordinate','u_tiling','v_tiling','generate_surface_masks()'])assert.ok(wetNightScript.includes(token),'missing automated asphalt intake/UV setup '+token);
for(const token of ['Storefront_Facade','Storefront_Trim','Streetlight_Pole_','Streetlight_Arm_'])assert.ok(wetNightScript.includes(token),'missing authored storefront/streetlight geometry '+token);

const fbxImporter=await readFile(join(base,'Scripts/ImportTokyoModularFBX.py'),'utf8');
for(const token of ['TNR_SOURCE_FBX','FbxImportUI','AssetImportTask','combine_meshes','generate_lightmap_u_vs','auto_generate_collision','imported_object_paths','unreal.StaticMesh','get_bounds()','get_num_triangles(0)','get_num_tex_coords(0)','max(extents)','lod0Triangles','lod0UvChannels','TNR_UNREAL_FBX_IMPORT_OK','TNR_Import_Report.json'])assert.ok(fbxImporter.includes(token),'missing guarded native FBX import/validation behavior '+token);
assert.ok(fbxImporter.includes('Nanite is intentionally not enabled automatically'));
assert.ok(fbxImporter.includes('playable level or World Partition map'));


for(const token of ['add_polygonal_japanese_fire_hydrant','TNR_Japanese_Fire_Hydrant_01','Dodecagonal_Base_Collar','Hose_Outlet_Dodecagonal_Flange','Front_Inspection_Plate','Inspection_Dodecagonal_Screw'])assert.ok(geometryGenerator.includes(token),'missing detailed Japanese fire hydrant geometry '+token);

for(const token of ['add_polygonal_japanese_bollard','TNR_Polygonal_Street_Bollard_01','Main_ThirtyTwo_Sided_Post','Dodecagonal_Base_Flange','Reflective_TwelveFacet_Band_','Octagonal_Anchor_Bolt','Socket_Radial_Gusset','def add_polygonal_rooftop_hvac_condenser','TNR_Polygonal_Rooftop_HVAC_Condenser_01','FortyEightSegment_Fan_Shroud','Swept_Fan_Blade','Side_Louver_Blade','Condenser_Coil_Fin'])assert.ok(geometryGenerator.includes(token),'missing complex polygonal Japanese street bollard feature '+token);
const geometryValidator=await readFile(join(base,'Tools/Blender/validate_tokyo_fbx_import.py'),'utf8');
assert.ok(geometryValidator.includes('TNR_Polygonal_Street_Bollard_01')&&geometryValidator.includes('total_polygons <= 69217'),'clean FBX re-import must require the bollard and exceed the prior verified polygon baseline');
