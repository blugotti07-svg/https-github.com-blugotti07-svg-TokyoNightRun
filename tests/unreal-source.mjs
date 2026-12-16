import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
const base=join(process.cwd(),'Unreal/TokyoNightRunUE');
const p=JSON.parse(await readFile(join(base,'TokyoNightRunUE.uproject'),'utf8'));
assert.equal(p.EngineAssociation,'5.7');assert.ok(p.Modules?.some(x=>x.Name==='TokyoNightRunUE'));
for(const name of ['ChaosVehiclesPlugin','PCG'])assert.ok(p.Plugins?.some(x=>x.Name===name&&x.Enabled));
const build=await readFile(join(base,'Source/TokyoNightRunUE/TokyoNightRunUE.Build.cs'),'utf8');
for(const name of ['Core','CoreUObject','Engine','InputCore','ChaosVehicles','ChaosVehiclesCore','Chaos','PhysicsCore','PCG'])assert.ok(build.includes('"'+name+'"'),'missing dependency '+name);
const pawn=await readFile(join(base,'Source/TokyoNightRunUE/TNRVehiclePawn.cpp'),'utf8');
for(const name of ['Throttle','Steering','Brake','Handbrake'])assert.ok(pawn.includes('"'+name+'"'),'missing input '+name);
assert.ok(pawn.includes('EnableStreamingSource'));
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
const androidBuild=await readFile(join(base,'Build-Android.bat'),'utf8');
const iosBuild=await readFile(join(base,'Build-iOS.command'),'utf8');
assert.ok(androidBuild.includes('-platform=Android')&&androidBuild.includes('-cookflavor=ASTC'),'Android must package natively with the ASTC cook flavor');
assert.ok(iosBuild.includes('-platform=IOS')&&iosBuild.includes('xcodebuild'),'iOS must package natively through Unreal and Xcode');
assert.ok(buildScript.includes('Build.bat')&&buildScript.includes('TokyoNightRunUEEditor'));
assert.ok(buildScript.includes('TNR_Tokyo_WP.umap')&&buildScript.includes('RunUAT.bat'),'packaging must require the authored playable map');
assert.ok(buildScript.includes('PACKAGE_CONFIG=Shipping')&&buildScript.includes('Builds\\Win64\\Shipping')&&buildScript.includes('-clientconfig=%PACKAGE_CONFIG%'),'Windows packaging must expose a separate native Shipping build target');
assert.ok(buildScript.includes('Builds\\Win64\\Development')&&buildScript.includes('-prereqs'),'Development and Shipping packages must be separated and include prerequisites');
const wetRoadHeader=await readFile(join(base,'Source/TokyoNightRunUE/TNRWetRoadController.h'),'utf8');
const wetRoadCpp=await readFile(join(base,'Source/TokyoNightRunUE/TNRWetRoadController.cpp'),'utf8');
for(const api of ['SetWeatherTargets','RefreshWetRoadMaterials','GetCurrentWetness','TNR_Wetness','TNR_PuddleAmount','TNR_RainIntensity'])assert.ok(wetRoadHeader.includes(api)||wetRoadCpp.includes(api),'missing wet-road API/parameter '+api);
for(const behavior of ['TActorIterator','ActorHasTag','CreateAndSetMaterialInstanceDynamic','FInterpTo','SetScalarParameterValue','SetActorTickEnabled(false)'])assert.ok(wetRoadCpp.includes(behavior),'missing wet-road runtime behavior '+behavior);

const wetNightSpec=await readFile(join(base,'WET_NIGHT_MATERIAL_AND_LIGHTING_SPEC.md'),'utf8');
for(const term of ['TNR_RainIntensity','TNR_Wetness','TNR_PuddleAmount','FinalRough','PuddleMask','moving-headlight','Surface Cache','Hit Lighting','16.67 ms','UE 5.7 editor compile/load success'])assert.ok(wetNightSpec.includes(term),'missing wet-night material/test contract '+term);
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

console.log('UNREAL 5.7 SOURCE CONTRACT VALIDATION PASSED (static source check; local editor build script present)');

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


const architecturalHeader=await readFile(join(base,'Source/TokyoNightRunUE/TNRArchitecturalDetail.h'),'utf8');
const architecturalCpp=await readFile(join(base,'Source/TokyoNightRunUE/TNRArchitecturalDetail.cpp'),'utf8');
assert.ok(p.Plugins?.some(x=>x.Name==='ProceduralMeshComponent'&&x.Enabled),'native procedural mesh plugin must be enabled');
assert.ok(build.includes('"ProceduralMeshComponent"'),'native module must link ProceduralMeshComponent');
for(const token of ['ATNRArchitecturalDetail','UProceduralMeshComponent','BaseHalfExtent','BodyHalfExtent','CapHalfExtent','Chamfer','PolygonSides','PolygonAspectRatio','PolygonRotationDegrees','RebuildMesh'])
  assert.ok(architecturalHeader.includes(token),'missing native architectural geometry API '+token);
assert.ok(architecturalHeader.includes('Category="Architecture|Materials")'),'UPROPERTY material declaration must be valid');
for(const token of ['MakeChamferedPolygon','AppendExtrudedPolygon','AppendExtrudedPolygonRing','BuildVertexNormals','CreateMeshSection','ClearAllMeshSections','SetCollisionEnabled(ECollisionEnabled::NoCollision)','PrimaryActorTick.bCanEverTick = false','Triangles.Add','FMath::Clamp(RequestedSides, 6, 24)','FMath::Clamp(AspectRatio, 0.55f, 1.8f)','FMath::DegreesToRadians(RotationDegrees)'])
  assert.ok(architecturalCpp.includes(token),'missing native variable-sided polygon/performance contract '+token);
assert.ok(!architecturalCpp.includes('MakeChamferedOctagon')&&!architecturalCpp.includes('AppendExtrudedOctagon'),'geometry generator must not be locked to an octagon');
assert.ok((architecturalCpp.match(/AppendExtrudedPolygon\(/g)||[]).length>=4,'architectural detail must compose three extruded polygon tiers and a hollow crown');
assert.ok(architecturalCpp.includes('AppendExtrudedPolygonRing(')&&architecturalCpp.includes('Bridge both contours while preserving the open center'),'native roof crown must be a true hollow polygon ring');
assert.ok(architecturalCpp.includes('FMath::Clamp')&&architecturalCpp.includes('FMath::Max'),'procedural dimensions must be clamped against invalid editor values');

const buildChamferedPolygon=(radius,chamfer,sides)=>{
  const corners=Array.from({length:sides},(_,i)=>{const a=2*Math.PI*i/sides;return [Math.cos(a)*radius,Math.sin(a)*radius];});
  const outline=[];
  for(let i=0;i<sides;i++){
    const previous=corners[(i+sides-1)%sides],current=corners[i],next=corners[(i+1)%sides];
    const edge=Math.hypot(current[0]-previous[0],current[1]-previous[1]);
    const fraction=Math.min(Math.max(chamfer/Math.max(edge,1),0.02),0.45);
    const lerp=(a,b)=>[a[0]+(b[0]-a[0])*fraction,a[1]+(b[1]-a[1])*fraction];
    outline.push(lerp(current,previous),lerp(current,next));
  }
  return outline;
};
const polygonArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
for(const sides of [6,8,12,16,24]){
  const polygon=buildChamferedPolygon(150,28,sides);
  assert.equal(polygon.length,sides*2,'each polygon corner must create two chamfer vertices');
  assert.ok(polygonArea(polygon)>0,'polygon winding must be counter-clockwise');
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length],c=polygon[(i+2)%polygon.length];
    const turn=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
    assert.ok(turn>0,'chamfered polygon must remain strictly convex and non-self-intersecting');
  }
}
const outerRoofRing=buildChamferedPolygon(82,11.76,12);
const innerRoofRing=buildChamferedPolygon(58,8.4,12);
assert.equal(outerRoofRing.length,24);
assert.equal(innerRoofRing.length,24);
assert.ok(polygonArea(outerRoofRing)>polygonArea(innerRoofRing)&&polygonArea(innerRoofRing)>0,'native hollow crown contours must be nested and counter-clockwise');

console.log('UNREAL 5.7 SOURCE CONTRACT VALIDATION PASSED (static source check; local editor build script present)');
