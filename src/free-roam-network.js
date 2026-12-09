import * as THREE from 'three';
import { sweptCircleIntersectsAabb } from './swept-collision.js';

/**
 * Bounded, data-driven 15x15 Tokyo street grid for free-roam driving.
 * Geometry is instanced (buildings, road paint and street lights) to keep
 * draw calls predictable on mobile GPUs. Coordinates are world metres.
 */
export function createFreeRoamNetwork(T, scene, { mobile = false, surfaceTextures = null, terrainCollision = null, terrainId = 'tokyo-city-ground' } = {}) {
  const root = new T.Group();
  root.name = 'TokyoFreeRoamStreetGrid';
  const ownedTextures = new Set();
  let disposed = false;
  scene.add(root);
  const spacing = 70;
  const half = 700;
  const roadWidth = 28;
  const axes = Array.from({ length: 21 }, (_, i) => -half + i * spacing);
  const cityGroundMaterial = new T.MeshStandardMaterial({ color: 0x101722, map:surfaceTextures?.concreteColor||null, normalMap:surfaceTextures?.concreteNormal||null, normalScale:new T.Vector2(.34,.34), roughnessMap:surfaceTextures?.concreteRoughness||null, roughness:.98 });
  const terrainWidth=153,terrainSpacing=10,terrainHeights=new Float32Array(terrainWidth*terrainWidth);
  const terrainGeometry=new T.PlaneGeometry(1520,1520,terrainWidth-1,terrainWidth-1);
  const terrainPositions=terrainGeometry.attributes.position;
  for(let iz=0;iz<terrainWidth;iz++)for(let ix=0;ix<terrainWidth;ix++){
    const x=-760+ix*terrainSpacing,z=-760+iz*terrainSpacing;
    const edgeFade=Math.min(1,Math.max(0,(Math.max(Math.abs(x),Math.abs(z))-470)/260));
    const height=-.14+Math.sin(x*.006)*Math.cos(z*.005)*.018*edgeFade+Math.sin((x+z)*.013)*.004*edgeFade;
    const index=iz*terrainWidth+ix;terrainHeights[index]=height;terrainPositions.setZ(index,height);
  }
  terrainGeometry.computeVertexNormals();
  terrainGeometry.computeBoundingSphere();
  const removeTerrainHeightfield=terrainCollision?.addHeightfield?.(terrainId,{originX:-760,originZ:-760,spacing:terrainSpacing,width:terrainWidth,height:terrainWidth,heights:terrainHeights,surface:'city-ground',grips:null});
  const cityGround = new T.Mesh(terrainGeometry, cityGroundMaterial);
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.y = 0;
  cityGround.receiveShadow = true;
  root.add(cityGround);
  // Tileable asphalt atlas with aggregate grain, branching cracks, faded wheel paths and old sealant patches.
  function makeRoadTexture(seed, bump = false) {
    const canvas = document.createElement('canvas'); canvas.width = mobile?512:1024; canvas.height = mobile?512:1024;
    const ctx = canvas.getContext('2d');ctx.scale(canvas.width/1024,canvas.height/1024); let state = seed >>> 0;
    const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
    const base = bump ? 142 : 55;
    ctx.fillStyle = `rgb(${base},${base},${base})`; ctx.fillRect(0,0,1024,1024);
    for (let i=0;i<(mobile?30000:72000);i++) { const v = bump ? 90+rand()*90 : 22+rand()*32; ctx.fillStyle = `rgba(${v|0},${v|0},${v|0},.24)`; ctx.fillRect(rand()*1024,rand()*1024,.7+rand()*2,.7+rand()*2); }
    for (let i=0;i<52;i++) { const x=rand()*1024,y=rand()*1024,rx=12+rand()*46,ry=7+rand()*22; ctx.fillStyle=bump?'rgba(145,145,145,.42)':'rgba(12,15,19,.32)';ctx.beginPath();ctx.ellipse(x,y,rx,ry,rand()*Math.PI,0,Math.PI*2);ctx.fill();ctx.strokeStyle=bump?'rgba(75,75,75,.28)':'rgba(118,124,129,.20)';ctx.lineWidth=1+rand()*2;ctx.stroke(); }
    for (let i=0;i<64;i++) { let x=rand()*1024,y=rand()*1024;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<6+rand()*8;j++){x+=(rand()-.5)*22;y+=4+rand()*13;ctx.lineTo(x,y);if(j===3&&rand()>.5){ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*25,y+14);ctx.moveTo(x,y)}}ctx.strokeStyle=bump?'rgba(35,35,35,.7)':'rgba(7,9,12,.72)';ctx.lineWidth=bump?2:1.3;ctx.stroke(); }
    if(!bump){
      // Fine mineral aggregate, worn tire tracks and irregular water-darkened patches.
      for(let i=0;i<(mobile?42000:104000);i++){const v=24+rand()*42;ctx.fillStyle=`rgba(${v|0},${v|0},${v|0},.18)`;ctx.fillRect(rand()*1024,rand()*1024,.45+rand()*1.1,.45+rand()*1.1)}
      for(let i=0;i<42;i++){const y=rand()*1024;ctx.strokeStyle='rgba(8,12,17,.22)';ctx.lineWidth=3+rand()*8;ctx.beginPath();ctx.moveTo(0,y);ctx.bezierCurveTo(150,y+(rand()-.5)*18,350,y+(rand()-.5)*18,1024,y+(rand()-.5)*12);ctx.stroke()}
      for(let i=0;i<24;i++){const x=rand()*1024,y=rand()*1024;ctx.fillStyle='rgba(4,12,20,.22)';ctx.beginPath();ctx.ellipse(x,y,10+rand()*34,3+rand()*9,rand()*Math.PI,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(177,199,211,.13)';ctx.lineWidth=1;ctx.stroke()}
    }
    const texture = new T.CanvasTexture(canvas); texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.colorSpace=bump?T.NoColorSpace:T.SRGBColorSpace;texture.anisotropy=4;texture.repeat.set(42,42);texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;ownedTextures.add(texture);return texture;
  }
  // Prefer the shared PBR atlas: avoid generating duplicate 1024px asphalt color/bump
  // canvases for the free-roam grid when the central surface library is available.
  const roadColorMap=surfaceTextures?.asphaltColor||makeRoadTexture(4817);
  const roadBumpMap=surfaceTextures?.asphaltNormal?null:makeRoadTexture(9143,true);
  const roadMat = new T.MeshPhysicalMaterial({ color: 0xffffff, map:roadColorMap, bumpMap:roadBumpMap, bumpScale:.12, normalMap:surfaceTextures?.asphaltNormal||null, normalScale:new T.Vector2(.42,.42), roughnessMap:surfaceTextures?.asphaltRoughness||null, roughness:.92, metalness:.035, clearcoat:.08, clearcoatRoughness:.42, envMapIntensity:.85 });
  const roadEdgeMat = new T.MeshBasicMaterial({color:0xb8c5d2,transparent:true,opacity:.48});
  const laneDashMat = new T.MeshBasicMaterial({color:0xe6edf4,transparent:true,opacity:.72});
  function makeSidewalkAtlas(seed,bump=false){
    const c=document.createElement('canvas');c.width=c.height=mobile?512:1024;const ctx=c.getContext('2d');ctx.scale(c.width/1024,c.height/1024);let state=seed>>>0;const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
    const base=bump?145:88;ctx.fillStyle='rgb('+base+','+base+','+base+')';ctx.fillRect(0,0,1024,1024);
    for(let i=0;i<(mobile?22000:50000);i++){const v=bump?90+rand()*95:54+rand()*62;ctx.fillStyle='rgba('+v+','+v+','+v+','+(bump?.2:.16)+')';ctx.fillRect(rand()*1024,rand()*1024,.5+rand()*2,.5+rand()*2)}
    for(let y=0;y<=1024;y+=128){ctx.fillStyle=bump?'rgba(28,28,28,.6)':'rgba(20,27,35,.28)';ctx.fillRect(0,y,1024,3)}
    for(let x=0;x<=1024;x+=256){ctx.fillStyle=bump?'rgba(40,40,40,.48)':'rgba(18,24,31,.22)';ctx.fillRect(x,0,3,1024)}
    for(let i=0;i<60;i++){const x=rand()*1024,y=rand()*1024;ctx.strokeStyle=bump?'rgba(35,35,35,.55)':'rgba(24,31,38,.3)';ctx.lineWidth=bump?2:1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*36,y+12+rand()*70);ctx.stroke()}
    const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=bump?T.NoColorSpace:T.SRGBColorSpace;t.repeat.set(6,6);t.anisotropy=mobile?2:8;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;ownedTextures.add(t);return t;
  }
  // Reuse shared concrete atlases instead of allocating another pair of 1024px canvases.
  const sidewalkColorMap=surfaceTextures?.concreteColor||makeSidewalkAtlas(8141);
  const sidewalkBumpMap=surfaceTextures?.concreteNormal?null:makeSidewalkAtlas(8142,true);
  const sidewalkMat = new T.MeshStandardMaterial({color:0xffffff,map:sidewalkColorMap,bumpMap:sidewalkBumpMap,bumpScale:.055,normalMap:surfaceTextures?.concreteNormal||null,normalScale:new T.Vector2(.2,.2),roughnessMap:surfaceTextures?.concreteRoughness||null,roughness:.92});
  const curbMat = new T.MeshStandardMaterial({ color: 0xa1a8b2, map:surfaceTextures?.concreteColor||null, normalMap:surfaceTextures?.concreteNormal||null, normalScale:new T.Vector2(.18,.18), roughnessMap:surfaceTextures?.concreteRoughness||null, roughness:.82 });
  const lineMat = new T.MeshBasicMaterial({ color: 0xe7e8e8 });
  const lampMat = new T.MeshStandardMaterial({ color: 0x3b4654, metalness: .75, roughness: .34 });
  const lampGlow = new T.MeshBasicMaterial({ color: 0xffd9a0 });
  const buildingMats = [
    new T.MeshPhysicalMaterial({ color: 0x596477, roughness: .22, metalness: .34, clearcoat: .72, clearcoatRoughness: .12, envMapIntensity: 1.35 }),
    new T.MeshStandardMaterial({ color: 0x454b5b, roughness: .74, metalness: .2 }),
    new T.MeshStandardMaterial({ color: 0x66534f, roughness: .78, metalness: .12 })
  ];

  // Asphalt ribbons are instanced by orientation: 42 street meshes become two draw calls.
  const roadAcross=new T.InstancedMesh(new T.PlaneGeometry(1500,roadWidth),roadMat,axes.length);
  const roadAlong=new T.InstancedMesh(new T.PlaneGeometry(roadWidth,1500),roadMat,axes.length);
  const roadDummy=new T.Object3D();
  for(let i=0;i<axes.length;i++){
    roadDummy.position.set(0,.012,axes[i]);roadDummy.rotation.set(-Math.PI/2,0,0);roadDummy.updateMatrix();roadAcross.setMatrixAt(i,roadDummy.matrix);
    roadDummy.position.set(axes[i],.014,0);roadDummy.rotation.set(-Math.PI/2,0,0);roadDummy.updateMatrix();roadAlong.setMatrixAt(i,roadDummy.matrix);
  }
  for(const mesh of [roadAcross,roadAlong]){mesh.instanceMatrix.setUsage(T.StaticDrawUsage);mesh.instanceMatrix.needsUpdate=true;mesh.receiveShadow=true;mesh.frustumCulled=false;root.add(mesh)}
  
  //  // Continuous edge guides remain lightweight; the thousands of lane dashes are instanced.
  const dashPerStreet=Math.ceil(1440/34),laneDashInstanceCount=axes.length*dashPerStreet;
  const dashAcross=new T.InstancedMesh(new T.PlaneGeometry(9,.18),laneDashMat,laneDashInstanceCount);
  const dashAlong=new T.InstancedMesh(new T.PlaneGeometry(.18,9),laneDashMat,laneDashInstanceCount);
  const dashDummy=new T.Object3D();let acrossIndex=0,alongIndex=0;
  dashAcross.frustumCulled=false;dashAlong.frustumCulled=false;
  const edgeAcross=new T.InstancedMesh(new T.PlaneGeometry(1500,.16),roadEdgeMat,axes.length*2);
  const edgeAlong=new T.InstancedMesh(new T.PlaneGeometry(.16,1500),roadEdgeMat,axes.length*2);
  let edgeAcrossIndex=0,edgeAlongIndex=0;
  for(const z of axes){
    for(const side of [-1,1]){dashDummy.position.set(0,.045,z+side*(roadWidth*.5-1.05));dashDummy.rotation.set(-Math.PI/2,0,0);dashDummy.updateMatrix();edgeAcross.setMatrixAt(edgeAcrossIndex++,dashDummy.matrix)}
    for(let x=-720;x<720;x+=34){dashDummy.position.set(x,.047,z);dashDummy.rotation.set(-Math.PI/2,0,0);dashDummy.updateMatrix();dashAcross.setMatrixAt(acrossIndex++,dashDummy.matrix)}
  }
  for(const x of axes){
    for(const side of [-1,1]){dashDummy.position.set(x+side*(roadWidth*.5-1.05),.046,0);dashDummy.rotation.set(-Math.PI/2,0,0);dashDummy.updateMatrix();edgeAlong.setMatrixAt(edgeAlongIndex++,dashDummy.matrix)}
    for(let z=-720;z<720;z+=34){dashDummy.position.set(x,.048,z);dashDummy.rotation.set(-Math.PI/2,0,0);dashDummy.updateMatrix();dashAlong.setMatrixAt(alongIndex++,dashDummy.matrix)}
  }
  for(const mesh of [edgeAcross,edgeAlong,dashAcross,dashAlong]){mesh.instanceMatrix.setUsage(T.StaticDrawUsage);mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;root.add(mesh)}
  edgeAcross.name='InstancedCrossStreetEdgeGuides';edgeAlong.name='InstancedLongStreetEdgeGuides';
  dashAcross.name='InstancedCrossStreetLaneDashes';dashAlong.name='InstancedLongStreetLaneDashes';

  // Broken puddle films sit just above the asphalt and catch the scene environment.
  // They fade in with rain/wetness and are batched to one draw call.
  // A single tileable ripple normal map gives puddles broken, water-like highlights
  // without adding per-puddle geometry or another draw call.
  const rippleCanvas=document.createElement('canvas');rippleCanvas.width=rippleCanvas.height=128;
  const rippleContext=rippleCanvas.getContext('2d'),rippleImage=rippleContext.createImageData(128,128);
  const rippleHeight=(x,y)=>Math.sin(x*.17+Math.sin(y*.075)*1.8)*.55+Math.cos(y*.14+x*.035)*.32;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const i=(y*128+x)*4,nx=-(rippleHeight(x+1,y)-rippleHeight(x-1,y))*34,ny=-(rippleHeight(x,y+1)-rippleHeight(x,y-1))*34,nz=255,len=Math.hypot(nx,ny,nz);
    rippleImage.data[i]=128+nx/len*127;rippleImage.data[i+1]=128+ny/len*127;rippleImage.data[i+2]=128+nz/len*127;rippleImage.data[i+3]=255;
  }
  rippleContext.putImageData(rippleImage,0,0);
  const puddleNormalMap=new T.CanvasTexture(rippleCanvas);puddleNormalMap.colorSpace=T.NoColorSpace;
  puddleNormalMap.wrapS=puddleNormalMap.wrapT=T.RepeatWrapping;puddleNormalMap.repeat.set(2,2);
  puddleNormalMap.anisotropy=mobile?2:6;ownedTextures.add(puddleNormalMap);
  const puddleMaterial = new T.MeshPhysicalMaterial({
    color:0x91a9ba, metalness:.025, roughness:.14, normalMap:puddleNormalMap,
    normalScale:new T.Vector2(.22,.22), clearcoat:.98, clearcoatRoughness:.035,
    envMapIntensity:2.9, transparent:true, opacity:0,
    depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1
  });
  const puddleCount = mobile ? 180 : 520;
  const puddles = new T.InstancedMesh(new T.CircleGeometry(1,16),puddleMaterial,puddleCount);
  puddles.name='WetAsphaltPuddleReflections';
  const puddleDummy=new T.Object3D();
  let puddleSeed=0x5a17cafe;
  const puddleRand=()=>{puddleSeed=(puddleSeed*1664525+1013904223)>>>0;return puddleSeed/4294967296};
  for(let i=0;i<puddleCount;i++){
    const axis=axes[Math.floor(puddleRand()*axes.length)];
    const along=(puddleRand()-.5)*1390;
    const lateral=(puddleRand()-.5)*roadWidth*.62;
    const horizontal=puddleRand()>.5;
    puddleDummy.position.set(horizontal?along:axis+lateral,.024,horizontal?axis+lateral:along);
    puddleDummy.rotation.set(-Math.PI/2,0,puddleRand()*Math.PI);
    puddleDummy.scale.set(.7+puddleRand()*2.8,.16+puddleRand()*.48,1);
    puddleDummy.updateMatrix();puddles.setMatrixAt(i,puddleDummy.matrix);
    const tint=new T.Color(0x9ab1c1).lerp(new T.Color(0x4b6578),puddleRand()*.34);
    puddles.setColorAt(i,tint);
  }
  puddles.instanceMatrix.setUsage(T.StaticDrawUsage);
  puddles.instanceMatrix.needsUpdate=true;
  puddles.frustumCulled=false;
  root.add(puddles);

  // Sidewalk and curb ribbons are instanced in two orientations, not 168 separate meshes.
  const walkAcross=new T.InstancedMesh(new T.PlaneGeometry(1500,3.8),sidewalkMat,axes.length*2);
  const walkAlong=new T.InstancedMesh(new T.PlaneGeometry(3.8,1500),sidewalkMat,axes.length*2);
  const curbAcross=new T.InstancedMesh(new T.BoxGeometry(1500,.18,.28),curbMat,axes.length*2);
  const curbAlong=new T.InstancedMesh(new T.BoxGeometry(.28,.18,1500),curbMat,axes.length*2);
  let walkAcrossIndex=0,walkAlongIndex=0,curbAcrossIndex=0,curbAlongIndex=0;
  const walkDummy=new T.Object3D();
  for(const z of axes)for(const side of [-1,1]){
    walkDummy.position.set(0,.025,z+side*14.5);walkDummy.rotation.set(-Math.PI/2,0,0);walkDummy.updateMatrix();walkAcross.setMatrixAt(walkAcrossIndex++,walkDummy.matrix);
    walkDummy.position.set(0,.11,z+side*12.9);walkDummy.rotation.set(0,0,0);walkDummy.updateMatrix();curbAcross.setMatrixAt(curbAcrossIndex++,walkDummy.matrix);
  }
  for(const x of axes)for(const side of [-1,1]){
    walkDummy.position.set(x+side*14.5,.027,0);walkDummy.rotation.set(-Math.PI/2,0,0);walkDummy.updateMatrix();walkAlong.setMatrixAt(walkAlongIndex++,walkDummy.matrix);
    walkDummy.position.set(x+side*12.9,.11,0);walkDummy.rotation.set(0,0,0);walkDummy.updateMatrix();curbAlong.setMatrixAt(curbAlongIndex++,walkDummy.matrix);
  }
  for(const mesh of [walkAcross,walkAlong,curbAcross,curbAlong]){mesh.instanceMatrix.setUsage(T.StaticDrawUsage);mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;root.add(mesh)}

  // Lane dividers and zebra crossings share instanced geometry.
  const dashGeometry = new T.BoxGeometry(5.2, .025, .16);
  const dashCount = axes.length * 4 * 25;
  const dashes = new T.InstancedMesh(dashGeometry, lineMat, dashCount);
  const dummy = new T.Object3D();
  let dashIndex = 0;
  for (const z of axes) for (const lane of [-1, 1]) for (let i = 0; i < 25; i++) {
    dummy.position.set(-600 + i * 50, .04, z + lane * 4.4);
    dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    dashes.setMatrixAt(dashIndex++, dummy.matrix);
  }
  for (const x of axes) for (const lane of [-1, 1]) for (let i = 0; i < 25; i++) {
    dummy.position.set(x + lane * 4.4, .04, -600 + i * 50);
    dummy.rotation.set(0, Math.PI / 2, 0); dummy.updateMatrix();
    dashes.setMatrixAt(dashIndex++, dummy.matrix);
  }
  dashes.instanceMatrix.setUsage(T.StaticDrawUsage);
  dashes.instanceMatrix.needsUpdate = true;
  root.add(dashes);

  const crossGeo = new T.BoxGeometry(2.7, .035, .38);
  const crossCount = axes.length * axes.length * 4 * 5;
  const crossings = new T.InstancedMesh(crossGeo, lineMat, crossCount);
  let crossIndex = 0;
  for (const x of axes) for (const z of axes) {
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      dummy.position.set(x + side * (12.1 + i * .72), .052, z + 0);
      dummy.rotation.y = Math.PI / 2; dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      crossings.setMatrixAt(crossIndex++, dummy.matrix);
      dummy.position.set(x, .052, z + side * (12.1 + i * .72));
      dummy.rotation.y = 0; dummy.updateMatrix();
      crossings.setMatrixAt(crossIndex++, dummy.matrix);
    }
  }
  crossings.instanceMatrix.needsUpdate = true;
  root.add(crossings);

  // PBR-inspired Tokyo facade atlas: dark curtain glass, anodized mullions,
  // floor bands and subtle window reflections instead of toy-like pixel blocks.
  const canvas = document.createElement('canvas');
  canvas.width = mobile?512:1024; canvas.height = mobile?512:1024;
  const ctx = canvas.getContext('2d');ctx.scale(canvas.width/1024,canvas.height/1024);
  const wall = ctx.createLinearGradient(0, 0, 1024, 0);
  wall.addColorStop(0, '#202b39'); wall.addColorStop(.48, '#46515c'); wall.addColorStop(1, '#1a2532');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, 1024, 1024);
  for (let floor = 0; floor < 16; floor++) {
    const y = 18 + floor * 62;
    ctx.fillStyle = floor % 4 === 0 ? 'rgba(175,190,201,.22)' : 'rgba(5,12,21,.28)';
    ctx.fillRect(0, y + 52, 1024, 8);
    for (let bay = 0; bay < 7; bay++) {
      const x = 12 + bay * 72;
      const lit = ((floor * 17 + bay * 11) % 13) > 4;
      const pane = ctx.createLinearGradient(x, y, x + 56, y + 48);
      pane.addColorStop(0, lit ? '#b7a58a' : '#101d2a');
      pane.addColorStop(.22, lit ? '#526577' : '#142536');
      pane.addColorStop(1, lit ? '#263b4e' : '#091522');
      ctx.fillStyle = pane; ctx.fillRect(x, y, 56, 48);
      ctx.fillStyle = 'rgba(210,229,241,.38)'; ctx.fillRect(x + 3, y + 3, 2, 40);
      ctx.fillStyle = 'rgba(3,9,17,.72)'; ctx.fillRect(x + 54, y, 2, 48);
      if (lit && bay % 3 === 1) { ctx.fillStyle = 'rgba(255,210,157,.18)'; ctx.fillRect(x + 5, y + 5, 45, 36); }
    }
  }
  // Vertical architectural fins and occasional service panels.
  for (let x = 4; x < 1024; x += 72) { ctx.fillStyle = 'rgba(5,12,20,.52)'; ctx.fillRect(x, 0, 5, 1024); }
  for (let y = 0; y < 1024; y += 248) { ctx.fillStyle = 'rgba(180,194,205,.2)'; ctx.fillRect(0, y, 1024, 3); }
  // Deterministic rain streaks, dusty slab edges, inset service panels and concrete freckles.
  let facadeNoise=0x71cafe;const facadeRand=()=>{facadeNoise=(facadeNoise*1664525+1013904223)>>>0;return facadeNoise/4294967296};
  for(let i=0;i<420;i++){const x=facadeRand()*1024,y=facadeRand()*1024,length=18+facadeRand()*150;ctx.fillStyle='rgba(3,8,14,'+(0.025+facadeRand()*.055)+')';ctx.fillRect(x,y,1+facadeRand()*2,length)}
  for(let i=0;i<900;i++){const x=facadeRand()*1024,y=facadeRand()*1024,r=.35+facadeRand()*1.4;ctx.fillStyle=facadeRand()>.5?'rgba(220,230,236,.08)':'rgba(0,4,10,.11)';ctx.fillRect(x,y,r,r)}
  for(let x=0;x<1024;x+=144){ctx.fillStyle='rgba(4,10,17,.24)';ctx.fillRect(x,0,2,1024);ctx.fillStyle='rgba(198,215,225,.09)';ctx.fillRect(x+3,0,1,1024)}
  ctx.fillStyle='rgba(5,11,19,.38)';ctx.fillRect(0,1004,1024,20);
  const facade = new T.CanvasTexture(canvas);
  facade.colorSpace = T.SRGBColorSpace;
  facade.magFilter = T.LinearFilter;
  facade.minFilter = T.LinearMipmapLinearFilter;
  facade.generateMipmaps = true;
  facade.anisotropy = mobile ? 2 : 8;
  ownedTextures.add(facade);
  // Three distinct facade families share the same compact PBR atlas library:
  // curtain-wall glazing, weathered concrete and brick. This avoids a single
  // repeated glass texture across every building while keeping texture memory bounded.
  buildingMats.forEach((mat,index) => {
    mat.map=index===1?(surfaceTextures?.concreteColor||facade):index===2?(surfaceTextures?.brickColor||facade):facade;
    mat.normalMap=index===2?(surfaceTextures?.brickNormal||null):(index===1?(surfaceTextures?.concreteNormal||null):null);
    mat.normalScale.set(index===2?.24:.16,index===2?.24:.16);
    mat.roughnessMap=index===0?null:(index===2?(surfaceTextures?.brickRoughness||null):(surfaceTextures?.concreteRoughness||null));
    mat.roughness=index===0?.7:index===1?.94:.82;
    if(index===0){mat.roughness=.22;mat.metalness=.34;mat.clearcoat=.72;mat.clearcoatRoughness=.12;mat.envMapIntensity=1.35;}
    mat.needsUpdate=true;
  });

  // Soft radiused corners and a shallow roof bevel give the skyline a
  // contemporary architectural profile while retaining instanced rendering.
  const footprint = new T.Shape();
  footprint.moveTo(-.46, -.5); footprint.lineTo(.46, -.5);
  footprint.quadraticCurveTo(.5, -.5, .5, -.44); footprint.lineTo(.5, .44);
  footprint.quadraticCurveTo(.5, .5, .44, .5); footprint.lineTo(-.44, .5);
  footprint.quadraticCurveTo(-.5, .5, -.5, .44); footprint.lineTo(-.5, -.44);
  footprint.quadraticCurveTo(-.5, -.5, -.46, -.5);
  const buildingGeometry = new T.ExtrudeGeometry(footprint, {
    depth: 1, steps: 1, bevelEnabled: true, bevelSegments: 3,
    bevelSize: .025, bevelThickness: .025, curveSegments: 5
  });
  buildingGeometry.translate(0, 0, -.5);
  buildingGeometry.computeVertexNormals();
  const buildings = buildingMats.map((mat, i) => {
    const mesh = new T.InstancedMesh(buildingGeometry, mat, 600);
    mesh.name = 'TokyoBlockBuildings_' + i;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  });
  const rng = (seed) => { let n = seed >>> 0; return () => ((n = (n * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const random = rng(20261206);
  const counts = [0, 0, 0];
  const buildingInstances = [[], [], []];
  const solidBounds = [];
  for (let gx = 0; gx < 20; gx++) for (let gz = 0; gz < 20; gz++) {
    const blockX = -half + spacing * .5 + gx * spacing;
    const blockZ = -half + spacing * .5 + gz * spacing;
    for (let b = 0; b < 4; b++) {
      const x = blockX + (b % 2 ? 9 : -9) + (random() - .5) * 2;
      const z = blockZ + (b > 1 ? -9 : 9) + (random() - .5) * 2;
      const w = 14 + random() * 2;
      const d = 14 + random() * 2;
      const h = 13 + random() * (b ? 45 : 27);
      const group = Math.floor(random() * buildingMats.length);
      // A little yaw variation prevents the blocks from reading as a rigid grid.
      dummy.position.set(x, h / 2, z);
      dummy.rotation.set(0, (random() - .5) * .12, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      buildingInstances[group].push({ matrix: dummy.matrix.clone(), x, z });
      counts[group]++;
      solidBounds.push({ minX: x - w * .5 - .6, maxX: x + w * .5 + .6, minZ: z - d * .5 - .6, maxZ: z + d * .5 + .6 });
    }
  }
  buildings.forEach((mesh, i) => {
    mesh.count = counts[i];
    // LOD changes update these transforms occasionally; mark their buffer as dynamic.
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceMatrix.needsUpdate = true;
  });
  const totalBuildingCount = counts.reduce((sum, n) => sum + n, 0);
  // Static building collision buckets: each AABB is inserted into every 70 m cell
  // it overlaps, so collision checks only inspect the player's local block.
  const buildingSpatialBuckets=Array.from({length:axes.length*axes.length},()=>[]);
  const buildingCell=(value)=>T.MathUtils.clamp(Math.floor((value+half)/spacing),0,axes.length-1);
  for(const bounds of solidBounds){
    const minX=buildingCell(bounds.minX),maxX=buildingCell(bounds.maxX);
    const minZ=buildingCell(bounds.minZ),maxZ=buildingCell(bounds.maxZ);
    for(let gx=minX;gx<=maxX;gx++)for(let gz=minZ;gz<=maxZ;gz++)buildingSpatialBuckets[gx*axes.length+gz].push(bounds);
  }
  let buildingSpatialCandidateChecks=0,crowdSpatialCandidateChecks=0;
  let lastLodX=Infinity,lastLodZ=Infinity,lastLodBudget=-1;
  function updateLod(playerX = 0, playerZ = 0, maxVisible = totalBuildingCount) {
    const budget=Math.max(12,Math.min(totalBuildingCount,maxVisible));
    const dxPlayer=playerX-lastLodX,dzPlayer=playerZ-lastLodZ;
    if(budget===lastLodBudget&&dxPlayer*dxPlayer+dzPlayer*dzPlayer<24*24)return;
    lastLodX=playerX;lastLodZ=playerZ;lastLodBudget=budget;
    // A radial cutoff avoids sorting all 1,600 buildings every half-second.
    const radius=budget>=totalBuildingCount?Infinity:Math.sqrt(budget/totalBuildingCount)*half*1.55;
    const radiusSq=radius*radius,perMaterial=[[],[],[]];
    for(let group=0;group<buildingInstances.length;group++){
      for(const record of buildingInstances[group]){
        const dx=record.x-playerX,dz=record.z-playerZ;
        if(dx*dx+dz*dz<=radiusSq)perMaterial[group].push(record.matrix);
      }
    }
    buildings.forEach((mesh,group)=>{
      const matrices=perMaterial[group];mesh.count=matrices.length;
      for(let i=0;i<matrices.length;i++)mesh.setMatrixAt(i,matrices[i]);
      mesh.instanceMatrix.needsUpdate=true;
    });
  }

  // Compact street lamps: instanced poles and glowing heads on alternating corners.
  const lampPole = new T.InstancedMesh(new T.CylinderGeometry(.12, .16, 5.4, 6), lampMat, 96);
  const lampHead = new T.InstancedMesh(new T.BoxGeometry(1.15, .16, .34), lampGlow, 96);
  let lampIndex = 0;
  for (let i = 0; i < axes.length; i++) for (let j = 0; j < 4; j++) {
    const x = axes[i] + (j % 2 ? 13 : -13);
    const z = axes[(i + j) % axes.length] + (j < 2 ? 13 : -13);
    dummy.position.set(x, 2.7, z); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
    lampPole.setMatrixAt(lampIndex, dummy.matrix);
    dummy.position.set(x - 0.35, 5.35, z); dummy.updateMatrix();
    lampHead.setMatrixAt(lampIndex, dummy.matrix);
    lampIndex++;
  }
  lampPole.count = lampIndex;
  lampHead.count = lampIndex;
  lampPole.instanceMatrix.needsUpdate = true;
  lampHead.instanceMatrix.needsUpdate = true;
  // Warm pavement pools are instanced; a small number of local lights add real nearby illumination.
  const lampPoolMaterial=new T.MeshBasicMaterial({color:0xffc98b,transparent:true,opacity:.105,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
  const lampPools=new T.InstancedMesh(new T.CircleGeometry(3.4,16),lampPoolMaterial,96);
  for(let i=0;i<lampIndex;i++){
    const x=lampPole.instanceMatrix.array[i*16+12],z=lampPole.instanceMatrix.array[i*16+14];
    dummy.position.set(x,.019,z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();lampPools.setMatrixAt(i,dummy.matrix);
  }
  lampPools.count=lampIndex;lampPools.instanceMatrix.needsUpdate=true;lampPools.frustumCulled=false;
  const accentLights=[];
  for(let i=0;i<(mobile?4:8);i++){
    const light=new T.PointLight(i%2?0x54cfff:0xffb56e,mobile?1.05:1.55,26,2);
    light.position.set(axes[(i*5)%axes.length]+(i%2?13:-13),5.2,axes[(i*7+3)%axes.length]);root.add(light);accentLights.push(light);
  }
  root.add(lampPole,lampHead,lampPools);

  // Human-scale Tokyo storefront dressing, batched into a handful of instanced draws.
  // Repeated vending machines, glowing shop signs and fabric awnings make the grid read
  // as lived-in commercial streets without creating hundreds of individual meshes.
  const signCanvas=document.createElement('canvas');signCanvas.width=mobile?512:1024;signCanvas.height=mobile?256:512;
  const signCtx=signCanvas.getContext('2d');signCtx.scale(signCanvas.width/1024,signCanvas.height/512);
  const signWords=['ラーメン','居酒屋','東京','自動車','コンビニ','カフェ','焼肉','寿司'];
  const signColors=['#ff477e','#39d9ff','#ffc36a','#f1eee5','#9d7bff','#59e39c','#ff704c','#e5a6ff'];
  for(let i=0;i<8;i++){
    const col=i%4,row=Math.floor(i/4),x=col*256,y=row*256;
    signCtx.fillStyle='#101a29';signCtx.fillRect(x+5,y+5,246,118);
    signCtx.fillStyle=signColors[i];signCtx.fillRect(x+12,y+12,232,104);
    signCtx.fillStyle='#111725';signCtx.font='bold 74px sans-serif';signCtx.textAlign='center';signCtx.textBaseline='middle';signCtx.fillText(signWords[i],x+128,y+65);
    signCtx.fillStyle='rgba(255,255,255,.85)';signCtx.font='bold 18px sans-serif';signCtx.fillText('TOKYO NIGHT DISTRICT',x+128,y+101);
  }
  const signTexture=new T.CanvasTexture(signCanvas);signTexture.colorSpace=T.SRGBColorSpace;signTexture.anisotropy=mobile?2:8;signTexture.generateMipmaps=true;signTexture.minFilter=T.LinearMipmapLinearFilter;signTexture.magFilter=T.LinearFilter;ownedTextures.add(signTexture);
  const signMaterial=new T.MeshBasicMaterial({map:signTexture,toneMapped:false});
  const signCount=mobile?144:288,awningCount=mobile?96:192,vendingCount=mobile?72:144;
  const shopSigns=new T.InstancedMesh(new T.BoxGeometry(5.2,.82,.16),signMaterial,signCount);
  const awningMaterial=new T.MeshStandardMaterial({color:0xffffff,roughness:.72,metalness:.08});
  const shopAwnings=new T.InstancedMesh(new T.BoxGeometry(5.4,.14,.92),awningMaterial,awningCount);
  const vendingBodyMaterial=new T.MeshStandardMaterial({color:0xdce5ec,metalness:.28,roughness:.38});
  const vendingFaceMaterial=new T.MeshBasicMaterial({map:signTexture,toneMapped:false});
  const vendingMachines=new T.InstancedMesh(new T.BoxGeometry(.9,1.95,.72),vendingBodyMaterial,vendingCount);
  const vendingDisplays=new T.InstancedMesh(new T.PlaneGeometry(.68,1.12),vendingFaceMaterial,vendingCount);
  const shopDummy=new T.Object3D(),shopPalette=[0xff477e,0x39d9ff,0xffc36a,0x9d7bff,0x59e39c,0xff704c,0xe5a6ff,0xf1eee5];
  for(let i=0;i<signCount;i++){
    const axis=axes[(i*7)%axes.length],along=-half+35+((i*83)%(half*2-70)),side=i%2?1:-1;
    const facing=side>0?-Math.PI/2:Math.PI/2;
    shopDummy.position.set(axis+side*24,4.35,along);shopDummy.rotation.set(0,facing,0);shopDummy.scale.set(1,1,1);shopDummy.updateMatrix();shopSigns.setMatrixAt(i,shopDummy.matrix);
    shopSigns.setColorAt(i,new T.Color(shopPalette[i%shopPalette.length]));
    if(i<awningCount){
      shopDummy.position.set(axis+side*22,3.35,along);shopDummy.rotation.set(0,facing,0);shopDummy.scale.set(1,1,1);shopDummy.updateMatrix();shopAwnings.setMatrixAt(i,shopDummy.matrix);
      shopAwnings.setColorAt(i,new T.Color(i%3===0?0x9c273e:i%3===1?0x26384a:0xd9d2c6));
    }
  }
  for(let i=0;i<vendingCount;i++){
    const axis=axes[(i*11+3)%axes.length],along=-half+28+((i*97)%(half*2-56)),side=i%2?1:-1;
    const facing=side>0?-Math.PI/2:Math.PI/2;
    shopDummy.position.set(axis+side*17.5,.98,along);shopDummy.rotation.set(0,facing,0);shopDummy.scale.set(1,1,1);shopDummy.updateMatrix();vendingMachines.setMatrixAt(i,shopDummy.matrix);
    shopDummy.position.set(axis+side*17.5,1.08,along+.02);shopDummy.rotation.set(0,facing,0);shopDummy.scale.set(1,1,1);shopDummy.updateMatrix();vendingDisplays.setMatrixAt(i,shopDummy.matrix);
  }
  for(const mesh of [shopSigns,shopAwnings,vendingMachines,vendingDisplays]){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.frustumCulled=false;root.add(mesh)}

  // Dense pedestrian population: instanced body/head meshes keep the crowd to two draw calls.
  const npcCount = mobile ? 80 : 180;
  const npcBodyMat = new T.MeshStandardMaterial({color:0x7890a6,roughness:.88});
  const npcHeadMat = new T.MeshStandardMaterial({color:0xc99a78,roughness:.92});
  const npcBodyMesh = new T.InstancedMesh(new T.CapsuleGeometry(.2,.56,3,6),npcBodyMat,npcCount);
  const npcHeadMesh = new T.InstancedMesh(new T.SphereGeometry(.155,8,7),npcHeadMat,npcCount);
  const npcArmMesh = new T.InstancedMesh(new T.CapsuleGeometry(.075,.38,2,5),npcBodyMat,npcCount*2);
  const npcLegMaterial = new T.MeshStandardMaterial({color:0x202a38,roughness:.94});
  const npcLegMesh = new T.InstancedMesh(new T.CapsuleGeometry(.09,.42,2,5),npcLegMaterial,npcCount*2);
  for(const mesh of [npcBodyMesh,npcHeadMesh,npcArmMesh,npcLegMesh])mesh.castShadow=false;
  root.add(npcBodyMesh,npcHeadMesh,npcArmMesh,npcLegMesh);
  const crowd=[];
  // Rebuild a compact 12 m pedestrian spatial hash during the existing 20 Hz
  // crowd update. Typed linked lists avoid per-frame bucket/array allocations.
  const crowdCellSize=12,crowdGridSize=128,crowdCellHeads=new Int32Array(crowdGridSize*crowdGridSize);
  const crowdCellStamps=new Uint32Array(crowdGridSize*crowdGridSize),crowdNext=new Int32Array(npcCount);
  let crowdSpatialGeneration=0,crowdSpatialCells=0;
  const crowdCell=(value)=>T.MathUtils.clamp(Math.floor((value+768)/crowdCellSize),0,crowdGridSize-1);
  const outfitColors=[0x4d6e91,0x873d54,0x477d69,0xb18a4e,0x655a91,0x53606d,0x9a6048];
  for(let i=0;i<npcCount;i++){
    const axisIndex=(i*7)%axes.length,side=i%2?1:-1,vertical=i%3===0;
    const fixed=axes[axisIndex]+side*15.0;
    const start=-half+30+((i*67)% (half*2-60));
    const color=new T.Color(outfitColors[i%outfitColors.length]);
    npcBodyMesh.setColorAt(i,color);npcArmMesh.setColorAt(i*2,color);npcArmMesh.setColorAt(i*2+1,color);
    crowd.push({vertical,fixed,along:start,direction:i%2?1:-1,phase:i*.73,speed:.55+(i%5)*.12,limit:half-18});
  }
  npcBodyMesh.instanceMatrix.needsUpdate=true;
  if(npcBodyMesh.instanceColor)npcBodyMesh.instanceColor.needsUpdate=true;
  if(npcArmMesh.instanceColor)npcArmMesh.instanceColor.needsUpdate=true;
  function updateCrowd(dt,playerX=0,playerZ=0){
    const now=performance.now(),activationRadiusSq=340*340;
    let changedInstances=false;
    crowdSpatialGeneration=(crowdSpatialGeneration+1)>>>0;
    if(crowdSpatialGeneration===0){crowdCellStamps.fill(0);crowdSpatialGeneration=1}
    crowdSpatialCells=0;
    for(let i=0;i<crowd.length;i++){
      const p=crowd[i];p.along+=p.direction*p.speed*dt;
      if(p.along>p.limit||p.along< -p.limit)p.direction*=-1;
      const x=p.vertical?p.fixed:p.along,z=p.vertical?p.along:p.fixed;
      const cellX=crowdCell(x),cellZ=crowdCell(z),cellIndex=cellX*crowdGridSize+cellZ;
      if(crowdCellStamps[cellIndex]!==crowdSpatialGeneration){crowdCellStamps[cellIndex]=crowdSpatialGeneration;crowdCellHeads[cellIndex]=-1;crowdSpatialCells++}
      crowdNext[i]=crowdCellHeads[cellIndex];crowdCellHeads[cellIndex]=i;
      const sway=Math.sin(p.phase+now*.002)*.035,step=Math.sin(p.phase+now*.006)*.22;
      const dx=x-playerX,dz=z-playerZ,active=dx*dx+dz*dz<activationRadiusSq;
      // Distant pedestrians keep their route position but do not rewrite four GPU
      // instance matrices every update. Write a zero-scale transform only on cull edges.
      if(!active&&!p.renderedActive)continue;
      p.renderedActive=active;changedInstances=true;
      const yaw=p.vertical?(p.direction>0?Math.PI:0):(p.direction>0?-Math.PI/2:Math.PI/2),scale=active?1:0;
      dummy.position.set(x,active?.88:0,z);dummy.rotation.set(0,yaw,sway);dummy.scale.setScalar(scale);dummy.updateMatrix();npcBodyMesh.setMatrixAt(i,dummy.matrix);
      dummy.position.set(x,active?1.53:0,z);dummy.rotation.set(0,yaw,0);dummy.scale.setScalar(scale);dummy.updateMatrix();npcHeadMesh.setMatrixAt(i,dummy.matrix);
      for(let sideIndex=0;sideIndex<2;sideIndex++){
        const side=sideIndex===0?-1:1,slot=i*2+sideIndex;
        dummy.position.set(x+side*.24,active?.96:0,z);dummy.rotation.set(0,yaw,side*(.75+step*.45));dummy.scale.setScalar(scale);dummy.updateMatrix();npcArmMesh.setMatrixAt(slot,dummy.matrix);
        dummy.position.set(x+side*.11,active?.34:0,z);dummy.rotation.set(0,yaw,side*step);dummy.scale.setScalar(scale);dummy.updateMatrix();npcLegMesh.setMatrixAt(slot,dummy.matrix);
      }
    }
    if(changedInstances){
      npcBodyMesh.instanceMatrix.needsUpdate=true;npcHeadMesh.instanceMatrix.needsUpdate=true;
      npcArmMesh.instanceMatrix.needsUpdate=true;npcLegMesh.instanceMatrix.needsUpdate=true;
    }
  }
  updateCrowd(0);

  function nearestAxis(value) {
    return THREE.MathUtils.clamp(Math.round((value + half) / spacing), 0, axes.length - 1) * spacing - half;
  }
  let collisionQueryGeneration=0;
  function segmentDistanceSquared(px,pz,x0,z0,x1,z1){
    const dx=x1-x0,dz=z1-z0,len=dx*dx+dz*dz;
    const t=len>1e-8?T.MathUtils.clamp(((px-x0)*dx+(pz-z0)*dz)/len,0,1):0;
    const ox=px-(x0+dx*t),oz=pz-(z0+dz*t);return ox*ox+oz*oz;
  }
  function getRoadInfo(x,z,previousX=x,previousZ=z,vehicleRadius=2.8){
    const dx=Math.abs(x-nearestAxis(x)),dz=Math.abs(z-nearestAxis(z)),onRoad=dx<=roadWidth*.5||dz<=roadWidth*.5;
    const minX=Math.min(x,previousX)-vehicleRadius,maxX=Math.max(x,previousX)+vehicleRadius;
    const minZ=Math.min(z,previousZ)-vehicleRadius,maxZ=Math.max(z,previousZ)+vehicleRadius;
    const minCellX=buildingCell(minX),maxCellX=buildingCell(maxX),minCellZ=buildingCell(minZ),maxCellZ=buildingCell(maxZ);
    const generation=++collisionQueryGeneration;let building=false;
    for(let gx=minCellX;gx<=maxCellX&&!building;gx++)for(let gz=minCellZ;gz<=maxCellZ&&!building;gz++){
      const candidates=buildingSpatialBuckets[gx*axes.length+gz];buildingSpatialCandidateChecks+=candidates.length;
      for(const bounds of candidates){
        if(bounds.lastCollisionQuery===generation)continue;bounds.lastCollisionQuery=generation;
        if(sweptCircleIntersectsAabb(previousX,previousZ,x,z,bounds.minX,bounds.minZ,bounds.maxX,bounds.maxZ,vehicleRadius)){building=true;break}
      }
    }
    let pedestrian=false;const crowdRadius=1.15+vehicleRadius;
    const crowdMinX=crowdCell(Math.min(x,previousX)-crowdRadius),crowdMaxX=crowdCell(Math.max(x,previousX)+crowdRadius);
    const crowdMinZ=crowdCell(Math.min(z,previousZ)-crowdRadius),crowdMaxZ=crowdCell(Math.max(z,previousZ)+crowdRadius);
    for(let cx=crowdMinX;cx<=crowdMaxX&&!pedestrian;cx++)for(let cz=crowdMinZ;cz<=crowdMaxZ&&!pedestrian;cz++){
      const cellIndex=cx*crowdGridSize+cz;if(crowdCellStamps[cellIndex]!==crowdSpatialGeneration)continue;
      for(let i=crowdCellHeads[cellIndex];i!==-1;i=crowdNext[i]){
        crowdSpatialCandidateChecks++;const p=crowd[i],px=p.vertical?p.fixed:p.along,pz=p.vertical?p.along:p.fixed;
        if(segmentDistanceSquared(px,pz,previousX,previousZ,x,z)<crowdRadius*crowdRadius){pedestrian=true;break}
      }
    }
    const blocked=building||pedestrian,streetX=nearestAxis(x),streetZ=nearestAxis(z);
    return {onRoad,blocked,building,pedestrian,intersection:dx<=roadWidth*.5&&dz<=roadWidth*.5,street:'TOKYO GRID · '+Math.round(streetX+half)+' / '+Math.round(streetZ+half),distanceToRoad:Math.min(dx,dz)};
  }
  // Surface query shared by tire suspension, foot placement and future streamed
  // terrain collision. Heights match the rendered asphalt and city-ground meshes.
  function getSurfaceInfo(x, z) {
    const dx = Math.abs(x - nearestAxis(x));
    const dz = Math.abs(z - nearestAxis(z));
    const acrossRoad = dx <= roadWidth * .5;
    const alongRoad = dz <= roadWidth * .5;
    const onRoad = acrossRoad || alongRoad;
    const intersection = acrossRoad && alongRoad;
    const roadHeight = intersection ? .014 : acrossRoad ? .012 : alongRoad ? .014 : -.14;
    const terrainHit=terrainCollision?.sample?.(x,z);
    // A mesh ramp/bridge above asphalt takes precedence; the underlying city
    // heightfield remains the fallback off-road and never masks the road plane.
    if(terrainHit&&(!onRoad||terrainHit.height>roadHeight+.015))return {...terrainHit,onRoad:false,intersection:false,distanceToRoad:Math.min(dx,dz)};
    const height = roadHeight;
    return {
      height,
      normal: { x: 0, y: 1, z: 0 },
      grip: onRoad ? 1 : .72,
      surface: intersection ? 'asphalt-intersection' : onRoad ? 'asphalt' : 'city-ground',
      contact: true,
      onRoad,
      intersection,
      distanceToRoad: Math.min(dx, dz)
    };
  }

  function resetVehicle(vehicle) {
    vehicle.position.set(0, 0, 4);
    vehicle.rotation.set(0, 0, 0);
  }
  function dispose(){
    if(disposed)return false;
    disposed=true;
    const geometries=new Set(),materials=new Set();
    root.traverse(object=>{
      if(object.geometry)geometries.add(object.geometry);
      const list=Array.isArray(object.material)?object.material:(object.material?[object.material]:[]);
      for(const material of list)if(material)materials.add(material);
    });
    for(const material of materials)material.dispose();
    for(const geometry of geometries)geometry.dispose();
    // Collision data is a separately owned resource and must follow the render root lifecycle.
    if(typeof removeTerrainHeightfield==='function')removeTerrainHeightfield();
    // Only dispose canvases created by this network. The central PBR library is shared
    // with vehicles, roads and other districts, so its textures remain caller-owned.
    for(const texture of ownedTextures)texture.dispose();
    ownedTextures.clear();
    root.parent?.remove(root);
    root.clear();
    return true;
  }
  function setWeather(wetness=0,raining=false){
    const wet=T.MathUtils.clamp(wetness,0,1);
    roadMat.roughness=T.MathUtils.lerp(.94,.16,wet);
    roadMat.clearcoat=T.MathUtils.lerp(.08,.98,wet);
    roadMat.clearcoatRoughness=T.MathUtils.lerp(.42,.045,wet);
    roadMat.envMapIntensity=.85+wet*2.05;
    roadMat.bumpScale=T.MathUtils.lerp(.12,.055,wet);
    puddleMaterial.opacity=wet*(raining?.4:.26);
    puddleMaterial.roughness=T.MathUtils.lerp(.24,.105,wet);
    puddleMaterial.clearcoatRoughness=T.MathUtils.lerp(.09,.028,wet);
    puddleMaterial.envMapIntensity=1.25+wet*2.35;
    puddleMaterial.normalScale.setScalar(T.MathUtils.lerp(.12,.24,wet));
    puddles.visible=wet>.035;
  }

  return {
    root, axes, spacing, getRoadInfo, getSurfaceInfo, resetVehicle, updateLod, updateCrowd, setWeather, dispose,
    diagnostics: () => ({
      intersections: axes.length * axes.length,
      roadSegments: axes.length * 2,
      buildingFacadeVariants:buildingMats.map((mat,index)=>({type:['curtain-wall','weathered-concrete','brick'][index],textured:!!mat.map,normalMapped:!!mat.normalMap,roughnessMapped:!!mat.roughnessMap,normalTexture:mat.normalMap?.name||null,roughnessTexture:mat.roughnessMap?.name||null,physical:!!mat.isMeshPhysicalMaterial,clearcoat:mat.clearcoat||0,clearcoatRoughness:mat.clearcoatRoughness??null,envMapIntensity:mat.envMapIntensity??null,generateMipmaps:!!mat.map?.generateMipmaps})),
      resourceLifecycle:{disposable:typeof dispose==='function',ownedTextureCount:ownedTextures.size,sharedPbrTexturesCallerOwned:true},
      roadDrawCalls:2,
      staticStreetInstanceBuffers:true,
      surfaceSampling:{roadAndGround:true,worldSpaceHeight:true,worldSpaceNormal:true,materialGrip:true,heightfieldCollision:!!terrainCollision,terrainMeshCollisionApi:!!terrainCollision,terrainReady:true},
      roadEdgeDrawCalls:2,
      sidewalkDrawCalls:2,
      curbDrawCalls:2,
      laneMarkingInstances:laneDashInstanceCount*2,
      laneMarkingDrawCalls:2,
      streetSpacing:spacing,
      puddleReflectionInstances:puddleCount,
      instancedBuildingCount: totalBuildingCount,
      buildingDrawCalls: buildings.length,
      pedestrianCount: npcCount,
      pedestrianDrawCalls:4,
      crowdSpatialCellSize:crowdCellSize,
      crowdSpatialCells,
      crowdSpatialCandidateChecks,
      buildingSpatialBuckets:buildingSpatialBuckets.length,
      collision:{sweptBuildingAabb:true,continuousSweptCircleVsAabb:true,roundedCornerContact:true,vehicleRadiusMeters:2.8,buildingChecksIgnoreRoadFlag:true,sweptPedestrianCapsules:true},
      buildingSpatialCandidateChecks,
      pedestrianLimbInstances:npcCount*4,
      storefrontSignInstances:signCount,
      awningInstances:awningCount,
      vendingMachineInstances:vendingCount,
      streetPropDrawCalls:4,
      streetLightPools:lampIndex,
      accentLights:accentLights.length,
      mapWidth: half*2,
      roadWidth,
      asphaltTexture:true,
      crackTexture:true,
      repairPatchTexture:true,
      asphaltBumpMap:true,
      pbrSurfaceSet:!!surfaceTextures,
      surfaceMaps:surfaceTextures?['asphalt-normal','asphalt-roughness','concrete-color','concrete-normal','brick-facade','concrete-roughness']:[],
      architectureStyle:'rounded-modern-glass-facades',
      beveledBuildingGeometry:true,
      facadeResolution:mobile?'512x512':'1024x1024'
    })
  };
}
