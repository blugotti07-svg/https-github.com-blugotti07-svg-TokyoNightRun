import * as THREE from 'three';

/** Original decorative koi ponds with animated fish, ripples and instanced landscaping. */
export function createKoiPonds(T, scene, { mobile = false } = {}) {
  const root = new T.Group();
  root.name = 'TNR ornamental koi ponds';
  scene.add(root);

  const waterMat = new T.MeshPhysicalMaterial({
    color: 0x123d55, metalness: .28, roughness: .12, clearcoat: 1,
    clearcoatRoughness: .045, transparent: true, opacity: .9,
    envMapIntensity: 1.5, side: T.DoubleSide
  });
  const stoneMat = new T.MeshStandardMaterial({ color: 0x555c61, roughness: .92 });
  const pebbleMat = new T.MeshStandardMaterial({ color: 0x858078, roughness: .95 });
  const lilyMat = new T.MeshStandardMaterial({ color: 0x286b4c, roughness: .72, side: T.DoubleSide });
  const flowerMat = new T.MeshBasicMaterial({ color: 0xffe4c8 });
  const rippleMat = new T.MeshBasicMaterial({ color: 0x91d5e9, transparent: true, opacity: .2, depthWrite: false, side: T.DoubleSide });
  const fishMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .02, side: T.DoubleSide });
  const tailMat = new T.MeshStandardMaterial({ color: 0xe65a25, roughness: .42, side: T.DoubleSide });
  const ponds = [];
  const fishLimit = mobile ? 2 : 3;
  const dummy = new T.Object3D();

  // Merge the fish body, orange pattern, dorsal fin and eyes into one vertex-coloured mesh.
  function makeFishBodyGeometry() {
    const parts = [];
    const add = (geometry, position, scale, color, rotation = new T.Euler()) => {
      const g = geometry.toNonIndexed();
      const q = new T.Quaternion().setFromEuler(rotation);
      g.applyMatrix4(new T.Matrix4().compose(position, q, scale));
      const p = g.attributes.position, n = g.attributes.normal, c = new T.Color(color);
      const colors = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { colors[i*3]=c.r; colors[i*3+1]=c.g; colors[i*3+2]=c.b; }
      parts.push({p:p.array,n:n.array,colors});
      g.dispose();
    };
    add(new T.SphereGeometry(.34,14,10),new T.Vector3(0,0,0),new T.Vector3(.72,.62,1.45),0xf1eee2);
    for(const [x,y,z,scale] of [[-.12,.15,-.12,.42],[.13,.13,.1,.35],[-.08,-.12,.25,.28]]) {
      add(new T.SphereGeometry(.2,10,8),new T.Vector3(x,y,z),new T.Vector3(scale,.38,.56),0xe65a25);
    }
    add(new T.ConeGeometry(.12,.36,5),new T.Vector3(0,.17,.05),new T.Vector3(1,1,1),0xf1eee2,new T.Euler(Math.PI/2,0,0));
    for(const side of [-1,1])add(new T.SphereGeometry(.035,7,6),new T.Vector3(side*.19,.09,-.34),new T.Vector3(1,1,1),0x080b10);
    const positions=[],normals=[],colors=[];
    for(const part of parts){positions.push(...part.p);normals.push(...part.n);colors.push(...part.colors)}
    const merged=new T.BufferGeometry();
    merged.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    merged.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    merged.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    return merged;
  }
  const fishBodyGeometry=makeFishBodyGeometry();
  const tailShape=new T.Shape();
  tailShape.moveTo(0,0);tailShape.quadraticCurveTo(-.48,.32,-.62,.02);tailShape.quadraticCurveTo(-.45,-.3,0,0);
  const fishTailGeometry=new T.ShapeGeometry(tailShape);
  // Fish share two global instance batches instead of creating two draw calls per fish.
  const fishCapacity=8*fishLimit;
  const fishBodyBatch=new T.InstancedMesh(fishBodyGeometry,fishMat,fishCapacity);
  const fishTailBatch=new T.InstancedMesh(fishTailGeometry,tailMat,fishCapacity);
  fishBodyBatch.name='KoiFishBodyInstances';fishTailBatch.name='KoiFishTailInstances';
  fishBodyBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);fishTailBatch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  fishBodyBatch.frustumCulled=false;fishTailBatch.frustumCulled=false;
  const hiddenFishMatrix=new T.Object3D();hiddenFishMatrix.scale.setScalar(0);hiddenFishMatrix.updateMatrix();
  for(let i=0;i<fishCapacity;i++){fishBodyBatch.setMatrixAt(i,hiddenFishMatrix.matrix);fishTailBatch.setMatrixAt(i,hiddenFishMatrix.matrix)}
  fishBodyBatch.instanceMatrix.needsUpdate=true;fishTailBatch.instanceMatrix.needsUpdate=true;
  root.add(fishBodyBatch,fishTailBatch);
  const fishDummy=new T.Object3D(),tailDummy=new T.Object3D(),tailWorldMatrix=new T.Matrix4();
  let nextFishIndex=0;
  const baseGeometry=new T.CylinderGeometry(5.25,5.4,.42,32);
  const waterGeometry=new T.CircleGeometry(4.95,48);
  const rimGeometry=new T.TorusGeometry(5.05,.2,8,48);
  const rockGeometry=new T.DodecahedronGeometry(.28,0);
  const lilyGeometry=new T.CircleGeometry(.58,14,0,Math.PI*1.72);
  const flowerGeometry=new T.SphereGeometry(.09,8,6);
  const rippleGeometry=new T.RingGeometry(.28,.34,32);

  function makeFish(seed, radius) {
    return {index:nextFishIndex++,phase:seed*1.7,radius,speed:.22+seed*.035,offset:seed*2.1};
  }

  function addPond(x,z,index,expressway=false) {
    const pond=new T.Group();pond.position.set(x,0,z);pond.userData.expressway=expressway;
    const base=new T.Mesh(baseGeometry,stoneMat);base.position.y=.02;base.receiveShadow=true;base.castShadow=true;pond.add(base);
    const water=new T.Mesh(waterGeometry,waterMat);water.rotation.x=-Math.PI/2;water.position.y=.245;water.receiveShadow=true;pond.add(water);
    const rim=new T.Mesh(rimGeometry,pebbleMat);rim.rotation.x=Math.PI/2;rim.position.y=.3;pond.add(rim);
    const random=n=>{const v=Math.sin((index+1)*91.7+n*17.3)*43758.5453;return v-Math.floor(v)};
    const rocks=new T.InstancedMesh(rockGeometry,pebbleMat,18);
    for(let i=0;i<18;i++){const a=i/18*Math.PI*2,r=5.25+random(i)*.28;dummy.position.set(Math.cos(a)*r,.28,Math.sin(a)*r);dummy.rotation.set(random(i+4)*.3,random(i+8)*Math.PI,random(i+12)*.3);const size=.65+random(i+21)*.7;dummy.scale.set(size,size*.55,size);dummy.updateMatrix();rocks.setMatrixAt(i,dummy.matrix)}
    rocks.instanceMatrix.needsUpdate=true;pond.add(rocks);
    const lilies=new T.InstancedMesh(lilyGeometry,lilyMat,3),flowers=new T.InstancedMesh(flowerGeometry,flowerMat,3);
    for(let i=0;i<3;i++){const a=random(i+50)*Math.PI*2,r=2.4+random(i+70)*1.3;const px=Math.cos(a)*r,pz=Math.sin(a)*r;dummy.position.set(px,.29,pz);dummy.rotation.set(-Math.PI/2,0,a);dummy.scale.setScalar(.8+random(i+90)*.5);dummy.updateMatrix();lilies.setMatrixAt(i,dummy.matrix);dummy.position.set(px,.34,pz);dummy.scale.setScalar(1);dummy.updateMatrix();flowers.setMatrixAt(i,dummy.matrix)}
    lilies.instanceMatrix.needsUpdate=true;flowers.instanceMatrix.needsUpdate=true;pond.add(lilies,flowers);
    const fish=[];for(let i=0;i<fishLimit;i++)fish.push(makeFish(index*4+i+1,1.05+random(i+120)*2.2));
    const ripples=new T.InstancedMesh(rippleGeometry,rippleMat,2);
    const rippleState=[{x:-1.7,z:.9,phase:0},{x:1.7,z:-.8,phase:Math.PI}];
    for(let i=0;i<2;i++){dummy.position.set(rippleState[i].x,.265,rippleState[i].z);dummy.rotation.x=-Math.PI/2;dummy.scale.setScalar(.7);dummy.updateMatrix();ripples.setMatrixAt(i,dummy.matrix)}
    ripples.instanceMatrix.needsUpdate=true;pond.add(ripples);
    root.add(pond);ponds.push({group:pond,fish,ripples,rippleState,expressway});
  }

  [[-250,-250],[250,-250],[-250,250],[250,250]].forEach(([x,z],i)=>addPond(x,z,i,false));
  [[-78,-180],[78,-420],[-78,-720],[78,-1020]].forEach(([x,z],i)=>addPond(x,z,i+4,true));

  function update(dt,{freeRoam=true,travel=0,player=null}={}) {
    let fishMatricesDirty=false;
    const hideFish=fish=>{
      fishDummy.position.set(0,0,0);fishDummy.rotation.set(0,0,0);fishDummy.scale.setScalar(0);fishDummy.updateMatrix();
      fishBodyBatch.setMatrixAt(fish.index,fishDummy.matrix);fishTailBatch.setMatrixAt(fish.index,fishDummy.matrix);
      fishMatricesDirty=true;
    };
    for(const pond of ponds){
      pond.group.visible=pond.expressway?!freeRoam:freeRoam;
      if(pond.expressway){pond.group.position.z+=travel;if(pond.group.position.z>35)pond.group.position.z-=1200}
      // Hidden or distant ponds do not spend CPU updating fish and ripples.
      if(!pond.group.visible||(player&&pond.group.position.distanceToSquared(player)>190*190)){
        for(const fish of pond.fish)hideFish(fish);
        continue;
      }
      for(const fish of pond.fish){
        fish.phase+=dt*fish.speed;
        const a=fish.phase+fish.offset,localX=Math.cos(a)*fish.radius,localZ=Math.sin(a)*fish.radius;
        fishDummy.position.set(pond.group.position.x+localX,.43+Math.sin(a*2.1)*.045,pond.group.position.z+localZ);
        fishDummy.rotation.set(0,-a+Math.PI/2,0);fishDummy.scale.set(1,1,1);fishDummy.updateMatrix();
        fishBodyBatch.setMatrixAt(fish.index,fishDummy.matrix);
        tailDummy.position.set(0,.02,.43);tailDummy.rotation.set(0,Math.sin(fish.phase*7)*.34,0);tailDummy.scale.set(1,1,1);tailDummy.updateMatrix();
        tailWorldMatrix.multiplyMatrices(fishDummy.matrix,tailDummy.matrix);
        fishTailBatch.setMatrixAt(fish.index,tailWorldMatrix);
        fishMatricesDirty=true;
      }
      for(let i=0;i<pond.rippleState.length;i++){const r=pond.rippleState[i];r.phase+=dt*.8;const pulse=(r.phase%(Math.PI*2))/(Math.PI*2);dummy.position.set(r.x,.265,r.z);dummy.rotation.set(-Math.PI/2,0,0);dummy.scale.setScalar(.7+pulse*1.35);dummy.updateMatrix();pond.ripples.setMatrixAt(i,dummy.matrix)}
      pond.ripples.instanceMatrix.needsUpdate=true;
    }
    if(fishMatricesDirty){fishBodyBatch.instanceMatrix.needsUpdate=true;fishTailBatch.instanceMatrix.needsUpdate=true}
  }
  return {root,update,diagnostics:()=>({ponds:ponds.length,fish:ponds.reduce((n,p)=>n+p.fish.length,0),expresswayPonds:ponds.filter(p=>p.expressway).length,freeRoamPonds:ponds.filter(p=>!p.expressway).length,fishBatched:true,fishDrawCalls:2,fishInstances:ponds.reduce((n,p)=>n+p.fish.length,0),estimatedPondDrawCalls:ponds.length*7+2})};
}
