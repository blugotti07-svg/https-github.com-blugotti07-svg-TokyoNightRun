import * as THREE from 'three';

/**
 * Original TNR dirtbike: a procedural motocross-inspired machine with no copied
 * manufacturer marks or trade dress. Local forward axis is -Z; rear axle is at Z=0.
 */
export function createDirtbike(scene, environment, renderer, performanceProfile = () => ({platform:'web'})) {
  const root = new THREE.Group();
  root.name = 'TNR Original Dirtbike';
  root.visible = false;
  scene.add(root);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x202a35, metalness: .82, roughness: .29 });
  const alloyMat = new THREE.MeshStandardMaterial({ color: 0xb9c5ce, metalness: .96, roughness: .2 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x10151d, metalness: .25, roughness: .72 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x090b0e, roughness: .96 });
  const rubberBlock = new THREE.MeshStandardMaterial({ color: 0x252a2e, roughness: 1 });
  const plastic = new THREE.MeshPhysicalMaterial({
    color: 0x9b173d, metalness: .22, roughness: .19, clearcoat: 1,
    clearcoatRoughness: .045, envMap: environment, envMapIntensity: 2.15
  });
  const plasticLight = new THREE.MeshPhysicalMaterial({
    color: 0x16b9ce, metalness: .16, roughness: .17, clearcoat: 1,
    clearcoatRoughness: .035, envMap: environment, envMapIntensity: 2.25
  });
  const jerseyMat = new THREE.MeshPhysicalMaterial({ color: 0x171d31, roughness: .64, clearcoat: .2 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xe8f3f8, roughness: .48 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x080c13, roughness: .72 });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: 0x151d2a, metalness: .24, roughness: .14, clearcoat: 1,
    clearcoatRoughness: .035, envMap: environment, envMapIntensity: 2.4
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x80eaff, metalness: .85, roughness: .08, transparent: true, opacity: .82,
    clearcoat: 1, envMap: environment, envMapIntensity: 2.7
  });
  const addMesh = (parent, geometry, material, position, rotation) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    if (rotation) mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const tube = (parent, a, b, radius, material, radial = 10) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = new THREE.Vector3().subVectors(end, start);
    const mesh = addMesh(parent, new THREE.CylinderGeometry(radius, radius, direction.length(), radial), material, [0,0,0]);
    mesh.position.copy(start).add(end).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), direction.normalize());
    return mesh;
  };

  // Wheels, deep motocross tread and alloy spokes.
  const wheels = [];
  const mirrorGlass=[];
  const spokeLength=Math.hypot(.275*Math.cos(1.12)-.08,.275*Math.sin(1.12));
  const spokeGeometry=new THREE.CylinderGeometry(.009,.009,spokeLength,6);
  const treadBlockGeometry=new THREE.BoxGeometry(.105,.045,.13);
  const discBoltGeometry=new THREE.CylinderGeometry(.012,.012,.012,6);
  const wheelInstanceDummy=new THREE.Object3D();
  const reflectionSize=performanceProfile().platform==='web'?64:32;
  const mirrorTarget=new THREE.WebGLCubeRenderTarget(reflectionSize,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
  const mirrorCamera=new THREE.CubeCamera(.1,180,mirrorTarget);
  scene.add(mirrorCamera);
  let mirrorRefreshFrames=0,mirrorFace=0,mirrorReady=false;
  function setMirrorEnvironment(texture){
    for(const material of [plastic,plasticLight,helmetMat,visorMat]){material.envMap=texture;material.needsUpdate=true}
    for(const mesh of mirrorGlass){mesh.material.envMap=texture;mesh.material.needsUpdate=true}
  }
  function resetReflection(){mirrorRefreshFrames=0;mirrorFace=0;mirrorReady=false;setMirrorEnvironment(environment)}
  function makeWheel(z) {
    const wheel = new THREE.Group();
    // Grounded wheel radius includes the tread blocks: the bottom sits just above
    // the road plane instead of being buried by the old torus profile.
    wheel.position.set(0, .5125, z);
    root.add(wheel);
    const tyreProfile=[
      new THREE.Vector2(.275,-.105),new THREE.Vector2(.345,-.132),
      new THREE.Vector2(.415,-.125),new THREE.Vector2(.465,-.085),
      new THREE.Vector2(.49,-.035),new THREE.Vector2(.49,.035),
      new THREE.Vector2(.465,.085),new THREE.Vector2(.415,.125),
      new THREE.Vector2(.345,.132),new THREE.Vector2(.275,.105)
    ];
    const tyreGeometry=new THREE.LatheGeometry(tyreProfile,64);tyreGeometry.rotateZ(Math.PI/2);
    const tyre = addMesh(wheel, tyreGeometry, tireMat, [0,0,0]);
    const rim = addMesh(wheel, new THREE.CylinderGeometry(.285,.285,.105,32), alloyMat, [0,0,0], [0,0,Math.PI/2]);
    const hub = addMesh(wheel, new THREE.CylinderGeometry(.095,.095,.16,20), frameMat, [0,0,0], [0,0,Math.PI/2]);
    const spokes=new THREE.InstancedMesh(spokeGeometry,alloyMat,32);
    let spokeIndex=0;
    for (let side of [-1,1]) for (let i=0;i<16;i++) {
      const a=i*Math.PI*2/16;
      const start=new THREE.Vector3(side*.055,Math.cos(a)*.08,Math.sin(a)*.08);
      const end=new THREE.Vector3(side*.055,Math.cos(a+1.12)*.275,Math.sin(a+1.12)*.275);
      const direction=new THREE.Vector3().subVectors(end,start);
      wheelInstanceDummy.position.copy(start).add(end).multiplyScalar(.5);
      wheelInstanceDummy.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
      wheelInstanceDummy.scale.set(1,1,1);wheelInstanceDummy.updateMatrix();spokes.setMatrixAt(spokeIndex++,wheelInstanceDummy.matrix);
    }
    spokes.instanceMatrix.needsUpdate=true;spokes.castShadow=true;spokes.receiveShadow=true;spokes.userData.lodDetail=true;wheel.add(spokes);
    const treadBlocks=new THREE.InstancedMesh(treadBlockGeometry,rubberBlock,28);
    for(let i=0;i<28;i++){
      const a=i*Math.PI*2/28;
      wheelInstanceDummy.position.set(Math.cos(a)*.49,Math.sin(a)*.49,0);
      wheelInstanceDummy.rotation.set(0,0,a);wheelInstanceDummy.scale.set(1,1,1);wheelInstanceDummy.updateMatrix();
      treadBlocks.setMatrixAt(i,wheelInstanceDummy.matrix);
    }
    treadBlocks.instanceMatrix.needsUpdate=true;treadBlocks.castShadow=true;treadBlocks.receiveShadow=true;treadBlocks.userData.lodDetail=true;wheel.add(treadBlocks);
    const disc=addMesh(wheel,new THREE.CylinderGeometry(.22,.22,.035,40),alloyMat,[.09,0,0],[0,0,Math.PI/2]);
    const discBolts=new THREE.InstancedMesh(discBoltGeometry,darkMat,12);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;wheelInstanceDummy.position.set(.115,Math.cos(a)*.17,Math.sin(a)*.17);
      wheelInstanceDummy.rotation.set(0,0,Math.PI/2);wheelInstanceDummy.scale.set(1,1,1);wheelInstanceDummy.updateMatrix();
      discBolts.setMatrixAt(i,wheelInstanceDummy.matrix);
    }
    discBolts.instanceMatrix.needsUpdate=true;wheel.add(discBolts);
    wheels.push(wheel);
    return wheel;
  }
  const rearWheel=makeWheel(0);
  const frontWheel=makeWheel(-2.12);

  // Frame and powertrain.
  tube(root,[-.22,.66,.02],[-.3,1.13,-.85],.065,frameMat);
  tube(root,[.22,.66,.02],[.3,1.13,-.85],.065,frameMat);
  tube(root,[-.22,.66,.02],[.25,.78,-1.05],.055,frameMat);
  tube(root,[.22,.66,.02],[-.25,.78,-1.05],.055,frameMat);
  tube(root,[-.25,.78,-1.05],[0,1.18,-1.28],.055,alloyMat);
  tube(root,[.25,.78,-1.05],[0,1.18,-1.28],.055,alloyMat);
  addMesh(root,new THREE.BoxGeometry(.48,.52,.55),darkMat,[0,.78,-.72]);
  addMesh(root,new THREE.CylinderGeometry(.22,.25,.3,16),alloyMat,[0,.72,-.73],[Math.PI/2,0,0]);
  addMesh(root,new THREE.CylinderGeometry(.13,.13,.34,16),frameMat,[0,.76,-.73],[Math.PI/2,0,0]);
  // Exhaust pipe with a tapered silencer.
  tube(root,[.2,.95,-.45],[.34,1.1,.35],.055,alloyMat);
  addMesh(root,new THREE.CylinderGeometry(.085,.115,.56,18),alloyMat,[.34,1.1,.28],[Math.PI/2,0,.18]);
  addMesh(root,new THREE.CylinderGeometry(.09,.09,.09,18),darkMat,[.34,1.1,.58],[Math.PI/2,0,.18]);

  // High-gloss tank shrouds, front/rear fenders, number plates and seat.
  const tank=addMesh(root,new THREE.SphereGeometry(1,32,20),plastic,[0,1.28,-1.02]);
  tank.scale.set(.39,.31,.57);
  for(const side of [-1,1]){
    const shroud=addMesh(root,new THREE.ShapeGeometry((()=>{const sh=new THREE.Shape();sh.moveTo(0,0);sh.lineTo(.34,.08);sh.lineTo(.24,.58);sh.lineTo(.02,.72);sh.lineTo(-.08,.32);sh.closePath();return sh})()),plasticLight,[side*.25,1.12,-1.08],[0,side*.12,side*.08]);
    shroud.scale.set(side,1,1);
  }
  const seat=addMesh(root,new THREE.BoxGeometry(.48,.16,1.03),darkMat,[0,1.23,-.02],[.04,0,0]);
  const rearFender=addMesh(root,new THREE.CapsuleGeometry(.16,.72,4,10),plastic,[0,1.22,.58],[Math.PI/2,0,0]);
  rearFender.scale.set(.72,.7,1.35);
  const frontFender=addMesh(root,new THREE.CapsuleGeometry(.15,.72,4,10),plasticLight,[0,1.08,-2.18],[Math.PI/2,0,0]);
  frontFender.scale.set(.7,.65,1.45);
  const plate=addMesh(root,new THREE.BoxGeometry(.48,.5,.09),plastic,[0,1.58,-1.72],[-.22,0,0]);
  const number=addMesh(root,new THREE.PlaneGeometry(.34,.32),accentMat,[0,1.59,-1.775],[-.22,0,0]);
  // Forks, rear shock, swingarm and handlebar.
  for(const side of [-1,1]){
    tube(root,[side*.16,.62,-2.1],[side*.2,1.57,-1.73],.052,alloyMat);
    tube(root,[side*.16,.68,-2.08],[side*.2,1.5,-1.73],.085,frameMat);
    tube(root,[side*.22,.55,.02],[side*.22,.85,-.82],.055,frameMat);
    addMesh(root,new THREE.CylinderGeometry(.075,.075,.2,16),darkMat,[side*.2,1.56,-1.73],[0,0,Math.PI/2]);
  }
  tube(root,[0,.66,.02],[0,1.2,-.45],.09,plastic);
  tube(root,[-.46,1.57,-1.72],[.46,1.57,-1.72],.035,alloyMat);
  for(const side of [-1,1]){
    addMesh(root,new THREE.CylinderGeometry(.045,.045,.32,12),darkMat,[side*.39,1.57,-1.72],[0,0,Math.PI/2]);
    // Mirror stalks and housings cast shadows; the glass uses the scene's reflective environment.
    tube(root,[side*.36,1.59,-1.72],[side*.63,1.91,-1.88],.018,alloyMat,8);
    addMesh(root,new THREE.SphereGeometry(.105,20,12),darkMat,[side*.65,1.94,-1.9]);
    const mirrorMesh=addMesh(root,new THREE.BoxGeometry(.16,.12,.025),new THREE.MeshPhysicalMaterial({
      color:0xa9bdca,metalness:1,roughness:.045,clearcoat:1,envMap:environment,envMapIntensity:2.7
    }),[side*.67,1.95,-1.93]);mirrorGlass.push(mirrorMesh);
  }
  // Compact LED headlight and rear tail.
  addMesh(root,new THREE.SphereGeometry(.14,20,12),new THREE.MeshStandardMaterial({color:0xbcefff,emissive:0x7bdfff,emissiveIntensity:2}),[0,1.53,-1.84]);
  addMesh(root,new THREE.BoxGeometry(.2,.08,.12),new THREE.MeshStandardMaterial({color:0xff243f,emissive:0xe40028,emissiveIntensity:1.6}),[0,1.28,.95]);

  // Rider: helmet, visor, jersey, protective pants, boots and gloves.
  const rider=new THREE.Group();root.add(rider);
  const torso=addMesh(rider,new THREE.CapsuleGeometry(.29,.55,6,12),jerseyMat,[0,1.93,.02],[-.18,0,0]);
  addMesh(rider,new THREE.BoxGeometry(.66,.12,.38),plasticLight,[0,2.08,.02]);
  addMesh(rider,new THREE.CapsuleGeometry(.115,.38,4,8),darkMat,[-.16,1.25,.18],[.15,0,-.08]);
  addMesh(rider,new THREE.CapsuleGeometry(.115,.38,4,8),darkMat,[.16,1.25,.18],[.15,0,.08]);
  const riderArms=[];
  for(const side of [-1,1]){
    const arm=new THREE.Group();arm.position.set(side*.24,2.03,-.03);rider.add(arm);
    tube(arm,[0,0,0],[side*.14,-.3,-.89],.095,jerseyMat);
    addMesh(arm,new THREE.SphereGeometry(.105,12,10),gloveMat,[side*.16,-.33,-.93]);
    riderArms.push({group:arm,side});
    addMesh(rider,new THREE.BoxGeometry(.16,.3,.24),darkMat,[side*.16,.84,.32]);
  }
  const helmet=addMesh(rider,new THREE.SphereGeometry(.31,32,24),helmetMat,[0,2.55,-.18]);
  helmet.scale.set(1,1.12,1.16);
  const helmetPeak=addMesh(rider,new THREE.ConeGeometry(.23,.34,5),plasticLight,[0,2.72,-.4],[-.35,0,0]);
  const visor=addMesh(rider,new THREE.SphereGeometry(.24,24,16,0,Math.PI),visorMat,[0,2.57,-.43],[0,0,0]);
  visor.scale.set(1,.55,.28);
  // A subtle original geometric jersey graphic.
  for(const side of [-1,1])addMesh(rider,new THREE.BoxGeometry(.045,.34,.035),plasticLight,[side*.22,2.02,-.16],[0,0,side*.18]);

  // First-person cockpit: a digital speed display, handguards, mirrors and visible gloved hands.
  const cockpit=new THREE.Group();root.add(cockpit);
  addMesh(cockpit,new THREE.BoxGeometry(.43,.23,.09),darkMat,[0,1.55,-1.82]);
  const dashHousing=addMesh(cockpit,new THREE.BoxGeometry(.52,.29,.14),frameMat,[0,1.56,-1.83],[-.12,0,0]);
  const dashBezel=addMesh(cockpit,new THREE.BoxGeometry(.39,.19,.035),alloyMat,[0,1.565,-1.915],[-.12,0,0]);
  const display=new THREE.Mesh(new THREE.PlaneGeometry(.34,.15),new THREE.MeshBasicMaterial({color:0x071722}));
  display.position.set(0,1.57,-1.94);display.rotation.x=-.12;cockpit.add(display);
  // Crossbar, textured grips, brake and clutch levers make the cockpit read as a
  // real motorcycle assembly from the rider's helmet camera.
  tube(cockpit,[-.62,1.62,-1.76],[.62,1.62,-1.76],.035,alloyMat,12);
  for(const side of [-1,1]){
    tube(cockpit,[side*.42,1.62,-1.76],[side*.68,1.62,-1.76],.065,darkMat,12);
    tube(cockpit,[side*.42,1.63,-1.78],[side*.61,1.55,-1.98],.014,alloyMat,8);
    tube(cockpit,[side*.4,1.59,-1.74],[side*.55,1.57,-1.9],.012,alloyMat,8);
    const indicator=addMesh(cockpit,new THREE.SphereGeometry(.018,8,6),plasticLight,[side*.145,1.67,-1.95]);
    indicator.material=plasticLight;
  }
  const displayCanvas=document.createElement('canvas');displayCanvas.width=512;displayCanvas.height=256;
  const ctx=displayCanvas.getContext('2d');const displayTexture=new THREE.CanvasTexture(displayCanvas);
  display.material.map=displayTexture;
  const handLeft=addMesh(cockpit,new THREE.SphereGeometry(.12,16,12),gloveMat,[-.42,1.58,-1.72]);
  const handRight=addMesh(cockpit,new THREE.SphereGeometry(.12,16,12),gloveMat,[.42,1.58,-1.72]);
  addMesh(cockpit,new THREE.BoxGeometry(.13,.05,.42),darkMat,[-.4,1.53,-1.7]);
  addMesh(cockpit,new THREE.BoxGeometry(.13,.05,.42),darkMat,[.4,1.53,-1.7]);

  const wheeliePivot=new THREE.Group();
  // Wheelie pivot is located at the rear axle so the front end rises naturally.
  const model=new THREE.Group();
  // Move all bike geometry except the rear wheel into the pivoting assembly.
  const excluded=new Set([rearWheel,frontWheel]);
  const children=[...root.children];
  for(const child of children){if(!excluded.has(child)&&child!==wheeliePivot)model.add(child);}
  wheeliePivot.position.set(0,.5125,0);
  model.position.y=-.5125;
  wheeliePivot.add(model);
  // Rear wheel remains the pivot anchor; front wheel follows the fork assembly on wheelies.
  root.add(wheeliePivot);
  const state={wheelie:0,wheelieVelocity:0,emoteCooldown:0,emote:0,firstPerson:false,mph:0};
  function update(dt,options={}) {
    const {wheelie=false,emote=false,mph=0,steer=0,roadHeight=0,reflectionHeadroom=true}=options&&typeof options==='object'?options:{};
    const safeDt=Number.isFinite(dt)?THREE.MathUtils.clamp(dt,0,.0333):0;
    const safeMph=Number.isFinite(mph)?Math.max(0,mph):0;
    const safeSteer=Number.isFinite(steer)?THREE.MathUtils.clamp(steer,-1,1):0;
    const safeRoadHeight=Number.isFinite(roadHeight)?roadHeight:0;
    const groundedWheelY=.5125+safeRoadHeight;
    mirrorCamera.position.copy(root.position);mirrorCamera.position.y+=1.35;
    rearWheel.position.y=groundedWheelY;
    if(root.visible&&renderer&&reflectionHeadroom&&++mirrorRefreshFrames>=(performanceProfile().platform==='web'?8:12)){
      mirrorRefreshFrames=0;
      const wasVisible=root.visible,previousTarget=renderer.getRenderTarget(),xrEnabled=renderer.xr.enabled;
      root.visible=false;
      try{
        mirrorCamera.updateMatrixWorld(true);
        renderer.xr.enabled=false;
        renderer.setRenderTarget(mirrorTarget,mirrorFace,0);
        renderer.render(scene,mirrorCamera.children[mirrorFace]);
        mirrorFace=(mirrorFace+1)%6;
        if(mirrorFace===0&&!mirrorReady){mirrorReady=true;setMirrorEnvironment(mirrorTarget.texture)}
      } finally {
        try{renderer.setRenderTarget(previousTarget)}
        finally{renderer.xr.enabled=xrEnabled;root.visible=wasVisible}
      }
    }
    const target=wheelie?THREE.MathUtils.clamp(.16+Math.max(0,safeMph-2)*.004,.16,.48):0;
    const torque=target-state.wheelie;
    state.wheelieVelocity+=torque*safeDt*5.5-state.wheelieVelocity*safeDt*2.8;
    state.wheelieVelocity+=safeSteer*safeDt*.035;
    state.wheelie=THREE.MathUtils.clamp(state.wheelie+state.wheelieVelocity*safeDt,0,.58);
    wheeliePivot.rotation.x=state.wheelie;
    frontWheel.position.y=groundedWheelY+Math.sin(state.wheelie)*2.12;
    frontWheel.position.z=-2.12*Math.cos(state.wheelie);
    frontWheel.rotation.x-=safeDt*safeMph*.7;
    rearWheel.rotation.x-=safeDt*safeMph*.7;
    root.rotation.z=THREE.MathUtils.damp(root.rotation.z,-safeSteer*.16,5,safeDt);
    state.emoteCooldown=Math.max(0,state.emoteCooldown-safeDt);
    if(emote&&state.wheelie>.18&&state.emoteCooldown===0){
      state.emoteCooldown=2.2;state.emote=.45;
      return {combo:true};
    }
    state.emote=Math.max(0,state.emote-safeDt);
    rider.rotation.z=THREE.MathUtils.damp(rider.rotation.z,state.emote>0?-.22:0,7,safeDt);riderArms[0].group.rotation.x=THREE.MathUtils.damp(riderArms[0].group.rotation.x,state.emote>0?1.18:0,9,safeDt);
    return {combo:false};
  }
  function setFirstPerson(enabled){
    state.firstPerson=!!enabled;
    // Keep the rider's arms, gloves and bars in view, but remove the helmet
    // shell from inside the camera so it cannot obstruct the road.
    helmet.visible=!state.firstPerson;helmetPeak.visible=!state.firstPerson;visor.visible=!state.firstPerson;
    return state.firstPerson;
  }
  function setOutfit(outfit={}){
    if(outfit.jersey)jerseyMat.color.set(outfit.jersey);
    if(outfit.helmet)helmetMat.color.set(outfit.helmet);
    if(outfit.accent){plasticLight.color.set(outfit.accent);accentMat.color.set(outfit.accent)}
    if(outfit.gloves)gloveMat.color.set(outfit.gloves);
    if(outfit.bike)plastic.color.set(outfit.bike);
  }
  function drawDisplay(mph,rpm=0,gear='N'){
    mph=Number.isFinite(mph)?Math.max(0,Math.floor(mph)):0;
    rpm=Number.isFinite(rpm)?THREE.MathUtils.clamp(rpm,0,1):0;
    gear=typeof gear==='string'?gear.slice(0,3):'N';
    const red=mph>120,accent=red?'#ff3048':'#8ef5ff';ctx.clearRect(0,0,512,256);
    const gradient=ctx.createLinearGradient(0,0,0,256);gradient.addColorStop(0,'#102638');gradient.addColorStop(1,'#030a12');ctx.fillStyle=gradient;ctx.fillRect(0,0,512,256);
    ctx.strokeStyle='#31556a';ctx.lineWidth=5;ctx.strokeRect(8,8,496,240);
    ctx.fillStyle=accent;ctx.font='bold 31px sans-serif';ctx.textAlign='left';ctx.fillText('TNR  /  MX',25,45);
    ctx.font='bold 24px monospace';ctx.textAlign='right';ctx.fillText('GEAR '+gear,486,43);
    ctx.font='bold 112px monospace';ctx.textAlign='center';ctx.fillText(String(mph).padStart(3,'0'),235,166);
    ctx.font='bold 28px sans-serif';ctx.textAlign='left';ctx.fillText('MPH',365,160);
    ctx.fillStyle='#182d3b';ctx.fillRect(26,195,460,18);
    ctx.fillStyle=red?'#ff3048':'#36d5ec';ctx.fillRect(26,195,460*THREE.MathUtils.clamp(rpm,0,1),18);
    ctx.font='bold 17px sans-serif';ctx.fillStyle='#a9c8d8';ctx.fillText('ENGINE RPM',27,233);
    if(red){ctx.fillStyle='#ff3048';ctx.textAlign='right';ctx.fillText('LIMIT',485,233);}
    displayTexture.needsUpdate=true;
  }
  return {root,wheels,frontWheel,rearWheel,cockpit,wheeliePivot,rider,mirrorCamera,state,update,setFirstPerson,setOutfit,drawDisplay,resetReflection};
}
