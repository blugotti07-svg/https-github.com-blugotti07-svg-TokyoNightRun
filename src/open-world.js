import * as THREE from 'three';
import { createDistrictAssetStreamer } from './district-asset-streamer.js';
import { districtRetryDelay } from './district-load-retry.js';

/**
 * Builds a modular, data-driven Tokyo-inspired city belt for the current
 * forward-scrolling prototype. Each 200 m district chunk recycles as the
 * player advances, keeping the scene bounded for mobile hardware while
 * preserving a clear migration path to UE5 World Partition / PCG.
 */
export function createOpenWorld(THREERef, scene, options = {}) {
  const T = THREERef || THREE;
  const surfaceTextures = options.surfaceTextures || null;
  const CHUNK_LENGTH = 200;
  const LOOP_LENGTH = CHUNK_LENGTH * 16;
  const chunks = [];
  const districts = [
    { id: 'shinjuku', name: 'SHINJUKU · NEON CORE', palette: [0x18233a, 0x25304a, 0x111a2c], sign: 0xff397d, height: 1.45 },
    { id: 'akihabara', name: 'AKIHABARA · ELECTRIC CITY', palette: [0x25203b, 0x30243d, 0x171d32], sign: 0x24c9ff, height: 1.05 },
    { id: 'asakusa', name: 'ASAKUSA · OLD TOKYO', palette: [0x49332d, 0x594137, 0x302a31], sign: 0xffb84d, height: .68 },
    { id: 'rail', name: 'YAMANOTE · RAIL DISTRICT', palette: [0x202b37, 0x263746, 0x151e2a], sign: 0x70e0c1, height: 1.15 },
    { id: 'bay', name: 'TOKYO BAY · WATERFRONT', palette: [0x1a2c3c, 0x253746, 0x14232f], sign: 0x62caff, height: .92 },
    { id: 'roppongi', name: 'ROPPONGI · SKYLINE', palette: [0x25233a, 0x342744, 0x171b2d], sign: 0xb88aff, height: 1.65 },
    { id: 'ikebukuro', name: 'IKEBUKURO · URBAN CROSSROADS', palette: [0x202d43, 0x33445a, 0x182337], sign: 0x36c8e8, height: 1.32 },
    { id: 'odaiba', name: 'ODAIBA · BAY PROMENADE', palette: [0x1b3445, 0x31536a, 0x162b3b], sign: 0x57d6c5, height: 1.08 },
    { id: 'ueno', name: 'UENO · PARK AND CULTURE', palette: [0x354337, 0x4a4c3d, 0x252f2d], sign: 0xd7b56d, height: .88 },
    { id: 'yokohama', name: 'YOKOHAMA · HARBOR AND BAY', palette: [0x1c3b50, 0x2d5268, 0x172c40], sign: 0x55d9ff, height: 1.08 },
    { id: 'hakone', name: 'HAKONE · MOUNTAIN PASS', palette: [0x304438, 0x465d49, 0x1c302a], sign: 0x8bd69a, height: .72 },
    { id: 'fuji', name: 'FUJI FIVE LAKES · ALPINE ROUTE', palette: [0x344c65, 0x516a83, 0x24364b], sign: 0x9edcff, height: 1.22 },
    { id: 'kyoto', name: 'KYOTO · HIGASHIYAMA', palette: [0x503b34, 0x685044, 0x332b2c], sign: 0xffbd72, height: .78 },
    { id: 'osaka', name: 'OSAKA · DOTONBORI NIGHT', palette: [0x322342, 0x453050, 0x211d35], sign: 0xff4e9b, height: 1.18 },
    { id: 'hokkaido', name: 'HOKKAIDO · SNOW COUNTRY', palette: [0x3e5267, 0x607487, 0x26394e], sign: 0xa9eaff, height: .92 },
    { id: 'okinawa', name: 'OKINAWA · ISLAND COAST', palette: [0x2c5960, 0x3b7472, 0x1b414c], sign: 0x7ef2d2, height: .76 }
  ];

  // Shared worn asphalt maps carry over to side streets and expressway district connectors.
  function makeDistrictAsphalt(seed, bump = false) {
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d');let state=seed>>>0;
    const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
    const v=bump?118:38;ctx.fillStyle=`rgb(${v},${v},${v})`;ctx.fillRect(0,0,256,256);
    for(let i=0;i<6500;i++){const q=bump?85+rand()*100:18+rand()*38;ctx.fillStyle=`rgba(${q|0},${q|0},${q|0},.24)`;ctx.fillRect(rand()*256,rand()*256,1+rand()*2,1+rand()*2)}
    for(let i=0;i<14;i++){const x=rand()*256,y=rand()*256;ctx.fillStyle=bump?'rgba(150,150,150,.4)':'rgba(8,11,15,.28)';ctx.beginPath();ctx.ellipse(x,y,8+rand()*26,5+rand()*13,rand()*3,0,Math.PI*2);ctx.fill()}
    for(let i=0;i<18;i++){let x=rand()*256,y=rand()*256;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<5+rand()*7;j++){x+=(rand()-.5)*15;y+=3+rand()*9;ctx.lineTo(x,y)}ctx.strokeStyle=bump?'rgba(28,28,28,.7)':'rgba(5,7,10,.72)';ctx.lineWidth=bump?1.8:1;ctx.stroke()}
    const tex=new T.CanvasTexture(canvas);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=bump?T.NoColorSpace:T.SRGBColorSpace;tex.anisotropy=4;tex.repeat.set(3,18);return tex;
  }
  // Share the central PBR atlas with the free-roam grid. Generate a district-local
  // texture only as a fallback for callers that do not supply the shared library.
  const districtAsphaltMap=surfaceTextures?.asphaltColor||makeDistrictAsphalt(1921);
  const districtAsphaltBump=surfaceTextures?.asphaltNormal?null:makeDistrictAsphalt(4219,true);
  const asphalt = new T.MeshPhysicalMaterial({ color:0xffffff, map:districtAsphaltMap, bumpMap:districtAsphaltBump, bumpScale:.09, normalMap:surfaceTextures?.asphaltNormal||null, normalScale:new T.Vector2(.3,.3), roughnessMap:surfaceTextures?.asphaltRoughness||null, roughness:.96, metalness:.025, clearcoat:.04, clearcoatRoughness:.48, envMapIntensity:.85 });
  function makeConcreteTexture(seed, bump=false){
    const c=document.createElement('canvas');c.width=c.height=1024;const ctx=c.getContext('2d');let state=seed>>>0;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
    const base=bump?142:91;ctx.fillStyle='rgb('+base+','+base+','+base+')';ctx.fillRect(0,0,1024,1024);
    for(let i=0;i<36000;i++){const v=bump?95+rand()*85:55+rand()*65;ctx.fillStyle='rgba('+v+','+v+','+v+','+(bump?.18:.13)+')';ctx.fillRect(rand()*1024,rand()*1024,.6+rand()*2,.6+rand()*2)}
    for(let i=0;i<46;i++){const x=rand()*1024,y=rand()*1024;ctx.strokeStyle=bump?'rgba(35,35,35,.52)':'rgba(24,31,38,.28)';ctx.lineWidth=bump?2:1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*34,y+18+rand()*80);ctx.stroke()}
    for(let y=128;y<1024;y+=128){ctx.fillStyle=bump?'rgba(45,45,45,.5)':'rgba(20,26,34,.2)';ctx.fillRect(0,y,1024,3)}
    const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=bump?T.NoColorSpace:T.SRGBColorSpace;t.repeat.set(3,3);t.anisotropy=8;return t;
  }
  // Reuse the same concrete PBR maps across district sidewalks and street-grid assets.
  const sidewalkMap=surfaceTextures?.concreteColor||makeConcreteTexture(7221);
  const sidewalkBump=surfaceTextures?.concreteNormal?null:makeConcreteTexture(7222,true);
  const sidewalk = new T.MeshPhysicalMaterial({ color:0xffffff,map:sidewalkMap,bumpMap:sidewalkBump,bumpScale:.075,normalMap:surfaceTextures?.concreteNormal||null,normalScale:new T.Vector2(.18,.18),roughnessMap:surfaceTextures?.concreteRoughness||null,roughness:.94,clearcoat:.025,clearcoatRoughness:.62 });
  const curb = new T.MeshStandardMaterial({ color: 0x9aa2ad, map:surfaceTextures?.concreteColor||null, normalMap:surfaceTextures?.concreteNormal||null, normalScale:new T.Vector2(.16,.16), roughnessMap:surfaceTextures?.concreteRoughness||null, roughness:.8 });
  const concrete = new T.MeshStandardMaterial({ color: 0x4b5360, map:surfaceTextures?.concreteColor||null, normalMap:surfaceTextures?.concreteNormal||null, normalScale:new T.Vector2(.2,.2), roughnessMap:surfaceTextures?.concreteRoughness||null, roughness:.85 });
  // Shared animated normal map and one material keep district puddles to a small, bounded GPU cost.
  const districtRippleCanvas=document.createElement('canvas');districtRippleCanvas.width=districtRippleCanvas.height=128;
  const districtRippleContext=districtRippleCanvas.getContext('2d'),districtRippleImage=districtRippleContext.createImageData(128,128);
  const districtRippleHeight=(x,y)=>Math.sin(x*.16+Math.sin(y*.08)*1.6)*.58+Math.cos(y*.13+x*.04)*.3;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const i=(y*128+x)*4,nx=-(districtRippleHeight(x+1,y)-districtRippleHeight(x-1,y))*32,ny=-(districtRippleHeight(x,y+1)-districtRippleHeight(x,y-1))*32,nz=255,len=Math.hypot(nx,ny,nz);
    districtRippleImage.data[i]=128+nx/len*127;districtRippleImage.data[i+1]=128+ny/len*127;districtRippleImage.data[i+2]=128+nz/len*127;districtRippleImage.data[i+3]=255;
  }
  districtRippleContext.putImageData(districtRippleImage,0,0);
  const districtPuddleNormalMap=new T.CanvasTexture(districtRippleCanvas);districtPuddleNormalMap.colorSpace=T.NoColorSpace;
  districtPuddleNormalMap.wrapS=districtPuddleNormalMap.wrapT=T.RepeatWrapping;districtPuddleNormalMap.repeat.set(2,2);
  const districtPuddleMaterial=new T.MeshPhysicalMaterial({color:0x71899a,metalness:.16,roughness:.075,clearcoat:1,clearcoatRoughness:.025,envMapIntensity:2.8,normalMap:districtPuddleNormalMap,normalScale:new T.Vector2(.18,.18),transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const districtPuddleGeometry=new T.CircleGeometry(1,12);
  // A single shared, clipped-octagon drain frame with a true polygonal aperture.
  // The opening lets the dark road bed show through; the five cross-bars below
  // remain separate shared box geometry so the grate reads as cast metal.
  const drainFrameShape=new T.Shape();
  const drainFrameOuter=[[-.32,-.5],[.32,-.5],[.42,-.42],[.5,-.25],[.5,.25],[.42,.42],[.32,.5],[-.32,.5],[-.42,.42],[-.5,.25],[-.5,-.25],[-.42,-.42]];
  drainFrameShape.moveTo(drainFrameOuter[0][0],drainFrameOuter[0][1]);
  for(let i=1;i<drainFrameOuter.length;i++)drainFrameShape.lineTo(drainFrameOuter[i][0],drainFrameOuter[i][1]);
  drainFrameShape.closePath();
  const drainFrameAperture=new T.Path();
  const drainAperturePoints=[[-.28,-.28],[-.28,.28],[-.18,.34],[.18,.34],[.28,.28],[.28,-.28],[.18,-.34],[-.18,-.34]];
  drainFrameAperture.moveTo(drainAperturePoints[0][0],drainAperturePoints[0][1]);
  for(let i=1;i<drainAperturePoints.length;i++)drainFrameAperture.lineTo(drainAperturePoints[i][0],drainAperturePoints[i][1]);
  drainFrameAperture.closePath();
  drainFrameShape.holes.push(drainFrameAperture);
  const drainFrameGeometry=new T.ExtrudeGeometry(drainFrameShape,{depth:.025,steps:1,bevelEnabled:false,curveSegments:1});
  drainFrameGeometry.translate(0,0,-.0125);
  drainFrameGeometry.rotateX(Math.PI/2);
  drainFrameGeometry.computeVertexNormals();
  const drainFrameMeshGeometry=drainFrameGeometry;
  const steel = new T.MeshStandardMaterial({ color: 0x4d5a68, map:surfaceTextures?.brushedMetal||null, metalness: .82, roughness: .3 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x18283b, metalness: .58, roughness: .18, clearcoat: .8 });
  const neonMaterials = [0xff397d, 0x24c9ff, 0xa46cff, 0xffb84d, 0x70e0c1].map(color =>
    new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: .28 })
  );

  function rng(seed) {
    let n = seed >>> 0;
    return () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
  }
  // One unit cube is shared by all architectural trim, signs, rails and street props.
  // Per-object dimensions live in transforms rather than allocating hundreds of GPU geometries.
  const unitBoxGeometry = new T.BoxGeometry(1, 1, 1);
  function box(parent, w, h, d, material, x, y, z, cast = true) {
    const mesh = new T.Mesh(unitBoxGeometry, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function makeFacadeTexture(seed, warm, visibilityRoot) {
    // Facade atlases are deliberately tiered: 32 district variants can otherwise
    // reserve hundreds of MB of GPU texture memory before the player starts driving.
    const canvas = document.createElement('canvas');
    canvas.width = options.mobile ? 512 : 768;
    canvas.height = options.mobile ? 1024 : 1536;
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / 512, canvas.height / 1024);
    const base = ctx.createLinearGradient(0, 0, 512, 0);
    base.addColorStop(0, '#182432'); base.addColorStop(.5, '#344351'); base.addColorStop(1, '#131f2d');
    ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 1024);
    const random = rng(seed);
    for (let floor = 0; floor < 18; floor++) {
      const y = 12 + floor * 56;
      ctx.fillStyle = 'rgba(5,12,20,.62)'; ctx.fillRect(0, y + 47, 512, 7);
      for (let bay = 0; bay < 8; bay++) {
        const x = 10 + bay * 63;
        // Recessed shadow well, raised frame bevel and inset glazing.
        const lit = random() > (warm ? .48 : .57);
        ctx.fillStyle='rgba(0,3,9,.96)';ctx.fillRect(x-2,y-2,53,46);
        ctx.fillStyle='rgba(83,101,116,.72)';ctx.fillRect(x-1,y-1,51,44);
        ctx.fillStyle='rgba(3,9,17,.96)';ctx.fillRect(x+2,y+2,45,38);
        const pane=ctx.createLinearGradient(x+3,y+3,x+45,y+39);
        pane.addColorStop(0,lit?(warm?'#d0a878':'#9db8c9'):'#071321');
        pane.addColorStop(.34,lit?(warm?'#665342':'#344d61'):'#101d2a');
        pane.addColorStop(1,lit?'#172431':'#050d17');
        ctx.fillStyle=pane;ctx.fillRect(x+4,y+4,41,34);
        ctx.fillStyle='rgba(211,229,239,.34)';ctx.fillRect(x+1,y+1,48,2);ctx.fillRect(x+1,y+1,2,41);
        ctx.fillStyle='rgba(0,2,8,.88)';ctx.fillRect(x+47,y+2,2,40);ctx.fillRect(x+2,y+41,47,2);
        ctx.fillStyle='rgba(220,239,247,.22)';ctx.fillRect(x+5,y+5,39,1);
        if(random()>(lit?.42:.78)){
          const curtainW=5+random()*11;
          ctx.fillStyle=warm?'rgba(191,145,105,.68)':'rgba(119,151,174,.68)';
          ctx.fillRect(x+5,y+6,curtainW,30);ctx.fillRect(x+45-curtainW,y+6,curtainW,30);
          ctx.fillStyle='rgba(238,226,205,.18)';
          for(let fold=0;fold<3;fold++){ctx.fillRect(x+6+fold*4,y+7,1,28);ctx.fillRect(x+44-fold*4,y+7,1,28)}
          ctx.fillStyle='rgba(2,6,12,.55)';ctx.fillRect(x+5,y+5,40,2);
        }
        if(lit&&random()>.58){
          const sx=x+12+random()*18,sw=5+random()*8;
          ctx.fillStyle='rgba(5,10,17,.62)';ctx.beginPath();ctx.ellipse(sx+sw/2,y+25,sw/2,11,0,0,Math.PI*2);ctx.fill();
          ctx.beginPath();ctx.arc(sx+sw/2,y+12,4,0,Math.PI*2);ctx.fill();
        } else if(lit&&random()>.55){
          ctx.fillStyle='rgba(16,24,29,.58)';ctx.fillRect(x+10,y+24,27,8);
          ctx.fillStyle='rgba(231,194,144,.22)';ctx.fillRect(x+13,y+20,21,2);
        }
        if(lit&&random()>.45){ctx.fillStyle=warm?'rgba(255,197,132,.13)':'rgba(143,207,241,.12)';ctx.fillRect(x+7,y+7,35,27)}
        if(random()>.62){ctx.fillStyle='rgba(220,241,250,.20)';ctx.fillRect(x+8+random()*19,y+6,1,25+random()*7)}
      }
    }
    for (let x = 3; x < 512; x += 63) { ctx.fillStyle = 'rgba(5,11,18,.6)'; ctx.fillRect(x, 0, 4, 1024); }
    // High-resolution facade wear: concrete seams, rain streaks, dusty ledges and subtle glass grime.
    ctx.setTransform(1,0,0,1,0,0);
    for(let x=0;x<canvas.width;x+=96){ctx.fillStyle='rgba(5,10,16,.32)';ctx.fillRect(x,0,3,canvas.height);ctx.fillStyle='rgba(180,198,211,.10)';ctx.fillRect(x+4,0,2,canvas.height)}
    for(let i=0;i<Math.round(canvas.width*canvas.height/4000);i++){const x=random()*canvas.width,y=random()*canvas.height,len=10+random()*Math.min(150,canvas.height*.12);const streak=ctx.createLinearGradient(x,y,x+random()*3,y+len);streak.addColorStop(0,'rgba(3,8,14,0)');streak.addColorStop(.55,'rgba(3,8,14,.18)');streak.addColorStop(1,'rgba(3,8,14,0)');ctx.fillStyle=streak;ctx.fillRect(x,y,1+random()*3,len)}
    for(let y=0;y<canvas.height;y+=84){ctx.fillStyle='rgba(175,190,204,.16)';ctx.fillRect(0,y,canvas.width,2);ctx.fillStyle='rgba(2,7,13,.35)';ctx.fillRect(0,y+2,canvas.width,2)}
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(1, 1);
    options.onTextureCreated?.(texture,visibilityRoot);
    return texture;
  }
  // Four shared polygonal footprints create distinct Tokyo tower massing:
  // clipped corners, faceted bays, a concave L-plan, and a skewed hexagon.
  // Geometry is shared by every building and its three LOD tiers, avoiding
  // per-building GPU allocations while giving the skyline richer silhouettes.
  const towerFootprints = [
    { name:'chamfered', points:[[-.38,-.5],[.38,-.5],[.5,-.38],[.5,.38],[.38,.5],[-.38,.5],[-.5,.38],[-.5,-.38]] },
    { name:'faceted', points:[[-.5,-.28],[-.32,-.5],[.22,-.5],[.5,-.22],[.5,.3],[.3,.5],[-.24,.5],[-.5,.24]] },
    { name:'courtyard', concave:true, points:[[-.5,-.5],[.5,-.5],[.5,-.16],[.12,-.16],[.12,.5],[-.5,.5],[-.5,.16],[-.16,.16],[-.16,-.16],[-.5,-.16]] },
    { name:'skewed-hex', points:[[-.34,-.5],[.3,-.44],[.5,-.08],[.42,.38],[.02,.5],[-.42,.3],[-.5,-.12]] },
    // A concave 12-vertex cross-plan adds a stepped structural silhouette.
    // It remains one shared extruded buffer across all buildings and LODs.
    { name:'cross-plan', concave:true, points:[[-.28,-.5],[.28,-.5],[.28,-.28],[.5,-.28],[.5,.28],[.28,.28],[.28,.5],[-.28,.5],[-.28,.28],[-.5,.28],[-.5,-.28],[-.28,-.28]] },
    // A concave H-plan creates two street-facing wings joined by a recessed
    // middle link; beveling stays disabled so the inner corners remain crisp.
    { name:'staggered-h', concave:true, points:[[-.5,-.5],[-.12,-.5],[-.12,-.18],[.12,-.18],[.12,-.5],[.5,-.5],[.5,.5],[.12,.5],[.12,.18],[-.12,.18],[-.12,.5],[-.5,.5]] }
  ];
  function makeTowerFootprint(points) {
    const shape=new T.Shape();
    shape.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)shape.lineTo(points[i][0],points[i][1]);
    shape.closePath();
    return shape;
  }
  function makeTowerGeometry(footprint,tier) {
    const high=tier==='high',medium=tier==='medium';
    const geometry=new T.ExtrudeGeometry(makeTowerFootprint(footprint.points),{
      depth:1,steps:1,bevelEnabled:!footprint.concave&&high,
      bevelSegments:high?4:2,bevelSize:high?.024:.014,
      bevelThickness:high?.022:.012,curveSegments:high?8:3
    });
    geometry.translate(0,0,-.5);
    geometry.computeVertexNormals();
    return geometry;
  }
  const towerGeometryVariants=towerFootprints.map(footprint=>({
    name:footprint.name,
    high:makeTowerGeometry(footprint,'high'),
    medium:makeTowerGeometry(footprint,'medium'),
    low:makeTowerGeometry(footprint,'low')
  }));
  const towerGeometry=towerGeometryVariants[0].high;
  // Shared 24-point eave profile gives pagodas layered roofs with four inset edge notches
  // instead of low-sided cones. A smaller raised cap creates the roof ridge
  // while both meshes reuse the same extruded polygon buffer geometry.
  const pagodaRoofShape=new T.Shape();
  const pagodaRoofPoints=[[-.5,-.25],[-.38,-.38],[-.25,-.5],[-.08,-.44],[0,-.4],[.08,-.44],[.25,-.5],[.38,-.38],[.5,-.25],[.44,-.08],[.4,0],[.44,.08],[.5,.25],[.38,.38],[.25,.5],[.08,.44],[0,.4],[-.08,.44],[-.25,.5],[-.38,.38],[-.5,.25],[-.44,.08],[-.4,0],[-.44,-.08]];
  pagodaRoofShape.moveTo(pagodaRoofPoints[0][0],pagodaRoofPoints[0][1]);
  for(let i=1;i<pagodaRoofPoints.length;i++)pagodaRoofShape.lineTo(pagodaRoofPoints[i][0],pagodaRoofPoints[i][1]);
  pagodaRoofShape.closePath();
  const pagodaRoofGeometry=new T.ExtrudeGeometry(pagodaRoofShape,{depth:.14,steps:1,bevelEnabled:false,curveSegments:1});
  pagodaRoofGeometry.translate(0,0,-.07);
  pagodaRoofGeometry.rotateX(Math.PI/2);
  pagodaRoofGeometry.computeVertexNormals();
  const pagodaRoofMaterial=new T.MeshStandardMaterial({color:0x292d36,metalness:.48,roughness:.5});
  function addPagodaRoof(parent,width,y) {
    const eaves=new T.Mesh(pagodaRoofGeometry,pagodaRoofMaterial);
    eaves.scale.set(width,1,width);
    eaves.position.y=y;
    eaves.castShadow=true;eaves.receiveShadow=true;
    parent.add(eaves);
    const ridge=new T.Mesh(pagodaRoofGeometry,pagodaRoofMaterial);
    ridge.scale.set(width*.68,1,width*.68);
    ridge.position.y=y+.28;
    ridge.castShadow=true;ridge.receiveShadow=true;
    parent.add(ridge);
  }
  // Shared twelve-point stepped rooftop water tank. Paired bevel facets
  // create a machined shoulder around each corner while the shell, cap and
  // hollow service rim remain shared extruded buffers across all buildings.
  const roofTankShape=new T.Shape();
  const roofTankPoints=[[-.34,-.5],[.34,-.5],[.40,-.46],[.46,-.40],[.5,-.34],[.5,.34],[.46,.40],[.40,.46],[.34,.5],[-.34,.5],[-.40,.46],[-.46,.40],[-.5,.34],[-.5,-.34],[-.46,-.40],[-.40,-.46]];
  roofTankShape.moveTo(roofTankPoints[0][0],roofTankPoints[0][1]);
  for(let i=1;i<roofTankPoints.length;i++)roofTankShape.lineTo(roofTankPoints[i][0],roofTankPoints[i][1]);
  roofTankShape.closePath();
  const roofTankGeometry=new T.ExtrudeGeometry(roofTankShape,{depth:1.35,steps:1,bevelEnabled:false,curveSegments:1});
  roofTankGeometry.translate(0,0,-.675);
  roofTankGeometry.rotateX(-Math.PI/2);
  roofTankGeometry.computeVertexNormals();
  const roofTankCapGeometry=new T.ExtrudeGeometry(roofTankShape,{depth:.06,steps:1,bevelEnabled:false,curveSegments:1});
  roofTankCapGeometry.translate(0,0,-.03);
  roofTankCapGeometry.rotateX(-Math.PI/2);
  roofTankCapGeometry.computeVertexNormals();
  const roofTankRimShape=new T.Shape();
  roofTankRimShape.moveTo(roofTankPoints[0][0],roofTankPoints[0][1]);
  for(let i=1;i<roofTankPoints.length;i++)roofTankRimShape.lineTo(roofTankPoints[i][0],roofTankPoints[i][1]);
  roofTankRimShape.closePath();
  const roofTankRimInner=new T.Path();
  const roofTankRimInnerPoints=[[-.22,-.32],[-.32,-.22],[-.32,0],[-.32,.22],[-.22,.32],[0,.32],[.22,.32],[.32,.22],[.32,0],[.32,-.22],[.22,-.32],[0,-.32]];
  roofTankRimInner.moveTo(roofTankRimInnerPoints[0][0],roofTankRimInnerPoints[0][1]);
  for(let i=1;i<roofTankRimInnerPoints.length;i++)roofTankRimInner.lineTo(roofTankRimInnerPoints[i][0],roofTankRimInnerPoints[i][1]);
  roofTankRimInner.closePath();
  roofTankRimShape.holes.push(roofTankRimInner);
  const roofTankRimGeometry=new T.ExtrudeGeometry(roofTankRimShape,{depth:.045,steps:1,bevelEnabled:false,curveSegments:1});
  roofTankRimGeometry.translate(0,0,-.0225);
  roofTankRimGeometry.rotateX(-Math.PI/2);
  roofTankRimGeometry.computeVertexNormals();
  const roofTankCapMaterial=new T.MeshStandardMaterial({color:0x56616a,metalness:.72,roughness:.34});
  // Shared eleven-vertex balcony corbel profile. The stepped heel, tapered web,
  // and four inset shoulders create a more structural silhouette while keeping
  // one reusable extrusion instead of per-building geometry allocations.
  const balconyCorbelPoints=[[-.5,-.5],[.5,-.5],[.5,-.24],[.34,-.12],[.28,.08],[-.18,.5],[-.5,.5],[-.5,.32],[-.32,.32],[-.12,.08],[-.22,-.12]];
  const balconyCorbelShape=new T.Shape();
  balconyCorbelShape.moveTo(balconyCorbelPoints[0][0],balconyCorbelPoints[0][1]);
  for(let i=1;i<balconyCorbelPoints.length;i++)balconyCorbelShape.lineTo(balconyCorbelPoints[i][0],balconyCorbelPoints[i][1]);
  balconyCorbelShape.closePath();
  const balconyCorbelGeometry=new T.ExtrudeGeometry(balconyCorbelShape,{depth:.12,steps:1,bevelEnabled:false,curveSegments:1});
  balconyCorbelGeometry.translate(0,0,-.06);
  balconyCorbelGeometry.computeVertexNormals();
  // Shared twelve-point balcony slab: staggered chamfers break up long edges
  // into smaller facets while retaining one compact reusable buffer.
  const balconyDeckPoints=[[-.34,-.5],[.34,-.5],[.42,-.47],[.47,-.42],[.5,-.34],[.5,.34],[.47,.42],[.42,.47],[.34,.5],[-.34,.5],[-.42,.47],[-.47,.42],[-.5,.34],[-.5,-.34],[-.47,-.42],[-.42,-.47]];
  const balconyDeckShape=new T.Shape();
  balconyDeckShape.moveTo(balconyDeckPoints[0][0],balconyDeckPoints[0][1]);
  for(let i=1;i<balconyDeckPoints.length;i++)balconyDeckShape.lineTo(balconyDeckPoints[i][0],balconyDeckPoints[i][1]);
  balconyDeckShape.closePath();
  const balconyDeckGeometry=new T.ExtrudeGeometry(balconyDeckShape,{depth:1,steps:1,bevelEnabled:false,curveSegments:1});
  balconyDeckGeometry.translate(0,0,-.5);
  balconyDeckGeometry.rotateX(-Math.PI/2);
  balconyDeckGeometry.computeVertexNormals();
  // Shared sixteen-sided condenser-fan guard with a true center aperture.
  // The finer ring reads as a stamped grille at close range without adding
  // per-tower geometry: every rooftop unit reuses this one hollow extrusion.
  const roofFanGuardPoints=[[1,0],[.9239,.3827],[.7071,.7071],[.3827,.9239],[0,1],[-.3827,.9239],[-.7071,.7071],[-.9239,.3827],[-1,0],[-.9239,-.3827],[-.7071,-.7071],[-.3827,-.9239],[0,-1],[.3827,-.9239],[.7071,-.7071],[.9239,-.3827]];
  const roofFanGuardShape=new T.Shape();
  roofFanGuardShape.moveTo(roofFanGuardPoints[0][0],roofFanGuardPoints[0][1]);
  for(let i=1;i<roofFanGuardPoints.length;i++)roofFanGuardShape.lineTo(roofFanGuardPoints[i][0],roofFanGuardPoints[i][1]);
  roofFanGuardShape.closePath();
  const roofFanGuardInnerPoints=[[.68,0],[.6283,-.2602],[.4808,-.4808],[.2602,-.6283],[0,-.68],[-.2602,-.6283],[-.4808,-.4808],[-.6283,-.2602],[-.68,0],[-.6283,.2602],[-.4808,.4808],[-.2602,.6283],[0,.68],[.2602,.6283],[.4808,.4808],[.6283,.2602]];
  const roofFanGuardInner=new T.Path();
  roofFanGuardInner.moveTo(roofFanGuardInnerPoints[0][0],roofFanGuardInnerPoints[0][1]);
  for(let i=1;i<roofFanGuardInnerPoints.length;i++)roofFanGuardInner.lineTo(roofFanGuardInnerPoints[i][0],roofFanGuardInnerPoints[i][1]);
  roofFanGuardInner.closePath();
  roofFanGuardShape.holes.push(roofFanGuardInner);
  const roofFanGuardGeometry=new T.ExtrudeGeometry(roofFanGuardShape,{depth:.04,steps:1,bevelEnabled:false,curveSegments:1});
  roofFanGuardGeometry.translate(0,0,-.02);
  roofFanGuardGeometry.rotateX(Math.PI/2);
  roofFanGuardGeometry.computeVertexNormals();
  // Shared twelve-point stepped facade-fin profile. The paired inset facets
  // catch narrow vertical highlights while the concave shoulders keep the
  // silhouette crisp without adding per-building geometry allocations.
  const facadeFinPoints=[[-.5,-.5],[-.18,-.5],[-.08,-.38],[.08,-.38],[.18,-.5],[.5,-.5],[.5,.5],[.18,.5],[.08,.38],[-.08,.38],[-.18,.5],[-.5,.5]];
  const facadeFinShape=new T.Shape();
  facadeFinShape.moveTo(facadeFinPoints[0][0],facadeFinPoints[0][1]);
  for(let i=1;i<facadeFinPoints.length;i++)facadeFinShape.lineTo(facadeFinPoints[i][0],facadeFinPoints[i][1]);
  facadeFinShape.closePath();
  const facadeFinGeometry=new T.ExtrudeGeometry(facadeFinShape,{depth:1,steps:1,bevelEnabled:false,curveSegments:1});
  facadeFinGeometry.translate(0,0,-.5);
  facadeFinGeometry.computeVertexNormals();
  // A sixteen-sided hollow roof parapet adds finer crown facets while
  // sharing one compact buffer geometry across every eligible tower.
  const roofParapetOuterPoints=[[-.5,-.22],[-.42,-.42],[-.22,-.5],[0,-.5],[.22,-.5],[.42,-.42],[.5,-.22],[.5,0],[.5,.22],[.42,.42],[.22,.5],[0,.5],[-.22,.5],[-.42,.42],[-.5,.22],[-.5,0]];
  const roofParapetInnerPoints=[[-.39,.1716],[-.3276,.3276],[-.1716,.39],[0,.39],[.1716,.39],[.3276,.3276],[.39,.1716],[.39,0],[.39,-.1716],[.3276,-.3276],[.1716,-.39],[0,-.39],[-.1716,-.39],[-.3276,-.3276],[-.39,-.1716],[-.39,0]];
  const roofParapetShape=new T.Shape();
  roofParapetShape.moveTo(roofParapetOuterPoints[0][0],roofParapetOuterPoints[0][1]);
  for(let i=1;i<roofParapetOuterPoints.length;i++)roofParapetShape.lineTo(roofParapetOuterPoints[i][0],roofParapetOuterPoints[i][1]);
  roofParapetShape.closePath();
  const roofParapetInner=new T.Path();
  roofParapetInner.moveTo(roofParapetInnerPoints[0][0],roofParapetInnerPoints[0][1]);
  for(let i=1;i<roofParapetInnerPoints.length;i++)roofParapetInner.lineTo(roofParapetInnerPoints[i][0],roofParapetInnerPoints[i][1]);
  roofParapetInner.closePath();
  roofParapetShape.holes.push(roofParapetInner);
  const roofParapetGeometry=new T.ExtrudeGeometry(roofParapetShape,{depth:.16,steps:1,bevelEnabled:false,curveSegments:1});
  roofParapetGeometry.translate(0,0,-.08);
  roofParapetGeometry.computeVertexNormals();
  const facadeTextures = new Map();
  const buildingLods = [];
  const towerMaterials = new Map();
  // Shared concave 15-vertex rooftop plant footprint. Its faceted outside
  // corners and inset service notch give penthouses a distinct L-shaped plan.
  // One extruded buffer is reused by every building; concavity is preserved.
  const roofPlantPoints=[[-.5,-.38],[-.47,-.43],[-.38,-.5],[.38,-.5],[.43,-.47],[.5,-.38],[.5,-.12],[.12,-.12],[.12,.12],[-.12,.12],[-.12,.5],[-.38,.5],[-.43,.47],[-.5,.38],[-.5,.12]];
  const roofPlantShape=new T.Shape();
  roofPlantShape.moveTo(roofPlantPoints[0][0],roofPlantPoints[0][1]);
  for(let i=1;i<roofPlantPoints.length;i++)roofPlantShape.lineTo(roofPlantPoints[i][0],roofPlantPoints[i][1]);
  roofPlantShape.closePath();
  const roofPlantGeometry=new T.ExtrudeGeometry(roofPlantShape,{depth:1,steps:1,bevelEnabled:false,curveSegments:1});
  roofPlantGeometry.translate(0,0,-.5);
  roofPlantGeometry.rotateX(-Math.PI/2);
  roofPlantGeometry.computeVertexNormals();
  function makeTower(parent, random, district, x, z, warm = false) {
    const w = 9 + random() * 13;
    const d = 10 + random() * 13;
    const h = (12 + random() * 35) * district.height;
    // Three shared deterministic facade atlases vary room lighting and curtains
    // without creating a unique high-resolution texture for every building.
    const facadeVariant=Math.floor(random()*3);
    const textureKey = district.id + (warm ? '-warm-' : '-cool-') + facadeVariant;
    if (!facadeTextures.has(textureKey)) facadeTextures.set(textureKey, makeFacadeTexture(9301 + districts.indexOf(district) * 97 + facadeVariant * 7919, warm, parent));
    const facadeColor = district.palette[Math.floor(random() * district.palette.length)];
    const materialKey = textureKey + ':' + facadeColor;
    let mat = towerMaterials.get(materialKey);
    if (!mat) {
      mat = new T.MeshPhysicalMaterial({
        color: facadeColor, map: facadeTextures.get(textureKey),
        emissive: district.palette[0], emissiveIntensity: .12,
        roughness: .48, metalness: .34, clearcoat:.42, clearcoatRoughness:.28, envMapIntensity:1.45
      });
      towerMaterials.set(materialKey, mat);
    }
    const footprintIndex=Math.floor(random()*towerGeometryVariants.length);
    const footprintGeometry=towerGeometryVariants[footprintIndex];
    const tower = new T.Mesh(footprintGeometry.high, mat);
    tower.scale.set(w,h,d); tower.position.set(x,h/2,z);
    tower.castShadow = true; tower.receiveShadow = true;
    tower.userData.worldAsset = 'procedural-building';
    tower.userData.footprint = towerFootprints[footprintIndex].name;
    parent.add(tower);
    buildingLods.push({mesh:tower,districtIndex:districts.indexOf(district),high:footprintGeometry.high,medium:footprintGeometry.medium,low:footprintGeometry.low,tier:'high'});
    // Varied roof plant, parapets and facade fins break up the repeated tower silhouette.
    const roofMat = steel;
    if (h > 24 && random() > .28) {
      const plantW=w*(.22+random()*.16),plantD=d*(.2+random()*.16);
      const plantHousing=new T.Mesh(roofPlantGeometry,shopConcrete);
      plantHousing.scale.set(plantW,1.35,plantD);
      plantHousing.position.set(x-w*.22,h+.68,z-d*.12);
      plantHousing.castShadow=false;plantHousing.receiveShadow=true;parent.add(plantHousing);
      box(parent,plantW*.32,2.1,plantD*.32,roofMat,x+w*.2,h+1.05,z+d*.12,false);
      box(parent,w*.84,.22,.24,shopTrim,x,h+.12,z+d*.48,false);
    }
    if (h > 18 && random() > .45) {
      for (const side of [-1,1]) {
        const fin=new T.Mesh(facadeFinGeometry,steel);
        fin.scale.set(.075,h*.72,.12);
        fin.position.set(x+side*w*.43,h*.53,z+d*.505);
        fin.castShadow=false;fin.receiveShadow=true;parent.add(fin);
      }
    }
    if(h>18&&random()>.58){
      const parapet=new T.Mesh(roofParapetGeometry,steel);
      parapet.rotation.x=-Math.PI/2;
      parapet.scale.set(w*.48,d*.48,1);
      parapet.position.set(x,h+.22,z);
      parapet.castShadow=false;parapet.receiveShadow=true;parent.add(parapet);
    }
    // Street-facing ground-floor glazing, mullions and a recessed entrance give
    // each block a believable human-scale base beneath the upper facade.
    if (random() > .38) {
      const front=z+d*.505,groundH=Math.min(3.6,h*.18),glassW=w*.62;
      box(parent,glassW,groundH,.055,shopGlass,x,.5+groundH*.5,front,false);
      for (const side of [-1,0,1]) box(parent,.07,groundH+.12,.09,shopTrim,x+side*glassW*.5,.5+groundH*.5,front+.04,false);
      box(parent,glassW*.72,.42,.12,neonMaterials[Math.floor(random()*neonMaterials.length)],x,.5+groundH+.28,front+.06,false);
      box(parent,glassW*.82,.08,.16,shopTrim,x,.5+groundH+.52,front+.06,false);
    }
    if (random() > .3) {
      box(parent, w * .72, .85, .28, neonMaterials[Math.floor(random() * neonMaterials.length)],
        x, Math.min(h - 1.5, h * (.34 + random() * .3)), z + d / 2 + .18, false);
    }
    if (h > 32) {
      box(parent, w * .18, 2.2, d * .18, steel, x, h + 1.1, z, false);
      box(parent, w * .12, .18, d * .12, neonMaterials[2], x, h + 2.3, z, false);
    }
    // Randomized architectural massing: stepped penthouses, side wings and rooftop plant.
    const style=Math.floor(random()*4);
    if(style===0){
      const wingW=w*(.34+random()*.2),wingH=h*(.18+random()*.16);
      box(parent,wingW,wingH,d*.82,mat,x+w*.28,h-wingH*.48,z,false);
      box(parent,w*.58,.28,d*.88,concrete,x,h+.14,z,false);
    }else if(style===1){
      const setback=h*.22;
      box(parent,w*.82,setback,d*.86,mat,x,h-setback*.48,z,false);
      box(parent,w*.56,.34,d*.6,steel,x-w*.08,h+.17,z-d*.08,false);
    }else if(style===2){
      for(const level of [0,1,2]){
        const balconyY=h*(.28+level*.2);
        const balconyDeck=new T.Mesh(balconyDeckGeometry,concrete);
        balconyDeck.scale.set(w*.9,.18,.72);
        balconyDeck.position.set(x,balconyY,z+d*.53);
        balconyDeck.castShadow=false;balconyDeck.receiveShadow=true;parent.add(balconyDeck);
        for(const supportX of [-.31,.31]){
          const corbel=new T.Mesh(balconyCorbelGeometry,concrete);
          corbel.scale.set(1.25,.78,1);
          corbel.position.set(x+supportX*w,balconyY-.42,z+d*.53);
          corbel.castShadow=true;corbel.receiveShadow=true;parent.add(corbel);
        }
        for(const railX of [-.38,.38])box(parent,.055,.72,.055,steel,x+railX*w,balconyY+.42,z+d*.8,false);
        box(parent,w*.76,.055,.055,steel,x,balconyY+.78,z+d*.8,false);
      }
    }else{
      const coreW=w*.28,coreD=d*.3;
      box(parent,coreW,Math.min(5,h*.3),coreD,steel,x+w*.26,h+Math.min(2.5,h*.15),z-d*.22,false);
      box(parent,w*.72,.2,d*.76,concrete,x,h+.1,z,false);
    }
    // Roof equipment, balcony slabs and fire-escape rails give towers a less
    // repetitive, lived-in Tokyo silhouette.
    if(h>22&&random()>.48){
      const floors=Math.min(5,Math.max(2,Math.floor(h/8)));
      for(let floor=1;floor<floors;floor++){
        const fy=h*(floor/floors);
        box(parent,w*.74,.16,.42,concrete,x,fy,z+d*.51,false);
        for(const railX of [-1,1])box(parent,.055,.62,.055,steel,x+railX*w*.35,fy+.36,z+d*.72,false);
        box(parent,w*.7,.055,.055,steel,x,fy+.65,z+d*.72,false);
      }
    }
    if(h>18&&random()>.36){
      // Compact rooftop plant: paired condenser housings, dark fan wells,
      // service rails and a shared water tank keep the roofline functional.
      for(let unit=0;unit<2;unit++){
        const ux=x+(unit?1:-1)*w*.28,uz=z-d*.18;
        box(parent,w*.18,.82,d*.16,shopConcrete,ux,h+.42,uz,false);
        box(parent,w*.12,.42,.045,steel,ux,h+.43,uz+d*.09,false);
        const fan=new T.Mesh(roofFanGuardGeometry,steel);
        fan.scale.set(.24,1,.24);
        fan.position.set(ux,h+.86,uz);fan.castShadow=true;parent.add(fan);
        for(let fin=0;fin<4;fin++){
          const blade=box(parent,.045,.018,.29,steel,ux,h+.89,uz,false);
          blade.rotation.y=fin*Math.PI/2;
        }
      }
      const tank=new T.Mesh(roofTankGeometry,shopConcrete);
      tank.scale.set(1.24,1,1.24);
      tank.position.set(x+w*.24,h+.68,z-d*.2);tank.castShadow=true;tank.receiveShadow=true;parent.add(tank);
      const tankCap=new T.Mesh(roofTankCapGeometry,roofTankCapMaterial);
      tankCap.scale.set(1.32,1,1.32);
      tankCap.position.set(x+w*.24,h+1.37,z-d*.2);tankCap.castShadow=true;parent.add(tankCap);
      const tankRim=new T.Mesh(roofTankRimGeometry,roofTankCapMaterial);
      tankRim.scale.set(1.32,1,1.32);
      tankRim.position.set(x+w*.24,h+1.42,z-d*.2);tankRim.castShadow=true;parent.add(tankRim);
      box(parent,.12,.18,d*.34,steel,x-w*.34,h+.12,z+d*.16,false);
      if(random()>.5){
        for(let panel=0;panel<2;panel++){
          const solar=box(parent,w*.22,.07,d*.2,glass,x+(panel?1:-1)*w*.24,h+.17,z+d*.2,false);
          solar.rotation.x=-.08;
          box(parent,w*.23,.08,.08,steel,x+(panel?1:-1)*w*.24,h+.08,z+d*.2,false);
        }
      }
    }
  }
  // Shared extruded kasagi profile: a swept polygon with raised, clipped
  // ends gives each torii its characteristic lifted roof beam without a
  // stack of overlapping cubes or per-gate geometry allocations.
  const toriiKasagiShape=new T.Shape();
  const toriiKasagiPoints=[[-.5,-.5],[.5,-.5],[.5,-.12],[.46,-.04],[.4,.28],[.18,.18],[0,.12],[-.18,.18],[-.4,.28],[-.46,-.04],[-.5,-.12]];
  toriiKasagiShape.moveTo(toriiKasagiPoints[0][0],toriiKasagiPoints[0][1]);
  for(let i=1;i<toriiKasagiPoints.length;i++)toriiKasagiShape.lineTo(toriiKasagiPoints[i][0],toriiKasagiPoints[i][1]);
  toriiKasagiShape.closePath();
  const toriiKasagiGeometry=new T.ExtrudeGeometry(toriiKasagiShape,{depth:.12,steps:1,bevelEnabled:false,curveSegments:1});
  const toriiRedMaterial=new T.MeshStandardMaterial({color:0xb92735,roughness:.55,metalness:.12});
  const toriiStoneMaterial=new T.MeshStandardMaterial({color:0x77716c,roughness:.95});
  toriiKasagiGeometry.translate(0,0,-.06);
  toriiKasagiGeometry.computeVertexNormals();
  function makeTorii(parent, x, z, scale = 1) {
    const red=toriiRedMaterial,stone=toriiStoneMaterial;
    for (const sx of [-1, 1]) {
      const post = box(parent, .72 * scale, 8 * scale, .72 * scale, red, x + sx * 3.2 * scale, 4 * scale, z);
      post.rotation.z = sx * -.025;
      box(parent, 1.15 * scale, .5 * scale, 1.15 * scale, stone, x + sx * 3.2 * scale, .25 * scale, z);
    }
    box(parent, 9.2 * scale, .72 * scale, 1.15 * scale, red, x, 8.1 * scale, z);
    const kasagi=new T.Mesh(toriiKasagiGeometry,red);
    kasagi.scale.set(10.4*scale,1.15*scale,12.5*scale);
    kasagi.position.set(x,8.65*scale,z);
    kasagi.castShadow=true;kasagi.receiveShadow=true;
    parent.add(kasagi);
  }
  function makeRail(parent) {
    const track = box(parent, 12, .8, CHUNK_LENGTH, steel, 0, 10.2, -100);
    box(parent, 13.2, .25, CHUNK_LENGTH, concrete, 0, 9.65, -100);
    for (let z = -15; z > -195; z -= 28) {
      box(parent, 1.1, 10, 1.1, concrete, -5.2, 5, z);
      box(parent, 1.1, 10, 1.1, concrete, 5.2, 5, z);
    }
    for (const x of [-3.5, 3.5]) box(parent, .18, .2, CHUNK_LENGTH, neonMaterials[3], x, 10.75, -100, false);
    track.userData.worldAsset = 'elevated-rail';
  }
  function makeFerrisWheel(parent) {
    const wheel = new T.Group();
    wheel.position.set(74, 21, -105);
    const ring = new T.Mesh(new T.TorusGeometry(18, .48, 8, 64), steel);
    wheel.add(ring);
    const hub = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 2, 16), neonMaterials[3]);
    hub.rotation.x = Math.PI / 2; wheel.add(hub);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      const spoke = box(wheel, .22, 36, .22, steel, 0, 0, 0, false);
      spoke.rotation.z = a;
      const pod = new T.Mesh(new T.BoxGeometry(2.5, 2.2, 2.2), neonMaterials[i % neonMaterials.length]);
      pod.position.set(Math.sin(a) * 18, Math.cos(a) * 18, 0);
      wheel.add(pod);
    }
    for (const sx of [-1, 1]) box(parent, 2, 24, 2, concrete, 74 + sx * 10, 12, -105);
    parent.add(wheel);
  }
  function makeCrane(parent, x, z, sign) {
    const frame = new T.Group();
    frame.position.set(x, 0, z);
    for (const sx of [-1, 1]) {
      const leg = box(frame, .55, 22, .55, steel, sx * 7, 11, 0);
      leg.rotation.z = sx * -.12;
      box(frame, .35, 18, .35, steel, sx * 7, 11, -1.2);
    }
    box(frame, 1, .8, 19, neonMaterials[sign % neonMaterials.length], 0, 22, 0);
    box(frame, .5, 10, .5, steel, 0, 17, -6);
    parent.add(frame);
  }

  // Reusable street-level assets: compact Japanese shopfronts, vending machines,
  // utility poles, pedestrian signals and layered zebra crossings.
  const shopConcrete = new T.MeshStandardMaterial({ color:0xffffff,map:sidewalkMap,bumpMap:sidewalkBump,bumpScale:.045,roughness:.88 });
  const shopGlass = new T.MeshPhysicalMaterial({ color:0x172a3a, emissive:0x10263a, emissiveIntensity:.28, roughness:.12, metalness:.32, clearcoat:1,clearcoatRoughness:.045,envMapIntensity:2.1 });
  const shopTrim = new T.MeshStandardMaterial({ color:0x252c36, metalness:.42, roughness:.52 });
  const norenMat = new T.MeshStandardMaterial({color:0x172a3c,roughness:.96,side:T.DoubleSide});
  const awningMat = new T.MeshStandardMaterial({color:0x9c273e,roughness:.78,side:T.DoubleSide});
  // Shared 18-vertex scalloped canopy extrusion replaces the box roof and
  // nine spherical valance lobes. Concave cloth edging adds silhouette detail
  // without allocating unique canopy geometry for each storefront.
  const storefrontAwningPoints=[[-.5,-.5],[.5,-.5],[.5,.3],[.44,.38],[.37,.3],[.3,.38],[.23,.3],[.16,.38],[.09,.3],[.02,.38],[-.05,.3],[-.12,.38],[-.19,.3],[-.26,.38],[-.33,.3],[-.4,.38],[-.47,.3],[-.5,.3]];
  const storefrontAwningShape=new T.Shape();
  storefrontAwningShape.moveTo(storefrontAwningPoints[0][0],storefrontAwningPoints[0][1]);
  for(let i=1;i<storefrontAwningPoints.length;i++)storefrontAwningShape.lineTo(storefrontAwningPoints[i][0],storefrontAwningPoints[i][1]);
  storefrontAwningShape.closePath();
  const storefrontAwningGeometry=new T.ExtrudeGeometry(storefrontAwningShape,{depth:.14,steps:1,bevelEnabled:false,curveSegments:1});
  storefrontAwningGeometry.translate(0,0,-.07);
  storefrontAwningGeometry.rotateX(-Math.PI/2);
  storefrontAwningGeometry.computeVertexNormals();

  // Faceted shop canopy: clipped corners and a raised center lip create a
  // twelve-sided silhouette while one shared extrusion serves every shop.
  const storefrontCanopyPoints=[[-.5,-.34],[-.38,-.5],[.34,-.5],[.5,-.34],[.5,.27],[.39,.43],[.24,.43],[.18,.5],[-.18,.5],[-.24,.43],[-.39,.43],[-.5,.27]];
  const storefrontCanopyShape=new T.Shape();
  storefrontCanopyShape.moveTo(storefrontCanopyPoints[0][0],storefrontCanopyPoints[0][1]);
  for(let i=1;i<storefrontCanopyPoints.length;i++)storefrontCanopyShape.lineTo(storefrontCanopyPoints[i][0],storefrontCanopyPoints[i][1]);
  storefrontCanopyShape.closePath();
  const storefrontCanopyGeometry=new T.ExtrudeGeometry(storefrontCanopyShape,{depth:.12,steps:1,bevelEnabled:false,curveSegments:1});
  storefrontCanopyGeometry.translate(0,0,-.06);
  storefrontCanopyGeometry.rotateX(-Math.PI/2);
  storefrontCanopyGeometry.computeVertexNormals();

  // Shared polygonal bay-window surround: a clipped sill, stepped shoulders
  // and shallow crown add a distinct facade profile without per-shop geometry.
  const storefrontBayFramePoints=[[-.5,-.5],[.5,-.5],[.5,.1],[.46,.25],[.34,.4],[.15,.4],[0,.5],[-.15,.4],[-.34,.4],[-.46,.25],[-.5,.1],[-.5,-.2]];
  const storefrontBayFrameShape=new T.Shape();
  storefrontBayFrameShape.moveTo(storefrontBayFramePoints[0][0],storefrontBayFramePoints[0][1]);
  for(let i=1;i<storefrontBayFramePoints.length;i++)storefrontBayFrameShape.lineTo(storefrontBayFramePoints[i][0],storefrontBayFramePoints[i][1]);
  storefrontBayFrameShape.closePath();
  const storefrontBayFrameHolePoints=[[-.46,-.46],[-.46,-.18],[-.46,.08],[-.423,.23],[-.313,.368],[-.138,.368],[0,.46],[.138,.368],[.313,.368],[.423,.23],[.46,.08],[.46,-.46]];
  const storefrontBayFrameHole=new T.Path();
  storefrontBayFrameHole.moveTo(storefrontBayFrameHolePoints[0][0],storefrontBayFrameHolePoints[0][1]);
  for(let i=1;i<storefrontBayFrameHolePoints.length;i++)storefrontBayFrameHole.lineTo(storefrontBayFrameHolePoints[i][0],storefrontBayFrameHolePoints[i][1]);
  storefrontBayFrameHole.closePath();
  storefrontBayFrameShape.holes.push(storefrontBayFrameHole);
  const storefrontBayFrameGeometry=new T.ExtrudeGeometry(storefrontBayFrameShape,{depth:.055,steps:1,bevelEnabled:false,curveSegments:1});
  storefrontBayFrameGeometry.translate(0,0,-.0275);
  storefrontBayFrameGeometry.computeVertexNormals();
  // Stripe panels share a unit box and are submitted as two instanced batches
  // instead of nine independently allocated geometries/draw calls per shop.
  // Shared 12-sided compressor-fan guard with a true open aperture. The
  // polygon ring protects the fan silhouette without a solid disc or per-shop
  // geometry allocation; three lightweight spokes are instanced per unit.
  const acFanGuardOuterPoints=[[.235,0],[.2035,.1175],[.1175,.2035],[0,.235],[-.1175,.2035],[-.2035,.1175],[-.235,0],[-.2035,-.1175],[-.1175,-.2035],[0,-.235],[.1175,-.2035],[.2035,-.1175]];
  const acFanGuardInnerPoints=[[.185,-.1068],[.1068,-.185],[0,-.2136],[-.1068,-.185],[-.185,-.1068],[-.2136,0],[-.185,.1068],[-.1068,.185],[0,.2136],[.1068,.185],[.185,.1068],[.2136,0]];
  const acFanGuardShape=new T.Shape();
  acFanGuardShape.moveTo(acFanGuardOuterPoints[0][0],acFanGuardOuterPoints[0][1]);
  for(let i=1;i<acFanGuardOuterPoints.length;i++)acFanGuardShape.lineTo(acFanGuardOuterPoints[i][0],acFanGuardOuterPoints[i][1]);
  acFanGuardShape.closePath();
  const acFanGuardHole=new T.Path();
  acFanGuardHole.moveTo(acFanGuardInnerPoints[0][0],acFanGuardInnerPoints[0][1]);
  for(let i=1;i<acFanGuardInnerPoints.length;i++)acFanGuardHole.lineTo(acFanGuardInnerPoints[i][0],acFanGuardInnerPoints[i][1]);
  acFanGuardHole.closePath();
  acFanGuardShape.holes.push(acFanGuardHole);
  const acFanGuardGeometry=new T.ExtrudeGeometry(acFanGuardShape,{depth:.035,steps:1,bevelEnabled:false,curveSegments:1});
  acFanGuardGeometry.translate(0,0,-.0175);
  acFanGuardGeometry.computeVertexNormals();
  const acFanSpokeGeometry=new T.BoxGeometry(.018,.36,.018);
  const acFanSpokeTransform=new T.Object3D();
  const awningStripeGeometry=new T.BoxGeometry(1,1,1);
  const awningStripeTransform=new T.Object3D();

  const lanternMat = new T.MeshPhysicalMaterial({color:0xffb56c,emissive:0xff5a2b,emissiveIntensity:1.8,roughness:.32,clearcoat:.5});
  const vendingBody = new T.MeshStandardMaterial({ color:0xd9e0e5, metalness:.28, roughness:.42 });
  const vendingGlow = new T.MeshStandardMaterial({ color:0x77dfff, emissive:0x36bce9, emissiveIntensity:1.25, roughness:.25 });
  const signalRed = new T.MeshStandardMaterial({ color:0x4b2028, emissive:0xff253d, emissiveIntensity:1.5 });
  const signalGreen = new T.MeshStandardMaterial({ color:0x174a38, emissive:0x35ff9a, emissiveIntensity:1.35 });
  const crosswalkMat = new T.MeshStandardMaterial({ color:0xc8cbd0, roughness:.86 });
  const roadLineMat = new T.MeshStandardMaterial({color:0xd8d3bd,roughness:.9,metalness:0});
  // Street-level Japanese infrastructure: tactile guidance paving, cast-iron
  // utility covers and storm drains share compact materials and geometry.
  const tactilePavingMat = new T.MeshStandardMaterial({color:0xc5a85c,roughness:.94});
  const manholeMat = new T.MeshStandardMaterial({color:0x343b43,metalness:.72,roughness:.58});
  const drainMat = new T.MeshStandardMaterial({color:0x252d35,metalness:.66,roughness:.62});
  // A sixteen-sided, subtly fluted manhole cover keeps the road hardware
  // from reading as a generic cylinder while sharing one compact buffer.
  const manholeCoverPoints=Array.from({length:16},(_,i)=>{const angle=i*Math.PI/8;const radius=i%2===0?.72:.685;return [Math.cos(angle)*radius,Math.sin(angle)*radius]});
  const manholeCoverShape=new T.Shape();
  manholeCoverShape.moveTo(manholeCoverPoints[0][0],manholeCoverPoints[0][1]);
  for(let i=1;i<manholeCoverPoints.length;i++)manholeCoverShape.lineTo(manholeCoverPoints[i][0],manholeCoverPoints[i][1]);
  manholeCoverShape.closePath();
  const manholeGeometry=new T.ExtrudeGeometry(manholeCoverShape,{depth:.055,steps:1,bevelEnabled:false,curveSegments:1});
  manholeGeometry.translate(0,0,-.0275);
  manholeGeometry.rotateX(Math.PI/2);
  manholeGeometry.computeVertexNormals();
  const manholeRingGeometry = new T.TorusGeometry(.62,.045,5,24);
  const manholeMarkGeometry=new T.BoxGeometry(.055,.012,.42);
  const tactileTileGeometry = new T.BoxGeometry(.52,.035,.52);

  const storefrontSignMaterials=new Map(),storefrontFacadeMaterials=new Map(),storefrontWindowMaterials=new Map();
  const utilityWireMaterial=new T.MeshStandardMaterial({color:0x111923,metalness:.58,roughness:.62});
  const signBracketMaterial=new T.MeshStandardMaterial({color:0x303943,metalness:.76,roughness:.38});

  const storefrontWearMaterials=new Map();
  function getStorefrontWearMaterial(slot){
    const key=slot%8;if(storefrontWearMaterials.has(key))return storefrontWearMaterials.get(key);
    const c=document.createElement('canvas');c.width=256;c.height=256;const ctx=c.getContext('2d');
    const base=['#3a4147','#5b4b43','#38494b','#554c48'][key%4];ctx.fillStyle=base;ctx.fillRect(0,0,256,256);
    // Subtle irregular plaster, soot streaks and weathering keep walls from reading as flat primitives.
    let seed=key*7919+31;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
    for(let n=0;n<1800;n++){const v=Math.floor(45+rand()*95);ctx.fillStyle='rgba('+v+','+v+','+v+','+(0.025+rand()*.075)+')';ctx.fillRect(rand()*256,rand()*256,1+rand()*5,1+rand()*4)}
    for(let x=18;x<256;x+=48){ctx.fillStyle='rgba(12,16,20,.18)';ctx.fillRect(x,0,2,256)}
    for(let y=34;y<256;y+=56){ctx.fillStyle='rgba(8,12,16,.2)';ctx.fillRect(0,y,256,2)}
    for(let n=0;n<12;n++){const x=rand()*256;const w=2+rand()*8;const grad=ctx.createLinearGradient(x,0,x+w,0);grad.addColorStop(0,'rgba(5,9,12,0)');grad.addColorStop(.5,'rgba(5,9,12,.22)');grad.addColorStop(1,'rgba(5,9,12,0)');ctx.fillStyle=grad;ctx.fillRect(x,0,w,256)}
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(2,2);tex.anisotropy=8;
    const mat=new T.MeshStandardMaterial({color:0xc4b9a8,map:tex,bumpMap:tex,bumpScale:.035,roughness:.88,metalness:.04});storefrontWearMaterials.set(key,mat);return mat;
  }

  function getStorefrontWindowMaterial(slot){
    const key=slot%8;if(storefrontWindowMaterials.has(key))return storefrontWindowMaterials.get(key);
    const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');
    const glow=ctx.createLinearGradient(0,0,0,256);glow.addColorStop(0,'#f4c987');glow.addColorStop(.42,'#a96e43');glow.addColorStop(1,'#241c20');ctx.fillStyle=glow;ctx.fillRect(0,0,512,256);
    ctx.fillStyle='rgba(22,18,20,.78)';ctx.fillRect(0,0,512,28);ctx.fillRect(0,218,512,38);
    for(let i=0;i<7;i++){ctx.fillStyle='rgba(255,225,169,.42)';ctx.fillRect(24+i*72,12,34,5)}
    for(let row=0;row<3;row++){const y=70+row*49;ctx.fillStyle='#49332b';ctx.fillRect(18,y,476,8);for(let col=0;col<12;col++){const x=27+col*39;ctx.fillStyle=['#d6a45e','#9b4c37','#e0c58b','#477a78','#b9c4c2'][(col+row+key)%5];ctx.fillRect(x,y-30-(col%3)*3,22,27+(col%3)*3);ctx.fillStyle='rgba(255,238,194,.38)';ctx.fillRect(x+3,y-26,3,18)}}
    ctx.fillStyle='#30252a';ctx.fillRect(0,190,512,28);ctx.fillStyle='#d5a56e';ctx.fillRect(12,188,488,4);
    ctx.fillStyle='rgba(255,247,221,.82)';ctx.font='bold 19px sans-serif';ctx.textAlign='center';ctx.fillText(['RAMEN · OPEN','IZAKAYA · 酒場','COFFEE · 喫茶','SUSHI · 寿司'][key%4],256,246);
    const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
    const material=new T.MeshBasicMaterial({map:texture,toneMapped:false,side:T.DoubleSide});storefrontWindowMaterials.set(key,material);return material;
  }
  function getStorefrontSignMaterial(slot){
    const key=slot%8;if(storefrontSignMaterials.has(key))return storefrontSignMaterials.get(key);
    const signCanvas=document.createElement('canvas');signCanvas.width=512;signCanvas.height=96;const signCtx=signCanvas.getContext('2d');
    signCtx.fillStyle='#111a28';signCtx.fillRect(0,0,512,96);signCtx.fillStyle=['#ff477e','#39d9ff','#ffc36a','#e8e4d9'][key%4];signCtx.fillRect(4,4,504,88);
    signCtx.fillStyle='#111522';signCtx.font='bold 58px sans-serif';signCtx.textAlign='center';signCtx.textBaseline='middle';signCtx.shadowColor='rgba(255,255,255,.55)';signCtx.shadowBlur=7;signCtx.fillText(['ラーメン','居酒屋','東京','自動車','コンビニ','カフェ','焼肉','寿司'][key],256,49);
    const texture=new T.CanvasTexture(signCanvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
    const material=new T.MeshBasicMaterial({map:texture,toneMapped:false});storefrontSignMaterials.set(key,material);return material;
  }
  function getStorefrontFacadeMaterial(district,slot){
    const color=district.palette[slot%district.palette.length],key=district.id+':'+color;
    if(!storefrontFacadeMaterials.has(key)){
      // Shared district-specific atlas: painted plaster, tile joints and rain wear.
      const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#'+color.toString(16).padStart(6,'0');ctx.fillRect(0,0,256,256);
      let state=(slot*2654435761+district.id.length*7919)>>>0;
      const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
      for(let i=0;i<5200;i++){
        const alpha=.025+rand()*.12;
        ctx.fillStyle=rand()>.5?'rgba(225,211,190,'+alpha+')':'rgba(5,9,15,'+alpha+')';
        ctx.fillRect(rand()*256,rand()*256,1+rand()*3,1+rand()*3);
      }
      for(let y=32;y<256;y+=32){ctx.fillStyle='rgba(4,8,14,.22)';ctx.fillRect(0,y,256,2);ctx.fillStyle='rgba(225,215,197,.09)';ctx.fillRect(0,y+2,256,1)}
      if(slot%3===1){
        for(let y=12;y<256;y+=18)for(let x=(Math.floor(y/18)%2)*22;x<256;x+=44){ctx.strokeStyle='rgba(8,12,17,.22)';ctx.lineWidth=1;ctx.strokeRect(x,y,42,16)}
      } else {
        for(let x=18;x<256;x+=48){ctx.fillStyle='rgba(4,9,15,.15)';ctx.fillRect(x,0,1,256)}
      }
      for(let i=0;i<18;i++){
        const x=rand()*256,len=24+rand()*190;
        const streak=ctx.createLinearGradient(x,0,x+rand()*5,len);
        streak.addColorStop(0,'rgba(0,0,0,0)');streak.addColorStop(.45,'rgba(2,7,13,.2)');streak.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=streak;ctx.fillRect(x,0,2+rand()*3,len);
      }
      // District-signature accent courses and framed wall panels give each
      // neighborhood a recognizable material language without glowing walls.
      const accent='#'+district.sign.toString(16).padStart(6,'0');
      ctx.fillStyle=accent+'24';ctx.fillRect(0,218,256,7);
      ctx.fillStyle='rgba(4,8,13,.28)';ctx.fillRect(0,226,256,2);
      for(let panel=0;panel<4;panel++){
        const px=12+panel*62,py=238+(panel%2)*3;
        ctx.strokeStyle=accent+'38';ctx.lineWidth=1;ctx.strokeRect(px,py,48,12);
        ctx.fillStyle='rgba(220,224,218,.10)';ctx.fillRect(px+4,py+4,40,2);
      }
      if(district.id==='asakusa'||district.id==='kyoto'){
        ctx.fillStyle='rgba(91,55,37,.28)';ctx.fillRect(0,198,256,18);
        for(let x=0;x<256;x+=32){ctx.fillStyle='rgba(20,13,10,.24)';ctx.fillRect(x,198,2,18)}
      }else if(district.id==='bay'||district.id==='odaiba'||district.id==='yokohama'){
        ctx.fillStyle='rgba(116,177,190,.13)';ctx.fillRect(0,198,256,5);
        for(let x=16;x<256;x+=48){ctx.fillStyle='rgba(190,218,224,.16)';ctx.fillRect(x,202,1,14)}
      }
      const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=options.mobile?4:8;
      const roughness=.62+(slot%4)*.07;
      storefrontFacadeMaterials.set(key,new T.MeshPhysicalMaterial({color:0xffffff,map:texture,roughness,metalness:.08+(slot%3)*.035,clearcoat:.12,clearcoatRoughness:.48,envMapIntensity:.8}));
    }
    return storefrontFacadeMaterials.get(key);
  }
  function makeStorefront(parent, x, z, side, random, district, slot) {
    const group = new T.Group(); group.position.set(x,0,z); group.rotation.y = -side*Math.PI/2; parent.add(group);
    const width=7.2+random()*2.4, height=5.2+random()*1.2, depth=5.8+random()*1.4;
    const facade=getStorefrontFacadeMaterial(district,slot);
    box(group,width,height,depth,facade,0,height/2,0);
    // A worn lower facade band, rain staining and metal kick plate ground the shop in its street.
    box(group,width*.88,.22,.18,shopTrim,0,height*.73,depth/2+.1,false);
    const display = new T.Mesh(new T.BoxGeometry(width*.72,height*.42,.12),shopGlass);
    display.position.set(0,height*.39,depth/2+.12);group.add(display);
    const bayFrame=new T.Mesh(storefrontBayFrameGeometry,shopTrim);
    bayFrame.scale.set(width*.78,height*.48,1);bayFrame.position.set(0,height*.39,depth/2+.205);group.add(bayFrame);
    const interior=new T.Mesh(new T.PlaneGeometry(width*.69,height*.39),getStorefrontWindowMaterial(slot));
    interior.position.set(0,height*.39,depth/2+.19);group.add(interior);
    box(group,width*.16,height*.43,.08,shopTrim,width*.29,height*.39,depth/2+.205,false);
    box(group,width*.7,.08,.16,lanternMat,0,.2,depth/2+.24,false);
    box(group,.16,height*.46,.2,shopTrim,-width*.39,height*.39,depth/2+.2,false);
    box(group,.16,height*.46,.2,shopTrim,width*.39,height*.39,depth/2+.2,false);
    const signMat=neonMaterials[(slot+districts.indexOf(district))%neonMaterials.length];
    const signSurface=getStorefrontSignMaterial(slot);
    box(group,width*.84,.72,.28,signMat,0,height*.82,depth/2+.2,false);
    const signFace=new T.Mesh(new T.PlaneGeometry(width*.79,.62),signSurface);signFace.position.set(0,height*.82,depth/2+.355);group.add(signFace);
    box(group,width*.9,.14,.38,shopTrim,0,height*.98,depth/2+.2,false);
    for(let pane=-1;pane<=1;pane++) box(group,.045,height*.38,.05,shopTrim,pane*width*.22,height*.39,depth/2+.2,false);
    box(group,width*.9,.22,.4,shopTrim,0,.12,depth/2+.16,false);
    const kickPlate=new T.Mesh(new T.PlaneGeometry(width*.86,.32),getStorefrontWearMaterial(slot));kickPlate.position.set(0,.42,depth/2+.205);group.add(kickPlate);
    // Individual window mullions, sill and reflected vertical highlights add real glazing cues.
    for(let mullion=-2;mullion<=2;mullion++){const x=mullion*width*.137;box(group,.045,height*.36,.07,shopTrim,x,height*.39,depth/2+.245,false)}
    box(group,width*.74,.09,.12,shopTrim,0,height*.19,depth/2+.245,false);
    const glassGlint=new T.Mesh(new T.PlaneGeometry(width*.055,height*.31),new T.MeshBasicMaterial({color:0xb9e6ed,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));glassGlint.position.set(-width*.29,height*.4,depth/2+.255);group.add(glassGlint);
    // Old-town timber lattice and tiled lower courses contrast with the
    // cleaner metal/glass fronts used in newer commercial districts.
    if(district.id==='asakusa'||district.id==='kyoto'){
      for(let lattice=-3;lattice<=3;lattice++){
        box(group,.055,height*.34,.055,shopTrim,lattice*width*.105,height*.39,depth/2+.275,false);
      }
      for(let rail=0;rail<3;rail++)box(group,width*.68,.045,.055,shopTrim,0,height*(.25+rail*.11),depth/2+.28,false);
      box(group,width*.94,.16,.92,shopConcrete,0,height*.93,depth/2+.34,false);
    }else if(district.id==='bay'||district.id==='odaiba'||district.id==='yokohama'){
      box(group,width*.92,.12,.9,steel,0,height*.94,depth/2+.34,false);
      for(let fin=-2;fin<=2;fin++)box(group,.055,height*.3,.08,steel,fin*width*.17,height*.43,depth/2+.28,false);
    }else{
      // A shallow projecting canopy with a weathered metal fascia.
      const canopy=new T.Mesh(storefrontCanopyGeometry,slot%2?awningMat:shopTrim);
      canopy.scale.set(width*.96,.94,1);canopy.position.set(0,height*.93,depth/2+.34);group.add(canopy);
      box(group,width*.9,.08,.12,steel,0,height*.86,depth/2+.78,false);
    }
    // Small-scale Japanese streetscape: retractable awning, split noren curtain,
    // wall lantern, outdoor compressor, drainpipe and a handwritten menu board.
    const awning=new T.Mesh(storefrontAwningGeometry,slot%2?awningMat:shopTrim);
    awning.scale.set(width*.94,.82,1);
    awning.position.set(0,height*.58,depth/2+.46);awning.rotation.x=-.12;awning.castShadow=true;awning.receiveShadow=true;group.add(awning);
    const stripeGroup=new T.Group();stripeGroup.position.set(0,height*.58,depth/2+.46);stripeGroup.rotation.x=-.12;group.add(stripeGroup);
    for(const stripeMaterial of [awningMat,shopTrim]){
      const stripeParity=stripeMaterial===awningMat?0:1,stripeCount=stripeParity===0?5:4;
      const stripes=new T.InstancedMesh(awningStripeGeometry,stripeMaterial,stripeCount);
      let instance=0;
      for(let stripe=0;stripe<9;stripe++)if(stripe%2===stripeParity){
        awningStripeTransform.position.set((stripe-4)*width*.105,.075,0);
        awningStripeTransform.scale.set(width*.105,.145,.8);
        awningStripeTransform.rotation.set(0,0,0);awningStripeTransform.updateMatrix();
        stripes.setMatrixAt(instance++,awningStripeTransform.matrix);
      }
      stripes.instanceMatrix.needsUpdate=true;stripeGroup.add(stripes);
    }
    for(let panel=0;panel<3;panel++){
      const noren=new T.Mesh(new T.PlaneGeometry(width*.22,.62),norenMat);
      noren.position.set((panel-1)*width*.235,height*.72,depth/2+.235);group.add(noren);
      const hem=new T.Mesh(new T.BoxGeometry(width*.19,.035,.045),slot%2?awningMat:shopTrim);
      hem.position.set((panel-1)*width*.235,height*.405,depth/2+.26);group.add(hem);
    }
    const ac=new T.Group();ac.position.set(width*.37,1.18,depth/2+.5);group.add(ac);
    box(ac,.78,.58,.34,vendingBody,0,0,0);
    const acFan=new T.Mesh(new T.TorusGeometry(.17,.025,6,16),steel);acFan.position.set(0,0,.19);ac.add(acFan);
    const acHub=new T.Mesh(new T.SphereGeometry(.045,8,6),shopTrim);acHub.position.z=.2;ac.add(acHub);
    const acFanGuard=new T.Mesh(acFanGuardGeometry,shopTrim);acFanGuard.position.z=.215;ac.add(acFanGuard);
    const acFanSpokes=new T.InstancedMesh(acFanSpokeGeometry,shopTrim,3);
    for(let spoke=0;spoke<3;spoke++){
      acFanSpokeTransform.position.set(0,0,.235);
      acFanSpokeTransform.rotation.set(0,0,spoke*Math.PI/3);
      acFanSpokeTransform.scale.set(1,1,1);acFanSpokeTransform.updateMatrix();
      acFanSpokes.setMatrixAt(spoke,acFanSpokeTransform.matrix);
    }
    acFanSpokes.instanceMatrix.needsUpdate=true;ac.add(acFanSpokes);
    box(group,.12,2.8,.12,steel,-width*.47,1.4,depth/2+.16,false);
    const lantern=new T.Mesh(new T.BoxGeometry(.3,.52,.3),lanternMat);lantern.position.set(-width*.38,height*.68,depth/2+.32);group.add(lantern);
    const menu=new T.Group();menu.position.set(-width*.43,.68,depth/2+.5);menu.rotation.y=-.12;group.add(menu);
    box(menu,.52,.94,.12,shopTrim,0,0,0,false);
    for(let line=0;line<4;line++)box(menu,.32,.035,.025,neonMaterials[(slot+line)%neonMaterials.length],0,.28-line*.17,.075,false);
    group.userData.worldAsset='japanese-storefront'; return group;
  }
  function makeVendingMachine(parent,x,z,side,accent) {
    const g=new T.Group();g.position.set(x,0,z);g.rotation.y=-side*Math.PI/2;parent.add(g);
    box(g,1.05,2.05,.82,vendingBody,0,1.025,0);
    box(g,.78,1.05,.08,vendingGlow,0,1.35,.44,false);
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
      const can=new T.Mesh(new T.CylinderGeometry(.075,.075,.2,8),neonMaterials[(row*3+col+accent)%neonMaterials.length]);
      can.rotation.x=Math.PI/2;can.position.set(-.25+col*.25,1.62-row*.28,.5);g.add(can);
    }
    box(g,.8,.12,.06,shopTrim,0,.48,.46,false);
    g.userData.worldAsset='vending-machine';return g;
  }
  function makeStreetLamp(parent,x,z,side,accent) {
    const pole=new T.Mesh(new T.CylinderGeometry(.075,.12,6.4,8),steel);pole.position.set(x,3.2,z);parent.add(pole);
    const arm=box(parent,1.15,.12,.14,steel,x-side*.48,6.25,z,false);
    const lamp=box(parent,.65,.14,.42,neonMaterials[accent%neonMaterials.length],x-side*.95,6.18,z,false);
    const lampGlow=new T.PointLight(0xffd5a4,2.15,16,2);lampGlow.position.set(x-side*.95,6.02,z);parent.add(lampGlow);
    lamp.userData.worldAsset='street-lamp';arm.userData.worldAsset='lamp-arm';lampGlow.userData.worldAsset='street-light-pool';
  }
  function makePedestrianSignal(parent,x,z,side) {
    const pole=new T.Mesh(new T.CylinderGeometry(.065,.09,3.6,7),steel);pole.position.set(x,1.8,z);parent.add(pole);
    const caseBox=box(parent,.48,.92,.24,shopTrim,x-side*.18,3.12,z,false);
    box(parent,.22,.22,.08,signalRed,x-side*.18,3.35,z+.14,false);
    box(parent,.22,.22,.08,signalGreen,x-side*.18,2.92,z+.14,false);
    caseBox.userData.worldAsset='pedestrian-signal';
  }
  function addCityStreetDetail(root, district, random, index) {
    const urban = ['shinjuku','akihabara','asakusa','rail','roppongi','ikebukuro','ueno','osaka'].includes(district.id);
    if (!urban) return { storefronts:0,vendingMachines:0,streetLamps:0,crosswalks:0 };
    let storefronts=0,vendingMachines=0,streetLamps=0,crosswalks=0;
    for(const side of [-1,1]) {
      // A continuous human-scale commercial strip beside each local street.
      for(let i=0;i<4;i++) {
        const z=-24-i*43;
        makeStorefront(root,side*(28.5+random()*2),z+random()*8,side,random,district,i+index);storefronts++;
      }
      for(let i=0;i<3;i++) {
        const z=-34-i*58;
        makeVendingMachine(root,side*43,z,side,index+i);vendingMachines++;
        makeStreetLamp(root,side*48,z-12,side,index+i);streetLamps++;
      }
      for(const z of [-38,-98,-158]) {
        // Zebra crossing stripes across each side street, with a clear curbside signal.
        for(let stripe=0;stripe<7;stripe++) {
          const mark=box(root,.72,.025,7.4,crosswalkMat,side*52-3.6+stripe*1.2,.012,z,false);
          mark.userData.worldAsset='zebra-crossing';
        }
        makePedestrianSignal(root,side*44,z-5,side);crosswalks++;
      }
    }
    // Overhead service wires and utility poles add a recognisable Japanese streetscape silhouette.
    for(const side of [-1,1]) {
      const poles=[];
      for(let i=0;i<4;i++){
        const z=-18-i*54,x=side*58;
        const pole=new T.Mesh(new T.CylinderGeometry(.13,.19,9.5,8),steel);pole.position.set(x,4.75,z);root.add(pole);
        box(root,2.1,.14,.14,steel,x,8.75,z,false);
        for(let k=-1;k<=1;k++)box(root,.11,.1,.5,steel,x+k*.65,8.6,z,false);
        poles.push({x,z});
      }
      const span=(a,b,sag=1)=>{const pts=[];for(let k=0;k<=16;k++){const t=k/16;pts.push(new T.Vector3(a.x+(b.x-a.x)*t,8.8-4*sag*t*(1-t),a.z+(b.z-a.z)*t))}const curve=new T.CatmullRomCurve3(pts);root.add(new T.Mesh(new T.TubeGeometry(curve,20,.023,4,false),utilityWireMaterial))};
      for(let k=0;k<poles.length-1;k++){span(poles[k],poles[k+1],.8);span({x:poles[k].x+.4,z:poles[k].z},{x:poles[k+1].x+.4,z:poles[k+1].z},1.15)}
    }
    return {storefronts,vendingMachines,streetLamps,crosswalks};
  }

  // Create lightweight district shells immediately, then populate one district per
  // idle slice. This prevents the initial scene build from monopolizing one frame.
  const districtAssetStreamer=createDistrictAssetStreamer(T,scene,{maxConcurrent:options.assetLoadConcurrency||2,maxResidentBytes:options.assetMemoryBudgetBytes||384*1024*1024,terrainCollision:options.terrainCollision||null,onAssetLoaded:options.onAssetLoaded||null});
  for(const [districtId,manifest] of Object.entries(options.districtAssetManifests||{}))districtAssetStreamer.registerDistrict(districtId,manifest);

  districts.forEach(district => {
    const root = new T.Group();
    root.visible = false;
    root.userData.district = district.id;
    scene.add(root);
    chunks.push({root,district,streamingVisible:false,loaded:false});
  });

  function buildDistrict(district, index) {
    const random = rng(9301 + index * 1777);
    const root = chunks[index].root;
    root.clear();
    root.position.z = -index * CHUNK_LENGTH;
    root.userData.district = district.id;

    // Batch the five repeated grate bars across both sidewalks into one draw per chunk.
    const drainSlotCount=80;
    const drainSlotInstances=new T.InstancedMesh(unitBoxGeometry,steel,drainSlotCount);
    const drainSlotTransform=new T.Object3D();
    let drainSlotIndex=0;
    // A local street grid extends away from the expressway into side streets.
    for (const x of [-52, 52]) {
      const sideRoad = new T.Mesh(new T.PlaneGeometry(12, CHUNK_LENGTH), asphalt);
      sideRoad.rotation.x = -Math.PI / 2; sideRoad.position.set(x, -.035, -100); root.add(sideRoad);
      for (const edge of [-6.5, 6.5]) {
        const walk = new T.Mesh(new T.PlaneGeometry(4, CHUNK_LENGTH), sidewalk);
        walk.rotation.x = -Math.PI / 2; walk.position.set(x + edge, -.015, -100); root.add(walk);
        const rail = box(root, .22, .18, CHUNK_LENGTH, curb, x + edge * 1.45, .05, -100, false);
        rail.userData.worldAsset = 'sidewalk-curb';
        const tactile = new T.Mesh(new T.PlaneGeometry(.62,CHUNK_LENGTH),tactilePavingMat);
        tactile.rotation.x=-Math.PI/2;tactile.position.set(x+edge*.72,.006,-100);root.add(tactile);
        for(let seam=-92;seam<=92;seam+=8)box(root,3.7,.012,.035,concrete,x+edge,-.002,seam,false);
        // Storm-water grates sit beside the curb at regular maintenance intervals.
        for(const drainZ of [-24,-72,-120,-168]){
          const drainFrame=new T.Mesh(drainFrameMeshGeometry,drainMat);drainFrame.scale.set(.72,1,1.35);drainFrame.position.set(x+edge*1.38,.105,drainZ);root.add(drainFrame);
          for(let slot=0;slot<5;slot++){
            drainSlotTransform.position.set(x+edge*1.38-.25+slot*.125,.122,drainZ);
            drainSlotTransform.scale.set(.035,.012,1.08);
            drainSlotTransform.rotation.set(0,0,0);
            drainSlotTransform.updateMatrix();
            drainSlotInstances.setMatrixAt(drainSlotIndex++,drainSlotTransform.matrix);
          }
        }
      }
      // Restrained broken center markings and edge guides on each narrow street.
      for(const edgeLine of [-5.65,5.65]){
        const edgeMark=box(root,.075,.012,CHUNK_LENGTH,roadLineMat,x+edgeLine,-.008,-100,false);
        edgeMark.userData.worldAsset='street-edge-line';
      }
      for(let dash=-92;dash<=92;dash+=24){
        box(root,.13,.014,10,roadLineMat,x,-.006,dash,false).userData.worldAsset='street-lane-dash';
      }
      // Direction arrows are deliberately sparse: one per approach, with a
      // straight stem and two angled shoulders, matching low-speed local roads.
      for(const arrowZ of [-52,-148]){
        box(root,.12,.016,2.2,roadLineMat,x,-.004,arrowZ,false).userData.worldAsset='direction-arrow-stem';
        const left=box(root,.12,.016,1.05,roadLineMat,x-.34,-.004,arrowZ+.55,false);
        const right=box(root,.12,.016,1.05,roadLineMat,x+.34,-.004,arrowZ+.55,false);
        left.rotation.y=-.58;right.rotation.y=.58;
        left.userData.worldAsset=right.userData.worldAsset='direction-arrow-head';
      }
    }
    drainSlotInstances.instanceMatrix.needsUpdate=true;
    drainSlotInstances.userData.worldAsset='instanced-storm-drain-bars';
    root.add(drainSlotInstances);
    // Recessed manhole covers and concentric cast rings add recognizable
    // Japanese road hardware; positions stay deterministic per district chunk.
    const manholeMarks=new T.InstancedMesh(manholeMarkGeometry,steel,32);
    const manholeMarkTransform=new T.Object3D();
    let manholeMarkIndex=0;
    for(const side of [-1,1])for(const z of [-56,-136]){
      const cover=new T.Mesh(manholeGeometry,manholeMat);cover.position.set(side*48.2,.012,z);root.add(cover);
      const ring=new T.Mesh(manholeRingGeometry,steel);ring.rotation.x=Math.PI/2;ring.position.set(side*48.2,.044,z);root.add(ring);
      for(let spoke=0;spoke<8;spoke++){
        const angle=spoke*Math.PI/4;
        manholeMarkTransform.position.set(side*48.2+Math.cos(angle)*.25,.047,z+Math.sin(angle)*.25);
        manholeMarkTransform.rotation.set(0,-angle,0);
        manholeMarkTransform.updateMatrix();
        manholeMarks.setMatrixAt(manholeMarkIndex++,manholeMarkTransform.matrix);
      }
    }
    manholeMarks.instanceMatrix.needsUpdate=true;
    manholeMarks.userData.worldAsset='instanced-manhole-cast-marks';
    root.add(manholeMarks);
    for (const z of [-38, -98, -158]) {
      const cross = new T.Mesh(new T.PlaneGeometry(210, 9), asphalt);
      cross.rotation.x = -Math.PI / 2; cross.position.set(0, -.025, z); root.add(cross);
      for (let x = -95; x < 100; x += 13) {
        // The cross street sits 25 mm below the expressway. Split each stripe at
        // the expressway edges so neither layer floats nor intersects the other.
        const stripeLeft = x - 2.75, stripeRight = x + 2.75;
        const leftWidth = Math.max(0, Math.min(stripeRight, -11) - stripeLeft);
        const centerWidth = Math.max(0, Math.min(stripeRight, 11) - Math.max(stripeLeft, -11));
        const rightWidth = Math.max(0, stripeRight - Math.max(stripeLeft, 11));
        if (leftWidth > 0) box(root, leftWidth, .014, .45, curb, stripeLeft + leftWidth / 2, -.016, z, false);
        if (centerWidth > 0) box(root, centerWidth, .014, .45, curb, Math.max(stripeLeft, -11) + centerWidth / 2, .008, z, false);
        if (rightWidth > 0) box(root, rightWidth, .014, .45, curb, Math.max(stripeLeft, 11) + rightWidth / 2, -.016, z, false);
      }
      // Stop bars and short approach guides make intersections read correctly
      // from a driving camera, with lightly worn off-white road paint.
      for(const side of [-1,1]){
        box(root,5.2,.018,.22,roadLineMat,side*52,.008,z+7.2,false).userData.worldAsset='intersection-stop-line';
        for(let dash=0;dash<3;dash++)box(root,.09,.012,3.4,roadLineMat,side*52+(dash-1)*1.8,.006,z+15+dash*5,false);
      }
    }
    // Standing water collects in low spots near gutters and intersection approaches.
    // Twelve irregular instances per district reuse one geometry and one ripple material.
    const districtPuddles=new T.InstancedMesh(districtPuddleGeometry,districtPuddleMaterial,12);
    districtPuddles.name='DistrictGutterPuddleReflections';
    const puddleDummy=new T.Object3D();
    for(let i=0;i<12;i++){
      const side=i%2?1:-1,x=side*(46.2+random()*9.2),z=-12-random()*174;
      puddleDummy.position.set(x,-.012,z);puddleDummy.rotation.set(-Math.PI/2,0,random()*Math.PI);
      puddleDummy.scale.set(1.1+random()*2.5,.2+random()*.42,1);puddleDummy.updateMatrix();
      districtPuddles.setMatrixAt(i,puddleDummy.matrix);
    }
    districtPuddles.instanceMatrix.setUsage(T.StaticDrawUsage);districtPuddles.instanceMatrix.needsUpdate=true;
    // Compute bounds from all 12 transforms so whole district puddle batches can be frustum-culled.
    districtPuddles.computeBoundingSphere();districtPuddles.frustumCulled=true;root.add(districtPuddles);root.userData.districtPuddleCount=12;
    // Dense but bounded city blocks on both sides of the main expressway.
    for (let side = -1; side <= 1; side += 2) {
      for (let b = 0; b < 9; b++) {
        const x = side * (28 + random() * 72);
        const z = -12 - random() * 174;
        makeTower(root, random, district, x, z, district.id === 'asakusa');
      }
      for (let b = 0; b < 4; b++) {
        const x = side * (24 + random() * 20);
        const z = -22 - b * 43 - random() * 8;
        const pole = new T.Mesh(new T.CylinderGeometry(.09, .13, 6, 7), steel);
        pole.position.set(x, 3, z); root.add(pole);
        const lamp = new T.Mesh(new T.BoxGeometry(1.4, .16, .4), neonMaterials[index % neonMaterials.length]);
        lamp.position.set(x - side * .4, 5.9, z); root.add(lamp);
      }
    }

    if (district.id === 'asakusa') {
      for (const z of [-42, -112, -172]) makeTorii(root, 75, z, .8);
      const pagoda = new T.Group();
      pagoda.position.set(-78, 0, -106);
      for (let floor = 0; floor < 4; floor++) {
        const width = 13 - floor * 2.3;
        box(pagoda, width, 3.2, width, floor % 2 ? concrete : new T.MeshStandardMaterial({ color: 0x8d2733, roughness: .68 }), 0, 2 + floor * 3.3, 0);
        addPagodaRoof(pagoda,width*.96,4+floor*3.3);
      }
      root.add(pagoda);
    }
    if (district.id === 'rail') makeRail(root);
    if (district.id === 'bay') {
      for (const x of [-82, 82]) makeCrane(root, x, -104, index);
      const water = new T.Mesh(new T.PlaneGeometry(54, CHUNK_LENGTH), new T.MeshPhysicalMaterial({ color: 0x0b4560, metalness: .48, roughness: .18, clearcoat: 1, transparent: true, opacity: .88 }));
      water.rotation.x = -Math.PI / 2; water.position.set(112, -.02, -100); root.add(water);
      for (let z = -24; z > -190; z -= 32) box(root, 36, 5, 18, concrete, 78, 2.5, z);
    }
    if (district.id === 'roppongi') makeFerrisWheel(root);
    if (district.id === 'yokohama') {
      makeFerrisWheel(root);const harbor=new T.Mesh(new T.PlaneGeometry(72,CHUNK_LENGTH),new T.MeshPhysicalMaterial({color:0x07516c,metalness:.48,roughness:.18,clearcoat:1}));harbor.rotation.x=-Math.PI/2;harbor.position.set(112,-.025,-100);root.add(harbor);
      for(const x of [-76,-48,48,76]){const crane=new T.Group();crane.position.set(x,0,-120);box(crane,.6,18,.6,steel,0,9,0);box(crane,18,.55,.55,steel,x<0?5:-5,18,0);root.add(crane)}
    }
    if (district.id === 'hakone') {
      for(let i=0;i<9;i++){const mountain=new T.Mesh(new T.ConeGeometry(20+i%3*7,38+i%4*9,7),new T.MeshStandardMaterial({color:i%2?0x3d5b49:0x526b54,roughness:1}));mountain.position.set((i-4)*32,18,-70-(i%3)*38);root.add(mountain)}
      for(let i=0;i<18;i++){const pine=new T.Group();pine.position.set((i%2?1:-1)*(28+(i%5)*13),0,-12-Math.floor(i/2)*19);const trunk=new T.Mesh(new T.CylinderGeometry(.22,.34,3,6),steel);trunk.position.y=1.5;pine.add(trunk);for(let k=0;k<3;k++){const crown=new T.Mesh(new T.ConeGeometry(2.2-k*.42,4.2,7),new T.MeshStandardMaterial({color:0x214a3a,roughness:1}));crown.position.y=3.1+k*1.7;pine.add(crown)}root.add(pine)}
    }
    if (district.id === 'fuji') {
      const fuji=new T.Mesh(new T.ConeGeometry(57,78,12),new T.MeshStandardMaterial({color:0x52657a,roughness:1}));fuji.position.set(92,36,-126);root.add(fuji);const snowCap=new T.Mesh(new T.ConeGeometry(34,28,12),new T.MeshStandardMaterial({color:0xe4eff6,roughness:.94}));snowCap.position.set(92,61,-126);root.add(snowCap);const lake=new T.Mesh(new T.PlaneGeometry(92,160),new T.MeshPhysicalMaterial({color:0x12617b,metalness:.35,roughness:.16,clearcoat:1}));lake.rotation.x=-Math.PI/2;lake.position.set(-110,-.03,-100);root.add(lake);
    }
    if (district.id === 'kyoto') {
      for(const z of [-32,-82,-132,-172])makeTorii(root,68,z,.95);const pagoda=new T.Group();pagoda.position.set(-76,0,-104);for(let floor=0;floor<5;floor++){const width=15-floor*2.2;box(pagoda,width,2.6,width,floor%2?concrete:new T.MeshStandardMaterial({color:0x9b3038,roughness:.68}),0,2+floor*3,0);addPagodaRoof(pagoda,width*.96,3.7+floor*3)}root.add(pagoda);
    }
    if (district.id === 'osaka') {
      const canal=new T.Mesh(new T.PlaneGeometry(62,CHUNK_LENGTH),new T.MeshPhysicalMaterial({color:0x0a4967,metalness:.42,roughness:.16,clearcoat:1}));canal.rotation.x=-Math.PI/2;canal.position.set(112,-.02,-100);root.add(canal);for(let i=0;i<7;i++){const sign=new T.Mesh(new T.BoxGeometry(1.2,5,.25),neonMaterials[i%neonMaterials.length]);sign.position.set((i-3)*15,9,-25-i*22);root.add(sign)}
    }
    if (district.id === 'hokkaido') {
      const snow=new T.Mesh(new T.PlaneGeometry(220,CHUNK_LENGTH),new T.MeshStandardMaterial({color:0xd5e4ed,roughness:.98}));snow.rotation.x=-Math.PI/2;snow.position.set(0,-.07,-100);root.add(snow);for(let i=0;i<15;i++){const pine=new T.Mesh(new T.ConeGeometry(2.7,9,7),new T.MeshStandardMaterial({color:0x294c49,roughness:1}));pine.position.set((i%2?1:-1)*(25+(i%6)*14),4.5,-12-Math.floor(i/2)*22);root.add(pine)}
    }
    if (district.id === 'okinawa') {
      const beach=new T.Mesh(new T.PlaneGeometry(72,CHUNK_LENGTH),new T.MeshStandardMaterial({color:0xc9b58c,roughness:1}));beach.rotation.x=-Math.PI/2;beach.position.set(80,-.06,-100);root.add(beach);const sea=new T.Mesh(new T.PlaneGeometry(100,CHUNK_LENGTH),new T.MeshPhysicalMaterial({color:0x087d94,metalness:.24,roughness:.12,clearcoat:1}));sea.rotation.x=-Math.PI/2;sea.position.set(145,-.025,-100);root.add(sea);for(let i=0;i<10;i++){const palm=new T.Group();palm.position.set((i%2?1:-1)*(30+(i%4)*15),0,-10-Math.floor(i/2)*32);const trunk=new T.Mesh(new T.CylinderGeometry(.18,.3,7,7),steel);trunk.position.y=3.5;palm.add(trunk);for(let k=0;k<5;k++){const leaf=new T.Mesh(new T.ConeGeometry(.45,4,5),new T.MeshStandardMaterial({color:0x2e855e,roughness:1}));leaf.position.set(Math.cos(k*1.256)*1.6,7+Math.sin(k*1.256)*.7,Math.sin(k*1.256)*1.6);leaf.rotation.z=-.35;leaf.rotation.y=k*1.256;palm.add(leaf)}root.add(palm)}
    }

    // District gateway pylons make transitions legible from the road.
    for (const side of [-1, 1]) {
      box(root, 1.1, 13, 1.1, neonMaterials[index % neonMaterials.length], side * 18, 6.5, -8, false);
      box(root, 8, .5, .7, neonMaterials[index % neonMaterials.length], side * 18, 13, -8, false);
    }
    const streetDetail = addCityStreetDetail(root, district, random, index);
    root.userData.streetDetail = streetDetail;
    // Software/headless GPUs keep the regional landmark silhouette and road network,
    // while thinning nonessential meshes. Full-detail chunks remain unchanged on real GPUs.
    if (options.softwareRenderer) {
      let detailIndex = 0;
      root.traverse(object => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const roadSurface = materials.some(material => material === asphalt || material === sidewalk);
        const emissive = materials.some(material => material?.emissive && material.emissiveIntensity > .2);
        const keepNeon = emissive && detailIndex % 64 === 0;
        const keepLandmark = object.userData.worldAsset === 'elevated-rail' && detailIndex % 24 === 0;
        const keepSparseArchitecture = detailIndex % 128 === 0;
        object.visible = roadSurface || keepNeon || keepLandmark || keepSparseArchitecture;
        detailIndex++;
      });
      root.userData.softwareLod = true;
    }
    chunks[index].loaded = true;
    root.userData.tnrStreamVisible=chunks[index].streamingVisible;
    root.visible=root.userData.tnrStreamVisible&&!root.userData.tnrTextureWarmupPending;
  }

  let districtLoadCursor = 0;
  let districtLoadsCompleted = 0;
  let districtLoadScheduled = false;
  let districtLoadRetryTimer = null;
  let districtLoadRetryCount = 0;
  let districtLoadLastError = null;
  function scheduleDistrictLoad() {
    if (districtLoadScheduled || districtLoadCursor >= districts.length) return;
    districtLoadScheduled = true;
    const run = () => {
      districtLoadScheduled = false;
      const index = districtLoadCursor++;
      try {
        buildDistrict(districts[index], index);
        districtLoadsCompleted++;
        districtLoadRetryCount = 0;
        districtLoadLastError = null;
        updateChunkVisibility();
      } catch (error) {
        console.error('Tokyo district asset load failed:', districts[index]?.id, error);
        districtLoadCursor--;
        districtLoadRetryCount++;
        districtLoadLastError = String(error?.message || error).slice(0, 240);
        // Keep the district retryable, but do not spin on deterministic failures.
        // The delay doubles to a 30-second ceiling and resets after a successful build.
        const retryDelay = districtRetryDelay(districtLoadRetryCount);
        if (districtLoadRetryTimer === null) {
          districtLoadRetryTimer = setTimeout(() => {
            districtLoadRetryTimer = null;
            scheduleDistrictLoad();
          }, retryDelay);
        }
        return;
      }
      scheduleDistrictLoad();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run,{timeout:32});
    else setTimeout(run,16);
  }

  let weatherRippleClock=0;
  function setWeather(wetness=0,raining=false,dt=0,wind=.25){
    const wet=T.MathUtils.clamp(wetness,0,1),step=Math.max(0,Math.min(.1,Number(dt)||0));
    weatherRippleClock+=step;
    asphalt.roughness=T.MathUtils.lerp(.96,.25,wet);asphalt.clearcoat=T.MathUtils.lerp(.04,.9,wet);
    asphalt.clearcoatRoughness=T.MathUtils.lerp(.48,.07,wet);asphalt.envMapIntensity=.85+wet*1.9;
    sidewalk.roughness=T.MathUtils.lerp(.94,.68,wet);
    districtPuddleMaterial.opacity=wet*(raining?.34:.18);districtPuddleMaterial.envMapIntensity=1.05+wet*2.1;
    districtPuddleNormalMap.offset.x=(weatherRippleClock*(.016+Math.max(0,wind)*.012))%1;
    districtPuddleNormalMap.offset.y=(weatherRippleClock*(.01+Math.max(0,wind)*.008))%1;
  }
  let distanceTravelled = 0;
  let streamingEnabled = false;
  let streamingPlayerZ = 0;
  let visibilityRefreshes = 0;
  let recycledChunkCount = 0, districtTransitionCount = 0;
  let lastVisibilityRefreshMs = 0, maxVisibilityRefreshMs = 0, lastTransitionMs = 0, maxTransitionMs = 0;
  const STREAM_RADIUS = Number.isFinite(options.streamRadius) ? Math.max(200, options.streamRadius) : 420;
  const STREAM_HYSTERESIS=CHUNK_LENGTH*.25;

  // Only keep the handful of districts near the expressway camera in the render
  // list. All 16 chunks remain resident/recyclable, but distant districts stay
  // hidden so a mode switch never submits the entire city to the GPU at once.
  function updateChunkVisibility(isTransition = false) {
    const visibilityStart = performance.now();
    visibilityRefreshes++;
    if (isTransition) districtTransitionCount++;
    let visibleChunks = 0;
    for (let index = 0; index < chunks.length; index++) {
      const chunk = chunks[index];
      districtAssetStreamer.setDistrictOffset(chunk.district.id, chunk.loaded ? chunk.root.position.z + index * CHUNK_LENGTH : 0);
      const chunkCenterZ = chunk.root.position.z - CHUNK_LENGTH * .5;
      const distance=Math.abs(chunkCenterZ-streamingPlayerZ);
      const visible=streamingEnabled&&distance<=(chunk.streamingVisible?STREAM_RADIUS+STREAM_HYSTERESIS:STREAM_RADIUS);
      chunk.streamingVisible=visible;chunk.root.userData.tnrStreamVisible=visible&&chunk.loaded;chunk.root.visible=chunk.root.userData.tnrStreamVisible&&!chunk.root.userData.tnrTextureWarmupPending;
      if (visible&&chunk.loaded) visibleChunks++;
    }
    // Swap geometry on existing meshes; only one tier is resident per building mesh.
    for (const lod of buildingLods) {
      const chunk = chunks[lod.districtIndex];
      if (!chunk?.loaded) continue;
      const worldZ = chunk.root.position.z + lod.mesh.position.z;
      const distance = Math.abs(worldZ - streamingPlayerZ);
      const tier = distance < 230 ? 'high' : distance < 390 ? 'medium' : 'low';
      if (tier !== lod.tier) {
        lod.mesh.geometry = tier === 'high' ? lod.high : tier === 'medium' ? lod.medium : lod.low;
        lod.tier = tier;
      }
    }
    const visibleDistricts=[],preloadDistricts=[];for(const chunk of chunks){if(chunk.streamingVisible)visibleDistricts.push(chunk.district.id);const center=chunk.root.position.z-CHUNK_LENGTH*.5;if(streamingEnabled&&Math.abs(center-streamingPlayerZ)<=STREAM_RADIUS+CHUNK_LENGTH*1.5)preloadDistricts.push(chunk.district.id)}districtAssetStreamer.update({x:0,z:streamingPlayerZ},visibleDistricts,preloadDistricts);
    lastVisibilityRefreshMs = performance.now() - visibilityStart;
    maxVisibilityRefreshMs = Math.max(maxVisibilityRefreshMs, lastVisibilityRefreshMs);
    if (isTransition) { lastTransitionMs = lastVisibilityRefreshMs; maxTransitionMs = Math.max(maxTransitionMs, lastTransitionMs); }
    return visibleChunks;
  }

  function setActive(active, playerZ = 0) {
    streamingEnabled = !!active;
    streamingPlayerZ = Number.isFinite(playerZ) ? playerZ : 0;
    return updateChunkVisibility();
  }

  function update(travel, playerZ = streamingPlayerZ) {
    const delta = Number.isFinite(travel) ? travel : 0;
    distanceTravelled += Math.max(0, delta);
    const nextPlayerZ = Number.isFinite(playerZ) ? playerZ : streamingPlayerZ;
    const playerPositionChanged = Math.abs(nextPlayerZ - streamingPlayerZ) >= 1e-6;
    streamingPlayerZ = nextPlayerZ;
    // A teleport, respawn, or mode hand-off can change player Z without world
    // travel. Refresh visibility and asset priorities instead of leaving the
    // previous district set active until the next movement tick.
    if (Math.abs(delta) < 1e-6) {
      if (playerPositionChanged) updateChunkVisibility();
      return;
    }
    let recycled = false;
    for (let index = 0; index < chunks.length; index++) {
      const chunk = chunks[index];
      chunk.root.position.z += delta;
      // Streamed GLB roots are separate scene children; carry them with their
      // procedural district chunk instead of leaving them at their spawn Z.
      districtAssetStreamer.setDistrictOffset(chunk.district.id, chunk.loaded ? chunk.root.position.z + index * CHUNK_LENGTH : 0);
      if (chunk.root.position.z > 90) {
        chunk.root.position.z -= LOOP_LENGTH;
        recycled = true;
        recycledChunkCount++;
      }
    }
    // Every chunk and the player move by the same delta. Relative distances do
    // not change until a chunk wraps, so avoid scanning all districts each frame.
    if (recycled) updateChunkVisibility(true);
  }
  scheduleDistrictLoad();
  function getDistrictName(distance = distanceTravelled) {
    const index = Math.floor(Math.max(0, distance) / CHUNK_LENGTH) % districts.length;
    return districts[index].name;
  }
  return {
    chunks,
    districts,
    update,
    setActive,
    setWeather,
    getDistrictName,
    setAssetLoadConcurrency:value=>districtAssetStreamer.setConcurrency(value),
    registerDistrictAssets:(districtId,manifest)=>districtAssetStreamer.registerDistrict(districtId,manifest),
    disposeDistrictAssets:districtId=>districtAssetStreamer.unloadDistrict(districtId),
    districtAssetStreamer,
    diagnostics: () => ({ districtAssets:districtAssetStreamer.diagnostics(), districtCount: districts.length, cityChunks: chunks.length, loadedChunks:districtLoadsCompleted, pendingDistrictLoads:districts.length-districtLoadsCompleted, districtLoadRetryCount, districtLoadRetryPending:districtLoadRetryTimer!==null, districtLoadLastError, asyncDistrictLoading:true, buildingLodMeshes:buildingLods.length, buildingLodTiers:{high:buildingLods.filter(l=>l.tier==='high').length,medium:buildingLods.filter(l=>l.tier==='medium').length,low:buildingLods.filter(l=>l.tier==='low').length}, visibleChunks: chunks.filter(c=>c.root.visible).length, streamingEnabled, streamRadius: STREAM_RADIUS, streamingHysteresisMeters:STREAM_HYSTERESIS, visibilityRefreshes, recycledChunkCount, districtTransitionCount, lastVisibilityRefreshMs:Number(lastVisibilityRefreshMs.toFixed(2)), maxVisibilityRefreshMs:Number(maxVisibilityRefreshMs.toFixed(2)), lastTransitionMs:Number(lastTransitionMs.toFixed(2)), maxTransitionMs:Number(maxTransitionMs.toFixed(2)), districtNames: districts.map(d => d.name), asphaltTexture:true, asphaltCracks:true, asphaltBumpMap:true, streetLevel: chunks.reduce((a,c)=>{const d=c.root.userData.streetDetail||{};for(const k of ['storefronts','vendingMachines','streetLamps','crosswalks'])a[k]=(a[k]||0)+(d[k]||0);return a;},{}), urbanDistricts: chunks.filter(c=>c.root.userData.streetDetail?.storefronts>0).length, pbrSurfaceSet:!!surfaceTextures, sharedPbrAtlasReuse:!!(surfaceTextures?.asphaltColor&&surfaceTextures?.concreteColor), weatherSurfaceSystem:true, districtPuddleInstances:chunks.reduce((sum,chunk)=>sum+(chunk.root.userData.districtPuddleCount||0),0), softwareLod:!!options.softwareRenderer })
  };
}
