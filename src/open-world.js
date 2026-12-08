import * as THREE from 'three';
import { createDistrictAssetStreamer } from './district-asset-streamer.js';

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
    { id: 'shinjuku', name: 'SHINJUKU · NEON CORE', palette: [0x76506f, 0x8c405f, 0x315c76], sign: 0xff397d, height: 1.45 },
    { id: 'akihabara', name: 'AKIHABARA · ELECTRIC CITY', palette: [0x744c83, 0x914f78, 0x326b8a], sign: 0x24c9ff, height: 1.05 },
    { id: 'asakusa', name: 'ASAKUSA · OLD TOKYO', palette: [0x79513e, 0x936344, 0x59434a], sign: 0xffb84d, height: .68 },
    { id: 'rail', name: 'YAMANOTE · RAIL DISTRICT', palette: [0x496e70, 0x63806d, 0x3b6177], sign: 0x70e0c1, height: 1.15 },
    { id: 'bay', name: 'TOKYO BAY · WATERFRONT', palette: [0x315c78, 0x3d7189, 0x28465d], sign: 0x62caff, height: .92 },
    { id: 'roppongi', name: 'ROPPONGI · SKYLINE', palette: [0x51446e, 0x67467c, 0x343c60], sign: 0xb88aff, height: 1.65 },
    { id: 'ikebukuro', name: 'IKEBUKURO · URBAN CROSSROADS', palette: [0x365c7a, 0x456c8b, 0x294765], sign: 0x36c8e8, height: 1.32 },
    { id: 'odaiba', name: 'ODAIBA · BAY PROMENADE', palette: [0x327080, 0x438d91, 0x285467], sign: 0x57d6c5, height: 1.08 },
    { id: 'ueno', name: 'UENO · PARK AND CULTURE', palette: [0x536e4b, 0x748052, 0x3b5744], sign: 0xd7b56d, height: .88 },
    { id: 'yokohama', name: 'YOKOHAMA · HARBOR AND BAY', palette: [0x32647f, 0x477f98, 0x284d6d], sign: 0x55d9ff, height: 1.08 },
    { id: 'hakone', name: 'HAKONE · MOUNTAIN PASS', palette: [0x527b56, 0x6e925e, 0x345a43], sign: 0x8bd69a, height: .72 },
    { id: 'fuji', name: 'FUJI FIVE LAKES · ALPINE ROUTE', palette: [0x52769a, 0x6d91b1, 0x3c5e80], sign: 0x9edcff, height: 1.22 },
    { id: 'kyoto', name: 'KYOTO · HIGASHIYAMA', palette: [0x825c48, 0x9b7055, 0x5d4440], sign: 0xffbd72, height: .78 },
    { id: 'osaka', name: 'OSAKA · DOTONBORI NIGHT', palette: [0x68416f, 0x85518a, 0x49355e], sign: 0xff4e9b, height: 1.18 },
    { id: 'hokkaido', name: 'HOKKAIDO · SNOW COUNTRY', palette: [0x58738c, 0x7592a5, 0x3d5874], sign: 0xa9eaff, height: .92 },
    { id: 'okinawa', name: 'OKINAWA · ISLAND COAST', palette: [0x3e7c77, 0x5a9a86, 0x2d5b60], sign: 0x7ef2d2, height: .76 }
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
  const asphalt = new T.MeshPhysicalMaterial({ color:0xffffff, map:districtAsphaltMap, bumpMap:districtAsphaltBump, bumpScale:.09, normalMap:surfaceTextures?.asphaltNormal||null, normalScale:new T.Vector2(.3,.3), roughnessMap:surfaceTextures?.asphaltRoughness||null, roughness:.97, metalness:.025, clearcoat:.045, clearcoatRoughness:.38, envMapIntensity:.8 });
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
  const sidewalk = new T.MeshPhysicalMaterial({ color:0xffffff,map:sidewalkMap,bumpMap:sidewalkBump,bumpScale:.075,normalMap:surfaceTextures?.concreteNormal||null,normalScale:new T.Vector2(.18,.18),roughnessMap:surfaceTextures?.concreteRoughness||null,roughness:.94,metalness:.02,clearcoat:.035,clearcoatRoughness:.38,envMapIntensity:.62 });
  const curb = new T.MeshStandardMaterial({ color: 0x9aa2ad, map:surfaceTextures?.concreteColor||null, normalMap:surfaceTextures?.concreteNormal||null, normalScale:new T.Vector2(.16,.16), roughnessMap:surfaceTextures?.concreteRoughness||null, roughness:.8 });
  const concrete = new T.MeshStandardMaterial({ color: 0x4b5360, map:surfaceTextures?.concreteColor||null, normalMap:surfaceTextures?.concreteNormal||null, normalScale:new T.Vector2(.2,.2), roughnessMap:surfaceTextures?.concreteRoughness||null, roughness:.85 });
  const steel = new T.MeshStandardMaterial({ color: 0x4d5a68, map:surfaceTextures?.brushedMetal||null, metalness: .82, roughness: .3 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x18283b, metalness: .2, roughness: .055, clearcoat: 1, clearcoatRoughness:.025, envMapIntensity:2.8, reflectivity:1, ior:1.48 });
  const districtPuddleMaterial=new T.MeshPhysicalMaterial({color:0x718b9d,metalness:.34,roughness:.055,clearcoat:1,clearcoatRoughness:.018,envMapIntensity:2.6,transparent:true,opacity:0,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const districtPuddleMeshes=[];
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
    base.addColorStop(0, warm ? '#593b3d' : '#244a67'); base.addColorStop(.5, warm ? '#95664e' : '#477b91'); base.addColorStop(1, warm ? '#3e2e3c' : '#24445e');
    ctx.fillStyle = base; ctx.fillRect(0, 0, 512, 1024);
    const random = rng(seed);
    for (let floor = 0; floor < 18; floor++) {
      const y = 12 + floor * 56;
      ctx.fillStyle = 'rgba(5,12,20,.62)'; ctx.fillRect(0, y + 47, 512, 7);
      for (let bay = 0; bay < 8; bay++) {
        const x = 10 + bay * 63;
        const lit = random() > .38;
        const pane = ctx.createLinearGradient(x, y, x + 49, y + 42);
        pane.addColorStop(0, lit ? (warm ? '#b59a78' : '#8da9bb') : '#0a1725');
        pane.addColorStop(.5, lit ? '#40576a' : '#101f2e');
        pane.addColorStop(1, '#0b1724');
        ctx.fillStyle = pane; ctx.fillRect(x, y, 49, 42);
        ctx.fillStyle = 'rgba(218,235,245,.28)'; ctx.fillRect(x + 3, y + 3, 2, 34);
        ctx.fillStyle = 'rgba(3,8,15,.65)'; ctx.fillRect(x + 47, y, 2, 42);
        if (lit && bay % 4 === 1) { ctx.fillStyle = warm ? 'rgba(255,190,125,.16)' : 'rgba(130,210,255,.12)'; ctx.fillRect(x + 5, y + 5, 39, 30); }
      }
    }
    for (let x = 3; x < 512; x += 63) { ctx.fillStyle = 'rgba(5,11,18,.6)'; ctx.fillRect(x, 0, 4, 1024); }
    // High-resolution facade wear: concrete seams, rain streaks, dusty ledges and subtle glass grime.
    ctx.setTransform(1,0,0,1,0,0);
    for(let x=0;x<canvas.width;x+=96){ctx.fillStyle='rgba(5,10,16,.32)';ctx.fillRect(x,0,3,canvas.height);ctx.fillStyle='rgba(180,198,211,.10)';ctx.fillRect(x+4,0,2,canvas.height)}
    for(let i=0;i<Math.round(canvas.width*canvas.height/4000);i++){const x=random()*canvas.width,y=random()*canvas.height,len=10+random()*Math.min(150,canvas.height*.12);const streak=ctx.createLinearGradient(x,y,x+random()*3,y+len);streak.addColorStop(0,'rgba(3,8,14,0)');streak.addColorStop(.55,'rgba(3,8,14,.18)');streak.addColorStop(1,'rgba(3,8,14,0)');ctx.fillStyle=streak;ctx.fillRect(x,y,1+random()*3,len)}
    for(let y=0;y<canvas.height;y+=84){ctx.fillStyle='rgba(175,190,204,.16)';ctx.fillRect(0,y,canvas.width,2);ctx.fillStyle='rgba(2,7,13,.35)';ctx.fillRect(0,y+2,canvas.width,2)}
    // Japanese storefront character: lit vertical signboards, lanterns and tiled accents.
    const signPalette=warm?['#b83b32','#e6a64b','#f1d7a5']:['#e33d79','#18a9c5','#f0b34d','#7252bd'];
    const glyphs=warm?['和','食','茶','屋','酒','祭','店','京']:['東京','電','車','夜','街','光','店','道'];
    for(let bay=0;bay<8;bay++){
      const x=8+bay*63,signColor=signPalette[(bay+seed)%signPalette.length];
      if((bay+seed)%3!==1){
        ctx.fillStyle='rgba(4,8,15,.9)';ctx.fillRect(x+2,52,43,31);
        ctx.fillStyle=signColor;ctx.fillRect(x+4,54,39,27);
        ctx.fillStyle='#fff4df';ctx.font='bold 17px sans-serif';ctx.textAlign='center';
        ctx.fillText(glyphs[(bay+seed)%glyphs.length],x+23,75);
        ctx.fillStyle='rgba(255,255,255,.24)';ctx.fillRect(x+4,54,39,3);
      }
      if((bay+seed)%4===0){
        ctx.fillStyle='#e9b66e';ctx.fillRect(x+5,94,36,8);
        ctx.fillStyle='rgba(255,245,215,.88)';ctx.fillRect(x+8,95,2,6);ctx.fillRect(x+18,95,2,6);ctx.fillRect(x+28,95,2,6);
      }
    }
    for(let x=0;x<canvas.width;x+=Math.round(canvas.width/16)){
      ctx.fillStyle=warm?'rgba(173,104,62,.16)':'rgba(42,151,177,.10)';
      ctx.fillRect(x,canvas.height*.62,Math.max(2,canvas.width/320),canvas.height*.38);
    }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(1, 1);
    options.onTextureCreated?.(texture,visibilityRoot);
    return texture;
  }
  const towerFootprint = new T.Shape();
  towerFootprint.moveTo(-.46,-.5); towerFootprint.lineTo(.46,-.5);
  towerFootprint.quadraticCurveTo(.5,-.5,.5,-.44); towerFootprint.lineTo(.5,.44);
  towerFootprint.quadraticCurveTo(.5,.5,.44,.5); towerFootprint.lineTo(-.44,.5);
  towerFootprint.quadraticCurveTo(-.5,.5,-.5,.44); towerFootprint.lineTo(-.5,-.44);
  towerFootprint.quadraticCurveTo(-.5,-.5,-.46,-.5);
  const towerGeometry = new T.ExtrudeGeometry(towerFootprint,{depth:1,steps:1,bevelEnabled:true,bevelSegments:6,bevelSize:.035,bevelThickness:.03,curveSegments:12});
  towerGeometry.translate(0,0,-.5); towerGeometry.computeVertexNormals();
  // Shared medium and low geometry tiers retain the rounded Tokyo tower footprint
  // while cutting bevel segments and silhouette vertices at distance.
  const midTowerGeometry = new T.ExtrudeGeometry(towerFootprint,{depth:1,steps:1,bevelEnabled:true,bevelSegments:2,bevelSize:.02,bevelThickness:.018,curveSegments:5});
  midTowerGeometry.translate(0,0,-.5); midTowerGeometry.computeVertexNormals();
  const lowTowerGeometry = new T.ExtrudeGeometry(towerFootprint,{depth:1,steps:1,bevelEnabled:false,curveSegments:2});
  lowTowerGeometry.translate(0,0,-.5); lowTowerGeometry.computeVertexNormals();
  const facadeTextures = new Map();
  const buildingLods = [];
  const towerMaterials = new Map();
  function makeTower(parent, random, district, x, z, warm = false, scale = 1) {
    const w = (9 + random() * 13) * scale;
    const d = (10 + random() * 13) * scale;
    const h = (12 + random() * 35) * district.height * scale;
    const textureKey = district.id + (warm ? '-warm' : '-cool');
    if (!facadeTextures.has(textureKey)) facadeTextures.set(textureKey, makeFacadeTexture(9301 + districts.indexOf(district) * 97, warm, parent));
    const facadeColor = district.palette[Math.floor(random() * district.palette.length)];
    const materialKey = textureKey + ':' + facadeColor;
    let mat = towerMaterials.get(materialKey);
    if (!mat) {
      mat = new T.MeshPhysicalMaterial({
        color: facadeColor, map: facadeTextures.get(textureKey),
        emissive: district.palette[0], emissiveIntensity: .22,
        roughness: .38, metalness: .24, clearcoat:.62, clearcoatRoughness:.12, envMapIntensity:1.95, reflectivity:1, ior:1.48,
        normalMap:surfaceTextures?.concreteNormal||null, normalScale:new T.Vector2(.12,.12)
      });
      towerMaterials.set(materialKey, mat);
    }
    const tower = new T.Mesh(towerGeometry, mat);
    tower.scale.set(w,h,d); tower.position.set(x,h/2,z);
    tower.castShadow = true; tower.receiveShadow = true;
    parent.add(tower);
    tower.userData.worldAsset = 'procedural-building';
    buildingLods.push({mesh:tower,districtIndex:districts.indexOf(district),high:towerGeometry,medium:midTowerGeometry,low:lowTowerGeometry,tier:'high'});
    // Varied roof plant, parapets and facade fins break up the repeated tower silhouette.
    const roofMat = steel;
    if (h > 24 && random() > .28) {
      const plantW=w*(.22+random()*.16),plantD=d*(.2+random()*.16);
      box(parent,plantW,1.35,plantD,shopConcrete,x-w*.22,h+.68,z-d*.12,false);
      box(parent,plantW*.32,2.1,plantD*.32,roofMat,x+w*.2,h+1.05,z+d*.12,false);
      box(parent,w*.84,.22,.24,shopTrim,x,h+.12,z+d*.48,false);
    }
    if (h > 18 && random() > .45) {
      for (const side of [-1,1]) {
        box(parent,.075,h*.72,.12,steel,x+side*w*.43,h*.53,z+d*.505,false);
      }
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
      for(let unit=0;unit<2;unit++){
        const ux=x+(unit?1:-1)*w*.28,uz=z-d*.18;
        box(parent,w*.18,.82,d*.16,shopConcrete,ux,h+.42,uz,false);
        box(parent,w*.12,.42,.045,steel,ux,h+.43,uz+d*.09,false);
      }
      const tank=new T.Mesh(new T.CylinderGeometry(.62,.62,1.35,12),shopConcrete);
      tank.position.set(x+w*.24,h+.68,z-d*.2);parent.add(tank);
    }
  }
  function makeTorii(parent, x, z, scale = 1) {
    const red = new T.MeshStandardMaterial({ color: 0xb92735, roughness: .55, metalness: .12 });
    const stone = new T.MeshStandardMaterial({ color: 0x77716c, roughness: .95 });
    for (const sx of [-1, 1]) {
      const post = box(parent, .72 * scale, 8 * scale, .72 * scale, red, x + sx * 3.2 * scale, 4 * scale, z);
      post.rotation.z = sx * -.025;
      box(parent, 1.15 * scale, .5 * scale, 1.15 * scale, stone, x + sx * 3.2 * scale, .25 * scale, z);
    }
    box(parent, 9.2 * scale, .72 * scale, 1.15 * scale, red, x, 8.1 * scale, z);
    box(parent, 10.4 * scale, .42 * scale, 1.5 * scale, red, x, 8.65 * scale, z);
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
  const shopGlass = new T.MeshPhysicalMaterial({ color:0x172a3a, emissive:0x10263a, emissiveIntensity:.3, roughness:.045, metalness:.2, clearcoat:1,clearcoatRoughness:.018,envMapIntensity:3.5,reflectivity:1,ior:1.48 });
  const shopTrim = new T.MeshStandardMaterial({ color:0x252c36, metalness:.42, roughness:.52 });
  const norenMat = new T.MeshStandardMaterial({color:0x172a3c,roughness:.96,side:T.DoubleSide});
  const awningMat = new T.MeshStandardMaterial({color:0x9c273e,roughness:.78,side:T.DoubleSide});
  const lanternMat = new T.MeshPhysicalMaterial({color:0xffb56c,emissive:0xff5a2b,emissiveIntensity:2.25,roughness:.32,clearcoat:.5});
  const vendingBody = new T.MeshStandardMaterial({ color:0xd9e0e5, metalness:.28, roughness:.42 });
  const vendingGlow = new T.MeshStandardMaterial({ color:0x77dfff, emissive:0x36bce9, emissiveIntensity:1.5, roughness:.25 });
  const signalRed = new T.MeshStandardMaterial({ color:0x4b2028, emissive:0xff253d, emissiveIntensity:1.5 });
  const signalGreen = new T.MeshStandardMaterial({ color:0x174a38, emissive:0x35ff9a, emissiveIntensity:1.35 });
  const crosswalkMat = new T.MeshStandardMaterial({ color:0xc8cbd0, roughness:.86 });
  const storefrontSignMaterials=new Map(),storefrontFacadeMaterials=new Map();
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
    if(!storefrontFacadeMaterials.has(key))storefrontFacadeMaterials.set(key,new T.MeshPhysicalMaterial({color,emissive:district.sign,emissiveIntensity:.2,roughness:.54,metalness:.22,clearcoat:.38,clearcoatRoughness:.28,envMapIntensity:1.25}));
    return storefrontFacadeMaterials.get(key);
  }
  function makeStorefront(parent, x, z, side, random, district, slot) {
    const group = new T.Group(); group.position.set(x,0,z); group.rotation.y = -side*Math.PI/2; parent.add(group);
    const width=7.2+random()*2.4, height=5.2+random()*1.2, depth=5.8+random()*1.4;
    const facade=getStorefrontFacadeMaterial(district,slot);
    box(group,width,height,depth,facade,0,height/2,0);
    box(group,width*.88,.22,.18,shopTrim,0,height*.73,depth/2+.1,false);
    const display = new T.Mesh(new T.BoxGeometry(width*.72,height*.42,.12),shopGlass);
    display.position.set(0,height*.39,depth/2+.12);group.add(display);
    box(group,.16,height*.46,.2,shopTrim,-width*.39,height*.39,depth/2+.2,false);
    box(group,.16,height*.46,.2,shopTrim,width*.39,height*.39,depth/2+.2,false);
    const signMat=neonMaterials[(slot+districts.indexOf(district))%neonMaterials.length];
    const signSurface=getStorefrontSignMaterial(slot);
    box(group,width*.84,.72,.28,signMat,0,height*.82,depth/2+.2,false);
    const signFace=new T.Mesh(new T.PlaneGeometry(width*.79,.62),signSurface);signFace.position.set(0,height*.82,depth/2+.355);group.add(signFace);
    box(group,width*.9,.14,.38,shopTrim,0,height*.98,depth/2+.2,false);
    for(let pane=-1;pane<=1;pane++) box(group,.045,height*.38,.05,shopTrim,pane*width*.22,height*.39,depth/2+.2,false);
    box(group,width*.9,.22,.4,shopTrim,0,.12,depth/2+.16,false);
    // Small-scale Japanese streetscape: retractable awning, split noren curtain,
    // wall lantern, outdoor compressor, drainpipe and a handwritten menu board.
    const awning=new T.Mesh(new T.BoxGeometry(width*.94,.14,.82),slot%2?awningMat:shopTrim);
    awning.position.set(0,height*.58,depth/2+.46);awning.rotation.x=-.12;awning.castShadow=true;group.add(awning);
    // Narrow alternating fabric panels make the awning read as cloth rather than a flat neon slab.
    for(let stripe=0;stripe<7;stripe++){
      const panel=new T.Mesh(new T.BoxGeometry(width*.135,.018,.78),stripe%2?awningMat:shopTrim);
      panel.position.set(-width*.405+stripe*width*.135,height*.58+.078,depth/2+.46);panel.rotation.x=-.12;group.add(panel);
    }
    // Warm interior wall and counter silhouettes sit behind the reflective display glazing.
    box(group,width*.62,height*.27,.08,lanternMat,0,height*.31,depth/2-.02,false);
    box(group,width*.48,.16,.38,shopTrim,0,.72,depth/2-.28,false);
    for(let displayItem=0;displayItem<3;displayItem++){
      const product=new T.Mesh(new T.CylinderGeometry(.09,.1,.24,8),neonMaterials[(slot+displayItem)%neonMaterials.length]);
      product.position.set(-width*.2+displayItem*width*.2,.94,depth/2-.12);group.add(product);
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
  const parkedCarMaterials=[0x243d58,0x8d3048,0x276b72,0xb5b9bf,0x292d37,0x9b7441].map(color=>new T.MeshStandardMaterial({color,metalness:.58,roughness:.3}));
  const parkedGlass=new T.MeshPhysicalMaterial({color:0x14283a,metalness:.28,roughness:.12,clearcoat:1});
  const parkedLamp=new T.MeshBasicMaterial({color:0xffe4ad});
  const parkedRubber=new T.MeshStandardMaterial({color:0x101419,roughness:.96});
  const parkedPlate=new T.MeshStandardMaterial({color:0xe5e0d1,roughness:.72});
  const parkedGrille=new T.MeshStandardMaterial({color:0x101820,metalness:.42,roughness:.55});
  function makeParkedCar(parent,x,z,side,slot){
    const g=new T.Group();g.position.set(x,.18,z);g.rotation.y=side<0?Math.PI:0;parent.add(g);
    const paint=parkedCarMaterials[slot%parkedCarMaterials.length],variant=slot%3;
    // Kei hatchback, low compact sedan and taller city wagon share materials/geometries.
    const length=variant===1?4.65:4.25,width=variant===2?2.12:1.96,roofHeight=variant===2?1.55:1.38;
    box(g,width,.58,length,paint,0,.62,0);
    box(g,width*.84,.18,length*.78,paint,0,.92,-.03,false);
    const cabin=new T.Mesh(new T.BoxGeometry(width*.82,roofHeight*.48,length*.49),parkedGlass);
    cabin.position.set(0,1.22,-.12);g.add(cabin);
    box(g,width*.84,.12,length*.18,paint,0,1.53,-.12,false);
    // Front/rear bumpers, dark grille, registration plate and distinct lamp clusters.
    box(g,width*.96,.16,.22,steel,0,.48,length*.5,false);
    box(g,width*.96,.16,.22,steel,0,.48,-length*.5,false);
    box(g,width*.34,.2,.035,parkedGrille,0,.72,length*.5+.012,false);
    box(g,.62,.16,.045,parkedPlate,0,.55,length*.5+.025,false);
    box(g,.62,.16,.045,parkedPlate,0,.55,-length*.5-.025,false);
    for(const sx of [-1,1]){
      box(g,.34,.16,.08,parkedLamp,sx*width*.34,.83,length*.5+.02,false);
      box(g,.32,.15,.08,signalRed,sx*width*.34,.83,-length*.5-.02,false);
      // Side mirrors and door handles provide scale cues at street level.
      box(g,.22,.12,.2,paint,sx*(width*.5+.1),1.2,.48,false);
      box(g,.045,.12,length*.34,shopTrim,sx*width*.5,.72,-.05,false);
      box(g,.13,.055,.055,steel,sx*width*.5,.98,-.35,false);
    }
    const wheelGeo=new T.CylinderGeometry(.34,.34,.2,16),rimGeo=new T.CylinderGeometry(.2,.2,.205,12);
    for(const wx of [-width*.51,width*.51])for(const wz of [-length*.31,length*.31]){
      const tire=new T.Mesh(wheelGeo,parkedRubber);tire.rotation.z=Math.PI/2;tire.position.set(wx,.36,wz);g.add(tire);
      const rim=new T.Mesh(rimGeo,steel);rim.rotation.z=Math.PI/2;rim.position.set(wx*1.005,.36,wz);g.add(rim);
      const hub=new T.Mesh(new T.CylinderGeometry(.055,.055,.21,10),shopTrim);hub.rotation.z=Math.PI/2;hub.position.set(wx*1.01,.36,wz);g.add(hub);
    }
    g.userData.worldAsset='parked-city-car';g.userData.vehicleVariant=['kei-hatchback','compact-sedan','city-wagon'][variant];return g;
  }
  function makeAmbientPedestrian(parent,x,z,side,slot){
    const g=new T.Group();g.position.set(x,0,z);g.rotation.y=side<0?Math.PI:0;parent.add(g);
    const outfit=[0x315b83,0x9b435c,0x3b766d,0xb17a45,0x55466f,0xd1c6ad,0x263b4c,0x9b7658][slot%8];
    const coat=new T.MeshStandardMaterial({color:outfit,roughness:.88});
    const skin=new T.MeshStandardMaterial({color:[0xd8a27d,0xb8795c,0xe0b18e,0x986b55][slot%4],roughness:.9});
    const hair=new T.MeshStandardMaterial({color:[0x17191e,0x332820,0x5a4536,0x292d38][slot%4],roughness:.94});
    const trousers=new T.MeshStandardMaterial({color:slot%2?0x202b38:0x45434a,roughness:.94});
    const shoes=new T.MeshStandardMaterial({color:slot%3?0x171a20:0xddd7c9,roughness:.86});
    const torso=new T.Mesh(new T.CapsuleGeometry(.22,.62,3,6),coat);torso.position.y=1.18;g.add(torso);
    const head=new T.Mesh(new T.SphereGeometry(.17,10,8),skin);head.position.y=1.72;g.add(head);
    const hairstyle=new T.Mesh(new T.SphereGeometry(.176,8,6),hair);hairstyle.scale.set(1,.56,1);hairstyle.position.set(0,1.81,-.025);g.add(hairstyle);
    const gait={legs:[],arms:[]};
    for(const legSide of [-1,1]){
      const pivot=new T.Group();pivot.position.set(legSide*.12,.72,0);g.add(pivot);
      const leg=new T.Mesh(new T.BoxGeometry(.15,.68,.18),trousers);leg.position.y=-.34;pivot.add(leg);
      const shoe=new T.Mesh(new T.BoxGeometry(.19,.1,.31),shoes);shoe.position.set(0,-.66,.055);pivot.add(shoe);
      gait.legs.push(pivot);
    }
    for(const armSide of [-1,1]){
      const pivot=new T.Group();pivot.position.set(armSide*.27,1.43,.015);g.add(pivot);
      const arm=new T.Mesh(new T.CapsuleGeometry(.075,.48,2,5),coat);arm.position.y=-.27;pivot.add(arm);
      gait.arms.push(pivot);
    }
    const bag=box(g,.25,.34,.12,parkedCarMaterials[slot%parkedCarMaterials.length],.28,1.08,.08,false);
    if(slot%4===0){const cap=new T.Mesh(new T.CylinderGeometry(.16,.17,.09,8),neonMaterials[slot%neonMaterials.length]);cap.position.y=1.9;g.add(cap);}
    g.userData.worldAsset='district-pedestrian';g.userData.outfitVariant=slot%8;g.userData.gait=gait;g.userData.gaitPhase=(slot*1.73)%Math.PI*2;return g;
  }
  function addCityStreetDetail(root, district, random, index) {
    const urban = ['shinjuku','akihabara','asakusa','rail','roppongi','ikebukuro','ueno','osaka'].includes(district.id);
    if (!urban) return { storefronts:0,vendingMachines:0,streetLamps:0,crosswalks:0,parkedCars:0,ambientPedestrians:0 };
    let storefronts=0,vendingMachines=0,streetLamps=0,crosswalks=0,parkedCars=0,ambientPedestrians=0;
    const pedestrianActors=[];
    for(const side of [-1,1]) {
      // Continuous mixed-use commercial frontage: compact shops, bars, cafes and narrow late-night entrances.
      for(let i=0;i<6;i++) {
        const z=-18-i*31+random()*5;
        makeStorefront(root,side*(28+random()*2.5),z,side,random,district,i+index);storefronts++;
      }
      // Bright vending-machine islands and alternating warm/cool street-light pools.
      for(let i=0;i<4;i++) {
        const z=-28-i*47;
        makeVendingMachine(root,side*43,z,side,index+i);vendingMachines++;
        makeStreetLamp(root,side*(i%2?48:46),z-12,side,(index+i+(i%2?2:0))%neonMaterials.length);streetLamps++;
      }
      // Parked kei cars and compact imports break up the otherwise empty curb line.
      for(let i=0;i<3;i++){makeParkedCar(root,side*(39.5+(i%2)*2.1),-43-i*55,side,index+i+districts.indexOf(district));parkedCars++;}
      // People are staged along the entire commercial strip, not in one central cluster.
      for(let i=0;i<5;i++){pedestrianActors.push(makeAmbientPedestrian(root,side*(33.5+(i%2)*3.2),-20-i*37,side,index+i));ambientPedestrians++;}
      for(const z of [-38,-98,-158]) {
        for(let stripe=0;stripe<7;stripe++) {
          const mark=box(root,.72,.025,7.4,crosswalkMat,side*52-3.6+stripe*1.2,.012,z,false);
          mark.userData.worldAsset='zebra-crossing';
        }
        makePedestrianSignal(root,side*44,z-5,side);crosswalks++;
      }
    }
    // Overhead service wires and utility poles add a recognisable Japanese streetscape silhouette.
    for(const side of [-1,1]) {
      for(let i=0;i<4;i++) {
        const z=-18-i*55,x=side*58;
        const pole=new T.Mesh(new T.CylinderGeometry(.13,.19,8.5,7),steel);pole.position.set(x,4.25,z);root.add(pole);
        box(root,1.7,.13,.13,steel,x,7.8,z,false);
      }
    }
    root.userData.ambientPedestrianActors=pedestrianActors;
    return {storefronts,vendingMachines,streetLamps,crosswalks,parkedCars,ambientPedestrians};
  }

  // Create lightweight district shells immediately, then populate one district per
  // idle slice. This prevents the initial scene build from monopolizing one frame.
  districts.forEach((district,index) => {
    const root = new T.Group();
    root.visible = false;
    root.position.z = -index * CHUNK_LENGTH;
    root.userData.district = district.id;
    scene.add(root);
    chunks.push({root,district,streamingVisible:false,loaded:false});
  });

  // Streamed GLBs are parented to their district chunk, so they move with the
  // recycled World Partition-style cell instead of remaining at stale world Z.
  const districtAssetStreamer=createDistrictAssetStreamer(T,scene,{maxConcurrent:options.assetLoadConcurrency||2,maxResidentBytes:options.assetMemoryBudgetBytes||384*1024*1024,terrainCollision:options.terrainCollision||null,onAssetLoaded:options.onAssetLoaded||null});
  for(const [districtId,manifest] of Object.entries(options.districtAssetManifests||{})){
    const chunk=chunks.find(candidate=>candidate.district.id===districtId);
    const records=Array.isArray(manifest)?manifest:manifest?.assets;
    const chunkManifest=chunk&&Array.isArray(records)?{assets:records.map(asset=>({
      ...asset,
      parent:chunk.root,
      position:{
        x:Number.isFinite(asset.position?.x)?asset.position.x:0,
        y:Number.isFinite(asset.position?.y)?asset.position.y:0,
        z:(Number.isFinite(asset.position?.z)?asset.position.z:chunk.root.position.z)-chunk.root.position.z
      }
    }))}:manifest;
    districtAssetStreamer.registerDistrict(districtId,chunkManifest);
  }

  function buildDistrict(district, index) {
    const random = rng(9301 + index * 1777);
    const root = chunks[index].root;
    root.clear();
    root.userData.district = district.id;

    // A local street grid extends away from the expressway into side streets.
    for (const x of [-52, 52]) {
      const sideRoad = new T.Mesh(new T.PlaneGeometry(12, CHUNK_LENGTH), asphalt);
      sideRoad.rotation.x = -Math.PI / 2; sideRoad.position.set(x, -.035, -100); root.add(sideRoad);
      for (const edge of [-6.5, 6.5]) {
        const walk = new T.Mesh(new T.PlaneGeometry(4, CHUNK_LENGTH), sidewalk);
        walk.rotation.x = -Math.PI / 2; walk.position.set(x + edge, -.015, -100); root.add(walk);
        const rail = box(root, .22, .18, CHUNK_LENGTH, curb, x + edge * 1.45, .05, -100, false);
        rail.userData.worldAsset = 'sidewalk-curb';
      }
    }
    for (const z of [-38, -98, -158]) {
      const cross = new T.Mesh(new T.PlaneGeometry(210, 9), asphalt);
      cross.rotation.x = -Math.PI / 2; cross.position.set(0, -.025, z); root.add(cross);
      for (let x = -95; x < 100; x += 13) {
        box(root, 5.5, .035, .45, curb, x, .012, z, false);
      }
    }
    // Irregular water films span carriageways and sidewalk edges in one instanced batch.
    const puddleCount=26,puddleMesh=new T.InstancedMesh(new T.CircleGeometry(1,16),districtPuddleMaterial,puddleCount),puddleDummy=new T.Object3D();
    puddleMesh.name='DistrictWetRoadAndSidewalkPuddles';puddleMesh.visible=districtPuddleMaterial.opacity>.035;
    for(let p=0;p<puddleCount;p++){
      const side=p%2===0?-1:1,sidewalkPatch=p%5===0;
      const x=side*(sidewalkPatch?45.5+random()*13:48+random()*8),z=-184+random()*166;
      puddleDummy.position.set(x,sidewalkPatch?-.006:-.026,z);
      puddleDummy.rotation.set(-Math.PI/2,0,random()*Math.PI);
      puddleDummy.scale.set(.65+random()*2.4,.35+random()*1.2,1);puddleDummy.updateMatrix();puddleMesh.setMatrixAt(p,puddleDummy.matrix);
    }
    puddleMesh.instanceMatrix.setUsage(T.StaticDrawUsage);puddleMesh.instanceMatrix.needsUpdate=true;root.add(puddleMesh);districtPuddleMeshes.push(puddleMesh);

    // Dense but bounded city blocks on both sides of the main expressway.
    for (let side = -1; side <= 1; side += 2) {
      for (let b = 0; b < 10; b++) {
        const x = side * (30 + random() * 74);
        const z = -10 - random() * 180;
        makeTower(root, random, district, x, z, district.id === 'asakusa');
      }
      // Human-scale mid-rise blocks fill the gaps between major towers and the road.
      // They reuse the same facade atlases, shared geometry and distance LOD tiers.
      for (let b = 0; b < 2; b++) {
        const x = side * (24 + random() * 17);
        const z = -34 - b * 76 - random() * 16;
        makeTower(root, random, district, x, z, district.id === 'asakusa', .62);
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
        const roof = new T.Mesh(new T.ConeGeometry(width * .78, 2.2, 4), new T.MeshStandardMaterial({ color: 0x272b36, metalness: .55, roughness: .42 }));
        roof.rotation.y = Math.PI / 4; roof.position.y = 4 + floor * 3.3; pagoda.add(roof);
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
      for(const z of [-32,-82,-132,-172])makeTorii(root,68,z,.95);const pagoda=new T.Group();pagoda.position.set(-76,0,-104);for(let floor=0;floor<5;floor++){const width=15-floor*2.2;box(pagoda,width,2.6,width,floor%2?concrete:new T.MeshStandardMaterial({color:0x9b3038,roughness:.68}),0,2+floor*3,0);const roof=new T.Mesh(new T.ConeGeometry(width*.78,2.2,4),new T.MeshStandardMaterial({color:0x292c35,metalness:.42,roughness:.46}));roof.rotation.y=Math.PI/4;roof.position.y=3.7+floor*3;pagoda.add(roof)}root.add(pagoda);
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
  function scheduleDistrictLoad() {
    if (districtLoadScheduled || districtLoadCursor >= districts.length) return;
    districtLoadScheduled = true;
    const run = () => {
      districtLoadScheduled = false;
      const index = districtLoadCursor++;
      try {
        buildDistrict(districts[index], index);
        districtLoadsCompleted++;
        updateChunkVisibility();
      } catch (error) {
        console.error('Tokyo district asset load failed:', districts[index]?.id, error);
        districtLoadCursor--;
        // Retry on a later idle slice rather than leaving the district permanently absent.
        if (typeof requestIdleCallback === 'function') requestIdleCallback(scheduleDistrictLoad,{timeout:500});
        else setTimeout(scheduleDistrictLoad,80);
        return;
      }
      scheduleDistrictLoad();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run,{timeout:32});
    else setTimeout(run,16);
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
    for (const chunk of chunks) {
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
    const visibleDistricts=[],preloadDistricts=[];for(const chunk of chunks){if(chunk.loaded&&chunk.streamingVisible)visibleDistricts.push(chunk.district.id);const center=chunk.root.position.z-CHUNK_LENGTH*.5;if(chunk.loaded&&streamingEnabled&&Math.abs(center-streamingPlayerZ)<=STREAM_RADIUS+CHUNK_LENGTH*1.5)preloadDistricts.push(chunk.district.id)}districtAssetStreamer.update({x:0,z:streamingPlayerZ},visibleDistricts,preloadDistricts);
    lastVisibilityRefreshMs = performance.now() - visibilityStart;
    maxVisibilityRefreshMs = Math.max(maxVisibilityRefreshMs, lastVisibilityRefreshMs);
    if (isTransition) { lastTransitionMs = lastVisibilityRefreshMs; maxTransitionMs = Math.max(maxTransitionMs, lastTransitionMs); }
    return visibleChunks;
  }

  function setWeather(wetness=0,raining=false){
    const wet=T.MathUtils.clamp(Number(wetness)||0,0,1);
    asphalt.roughness=T.MathUtils.lerp(.97,.34,wet);asphalt.metalness=.015+wet*.075;asphalt.clearcoat=T.MathUtils.lerp(.025,.88,wet);asphalt.clearcoatRoughness=T.MathUtils.lerp(.42,.055,wet);asphalt.envMapIntensity=.8+wet*1.75;
    sidewalk.roughness=T.MathUtils.lerp(.94,.42,wet);sidewalk.clearcoat=T.MathUtils.lerp(.02,.48,wet);
    sidewalk.clearcoatRoughness=T.MathUtils.lerp(.4,.11,wet);sidewalk.envMapIntensity=.62+wet*1.35;
    glass.envMapIntensity=3.1+wet*.85;shopGlass.envMapIntensity=3.5+wet*1.05;
    districtPuddleMaterial.opacity=wet*(raining?.3:.19);districtPuddleMaterial.envMapIntensity=1.5+wet*3.0;
    for(const mesh of districtPuddleMeshes)mesh.visible=wet>.035;
  }
  function setActive(active, playerZ = 0) {
    streamingEnabled = !!active;
    streamingPlayerZ = Number.isFinite(playerZ) ? playerZ : 0;
    return updateChunkVisibility();
  }

  function update(travel, playerZ = streamingPlayerZ) {
    const delta = Number.isFinite(travel) ? travel : 0;
    distanceTravelled += Math.max(0, delta);
    streamingPlayerZ = Number.isFinite(playerZ) ? playerZ : streamingPlayerZ;
    // Animate only pedestrians belonging to currently visible streamed chunks.
    // Limb pivots share their geometry/materials and do not allocate per-frame objects.
    const gaitTime=performance.now()*.001;
    for(const chunk of chunks){
      if(!chunk.root.visible)continue;
      for(const actor of chunk.root.userData.ambientPedestrianActors||[]){
        const gait=actor.userData.gait;if(!gait)continue;
        const phase=gaitTime*2.35+(actor.userData.gaitPhase||0);
        const swing=Math.sin(phase)*.34;
        gait.legs[0].rotation.x=swing;gait.legs[1].rotation.x=-swing;
        gait.arms[0].rotation.x=-swing*.72;gait.arms[1].rotation.x=swing*.72;
        actor.position.y=.025+Math.abs(Math.sin(phase*2))*.025;
      }
    }
    if (Math.abs(delta) < 1e-6) return;
    let recycled = false;
    for (const chunk of chunks) {
      chunk.root.position.z += delta;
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
    diagnostics: () => ({ districtAssets:districtAssetStreamer.diagnostics(), districtCount: districts.length, cityChunks: chunks.length, loadedChunks:districtLoadsCompleted, pendingDistrictLoads:districts.length-districtLoadsCompleted, asyncDistrictLoading:true, buildingLodMeshes:buildingLods.length,buildingMeshes:buildingLods.length,buildingDensityPerChunk:Number((buildingLods.length/Math.max(1,chunks.length)).toFixed(1)),buildingDensityTargetPerChunk:24,buildingLodTiers:{high:buildingLods.filter(l=>l.tier==='high').length,medium:buildingLods.filter(l=>l.tier==='medium').length,low:buildingLods.filter(l=>l.tier==='low').length}, visibleChunks: chunks.filter(c=>c.root.visible).length, streamingEnabled, streamRadius: STREAM_RADIUS, streamingHysteresisMeters:STREAM_HYSTERESIS, visibilityRefreshes, recycledChunkCount, districtTransitionCount, lastVisibilityRefreshMs:Number(lastVisibilityRefreshMs.toFixed(2)), maxVisibilityRefreshMs:Number(maxVisibilityRefreshMs.toFixed(2)), lastTransitionMs:Number(lastTransitionMs.toFixed(2)), maxTransitionMs:Number(maxTransitionMs.toFixed(2)), districtNames: districts.map(d => d.name), asphaltTexture:true, asphaltCracks:true, asphaltBumpMap:true, streetLevel: chunks.reduce((a,c)=>{const d=c.root.userData.streetDetail||{};for(const k of ['storefronts','vendingMachines','streetLamps','crosswalks','parkedCars','ambientPedestrians'])a[k]=(a[k]||0)+(d[k]||0);return a;},{}), urbanDistricts: chunks.filter(c=>c.root.userData.streetDetail?.storefronts>0).length, districtPuddleBatches:districtPuddleMeshes.length,districtPuddleInstances:districtPuddleMeshes.length*26,wetReflectiveSidewalk:true,wetReflectiveStorefrontGlass:true,pbrSurfaceSet:!!surfaceTextures, sharedPbrAtlasReuse:!!(surfaceTextures?.asphaltColor&&surfaceTextures?.concreteColor), softwareLod:!!options.softwareRenderer })
  };
}
