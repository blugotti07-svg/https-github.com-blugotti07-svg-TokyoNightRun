import * as THREE from 'three';

/** Original decorative koi ponds with animated fish, ripples and instanced landscaping. */
export function createKoiPonds(T, scene, { mobile = false } = {}) {
  const root = new T.Group();
  root.name = 'TNR ornamental koi ponds';
  scene.add(root);

  const waterMat = new T.MeshPhysicalMaterial({color:0x123d55,metalness:.28,roughness:.12,clearcoat:1,clearcoatRoughness:.045,transparent:true,opacity:.9,envMapIntensity:1.5,side:T.DoubleSide});
  const stoneMat = new T.MeshStandardMaterial({color:0x555c61,roughness:.92});
  const pebbleMat = new T.MeshStandardMaterial({color:0x858078,roughness:.95});
  const lilyMat = new T.MeshStandardMaterial({color:0x286b4c,roughness:.72,side:T.DoubleSide});
  const flowerMat = new T.MeshBasicMaterial({color:0xffe4c8});
  const rippleMat = new T.MeshBasicMaterial({color:0x91d5e9,transparent:true,opacity:.2,depthWrite:false,side:T.DoubleSide});
  const fishMat = new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.02,side:T.DoubleSide});
  const tailMat = new T.MeshStandardMaterial({color:0xe65a25,roughness:.42,side:T.DoubleSide});
  const fishLimit=mobile?2:3,pondCount=8,dummy=new T.Object3D();
  const baseGeometry=new T.CylinderGeometry(5.25,5.4,.42,32),waterGeometry=new T.CircleGeometry(4.95,48);
  const rimGeometry=new T.TorusGeometry(5.05,.2,8,48),rockGeometry=new T.DodecahedronGeometry(.28,0);
  const lilyGeometry=new T.CircleGeometry(.58,14,0,Math.PI*1.72),flowerGeometry=new T.SphereGeometry(.09,8,6);
  const rippleGeometry=new T.RingGeometry(.28,.34,32);

  function makeFishBodyGeometry(){
    const parts=[];
    const add=(geometry,position,scale,color,rotation=new T.Euler())=>{
      const g=geometry.toNonIndexed(),q=new T.Quaternion().setFromEuler(rotation);
      g.applyMatrix4(new T.Matrix4().compose(position,q,scale));
      const p=g.attributes.position,n=g.attributes.normal,c=new T.Color(color),colors=new Float32Array(p.count*3);
      for(let i=0;i<p.count;i++){colors[i*3]=c.r;colors[i*3+1]=c.g;colors[i*3+2]=c.b}
      parts.push({p:p.array,n:n.array,colors});g.dispose();
    };
    add(new T.SphereGeometry(.34,14,10),new T.Vector3(0,0,0),new T.Vector3(.72,.62,1.45),0xf1eee2);
    for(const [x,y,z,scale] of [[-.12,.15,-.12,.42],[.13,.13,.1,.35],[-.08,-.12,.25,.28]])add(new T.SphereGeometry(.2,10,8),new T.Vector3(x,y,z),new T.Vector3(scale,.38,.56),0xe65a25);
    add(new T.ConeGeometry(.12,.36,5),new T.Vector3(0,.17,.05),new T.Vector3(1,1,1),0xf1eee2,new T.Euler(Math.PI/2,0,0));
    for(const side of [-1,1])add(new T.SphereGeometry(.035,7,6),new T.Vector3(side*.19,.09,-.34),new T.Vector3(1,1,1),0x080b10);
    const positions=[],normals=[],colors=[];
    for(const part of parts){positions.push(...part.p);normals.push(...part.n);colors.push(...part.colors)}
    const merged=new T.BufferGeometry();
    merged.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    merged.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    merged.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    merged.computeBoundingSphere();return merged;
  }
  const fishBodyGeometry=makeFishBodyGeometry(),tailShape=new T.Shape();
  tailShape.moveTo(0,0);tailShape.quadraticCurveTo(-.48,.32,-.62,.02);tailShape.quadraticCurveTo(-.45,-.3,0,0);
  const fishTailGeometry=new T.ShapeGeometry(tailShape);

  // Nine shared instance batches replace the former 100+ individual pond draw calls.
  const pondBases=new T.InstancedMesh(baseGeometry,stoneMat,pondCount);
  const pondWater=new T.InstancedMesh(waterGeometry,waterMat,pondCount);
  const pondRims=new T.InstancedMesh(rimGeometry,pebbleMat,pondCount);
  const pondRocks=new T.InstancedMesh(rockGeometry,pebbleMat,pondCount*18);
  const pondLilies=new T.InstancedMesh(lilyGeometry,lilyMat,pondCount*3);
  const pondFlowers=new T.InstancedMesh(flowerGeometry,flowerMat,pondCount*3);
  const pondRipples=new T.InstancedMesh(rippleGeometry,rippleMat,pondCount*2);
  const fishBodies=new T.InstancedMesh(fishBodyGeometry,fishMat,pondCount*fishLimit);
  const fishTails=new T.InstancedMesh(fishTailGeometry,tailMat,pondCount*fishLimit);
  const batches=[pondBases,pondWater,pondRims,pondRocks,pondLilies,pondFlowers,pondRipples,fishBodies,fishTails];
  for(const mesh of batches){mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=mesh===pondBases||mesh===pondWater;root.add(mesh)}
  const ponds=[];

  function hideInstance(mesh,index){
    dummy.position.set(0,-10000,0);dummy.rotation.set(0,0,0);dummy.scale.setScalar(0);dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  }
  for(const mesh of batches)for(let i=0;i<mesh.count;i++)hideInstance(mesh,i);

  function setPondBase(mesh,index,position,y,rotationX=0){
    dummy.position.set(position.x,y,position.z);dummy.rotation.set(rotationX,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();mesh.setMatrixAt(index,dummy.matrix);
  }
  function addPond(x,z,index,expressway=false){
    const random=n=>{const v=Math.sin((index+1)*91.7+n*17.3)*43758.5453;return v-Math.floor(v)};
    const position=new T.Vector3(x,0,z),fish=[],rippleState=[{x:-1.7,z:.9,phase:0},{x:1.7,z:-.8,phase:Math.PI}];
    for(let i=0;i<fishLimit;i++)fish.push({phase:(index*4+i+1)*1.7,radius:1.05+random(i+120)*2.2,speed:.22+(index*4+i+1)*.035,offset:(index*4+i+1)*2.1,instanceIndex:index*fishLimit+i});
    const pond={index,position,fish,rippleState,expressway,active:false};
    ponds.push(pond);
    // Seed stable landscaping transforms once; moving expressway ponds are refreshed in update().
    const rockOffset=index*18;
    for(let i=0;i<18;i++){
      const a=i/18*Math.PI*2,r=5.25+random(i)*.28;
      dummy.position.set(x+Math.cos(a)*r,.28,z+Math.sin(a)*r);
      dummy.rotation.set(random(i+4)*.3,random(i+8)*Math.PI,random(i+12)*.3);
      const size=.65+random(i+21)*.7;dummy.scale.set(size,size*.55,size);dummy.updateMatrix();pondRocks.setMatrixAt(rockOffset+i,dummy.matrix);
    }
    const lilyOffset=index*3;
    for(let i=0;i<3;i++){
      const a=random(i+50)*Math.PI*2,r=2.4+random(i+70)*1.3,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
      dummy.position.set(px,.29,pz);dummy.rotation.set(-Math.PI/2,0,a);dummy.scale.setScalar(.8+random(i+90)*.5);dummy.updateMatrix();pondLilies.setMatrixAt(lilyOffset+i,dummy.matrix);
      dummy.position.set(px,.34,pz);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();pondFlowers.setMatrixAt(lilyOffset+i,dummy.matrix);
    }
  }

  [[-250,-250],[250,-250],[-250,250],[250,250]].forEach(([x,z],i)=>addPond(x,z,i,false));
  [[-78,-180],[78,-420],[-78,-720],[78,-1020]].forEach(([x,z],i)=>addPond(x,z,i+4,true));

  const fishRoot=new T.Object3D(),tailLocal=new T.Object3D(),tailWorld=new T.Matrix4();
  tailLocal.position.set(0,.02,.43);
  function setPondVisible(pond,visible,dt,travel,player){
    const index=pond.index,position=pond.position;
    if(pond.expressway){position.z+=travel;if(position.z>35)position.z-=1200}
    const active=visible&&(!player||position.distanceToSquared(player)<=190*190),wasActive=pond.active;
    pond.active=active;
    if(!active){
      if(wasActive){
        hideInstance(pondBases,index);hideInstance(pondWater,index);hideInstance(pondRims,index);
        for(let i=0;i<18;i++)hideInstance(pondRocks,index*18+i);
        for(let i=0;i<3;i++){hideInstance(pondLilies,index*3+i);hideInstance(pondFlowers,index*3+i)}
        for(let i=0;i<2;i++)hideInstance(pondRipples,index*2+i);
        for(const fish of pond.fish){hideInstance(fishBodies,fish.instanceIndex);hideInstance(fishTails,fish.instanceIndex)}
      }
      return;
    }
    setPondBase(pondBases,index,position,.02);
    setPondBase(pondWater,index,position,.245,-Math.PI/2);
    setPondBase(pondRims,index,position,.3,Math.PI/2);
    // Rock, lily and flower instances are repositioned with the pond if it scrolls.
    const random=n=>{const v=Math.sin((index+1)*91.7+n*17.3)*43758.5453;return v-Math.floor(v)};
    for(let i=0;i<18;i++){
      const a=i/18*Math.PI*2,r=5.25+random(i)*.28,size=.65+random(i+21)*.7;
      dummy.position.set(position.x+Math.cos(a)*r,.28,position.z+Math.sin(a)*r);
      dummy.rotation.set(random(i+4)*.3,random(i+8)*Math.PI,random(i+12)*.3);dummy.scale.set(size,size*.55,size);dummy.updateMatrix();pondRocks.setMatrixAt(index*18+i,dummy.matrix);
    }
    for(let i=0;i<3;i++){
      const a=random(i+50)*Math.PI*2,r=2.4+random(i+70)*1.3,px=position.x+Math.cos(a)*r,pz=position.z+Math.sin(a)*r;
      dummy.position.set(px,.29,pz);dummy.rotation.set(-Math.PI/2,0,a);dummy.scale.setScalar(.8+random(i+90)*.5);dummy.updateMatrix();pondLilies.setMatrixAt(index*3+i,dummy.matrix);
      dummy.position.set(px,.34,pz);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();pondFlowers.setMatrixAt(index*3+i,dummy.matrix);
    }
    for(const fish of pond.fish){
      fish.phase+=dt*fish.speed;const a=fish.phase+fish.offset,x=position.x+Math.cos(a)*fish.radius,z=position.z+Math.sin(a)*fish.radius,y=.43+Math.sin(a*2.1)*.045,yaw=-a+Math.PI/2;
      fishRoot.position.set(x,y,z);fishRoot.rotation.set(0,yaw,0);fishRoot.scale.setScalar(1);fishRoot.updateMatrix();fishBodies.setMatrixAt(fish.instanceIndex,fishRoot.matrix);
      tailLocal.rotation.set(0,Math.sin(fish.phase*7)*.34,0);tailLocal.updateMatrix();tailWorld.multiplyMatrices(fishRoot.matrix,tailLocal.matrix);fishTails.setMatrixAt(fish.instanceIndex,tailWorld);
    }
    for(let i=0;i<2;i++){
      const r=pond.rippleState[i];r.phase+=dt*.8;const pulse=(r.phase%(Math.PI*2))/(Math.PI*2);
      dummy.position.set(position.x+r.x,.265,position.z+r.z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.setScalar(.7+pulse*1.35);dummy.updateMatrix();pondRipples.setMatrixAt(index*2+i,dummy.matrix);
    }
  }

  function update(dt,{freeRoam=true,travel=0,player=null}={}){
    for(const pond of ponds)setPondVisible(pond,pond.expressway?!freeRoam:freeRoam,dt,travel,player);
    const anyVisible=ponds.some(pond=>pond.active);
    for(const mesh of batches){mesh.visible=anyVisible;if(anyVisible)mesh.instanceMatrix.needsUpdate=true}
  }
  return {root,update,diagnostics:()=>({ponds:ponds.length,fish:ponds.reduce((n,p)=>n+p.fish.length,0),expresswayPonds:ponds.filter(p=>p.expressway).length,freeRoamPonds:ponds.filter(p=>!p.expressway).length,estimatedPondDrawCalls:9,instancedLandscaping:true,fishDrawCalls:2,visiblePonds:ponds.filter(p=>p.active).length})};
}
