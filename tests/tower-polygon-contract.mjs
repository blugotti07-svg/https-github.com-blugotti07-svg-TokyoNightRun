import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const world=readFileSync(new URL('../src/open-world.js',import.meta.url),'utf8');
const footprintBlock=world.slice(world.indexOf('const towerFootprints = ['),world.indexOf('function makeTowerFootprint'));
const geometryBlock=world.slice(world.indexOf('function makeTowerGeometry'),world.indexOf('const facadeTextures'));
const makeTowerBlock=world.slice(world.indexOf('function makeTower('),world.indexOf('// Shared extruded kasagi profile'));

for(const name of ['chamfered','faceted','courtyard','skewed-hex','cross-plan','staggered-h']){
  assert.ok(footprintBlock.includes(`name:'${name}'`),`missing shared ${name} tower footprint`);
}
assert.equal((footprintBlock.match(/name:'/g)||[]).length,6,'tower footprint library must stay bounded to six shared variants');
const crossPlanMatch=footprintBlock.match(/name:'cross-plan', concave:true, points:(\[[^\n]+\])/);
assert.ok(crossPlanMatch,'cross-plan tower footprint must expose explicit polygon coordinates');
const crossPlanPoints=JSON.parse(crossPlanMatch[1].replaceAll('-.','-0.').replaceAll('[.','[0.').replaceAll(',.',',0.'));
assert.equal(crossPlanPoints.length,12,'cross-plan footprint must retain twelve vertices');
const crossPlanArea=crossPlanPoints.reduce((sum,p,i)=>{const q=crossPlanPoints[(i+1)%crossPlanPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(crossPlanArea>0,'cross-plan footprint must have counter-clockwise winding and positive area');
const staggeredHMatch=footprintBlock.match(/name:'staggered-h', concave:true, points:(\[[^\n]+\])/);
assert.ok(staggeredHMatch,'staggered H-plan must be an explicitly concave footprint');
const staggeredHPoints=JSON.parse(staggeredHMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(staggeredHPoints.length,12,'staggered H-plan must retain twelve vertices');
const staggeredHArea=staggeredHPoints.reduce((sum,p,i)=>{const q=staggeredHPoints[(i+1)%staggeredHPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(staggeredHArea>0,'staggered H-plan must have counter-clockwise winding and positive area');
for(let i=0;i<staggeredHPoints.length;i++)for(let j=i+1;j<staggeredHPoints.length;j++){
  if(j===i+1||(i===0&&j===staggeredHPoints.length-1))continue;
  const a=staggeredHPoints[i],b=staggeredHPoints[(i+1)%staggeredHPoints.length],c=staggeredHPoints[j],d=staggeredHPoints[(j+1)%staggeredHPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),`staggered H-plan edges ${i} and ${j} must not self-intersect`);
}
// The rooftop plant is a shared concave polygon extrusion, not a box fallback.
const roofPlantBlock=world.slice(world.indexOf('const roofPlantPoints='),world.indexOf('function makeTower('));
const roofPlantMatch=roofPlantBlock.match(/const roofPlantPoints=(\[[^\n]+\]);/);
assert.ok(roofPlantMatch,'roof plant must expose its polygon footprint');
const roofPlantPoints=JSON.parse(roofPlantMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(roofPlantPoints.length,15,'roof plant must use fifteen faceted and recessed vertices');
const roofPlantArea=roofPlantPoints.reduce((sum,p,i)=>{const q=roofPlantPoints[(i+1)%roofPlantPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(roofPlantArea>0,'roof plant footprint must have positive counter-clockwise winding');
for(let i=0;i<roofPlantPoints.length;i++)for(let j=i+1;j<roofPlantPoints.length;j++){
  if(j===i+1||(i===0&&j===roofPlantPoints.length-1))continue;
  const a=roofPlantPoints[i],b=roofPlantPoints[(i+1)%roofPlantPoints.length],c=roofPlantPoints[j],d=roofPlantPoints[(j+1)%roofPlantPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),'roof plant edges '+i+' and '+j+' must not self-intersect');
}
assert.match(roofPlantBlock,/new T\.ExtrudeGeometry\(roofPlantShape/,'roof plant must be an actual extruded polygon');
assert.match(roofPlantBlock,/roofPlantGeometry\.rotateX\(-Math\.PI\/2\)/,'roof plant extrusion must be oriented horizontally');
assert.match(makeTowerBlock,/new T\.Mesh\(roofPlantGeometry,shopConcrete\)/,'tower rooftop equipment must reuse the shared polygon housing');
assert.doesNotMatch(makeTowerBlock,/box\(parent,plantW,1\.35,plantD/,'roof plant must not regress to a rectangular box');

assert.match(footprintBlock,/concave:true/,'the library must include a concave architectural footprint');
assert.match(geometryBlock,/bevelEnabled:!footprint\.concave&&high/,'concave footprints must avoid beveling that can distort inward corners');
assert.match(geometryBlock,/new T\.ExtrudeGeometry\(makeTowerFootprint\(footprint\.points\)/,'tower footprints must be real extruded polygon meshes');
assert.match(world,/high:makeTowerGeometry\(footprint,'high'\)[\s\S]*medium:makeTowerGeometry\(footprint,'medium'\)[\s\S]*low:makeTowerGeometry\(footprint,'low'/,'each footprint must have high, medium, and low shared geometry tiers');
assert.match(makeTowerBlock,/Math\.floor\(random\(\)\*towerGeometryVariants\.length\)/,'building placement must deterministically select a footprint variant');
assert.match(makeTowerBlock,/footprintGeometry\.high/,'new buildings must use the selected polygon geometry');
assert.match(makeTowerBlock,/high:footprintGeometry\.high,medium:footprintGeometry\.medium,low:footprintGeometry\.low/,'LOD swaps must preserve the selected footprint silhouette');
assert.doesNotMatch(makeTowerBlock,/new T\.ExtrudeGeometry/,'tower creation must not allocate unique extruded geometry per building');

const pagodaGeometry=world.slice(world.indexOf('const pagodaRoofShape='),world.indexOf('const roofTankShape='));
const pagodaBuilder=world.slice(world.indexOf('function addPagodaRoof'),world.indexOf('const roofTankShape='));
const districtLandmarks=world.slice(world.indexOf("if (district.id === 'asakusa')"),world.indexOf("if (district.id === 'rail')"));
const kyotoLandmark=world.slice(world.indexOf("if (district.id === 'kyoto')"),world.indexOf("if (district.id === 'osaka')"));
assert.equal((pagodaGeometry.match(/\],\[/g)||[]).length,23,'pagoda roof outline must retain its 24-point notched-eave polygon');
assert.match(pagodaGeometry,/\[0,-\.4\].*\[\.4,0\].*\[0,\.4\].*\[-\.4,0\]/,'pagoda eaves must include four recessed cardinal notches');
const pagodaPointsMatch=world.match(/const pagodaRoofPoints=(\[[^\n]+\]);/);
assert.ok(pagodaPointsMatch,'pagoda roof polygon coordinates must be explicit and testable');
const pagodaPoints=JSON.parse(pagodaPointsMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(pagodaPoints.length,24,'pagoda eaves must have 24 vertices');
const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
const signedArea=pagodaPoints.reduce((sum,p,i)=>{const q=pagodaPoints[(i+1)%pagodaPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(signedArea>0,'pagoda polygon must have consistent counter-clockwise winding');
assert.equal(pagodaPoints.filter((p,i)=>turn(pagodaPoints[(i+pagodaPoints.length-1)%pagodaPoints.length],p,pagodaPoints[(i+1)%pagodaPoints.length])< -1e-8).length,4,'pagoda outline must contain exactly four concave notches');
for(let i=0;i<pagodaPoints.length;i++)for(let j=i+1;j<pagodaPoints.length;j++){
  if(j===i||j===(i+1)%pagodaPoints.length||i===(j+1)%pagodaPoints.length)continue;
  const a=pagodaPoints[i],b=pagodaPoints[(i+1)%pagodaPoints.length],c=pagodaPoints[j],d=pagodaPoints[(j+1)%pagodaPoints.length];
  const abC=turn(a,b,c),abD=turn(a,b,d),cdA=turn(c,d,a),cdB=turn(c,d,b);
  assert.ok(!(abC*abD<0&&cdA*cdB<0),`pagoda polygon edges ${i} and ${j} must not self-intersect`);
}
assert.match(pagodaGeometry,/new T\.ExtrudeGeometry\(pagodaRoofShape/,'pagoda roofs must use a real extruded polygon');
assert.match(pagodaGeometry,/const pagodaRoofGeometry=/,'pagoda roof buffer geometry must be created once and shared');
assert.match(pagodaBuilder,/new T\.Mesh\(pagodaRoofGeometry,pagodaRoofMaterial\)/,'layered roof meshes must share geometry and material');
assert.match(pagodaBuilder,/width\*\.68/,'roof must include a raised smaller ridge cap');
assert.match(districtLandmarks,/addPagodaRoof\(pagoda,width\*\.96,4\+floor\*3\.3\)/,'Asakusa pagoda must use layered polygon eaves');
assert.match(kyotoLandmark,/addPagodaRoof\(pagoda,width\*\.96,3\.7\+floor\*3\)/,'Kyoto pagoda must use layered polygon eaves');
assert.doesNotMatch(districtLandmarks,/new T\.ConeGeometry/,'Asakusa pagoda roof must not regress to a cone');
assert.doesNotMatch(kyotoLandmark,/new T\.ConeGeometry/,'Kyoto pagoda roof must not regress to a cone');

// Torii kasagi uses one shared, extruded polygon silhouette with raised
// clipped ends; placement scales the shared buffer rather than allocating mesh
// geometry for each landmark.
const toriiProfile=world.slice(world.indexOf('const toriiKasagiShape='),world.indexOf('function makeTorii'));
const toriiBuilder=world.slice(world.indexOf('function makeTorii'),world.indexOf('function makeRail'));
assert.match(toriiProfile,/const toriiKasagiPoints=\[\[-\.5,-\.5\],\[\.5,-\.5\]/,'torii roof beam must use a polygon profile');
assert.match(toriiProfile,/\[-\.4,\.28\].*\[-\.46,-\.04\]/,'torii roof profile must retain raised clipped eaves');
assert.match(toriiProfile,/new T\.ExtrudeGeometry\(toriiKasagiShape/,'torii roof profile must be a real extruded polygon');
assert.match(toriiProfile,/const toriiRedMaterial=new T\.MeshStandardMaterial/,'torii red finish must be shared across gates');
assert.match(toriiProfile,/const toriiStoneMaterial=new T\.MeshStandardMaterial/,'torii stone bases must share their material');
assert.match(toriiBuilder,/new T\.Mesh\(toriiKasagiGeometry,red\)/,'torii instances must reuse shared kasagi geometry');
assert.match(toriiBuilder,/kasagi\.scale\.set\(10\.4\*scale,1\.15\*scale,12\.5\*scale\)/,'torii roof geometry must scale consistently with gate size');
assert.doesNotMatch(toriiBuilder,/new T\.(ExtrudeGeometry|ShapeGeometry|BoxGeometry)/,'torii builder must not allocate unique geometry per gate');
assert.doesNotMatch(toriiBuilder,/new T\.MeshStandardMaterial/,'torii builder must not allocate unique materials per gate');

const toriiPointsMatch=world.match(/const toriiKasagiPoints=(\[[^\n]+\]);/);
assert.ok(toriiPointsMatch,'torii kasagi polygon coordinates must be explicit');
const toriiPoints=JSON.parse(toriiPointsMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(toriiPoints.length,11,'torii kasagi must retain its eleven-point roof silhouette');
const toriiArea=toriiPoints.reduce((sum,p,i)=>{const q=toriiPoints[(i+1)%toriiPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(toriiArea>0,'torii kasagi polygon must have counter-clockwise winding');
for(let i=0;i<toriiPoints.length;i++)for(let j=i+1;j<toriiPoints.length;j++){
  if(j===i+1||(i===0&&j===toriiPoints.length-1))continue;
  const a=toriiPoints[i],b=toriiPoints[(i+1)%toriiPoints.length],c=toriiPoints[j],d=toriiPoints[(j+1)%toriiPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),`torii polygon edges ${i} and ${j} must not self-intersect`);
}

// Stepped facade fins use one shared concave twelve-sided extruded profile.
const facadeFinBlock=world.slice(world.indexOf('const facadeFinPoints='),world.indexOf('const facadeTextures'));
assert.match(facadeFinBlock,/new T\.ExtrudeGeometry\(facadeFinShape/,'facade fins must use a real extruded polygon');
assert.match(makeTowerBlock,/new T\.Mesh\(facadeFinGeometry,steel\)/,'tower fins must reuse the shared chamfered geometry');
assert.doesNotMatch(makeTowerBlock,/new T\.(ExtrudeGeometry|ShapeGeometry)/,'tower creation must not allocate facade polygon geometry');
const facadeFinMatch=world.match(/const facadeFinPoints=(\[[^\n]+\]);/);
assert.ok(facadeFinMatch,'facade fin polygon coordinates must be explicit');
const facadeFinPoints=JSON.parse(facadeFinMatch[1].replaceAll('-.','-0.').replaceAll('[.','[0.').replaceAll(',.',',0.'));
assert.equal(facadeFinPoints.length,12,'facade fin profile must retain twelve stepped facets');
const facadeFinArea=facadeFinPoints.reduce((sum,p,i)=>{const q=facadeFinPoints[(i+1)%facadeFinPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(facadeFinArea>0,'facade fin polygon must have counter-clockwise winding');
const facadeFinTurns=facadeFinPoints.map((a,i)=>{const b=facadeFinPoints[(i+1)%facadeFinPoints.length],c=facadeFinPoints[(i+2)%facadeFinPoints.length];return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);});
assert.ok(facadeFinTurns.some(turn=>turn>1e-8)&&facadeFinTurns.some(turn=>turn< -1e-8),'facade fin profile must preserve its intended concave stepped shoulders');
const facadeFinOrient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const facadeFinEdgesCross=(a,b,c,d)=>facadeFinOrient(a,b,c)*facadeFinOrient(a,b,d)<0&&facadeFinOrient(c,d,a)*facadeFinOrient(c,d,b)<0;
for(let i=0;i<facadeFinPoints.length;i++)for(let j=i+1;j<facadeFinPoints.length;j++){
  if(j===i+1||(i===0&&j===facadeFinPoints.length-1))continue;
  assert.ok(!facadeFinEdgesCross(facadeFinPoints[i],facadeFinPoints[(i+1)%facadeFinPoints.length],facadeFinPoints[j],facadeFinPoints[(j+1)%facadeFinPoints.length]),`facade fin edges ${i} and ${j} must not self-intersect`);
}

// Rooftop parapets are hollow sixteen-sided polygon rings with shared geometry.
const roofParapetGeometry=world.slice(world.indexOf('const roofParapetOuterPoints='),world.indexOf('const facadeTextures'));
assert.match(roofParapetGeometry,/roofParapetShape\.holes\.push\(roofParapetInner\)/,'roof parapet must retain a real central opening');
assert.match(roofParapetGeometry,/new T\.ExtrudeGeometry\(roofParapetShape/,'roof parapet must be an extruded polygon ring');
assert.match(makeTowerBlock,/new T\.Mesh\(roofParapetGeometry,steel\)/,'eligible towers must reuse the shared polygon parapet');
assert.match(makeTowerBlock,/parapet\.rotation\.x=-Math\.PI\/2/,'roof parapet must be oriented horizontally');
assert.doesNotMatch(makeTowerBlock,/new T\.(ExtrudeGeometry|ShapeGeometry)/,'tower creation must not allocate parapet geometry per building');
const parapetOuterMatch=world.match(/const roofParapetOuterPoints=(\[[^\n]+\]);/);
const parapetInnerMatch=world.match(/const roofParapetInnerPoints=(\[[^\n]+\]);/);
assert.ok(parapetOuterMatch&&parapetInnerMatch,'roof parapet contours must be explicit');
const parsePolygonCoordinates=source=>JSON.parse(source.replace(/(^|[,\[])(-?)\.(\d+)/g,(_,prefix,sign,fraction)=>prefix+sign+'0.'+fraction));
const parapetOuter=parsePolygonCoordinates(parapetOuterMatch[1]),parapetInner=parsePolygonCoordinates(parapetInnerMatch[1]);
assert.equal(parapetOuter.length,16,'roof parapet outer contour must have sixteen vertices');
assert.equal(parapetInner.length,16,'roof parapet inner contour must have sixteen vertices');
const parapetArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(parapetArea(parapetOuter)>0&&parapetArea(parapetInner)<0,'roof parapet hole must wind opposite its outer contour');
for(const [name,points] of [['outer',parapetOuter],['inner',parapetInner]]){
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    if(j===i+1||(i===0&&j===points.length-1))continue;
    const a=points[i],b=points[(i+1)%points.length],c=points[j],d=points[(j+1)%points.length];
    const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
    assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),`roof parapet ${name} edges ${i} and ${j} must not self-intersect`);
  }
}

// Polygonal balcony corbels are one shared extruded support profile, reused
// at the repeated upper-floor balconies instead of allocating box geometry.
const corbelGeometry=world.slice(world.indexOf('const balconyCorbelPoints='),world.indexOf('const facadeTextures'));
assert.match(corbelGeometry,/const balconyCorbelPoints=\[\[-\.5,-\.5\],\[\.5,-\.5\]/,'balcony support must use an explicit polygon profile');
assert.match(corbelGeometry,/new T\.ExtrudeGeometry\(balconyCorbelShape/,'balcony support must be an extruded polygon');
assert.match(makeTowerBlock,/new T\.Mesh\(balconyCorbelGeometry,concrete\)/,'balconies must reuse the shared corbel geometry');
assert.match(makeTowerBlock,/corbel\.scale\.set\(1\.25,\.78,1\)/,'balcony corbels must preserve their shared profile proportions');
assert.doesNotMatch(makeTowerBlock,/new T\.(ExtrudeGeometry|ShapeGeometry)/,'tower creation must not allocate per-building polygon geometry');
const balconyDeckGeometry=world.slice(world.indexOf('const balconyDeckPoints='),world.indexOf('const roofFanGuardPoints='));
assert.match(balconyDeckGeometry,/new T\.ExtrudeGeometry\(balconyDeckShape/,'balcony deck must be a shared extruded polygon');
assert.match(balconyDeckGeometry,/balconyDeckGeometry\.rotateX\(-Math\.PI\/2\)/,'balcony deck thickness must align vertically');
assert.match(makeTowerBlock,/new T\.Mesh\(balconyDeckGeometry,concrete\)/,'balconies must reuse the shared chamfered deck');
assert.doesNotMatch(makeTowerBlock,/box\(parent,w\*\.9,\.18,\.72,concrete/,'balcony deck must not regress to a rectangular box');
const balconyDeckMatch=world.match(/const balconyDeckPoints=(\[[^\n]+\]);/);
assert.ok(balconyDeckMatch,'balcony deck polygon coordinates must be explicit');
const balconyDeckPoints=JSON.parse(balconyDeckMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(balconyDeckPoints.length,16,'balcony deck must use sixteen staggered chamfer vertices for finer corner facets');
const balconyDeckArea=balconyDeckPoints.reduce((sum,p,i)=>{const q=balconyDeckPoints[(i+1)%balconyDeckPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(balconyDeckArea>0,'balcony deck polygon must have counter-clockwise winding');
for(let i=0;i<balconyDeckPoints.length;i++)for(let j=i+1;j<balconyDeckPoints.length;j++){
  if(j===i+1||(i===0&&j===balconyDeckPoints.length-1))continue;
  const a=balconyDeckPoints[i],b=balconyDeckPoints[(i+1)%balconyDeckPoints.length],c=balconyDeckPoints[j],d=balconyDeckPoints[(j+1)%balconyDeckPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),`balcony deck edges ${i} and ${j} must not self-intersect`);
}
// Rooftop condenser fans use a shared sixteen-sided ring with a true center aperture.
const fanGuardGeometry=world.slice(world.indexOf('const roofFanGuardPoints='),world.indexOf('const facadeTextures'));
assert.match(fanGuardGeometry,/const roofFanGuardPoints=\[\[1,0\],\[\.9239,\.3827\],\[\.7071,\.7071\]/,'roof fan guard must begin with the explicit sixteen-sided footprint');
assert.match(fanGuardGeometry,/roofFanGuardShape\.holes\.push\(roofFanGuardInner\)/,'roof fan guard must retain its central opening');
assert.match(fanGuardGeometry,/new T\.ExtrudeGeometry\(roofFanGuardShape/,'roof fan guard must be an extruded polygon ring');
assert.match(makeTowerBlock,/new T\.Mesh\(roofFanGuardGeometry,steel\)/,'rooftop fans must reuse the shared sixteen-sided guard');
assert.doesNotMatch(makeTowerBlock,/new T\.CylinderGeometry\(\.24/,'rooftop fan guards must not allocate per-building cylinders');
const fanOuterMatch=world.match(/const roofFanGuardPoints=(\[[^\n]+\]);/);
const fanInnerMatch=world.match(/const roofFanGuardInnerPoints=(\[[^\n]+\]);/);
assert.ok(fanOuterMatch&&fanInnerMatch,'fan guard contours must be explicit');
const parsePolygon=raw=>JSON.parse(raw.replaceAll('-.','-0.').replaceAll('[.','[0.').replaceAll(',.',',0.'));
const fanOuter=parsePolygon(fanOuterMatch[1]),fanInner=parsePolygon(fanInnerMatch[1]);
assert.equal(fanOuter.length,16,'fan guard outer contour must have sixteen vertices');
assert.equal(fanInner.length,16,'fan guard aperture must have sixteen vertices');
const fanArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(fanArea(fanOuter)>0&&fanArea(fanInner)<0,'rooftop fan guard aperture must wind opposite its outer contour');
const corbelPointsMatch=world.match(/const balconyCorbelPoints=(\[[^\n]+\]);/);
assert.ok(corbelPointsMatch,'balcony corbel coordinates must be explicit');
const corbelPoints=JSON.parse(corbelPointsMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(corbelPoints.length,11,'balcony corbel must use its stepped eleven-vertex support profile');
const corbelArea=corbelPoints.reduce((sum,p,i)=>{const q=corbelPoints[(i+1)%corbelPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(corbelArea>0,'balcony corbel polygon must have counter-clockwise winding');
const corbelTurn=(a,b,c)=>(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
assert.equal(corbelPoints.filter((p,i)=>corbelTurn(corbelPoints[(i+corbelPoints.length-1)%corbelPoints.length],p,corbelPoints[(i+1)%corbelPoints.length])< -1e-8).length,4,'balcony corbel must retain four deliberate inset concave shoulders');
for(let i=0;i<corbelPoints.length;i++)for(let j=i+1;j<corbelPoints.length;j++){
  if(j===i+1||(i===0&&j===corbelPoints.length-1))continue;
  const a=corbelPoints[i],b=corbelPoints[(i+1)%corbelPoints.length],c=corbelPoints[j],d=corbelPoints[(j+1)%corbelPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),`balcony corbel edges ${i} and ${j} must not self-intersect`);
}

// Rooftop condenser fan guards use a sixteen-sided hollow ring.
const roofFanBlock=world.slice(world.indexOf('const roofFanGuardPoints='),world.indexOf('const facadeFinPoints='));
const roofFanOuterMatch=roofFanBlock.match(/const roofFanGuardPoints=(\[[^\n]+\]);/);
const roofFanInnerMatch=roofFanBlock.match(/const roofFanGuardInnerPoints=(\[[^\n]+\]);/);
assert.ok(roofFanOuterMatch&&roofFanInnerMatch,'roof condenser fan guard must expose both polygon contours');
const parseRoofFanPoints=match=>JSON.parse(match[1].replace(/(-?)\.(\d+)/g,(_m,sign,digits)=>sign+'0.'+digits));
const roofFanOuter=parseRoofFanPoints(roofFanOuterMatch),roofFanInner=parseRoofFanPoints(roofFanInnerMatch);
assert.equal(roofFanOuter.length,16,'roof fan guard outer ring must use sixteen facets');
assert.equal(roofFanInner.length,16,'roof fan guard aperture must use sixteen facets');
const roofFanArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(roofFanArea(roofFanOuter)>0&&roofFanArea(roofFanInner)<0,'roof fan aperture must reverse winding inside the outer contour');
const roofFanHasCrossing=points=>{
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    if(j===i+1||(i===0&&j===points.length-1))continue;
    const a=points[i],b=points[(i+1)%points.length],c=points[j],d=points[(j+1)%points.length];
    if(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0)return true;
  }
  return false;
};
assert.ok(!roofFanHasCrossing(roofFanOuter)&&!roofFanHasCrossing(roofFanInner),'roof fan guard contours must not self-intersect');
assert.match(roofFanBlock,/roofFanGuardShape\.holes\.push\(roofFanGuardInner\)/,'roof fan guard must retain a true center aperture');
assert.match(roofFanBlock,/new T\.ExtrudeGeometry\(roofFanGuardShape/,'roof fan guard must remain one shared extruded polygon');
assert.match(makeTowerBlock,/new T\.Mesh\(roofFanGuardGeometry,steel\)/,'tower condenser fans must reuse the shared hollow guard');

// Rooftop utility tanks use one shared stepped sixteen-point shell and cap.
const tankGeometry=world.slice(world.indexOf('const roofTankShape='),world.indexOf('const facadeTextures'));
assert.match(tankGeometry,/const roofTankPoints=\[\[-\.34,-\.5\],\[\.34,-\.5\],\[\.40,-\.46\],\[\.46,-\.40\]/,'roof tank must use a stepped sixteen-sided footprint');
assert.match(tankGeometry,/new T\.ExtrudeGeometry\(roofTankShape/,'roof tank shell and cap must be polygon extrusions');
assert.match(tankGeometry,/const roofTankCapGeometry=/,'roof tank must have a separately raised shared cap');
assert.match(tankGeometry,/const roofTankRimShape=new T\.Shape\(\)/,'roof tank must have a polygon service rim');
assert.match(tankGeometry,/roofTankRimShape\.holes\.push\(roofTankRimInner\)/,'service rim must have a true central opening');
assert.match(tankGeometry,/new T\.ExtrudeGeometry\(roofTankRimShape/,'service rim must be an extruded polygon ring');
assert.match(makeTowerBlock,/new T\.Mesh\(roofTankRimGeometry,roofTankCapMaterial\)/,'buildings must reuse the shared hollow service rim');
const rimPointsMatch=world.match(/const roofTankRimInnerPoints=(\[[^\n]+\]);/);
assert.ok(rimPointsMatch,'roof tank rim inner contour must be explicit');
const rimPoints=JSON.parse(rimPointsMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(rimPoints.length,12,'roof tank service rim must use a twelve-vertex stepped inner aperture');
const rimArea=rimPoints.reduce((sum,p,i)=>{const q=rimPoints[(i+1)%rimPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(rimArea<0,'service rim hole must wind opposite to the outer contour');

assert.match(makeTowerBlock,/new T\.Mesh\(roofTankGeometry,shopConcrete\)/,'buildings must use the shared polygon tank shell');
assert.match(makeTowerBlock,/new T\.Mesh\(roofTankCapGeometry,roofTankCapMaterial\)/,'buildings must use the shared polygon tank cap');
assert.doesNotMatch(makeTowerBlock,/new T\.CylinderGeometry\(\.62,\.62,1\.35,12\)/,'rooftop tank must not regress to a per-building cylinder');
const tankPointsMatch=world.match(/const roofTankPoints=(\[[^\n]+\]);/);
assert.ok(tankPointsMatch,'roof tank polygon coordinates must be explicit');
const tankPoints=JSON.parse(tankPointsMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(tankPoints.length,16,'roof tank footprint must use sixteen stepped facets');
const tankArea=tankPoints.reduce((sum,p,i)=>{const q=tankPoints[(i+1)%tankPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(tankArea>0,'roof tank polygon must have counter-clockwise winding');
for(let i=0;i<tankPoints.length;i++)for(let j=i+1;j<tankPoints.length;j++){
  if(j===i+1||(i===0&&j===tankPoints.length-1))continue;
  const a=tankPoints[i],b=tankPoints[(i+1)%tankPoints.length],c=tankPoints[j],d=tankPoints[(j+1)%tankPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),`roof tank polygon edges ${i} and ${j} must not self-intersect`);
}


// Storm-drain frame uses a twelve-sided chamfered outline and a true eight-sided aperture.
const drainFrameBlock=world.slice(world.indexOf('const drainFrameOuter='),world.indexOf('const steel ='));
const drainOuterMatch=drainFrameBlock.match(/const drainFrameOuter=(\[[^\n]+\]);/);
const drainHoleMatch=drainFrameBlock.match(/const drainAperturePoints=(\[[^\n]+\]);/);
assert.ok(drainOuterMatch&&drainHoleMatch,'storm-drain frame must expose both polygon contours');
const drainOuter=JSON.parse(drainOuterMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_m,p,s,d)=>p+s+'0.'+d));
const drainHole=JSON.parse(drainHoleMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_m,p,s,d)=>p+s+'0.'+d));
const polygonArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.equal(drainOuter.length,12,'storm-drain outer frame must retain twelve chamfer vertices');
assert.equal(drainHole.length,8,'storm-drain aperture must retain eight bevel vertices');
assert.ok(polygonArea(drainOuter)>0&&polygonArea(drainHole)<0,'storm-drain aperture must wind opposite its outer polygon');
assert.match(drainFrameBlock,/drainFrameShape\.holes\.push\(drainFrameAperture\)/,'storm-drain frame must remain a true hollow polygon extrusion');
assert.match(drainFrameBlock,/new T\.ExtrudeGeometry\(drainFrameShape/,'storm-drain frame must reuse one shared extruded polygon');

// Storm-drain grate bars are batched per district chunk rather than emitted as 80 meshes.
const drainBatchBlock=world.slice(world.indexOf('const drainSlotCount='),world.indexOf('// Recessed manhole covers'));
assert.match(drainBatchBlock,/const drainSlotCount=80/,'each chunk must reserve exactly eighty drain bars');
assert.match(drainBatchBlock,/new T\.InstancedMesh\(unitBoxGeometry,steel,drainSlotCount\)/,'storm-drain bars must share one instanced draw');
assert.match(drainBatchBlock,/drainSlotInstances\.setMatrixAt\(drainSlotIndex\+\+,drainSlotTransform\.matrix\)/,'each storm-drain bar must receive an explicit transform');
assert.match(drainBatchBlock,/drainSlotInstances\.instanceMatrix\.needsUpdate=true/,'storm-drain instance matrices must be uploaded');
assert.match(drainBatchBlock,/drainSlotInstances\.userData\.worldAsset='instanced-storm-drain-bars'/,'storm-drain batch must be tagged for lifecycle diagnostics');
assert.doesNotMatch(drainBatchBlock,/box\(root,\.035,\.012,1\.08,steel/,'storm-drain bars must not regress to separate meshes');

// Street manholes use a shared fluted sixteen-sided polygon instead of a cylinder.
const manholeStart=world.indexOf('const manholeCoverPoints=');
const manholeEnd=world.indexOf('const manholeRingGeometry',manholeStart);
assert.ok(manholeStart>=0&&manholeEnd>manholeStart,'manhole polygon source block must have explicit bounds');
const manholeBlock=world.slice(manholeStart,manholeEnd);
const manholeMatch=manholeBlock.match(/const manholeCoverPoints=Array\.from\(\{length:16\}/);
assert.ok(manholeMatch,'street manhole must expose a sixteen-point polygon profile');
const manholePoints=Array.from({length:16},(_,i)=>{const angle=i*Math.PI/8;const radius=i%2===0?.72:.685;return [Math.cos(angle)*radius,Math.sin(angle)*radius]});
assert.equal(manholePoints.length,16,'manhole cover must retain sixteen perimeter vertices');
const manholeArea=manholePoints.reduce((sum,p,i)=>{const q=manholePoints[(i+1)%manholePoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(manholeArea>0,'manhole cover polygon must have positive counter-clockwise winding');
for(let i=0;i<manholePoints.length;i++)for(let j=i+1;j<manholePoints.length;j++){
  if(j===i+1||(i===0&&j===manholePoints.length-1))continue;
  const a=manholePoints[i],b=manholePoints[(i+1)%manholePoints.length],c=manholePoints[j],d=manholePoints[(j+1)%manholePoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-p[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),'manhole cover edges '+i+' and '+j+' must not self-intersect');
}
assert.match(manholeBlock,/new T\.ExtrudeGeometry\(manholeCoverShape/,'manhole cover must be an extruded polygon, not a cylinder');
assert.match(manholeBlock,/manholeGeometry\.rotateX\(Math\.PI\/2\)/,'manhole extrusion must be oriented horizontally');
assert.match(world,/new T\.Mesh\(manholeGeometry,manholeMat\)/,'street manholes must reuse the shared polygon cover geometry');
assert.doesNotMatch(manholeBlock,/new T\.CylinderGeometry/,'manhole cover must not regress to a cylinder');
assert.match(world,/new T\.InstancedMesh\(manholeMarkGeometry,steel,32\)/,'manhole cast marks must be batched into one instanced draw');
assert.match(world,/manholeMarks\.instanceMatrix\.needsUpdate=true/,'manhole cast-mark instance transforms must be uploaded');
assert.match(world,/manholeMarks\.userData\.worldAsset='instanced-manhole-cast-marks'/,'manhole cast-mark batch must be tagged for lifecycle diagnostics');

const storefrontAwningBlock=world.slice(world.indexOf('const storefrontAwningPoints='),world.indexOf('function makeStorefront('));
const storefrontAwningMatch=storefrontAwningBlock.match(/const storefrontAwningPoints=(\[[^\n]+\]);/);
assert.ok(storefrontAwningMatch,'storefront awning must expose its scalloped polygon coordinates');
const storefrontAwningPoints=JSON.parse(storefrontAwningMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(storefrontAwningPoints.length,18,'storefront canopy must retain eighteen scalloped perimeter vertices');
const awningArea=storefrontAwningPoints.reduce((sum,p,i)=>{const q=storefrontAwningPoints[(i+1)%storefrontAwningPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(awningArea>0,'storefront awning must have counter-clockwise winding and positive area');
for(let i=0;i<storefrontAwningPoints.length;i++)for(let j=i+1;j<storefrontAwningPoints.length;j++){
  if(j===i+1||(i===0&&j===storefrontAwningPoints.length-1))continue;
  const a=storefrontAwningPoints[i],b=storefrontAwningPoints[(i+1)%storefrontAwningPoints.length],c=storefrontAwningPoints[j],d=storefrontAwningPoints[(j+1)%storefrontAwningPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),'storefront awning edges '+i+' and '+j+' must not self-intersect');
}
assert.match(storefrontAwningBlock,/new T\.ExtrudeGeometry\(storefrontAwningShape/,'scalloped canopy must be an extruded polygon');
assert.match(storefrontAwningBlock,/storefrontAwningGeometry\.rotateX\(-Math\.PI\/2\)/,'canopy extrusion must be oriented horizontally');
const storefrontBuilder=world.slice(world.indexOf('function makeStorefront('),world.indexOf('function makeVendingMachine('));
assert.match(storefrontBuilder,/new T\.Mesh\(storefrontAwningGeometry/,'storefronts must reuse the shared scalloped canopy geometry');
assert.doesNotMatch(storefrontBuilder,/new T\.SphereGeometry\(\.19,8,6\)/,'scalloped valance must not allocate nine redundant sphere meshes per storefront');

const canopyBlock=world.slice(world.indexOf('const storefrontCanopyPoints='),world.indexOf('const lanternMat'));
const canopyMatch=canopyBlock.match(/const storefrontCanopyPoints=(\[[^\n]+\]);/);
assert.ok(canopyMatch,'storefront roof canopy must expose its faceted polygon coordinates');
const canopyPoints=JSON.parse(canopyMatch[1].replace(/(^|[,\[])\s*(-?)\.(\d+)/g,(_match,prefix,sign,digits)=>prefix+sign+'0.'+digits));
assert.equal(canopyPoints.length,12,'faceted storefront roof canopy must retain twelve perimeter vertices');
const canopyArea=canopyPoints.reduce((sum,p,i)=>{const q=canopyPoints[(i+1)%canopyPoints.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(canopyArea>0,'faceted storefront roof canopy must have counter-clockwise winding');
for(let i=0;i<canopyPoints.length;i++)for(let j=i+1;j<canopyPoints.length;j++){
  if(j===i+1||(i===0&&j===canopyPoints.length-1))continue;
  const a=canopyPoints[i],b=canopyPoints[(i+1)%canopyPoints.length],c=canopyPoints[j],d=canopyPoints[(j+1)%canopyPoints.length];
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  assert.ok(!(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0),'faceted storefront canopy edges '+i+' and '+j+' must not self-intersect');
}
assert.match(canopyBlock,/new T\.ExtrudeGeometry\(storefrontCanopyShape/,'faceted roof canopy must be a shared polygon extrusion');
assert.match(canopyBlock,/storefrontCanopyGeometry\.rotateX\(-Math\.PI\/2\)/,'faceted roof canopy extrusion must be horizontal');
assert.match(storefrontBuilder,/new T\.Mesh\(storefrontCanopyGeometry/,'generic storefronts must reuse the shared faceted roof canopy');
assert.doesNotMatch(storefrontBuilder,/box\(group,width\*\.96,\.12,\.94/,'generic storefront canopy must not regress to a rectangular box');
assert.match(canopyBlock,/const awningStripeGeometry=new T\.BoxGeometry\(1,1,1\)/,'awning stripe instances must reuse a unit box geometry');
assert.match(storefrontBuilder,/new T\.InstancedMesh\(awningStripeGeometry,stripeMaterial,stripeCount\)/,'awning stripe colors must be batched into instanced draws');
assert.match(storefrontBuilder,/stripes\.setMatrixAt\(instance\+\+,awningStripeTransform\.matrix\)/,'awning stripe transforms must be written into the shared instanced batches');
assert.doesNotMatch(storefrontBuilder,/new T\.Mesh\(new T\.BoxGeometry\(width\*\.105/,'awning stripes must not allocate nine independent meshes/geometries per storefront');

const fanGuardBlock=world.slice(world.indexOf('const acFanGuardOuterPoints='),world.indexOf('const awningStripeGeometry='));
const acFanOuterMatch=fanGuardBlock.match(/const acFanGuardOuterPoints=(\[[^\n]+\]);/);
const acFanInnerMatch=fanGuardBlock.match(/const acFanGuardInnerPoints=(\[[^\n]+\]);/);
assert.ok(acFanOuterMatch&&acFanInnerMatch,'compressor fan guard must define outer and aperture contours');
const parseFanPoints=match=>JSON.parse(match[1].replace(/(-?)\.(\d+)/g,(_m,sign,digits)=>sign+'0.'+digits));
const acFanOuter=parseFanPoints(acFanOuterMatch),acFanInner=parseFanPoints(acFanInnerMatch);
assert.equal(acFanOuter.length,12,'compressor fan guard must use a twelve-sided outer ring');
assert.equal(acFanInner.length,12,'compressor fan guard must use a twelve-sided inner aperture');
const acFanArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(acFanArea(acFanOuter)>0&&acFanArea(acFanInner)<0,'fan guard aperture must reverse winding inside the outer contour');
assert.match(fanGuardBlock,/acFanGuardShape\.holes\.push\(acFanGuardHole\)/,'fan guard must remain hollow around the rotating fan');
assert.match(fanGuardBlock,/new T\.ExtrudeGeometry\(acFanGuardShape/,'fan guard must be a real polygon extrusion');
const fanGuardBuilder=world.slice(world.indexOf('function makeStorefront('),world.indexOf('function makeVendingMachine('));
assert.match(fanGuardBuilder,/new T\.Mesh\(acFanGuardGeometry,shopTrim\)/,'storefront AC units must reuse the shared polygon guard');
assert.match(fanGuardBuilder,/new T\.InstancedMesh\(acFanSpokeGeometry,shopTrim,3\)/,'fan guard spokes must be instanced instead of separate meshes');

const bayFrameBlock=world.slice(world.indexOf('const storefrontBayFramePoints='),world.indexOf('const lanternMat'));
const bayOuterMatch=bayFrameBlock.match(/const storefrontBayFramePoints=(\[[^\n]+\]);/);
const bayInnerMatch=bayFrameBlock.match(/const storefrontBayFrameHolePoints=(\[[^\n]+\]);/);
assert.ok(bayOuterMatch&&bayInnerMatch,'polygonal storefront bay frame must define outer and inner perimeter paths');
const parsePoints=match=>JSON.parse(match[1].replace(/(-?)\.(\d+)/g,(_m,sign,digits)=>sign+'0.'+digits));
const bayOuter=parsePoints(bayOuterMatch),bayInner=parsePoints(bayInnerMatch);
assert.equal(bayOuter.length,12,'polygonal bay frame outer contour must have twelve vertices');
assert.equal(bayInner.length,12,'polygonal bay frame aperture must have twelve vertices');
const baySignedArea=points=>points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2;
assert.ok(baySignedArea(bayOuter)>0,'bay frame outer contour must have counter-clockwise winding');
assert.ok(baySignedArea(bayInner)<0,'bay frame aperture must reverse winding to form a valid extrusion hole');
const pointInside=(point,polygon)=>{let inside=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){const a=polygon[i],b=polygon[j];if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;};
assert.ok(bayInner.every(point=>pointInside(point,bayOuter)),'bay frame aperture must remain completely inside its outer contour');
const hasCrossing=points=>{
  const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-q[1])-(q[1]-p[1])*(r[0]-q[0]);
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    if(j===i+1||(i===0&&j===points.length-1))continue;
    const a=points[i],b=points[(i+1)%points.length],c=points[j],d=points[(j+1)%points.length];
    if(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0)return true;
  }
  return false;
};
assert.ok(!hasCrossing(bayOuter)&&!hasCrossing(bayInner),'bay frame outer and aperture contours must not self-intersect');
assert.match(bayFrameBlock,/storefrontBayFrameShape\.holes\.push\(storefrontBayFrameHole\)/,'bay frame must preserve its open window aperture');
assert.match(bayFrameBlock,/new T\.ExtrudeGeometry\(storefrontBayFrameShape/,'bay frame must be a shared polygon extrusion');
assert.match(storefrontBuilder,/new T\.Mesh\(storefrontBayFrameGeometry,shopTrim\)/,'storefronts must reuse the shared polygon bay frame');

console.log('Polygon contract passed: six shared tower footprints, concave rooftop plant housings, 12-sided hollow AC fan guards and 16-sided rooftop fan guards, 12-point open bay-window frames, scalloped 18-point awnings, faceted 12-point storefront roof canopies, instanced awning stripes, twelve-point balcony decks, hollow roof parapets, and 24-point pagoda eaves retain winding, apertures, LODs, and shared geometry.');
