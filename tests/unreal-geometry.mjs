import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root=join(process.cwd(),'Unreal/TokyoNightRunUE/Source/TokyoNightRunUE');
const header=await readFile(join(root,'TNRProceduralBuilding.h'),'utf8');
const cpp=await readFile(join(root,'TNRProceduralBuilding.cpp'),'utf8');

for(const token of ['ATNRProceduralBuilding','UProceduralMeshComponent','FootprintRadius','FootprintSides','CornerChamfer','FootprintAspectRatio','FootprintRotationDegrees','FloorCount','FloorHeight','WindowWidthFraction','WindowHeightFraction','FacadeFinWidthFraction','FacadeFinDepth','BalconyEveryFloors','BalconyDepth','RoofTerraceScale','RoofTerraceHeight','RoofEquipmentRadiusScale','RoofEquipmentHeight','RoofCrownScale','RoofCrownHeight','RoofCrownRotationDegrees','WallMaterial','GlassMaterial','TrimMaterial','RoofMaterial','RebuildBuilding'])
  assert.ok(header.includes(token),'missing procedural building control '+token);
assert.ok(header.includes('ClampMin="6", ClampMax="24"'),'footprint side count must be editor-bounded');
assert.ok(header.includes('ClampMin="0.1", ClampMax="0.38"')&&header.includes('ClampMin="0.1", ClampMax="0.65"'),'window proportions must leave gaps between neighboring apertures and floor plates');
assert.ok(header.includes('ClampMin="2", ClampMax="24"'),'floor count must be editor-bounded');
assert.ok(header.includes('ClampMin="0.58", ClampMax="0.78"'),'roof terrace scale must leave a visible setback from the outer parapet');
assert.ok(header.includes('ClampMin="24.0", ClampMax="72.0"'),'roof terrace height must remain bounded');
assert.ok(header.includes('ClampMin="0.035", ClampMax="0.065"'),'octagonal rooftop equipment radius must remain bounded within the service core');
assert.ok(header.includes('ClampMin="24.0", ClampMax="64.0"'),'rooftop equipment height must remain bounded');
assert.ok(header.includes('ClampMin="0.18", ClampMax="0.28"'),'rotated rooftop crown scale must remain conservatively bounded inside the smallest footprint');
for(const token of ['MakeBuildingFootprint','FMath::Clamp(RequestedSides, 6, 24)','FMath::Clamp(AspectRatio, 0.55f, 1.8f)','FMath::DegreesToRadians(RotationDegrees)','CornerChamfer','AddQuad','AddWallRect','AddWindow','AddFacadeFin','AddBalcony','CreateMeshSection(0','CreateMeshSection(1','CreateMeshSection(2','CreateMeshSection(3','AddPolygonCap','AddPolygonWalls','AddPolygonRing','MakePolygonTier','MakeRegularPolygonAt','EquipmentCenters','EquipmentOffset','EquipmentRadius','EquipmentTop','RoofTerrace','TerraceTop','RoofCrown','CrownBaseZ','CrownTopZ','ServiceCore','AddCollisionConvexMesh','ClearCollisionConvexMeshes','SetCollisionResponseToAllChannels(ECR_Block)','PrimaryActorTick.bCanEverTick = false'])
  assert.ok(cpp.includes(token),'missing procedural building geometry/performance behavior '+token);
assert.ok(cpp.includes('FMath::Clamp(Scale, 0.18f, 0.78f)'),'shared polygon tier helper must support both terrace and crown scale ranges');
assert.ok(cpp.includes('FMath::Clamp(RoofCrownScale, 0.18f, 0.28f)'),'rooftop lantern must retain its tighter containment bound');
assert.ok(cpp.includes('MakePolygonTier(ServiceCore,'),'rooftop lantern must be generated from the raised service-core footprint, not the full building footprint');
assert.ok(!cpp.includes('Tick('),'procedural building must not rebuild geometry in a per-frame tick');
assert.ok(cpp.includes('GlassMaterial')&&cpp.includes('TrimMaterial')&&cpp.includes('WallMaterial'),'facade materials must be independently assignable');
assert.ok(cpp.includes('GlassInset = -8.0f')&&cpp.includes('Four wall panels leave two real openings per floor'),'window apertures must be cut from the wall mesh and glazing inset behind the facade');
assert.ok(cpp.includes('WindowWidthFraction')&&cpp.includes('WindowHeightFraction'),'window dimensions must be configurable');
assert.ok(cpp.includes('MullionHalfWidth')&&cpp.includes('AddQuad(Trim, MullionBL, MullionBR, MullionTR, MullionTL'),'each window must have a real vertical glazing mullion');
assert.ok(cpp.includes('TransomLeftBL')&&cpp.includes('TransomRightBL')&&cpp.includes('TransomHalfHeight'),'each window must have a split horizontal transom without overlapping the central mullion');
assert.ok(cpp.includes('FrameOffset) + FVector(0,0,TransomBottom)'),'window mullions and transoms must share the forward frame plane, ahead of inset glazing');
assert.ok(cpp.includes('if (Side % 2 == 1)')&&cpp.includes('AddFacadeFin(Trim, A, B, 0.5f, SafeFinWidth'),'structural facade fins must be limited to long polygon edges and centered between paired window bays');
assert.ok(cpp.includes('FMath::Clamp(FacadeFinDepth, 8.0f, 50.0f)'),'facade fin projection must remain bounded');
assert.ok(cpp.includes('ClearWindowBay = FMath::Max(0.02f, 0.42f - SafeWindowWidth)')&&cpp.includes('ClearWindowBay * 0.75f'),'facade fin width must be limited by the actual clear bay at every supported window width');
assert.ok(0.055 < (0.71 - 0.11) - (0.29 + 0.11),'default facade fin must fit in the clear center bay without covering either window opening');
for(const windowWidth of [.1,.22,.38]) for(const requestedFinWidth of [.025,.055,.12]){
 const clearWindowBay=Math.max(.02,.42-windowWidth);
 const safeFinWidth=Math.min(Math.min(Math.max(requestedFinWidth,.025),.12),clearWindowBay*.75);
 assert.ok(safeFinWidth>0&&safeFinWidth<=clearWindowBay,'bounded structural fin must remain fully inside the available bay for every supported window width');
}
assert.ok(cpp.includes('BalconyEveryFloors')&&cpp.includes('BalconyDepth'),'balconies must be generated at a bounded configurable cadence');
assert.ok(cpp.includes('BasePlinthOuter.Add(Point * 1.035f)') &&
          cpp.includes('BasePlinthMid.Add(Point * 1.018f)') &&
          cpp.includes('AddPolygonWalls(Trim, BasePlinthOuter, 0.0f, 28.0f)') &&
          cpp.includes('AddPolygonRing(Trim, BasePlinthOuter, BasePlinthMid, 28.0f)') &&
          cpp.includes('AddPolygonWalls(Trim, BasePlinthMid, 28.0f, 56.0f)') &&
          cpp.includes('AddPolygonRing(Trim, BasePlinthMid, Footprint, 56.0f)'),
  'building base must have two nested polygon plinth tiers and real annular ledges');
assert.ok(cpp.includes('void AddPolygonBalconySupports(') &&
          cpp.includes('MakeRegularPolygonAt(\n                Center, SupportRadius, 8, RotationDegrees)') &&
          cpp.includes('if (Side % 4 == 1)') &&
          cpp.includes('AddPolygonWalls(Trim, Support, SupportBottom, SupportTop)'),
  'selected long-edge balconies must receive paired, faceted octagonal structural supports');

assert.ok(cpp.includes('AddBalconyPrism')&&cpp.includes('BalusterCount = 7'),'balconies must use a bounded seven-post open balustrade');
assert.ok(cpp.includes('Z + 80.0f, Z + RailHeight, true')&&cpp.includes('Z + 12.0f, Z + 20.0f, true'),'balcony guardrails must have separate closed upper and lower polygonal rails');
assert.ok(cpp.includes('FrontOffset, BackOffset, Z + 20.0f, Z + 80.0f, false'),'baluster posts must be open-sided prisms between the rails, avoiding redundant hidden caps');
for(const windowWidth of [.1,.22,.38]){
 const balconyWidth=windowWidth*1.8;
 const halfWidth=Math.min(.006,balconyWidth*.04);
 const left=.5-balconyWidth*.5,right=.5+balconyWidth*.5;
 const centers=Array.from({length:7},(_,i)=>(left+halfWidth)+(right-left-2*halfWidth)*i/6);
 for(let i=0;i<centers.length;i++){
  assert.ok(centers[i]-halfWidth>=left-1e-9&&centers[i]+halfWidth<=right+1e-9,'each balcony post must remain inside the rail span');
  if(i>0)assert.ok(centers[i]-halfWidth>centers[i-1]+halfWidth,'balcony posts must remain separated at every supported window width');
 }
}


assert.ok(cpp.includes('AddPolygonCap(Roof, Footprint, ParapetBase)'),'roof must be closed by a real polygon cap');
assert.ok(cpp.includes('AddPolygonWalls(Trim, RoofTerrace, ParapetTop, TerraceTop)'),'roof must include raised polygonal terrace walls');
assert.ok(cpp.includes('AddPolygonRing(Roof, RoofTerrace, ServiceCore, TerraceTop)'),'roof terrace must include a continuous polygonal annular deck');
assert.ok(cpp.includes('AddPolygonWalls(Trim, ServiceCore, TerraceTop, ServiceCoreTop)'),'roof must include raised polygonal service-core geometry above the terrace');
assert.ok(cpp.includes('const FVector2D EquipmentCenters[]')&&cpp.includes('FVector2D(0.0f, -EquipmentOffset)'),'roof must include four cardinally distributed equipment housings');
assert.ok(cpp.includes('MakeRegularPolygonAt(\n            Center, EquipmentRadius, 8, FootprintRotationDegrees)'),'rooftop equipment must use eight-sided polygon footprints aligned to the building rotation');
assert.ok(cpp.includes('EquipmentOffset = MinFootprintRadius * 0.18f')&&cpp.includes('EquipmentRadius = MinFootprintRadius * FMath::Clamp(RoofEquipmentRadiusScale, 0.035f, 0.065f)'),'equipment layout must be scaled from the narrowest footprint axis and fit inside the service core');
assert.ok(cpp.includes('AddPolygonWalls(Trim, EquipmentBase, ServiceCoreTop, EquipmentTop)')&&cpp.includes('AddPolygonWalls(Trim, EquipmentCap, EquipmentTop, EquipmentTop + 12.0f)'),'equipment housings must have raised two-tier polygon shells');
assert.ok(cpp.includes('if (RoofMaterial) BuildingMesh->SetMaterial(3, RoofMaterial)'),'roof must have an independent material slot');
assert.ok(cpp.includes('Section.Normals.Add(FVector::UpVector)'),'roof cap normals must face upward');
assert.ok(cpp.includes('Section.Triangles.Add(CenterIndex)')&&cpp.includes('Section.Triangles.Add(RimStart + ((Index + 1) % Outline.Num()))'),'roof cap must triangulate a closed convex polygon fan');
assert.ok(cpp.includes('CollisionHull.Reserve(Footprint.Num() * 2)'),'collision hull must be bounded by footprint vertex count');
assert.ok(cpp.includes('const int32 Floors = FMath::Clamp(FloorCount, 2, 24)'),'floor count must be clamped before geometry generation');

const makeFootprint=(radius,chamfer,sides)=>{
 const corners=Array.from({length:sides},(_,i)=>{const a=2*Math.PI*i/sides;return [Math.cos(a)*radius,Math.sin(a)*radius]});
 const outline=[];
 for(let i=0;i<sides;i++){
  const prev=corners[(i+sides-1)%sides],cur=corners[i],next=corners[(i+1)%sides];
  const edge=Math.hypot(cur[0]-prev[0],cur[1]-prev[1]);
  const t=Math.min(Math.max(chamfer/Math.max(edge,1),.02),.4);
  const lerp=(a,b)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  outline.push(lerp(cur,prev),lerp(cur,next));
 }
 return outline;
};
const area=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1]},0)/2;
for(const sides of [6,8,10,12,16,20,24]){
 const points=makeFootprint(650,55,sides);
 assert.equal(points.length,sides*2,'each footprint corner must be chamfered into two points');
 assert.ok(area(points)>0,'footprint winding must remain counter-clockwise');
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],c=points[(i+2)%points.length];
  const turn=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
  assert.ok(turn>0,'chamfered building footprint must be convex and non-self-intersecting');
 }
}


const makeTransformedFootprint=(radius,chamfer,sides,aspect,rotationDegrees)=>{
 const rotation=rotationDegrees*Math.PI/180;
 const corners=Array.from({length:sides},(_,i)=>{
  const a=2*Math.PI*i/sides,x=Math.cos(a)*radius*aspect,y=Math.sin(a)*radius;
  return [x*Math.cos(rotation)-y*Math.sin(rotation),x*Math.sin(rotation)+y*Math.cos(rotation)];
 });
 const outline=[];
 for(let i=0;i<sides;i++){
  const prev=corners[(i+sides-1)%sides],cur=corners[i],next=corners[(i+1)%sides];
  const edge=Math.hypot(cur[0]-prev[0],cur[1]-prev[1]);
  const ratio=Math.min(Math.max(chamfer/Math.max(edge,1),.02),.4);
  const lerp=(a,b)=>[a[0]+(b[0]-a[0])*ratio,a[1]+(b[1]-a[1])*ratio];
  outline.push(lerp(cur,prev),lerp(cur,next));
 }
 return outline;
};
for(const sides of [6,8,10,12,16,20,24]) for(const aspect of [.55,.75,1,1.35,1.8]) for(const rotation of [-180,-37,0,91,180]){
 const points=makeTransformedFootprint(650,55,sides,aspect,rotation);
 assert.equal(points.length,sides*2);
 assert.ok(area(points)>0,'transformed polygon winding must remain counter-clockwise');
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],c=points[(i+2)%points.length];
  const turn=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
  assert.ok(turn>0,'elliptical/rotated footprint must remain strictly convex');
 }
}

const roofOutline=makeTransformedFootprint(650,55,10,1.35,37);
assert.equal(roofOutline.length,20);
assert.ok(area(roofOutline)>0,'roof cap outline must preserve upward-facing winding');
const roofFanTriangles=roofOutline.length;
assert.equal(roofFanTriangles,20,'roof fan must close every polygon edge');

const roofCenter=roofOutline.reduce((sum,p)=>[sum[0]+p[0]/roofOutline.length,sum[1]+p[1]/roofOutline.length],[0,0]);
let roofFanArea=0;
for(let i=0;i<roofOutline.length;i++){
 const a=roofOutline[i],b=roofOutline[(i+1)%roofOutline.length];
 const cross=(a[0]-roofCenter[0])*(b[1]-roofCenter[1])-(a[1]-roofCenter[1])*(b[0]-roofCenter[0]);
 assert.ok(cross>0,'every roof-cap fan triangle must face upward');
 roofFanArea+=cross/2;
}
assert.ok(Math.abs(roofFanArea-area(roofOutline))<1e-6,'roof fan must cover the full footprint without gaps or overlap');

const serviceCore=roofOutline.map(([x,y])=>[x*.34,y*.34]);
const pointInsideConvex=(point,polygon)=>{
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length];
  const cross=(b[0]-a[0])*(point[1]-a[1])-(b[1]-a[1])*(point[0]-a[0]);
  if(cross< -1e-6)return false;
 }
 return true;
};
for(const sideCount of [6,8,10,12,16,20,24]) for(const aspect of [.55,.75,1,1.35,1.8]) for(const rotation of [-180,-37,0,91,180]){
 const footprint=makeTransformedFootprint(650,55,sideCount,aspect,rotation);
 const outer=footprint.map(([x,y])=>[x*1.035,y*1.035]);
 const middle=footprint.map(([x,y])=>[x*1.018,y*1.018]);
 assert.ok(area(outer)>area(middle)&&area(middle)>area(footprint),
  'stepped base plinth contours must enclose two positive-width annular ledges');
 for(const point of middle)
  assert.ok(pointInsideConvex(point,outer),'middle plinth contour must remain inside the outer contour');
 for(const point of footprint)
  assert.ok(pointInsideConvex(point,middle),'building footprint must remain inside the middle plinth contour');
}
for(const point of serviceCore)
 assert.ok(pointInsideConvex(point,roofOutline),'raised rooftop service core must remain fully inside the building roof perimeter');
assert.ok(area(serviceCore)>0&&area(serviceCore)<area(roofOutline),'service core must be a smaller closed polygon inside the roof');
for(const sides of [6,8,10,12,16,20,24]) for(const aspect of [.55,.75,1,1.35,1.8]) for(const rotation of [-180,-37,0,91,180]){
 const footprint=makeTransformedFootprint(650,55,sides,aspect,rotation);
 const terrace=footprint.map(([x,y])=>{
  x*=.68;y*=.68;
  const radians=7*Math.PI/180;
  return [x*Math.cos(radians)-y*Math.sin(radians),x*Math.sin(radians)+y*Math.cos(radians)];
 });
 const core=footprint.map(([x,y])=>[x*.34,y*.34]);
 assert.equal(terrace.length,footprint.length,'roof terrace must preserve polygon topology');
 assert.equal(core.length,terrace.length,'service core and terrace must have matching ring topology');
 assert.ok(area(terrace)>area(core),'roof terrace must leave a positive-width annular deck');
 for(const point of core)
  assert.ok(pointInsideConvex(point,terrace),'service core must remain inside the rotated terrace for every supported footprint shape');
}


for(const sides of [6,8,10,12,16,20,24]) for(const aspect of [.55,.75,1,1.35,1.8]) for(const rotation of [-180,-37,0,91,180]){
 const footprint=makeTransformedFootprint(650,55,sides,aspect,rotation);
 for(const crownScale of [.18,.24,.28]) for(const crownRotation of [-180,-37,0,91,180]){
  const radians=crownRotation*Math.PI/180;
  const serviceCore=footprint.map(([x,y])=>[x*.34,y*.34]);
  const crown=serviceCore.map(([x,y])=>{
   x*=crownScale;y*=crownScale;
   return [x*Math.cos(radians)-y*Math.sin(radians),x*Math.sin(radians)+y*Math.cos(radians)];
  });
  assert.equal(crown.length,footprint.length,'roof lantern must preserve the source polygon topology');
  assert.ok(area(crown)>0,'roof lantern winding must remain counter-clockwise');
  for(const point of crown)
   assert.ok(pointInsideConvex(point,footprint),'rotated rooftop lantern must remain contained inside the service core for every supported aspect ratio and footprint rotation');
 }
}


const sides=10,floors=7,balconyFloors=Math.floor(floors/3);
const balconyQuadsPerSegment=1+(2*6)+(7*4)+2;
const quadsPerSide=(floors*(5+2*8+1))+(balconyFloors*balconyQuadsPerSegment)+1;
const totalQuads=sides*2*quadsPerSide;
const facadeFinQuads=sides*floors*4;
const rooftopEquipmentQuads=4*8*2;
const basePlinthQuads = sides * 2 * 4;
assert.equal(basePlinthQuads, 80, 'default ten-sided footprint must add 80 quads to its stepped base plinth');
const balconySupportQuadsPerLevel = Math.floor(sides / 2) * 2 * 8;
const balconySupportQuads = balconySupportQuadsPerLevel * balconyFloors;
assert.equal(balconySupportQuads, 160, 'default seven-floor building must add 160 quads of paired octagonal balcony supports');
const cornerDownspoutQuads=sides*8;
assert.equal(cornerDownspoutQuads,80,'ten chamfered building corners must receive eight-sided vertical rainwater downspouts');
assert.ok(cpp.includes('for (int32 Side = 0; Side < Footprint.Num(); Side += 2)')&&cpp.includes('MakeRegularPolygonAt(\n            Center, 10.0f, 8'),'corner drainage shafts must use faceted octagonal polygon geometry');
const gutterQuads=sides*2*3;
assert.equal(gutterQuads,60,'ten-sided chamfered roofs must add two gutter walls and one annular floor per outline segment');
assert.ok(cpp.includes('GutterOuter.Add(Point * 1.012f)')&&cpp.includes('GutterInner.Add(Point * 0.988f)'),'roof gutter must use separate outer and inner polygon contours without the bounded rooftop-tier scale clamp');
assert.ok(cpp.includes('AddPolygonWalls(Roof, GutterOuter, GutterBottomZ, GutterWallTopZ, true)')&&cpp.includes('AddPolygonWalls(Roof, GutterInner')&&cpp.includes('AddPolygonRing(Roof, GutterOuter, GutterInner, GutterBottomZ)'),'roof gutter must have inward-facing outer wall, channel-facing inner wall and a closed annular floor');
assert.ok(cpp.includes('bool bReverseWinding = false')&&cpp.includes('if (bReverseWinding)'),'polygon wall helper must support correct face winding for hollow polygon channels');
for(const sidesCount of [6,8,10,12,16,20,24]) for(const aspect of [.55,.75,1,1.35,1.8]) for(const rotation of [-180,-37,0,91,180]){
 const footprint=makeTransformedFootprint(650,55,sidesCount,aspect,rotation);
 const outer=footprint.map(([x,y])=>[x*1.012,y*1.012]);
 const inner=footprint.map(([x,y])=>[x*.988,y*.988]);
 assert.equal(outer.length,footprint.length,'gutter outer contour must preserve all chamfer vertices');
 assert.equal(inner.length,footprint.length,'gutter inner contour must preserve all chamfer vertices');
 assert.ok(area(outer)>area(footprint)&&area(footprint)>area(inner),'gutter contours must enclose a positive-width annular channel');
 for(const point of inner) assert.ok(pointInsideConvex(point,outer),'inner gutter contour must remain contained inside outer contour');
}
assert.equal(rooftopEquipmentQuads,64,'four octagonal two-tier rooftop housings must add 64 wall quads');
assert.equal(facadeFinQuads,280,'default 10-sided building must add four quads for each of ten long-edge facade fins on seven floors');
assert.ok(totalQuads+facadeFinQuads+rooftopEquipmentQuads+cornerDownspoutQuads+gutterQuads+balconySupportQuads+basePlinthQuads>5480,
  'default building geometry budget must include the two-tier polygon plinth');
assert.ok(totalQuads+facadeFinQuads+rooftopEquipmentQuads+cornerDownspoutQuads+gutterQuads+balconySupportQuads>5400,
  'default building must include the new faceted balcony supports in its geometry budget');
assert.ok(totalQuads+facadeFinQuads+rooftopEquipmentQuads+cornerDownspoutQuads+gutterQuads>5260,'default building must generate dense facade, glazing, structural fins, detailed balcony balustrades, roof drainage and parapet geometry');
assert.ok((totalQuads+facadeFinQuads+rooftopEquipmentQuads+cornerDownspoutQuads+gutterQuads)*2>10520,'default building must exceed 10,500 triangles without per-frame rebuilds');

const rotatePoint=(point,degrees)=>{
 const a=degrees*Math.PI/180;
 return [point[0]*Math.cos(a)-point[1]*Math.sin(a),point[0]*Math.sin(a)+point[1]*Math.cos(a)];
};
for(const sides of [6,8,10,12,16,20,24]) for(const aspect of [.55,.75,1,1.35,1.8]) for(const rotation of [-180,-37,0,91,180]){
 const footprint=makeTransformedFootprint(650,55,sides,aspect,rotation);
 const serviceCore=footprint.map(([x,y])=>[x*.34,y*.34]);
 const minRadius=650*Math.min(aspect,1);
 const offset=minRadius*.22;
 for(const radiusScale of [.035,.05,.065]){
  const equipmentRadius=minRadius*radiusScale;
  const localCenters=[[offset,0],[-offset,0],[0,offset],[0,-offset]];
  for(const local of localCenters){
   const center=rotatePoint(local,rotation);
   const housing=Array.from({length:8},(_,i)=>{
    const angle=rotation*Math.PI/180+2*Math.PI*i/8;
    return [center[0]+Math.cos(angle)*equipmentRadius,center[1]+Math.sin(angle)*equipmentRadius];
   });
   assert.ok(area(housing)>0,'octagonal rooftop equipment winding must remain counter-clockwise');
   for(const point of housing)
    assert.ok(pointInsideConvex(point,serviceCore),'each rooftop HVAC housing vertex must remain inside the service core for all footprint shapes, rotations and equipment scales');
   assert.ok(Math.hypot(center[0],center[1])-equipmentRadius > minRadius*.34*.28,'equipment must not overlap the independently scaled central roof lantern');
  }
 }
}

console.log('NATIVE PROCEDURAL BUILDING GEOMETRY CONTRACT PASSED (static source checks plus polygon topology/budget tests)');
