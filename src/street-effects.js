import * as THREE from 'three';

/**
 * Tokyo Night Run ambient world systems:
 * neon izakaya/bar frontage, distant fireworks, wind-driven flags,
 * puddle splashes and a rolling 18-wheel gravel truck with a spill trail.
 * Effects use pooled/instanced geometry to keep per-frame allocations low.
 */
export function createStreetEffects(THREE, scene, { mobile = false } = {}) {
  const root = new THREE.Group();
  root.name = 'TNR street atmosphere and roadside events';
  scene.add(root);

  // Neon bar frontage is batched by component instead of creating seven meshes per shop.
  const bars=[],barLights=[],barDummy=new THREE.Object3D();
  const blueGlass=new THREE.MeshStandardMaterial({color:0x087cae,emissive:0x087bce,emissiveIntensity:3.2,metalness:.28,roughness:.25});
  const tubeMat=new THREE.MeshBasicMaterial({color:0x36d9ff});
  const frameMat=new THREE.MeshStandardMaterial({color:0x111b2b,metalness:.72,roughness:.35});
  const signTexture=(()=>{
    const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');
    x.fillStyle='#041323';x.fillRect(0,0,512,128);x.shadowColor='#21cfff';x.shadowBlur=24;
    x.fillStyle='#67eaff';x.font='900 76px sans-serif';x.textAlign='center';x.fillText('NIGHT BAR',256,91);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
  })();
  const signMat=new THREE.MeshBasicMaterial({map:signTexture,transparent:true});
  const poolMat=new THREE.MeshBasicMaterial({color:0x087dff,transparent:true,opacity:.07,depthWrite:false,side:THREE.DoubleSide});
  const canopyBatch=new THREE.InstancedMesh(new THREE.BoxGeometry(5.6,.22,2.3),frameMat,16);
  const fasciaBatch=new THREE.InstancedMesh(new THREE.BoxGeometry(5.2,1.08,.2),blueGlass,16);
  const signBatch=new THREE.InstancedMesh(new THREE.PlaneGeometry(4.8,.78),signMat,16);
  const postBatch=new THREE.InstancedMesh(new THREE.BoxGeometry(.16,3.1,.18),frameMat,32);
  const stripBatch=new THREE.InstancedMesh(new THREE.BoxGeometry(5.1,.055,.07),tubeMat,16);
  const poolBatch=new THREE.InstancedMesh(new THREE.PlaneGeometry(7,8),poolMat,16);
  const barBatches=[canopyBatch,fasciaBatch,signBatch,postBatch,stripBatch,poolBatch];
  for(const mesh of barBatches){mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;mesh.castShadow=false;root.add(mesh)}
  let barIndex=0;
  for(let i=0;i<8;i++)for(const side of [-1,1]){
    const x=side*14.1,z=-34-i*88+(side>0?22:0),index=barIndex++;
    bars.push({x,z,index});
    barDummy.position.set(x,3.2,z);barDummy.rotation.set(0,0,0);barDummy.scale.set(1,1,1);barDummy.updateMatrix();canopyBatch.setMatrixAt(index,barDummy.matrix);
    barDummy.position.set(x,2.55,z-1.08);barDummy.updateMatrix();fasciaBatch.setMatrixAt(index,barDummy.matrix);
    barDummy.position.set(x,2.57,z-1.195);barDummy.updateMatrix();signBatch.setMatrixAt(index,barDummy.matrix);
    barDummy.position.set(x-2.5,1.55,z-.7);barDummy.updateMatrix();postBatch.setMatrixAt(index*2,barDummy.matrix);
    barDummy.position.set(x+2.5,1.55,z-.7);barDummy.updateMatrix();postBatch.setMatrixAt(index*2+1,barDummy.matrix);
    barDummy.position.set(x,3.76,z-1.06);barDummy.updateMatrix();stripBatch.setMatrixAt(index,barDummy.matrix);
    barDummy.position.set(x,.018,z+1.5);barDummy.rotation.set(-Math.PI/2,0,0);barDummy.updateMatrix();poolBatch.setMatrixAt(index,barDummy.matrix);
    if(i%2===0&&(!mobile||side<0)){const glow=new THREE.PointLight(0x168fff,mobile?1.35:4.2,mobile?10:23,2);glow.position.set(x,2.65,z-1.4);root.add(glow);barLights.push({light:glow,index})}
  }
  for(const mesh of barBatches)mesh.instanceMatrix.needsUpdate=true;
  // Subdivided cloth flags. The pinned pole edge stays fixed; the free edge follows wind.
  const flags = [];
  const poleMat = new THREE.MeshStandardMaterial({color:0x8795a7,metalness:.8,roughness:.3});
  const flagMats = [0x16c9ff,0xff438f,0x9d70ff].map(color=>new THREE.MeshStandardMaterial({color,roughness:.78,side:THREE.DoubleSide}));
  for(let i=0;i<7;i++){
    const g=new THREE.Group();g.position.set(i%2?12.6:-12.6,0,-24-i*112);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.045,.07,7.2,8),poleMat);pole.position.y=3.6;pole.castShadow=!mobile;g.add(pole);
    const geo=new THREE.PlaneGeometry(2.35,1.35,8,5);geo.translate(1.175,5.95,0);
    const cloth=new THREE.Mesh(geo,flagMats[i%flagMats.length]);cloth.castShadow=!mobile;cloth.receiveShadow=!mobile;g.add(cloth);
    const base=geo.attributes.position.array.slice();
    const sim=base.slice(),previous=base.slice(),constraints=[];
    const cols=9,rows=6;
    const idx=(cx,ry)=>ry*cols+cx;
    for(let ry=0;ry<rows;ry++)for(let cx=0;cx<cols;cx++){
      if(cx<cols-1)constraints.push([idx(cx,ry),idx(cx+1,ry),2.35/(cols-1)]);
      if(ry<rows-1)constraints.push([idx(cx,ry),idx(cx,ry+1),1.35/(rows-1)]);
      if(cx<cols-1&&ry<rows-1){
        const diagonal=Math.hypot(2.35/(cols-1),1.35/(rows-1));
        constraints.push([idx(cx,ry),idx(cx+1,ry+1),diagonal]);
        constraints.push([idx(cx+1,ry),idx(cx,ry+1),diagonal]);
      }
    }
    flags.push({g,geo,base,sim,previous,constraints,phase:i*.91,cloth,cols,rows});
    root.add(g);
  }

  // Firework point pools. The bursts are deliberately far in front of the player;
  // first-person framing brings them slightly closer/larger without obscuring the road.
  const fireworks=[];
  const fireworkColors=[0x22d8ff,0xff3c9e,0x9b70ff,0xffc65e,0x75ffcf];
  const particleCount=mobile?34:64;
  for(let b=0;b<3;b++){
    const geo=new THREE.BufferGeometry();
    const positions=new Float32Array(particleCount*3);
    const colors=new Float32Array(particleCount*3);
    geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    const mat=new THREE.PointsMaterial({size:mobile?1.35:2.1,vertexColors:true,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true});
    const points=new THREE.Points(geo,mat);points.frustumCulled=false;points.visible=false;root.add(points);
    fireworks.push({geo,points,positions,colors,vel:[],life:0,active:false,phase:0,offset:b});
  }
  let fireworkClock=2.8;
  const colorScratch=new THREE.Color();

  // Puddles on the expressway and instanced droplets for spray/splash/burnout effects.
  const puddles=[];
  const puddleMat=new THREE.MeshPhysicalMaterial({color:0x244b68,metalness:.58,roughness:.075,clearcoat:1,clearcoatRoughness:.035,transparent:true,opacity:.62,depthWrite:false,side:THREE.DoubleSide});
  const puddleBatch=new THREE.InstancedMesh(new THREE.CircleGeometry(1.7,24),puddleMat,12),puddleDummy=new THREE.Object3D();
  puddleBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);puddleBatch.frustumCulled=false;puddleBatch.castShadow=false;puddleBatch.receiveShadow=true;root.add(puddleBatch);
  for(let i=0;i<12;i++){
    const x=[-6.5,-3.2,2.6,6.1][i%4],z=-18-Math.floor(i/4)*78,scale=(1.7+(i%3)*.55)/1.7;
    puddleDummy.position.set(x,.026,z);puddleDummy.rotation.set(-Math.PI/2,0,0);puddleDummy.scale.set(1.4*scale,.65*scale,1);puddleDummy.updateMatrix();puddleBatch.setMatrixAt(i,puddleDummy.matrix);
    puddles.push({index:i,x,z,cooldown:0});
  }
  puddleBatch.instanceMatrix.needsUpdate=true;
  const dropletGeo=new THREE.SphereGeometry(.045,6,5);
  const dropletMat=new THREE.MeshStandardMaterial({color:0x8ddfff,metalness:.2,roughness:.12,transparent:true,opacity:.78});
  const droplets=new THREE.InstancedMesh(dropletGeo,dropletMat,mobile?64:120);droplets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(droplets);
  const dropPool=Array.from({length:droplets.count},()=>({active:false,p:new THREE.Vector3(),v:new THREE.Vector3(),life:0,scale:.6}));
  const dummy=new THREE.Object3D();
  let splashCooldown=0;
  function spray(position, count, power, upward=.7){
    let spawned=0;
    for(const d of dropPool){if(d.active)continue;
      const a=Math.random()*Math.PI*2,side=.4+Math.random()*.9;
      d.active=true;d.life=.35+Math.random()*.55;d.p.copy(position).add(new THREE.Vector3((Math.random()-.5)*.9,.08, (Math.random()-.5)*.9));
      d.v.set(Math.cos(a)*side*power,(.35+Math.random()*upward)*power,Math.sin(a)*side*power);
      d.scale=.45+Math.random()*.9;
      if(++spawned>=count)break;
    }
  }

  // Original 18-wheel articulated gravel truck.
  const truck=new THREE.Group();truck.name='TNR 18-wheel gravel truck';root.add(truck);
  const truckPaint=new THREE.MeshPhysicalMaterial({color:0xc2c9d1,metalness:.7,roughness:.29,clearcoat:.8});
  const truckDark=new THREE.MeshStandardMaterial({color:0x202832,metalness:.55,roughness:.52});
  const windowMat=new THREE.MeshPhysicalMaterial({color:0x152b3c,metalness:.35,roughness:.09,transparent:true,opacity:.88,clearcoat:1});
  const tireMat=new THREE.MeshStandardMaterial({color:0x090b0e,roughness:.98});
  const metalMat=new THREE.MeshStandardMaterial({color:0x778493,metalness:.9,roughness:.27});
  const cab=new THREE.Group();cab.position.set(0,0,-3);truck.add(cab);
  const cabBody=new THREE.Mesh(new THREE.BoxGeometry(2.55,2.25,2.55),truckPaint);cabBody.position.set(0,1.75,0);cabBody.castShadow=!mobile;cabBody.receiveShadow=true;cab.add(cabBody);
  const windshield=new THREE.Mesh(new THREE.BoxGeometry(2.25,.92,.08),windowMat);windshield.position.set(0,2.2,-1.31);cab.add(windshield);
  const cabRoof=new THREE.Mesh(new THREE.BoxGeometry(2.4,.18,1.7),truckDark);cabRoof.position.set(0,2.92,.12);cab.add(cabRoof);
  const bumper=new THREE.Mesh(new THREE.BoxGeometry(2.7,.28,.28),metalMat);bumper.position.set(0,.68,-1.42);cab.add(bumper);
  for(const x of [-1,1]){const mirror=new THREE.Mesh(new THREE.BoxGeometry(.18,.32,.18),metalMat);mirror.position.set(x*1.42,2.1,-1);cab.add(mirror);mirror.castShadow=true}
  const trailer=new THREE.Group();trailer.position.set(0,0,5.1);truck.add(trailer);
  const chassis=new THREE.Mesh(new THREE.BoxGeometry(2.48,.35,12.2),truckDark);chassis.position.set(0,.85,1.4);chassis.castShadow=!mobile;trailer.add(chassis);
  const bed=new THREE.Mesh(new THREE.BoxGeometry(2.55,1.55,11.7),truckPaint);bed.position.set(0,2.02,1.45);bed.castShadow=!mobile;bed.receiveShadow=true;trailer.add(bed);
  const load=new THREE.Mesh(new THREE.BoxGeometry(2.35,.85,10.8),new THREE.MeshStandardMaterial({color:0x77736c,roughness:1}));load.position.set(0,3.17,1.4);trailer.add(load);
  const hatchPivot=new THREE.Group();hatchPivot.position.set(0,2.05,7.35);trailer.add(hatchPivot);
  const hatch=new THREE.Mesh(new THREE.BoxGeometry(2.5,1.62,.12),metalMat);hatch.position.set(0,-.05,.02);hatch.castShadow=!mobile;hatchPivot.add(hatch);
  const hinge=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,2.55,10),truckDark);hinge.rotation.z=Math.PI/2;hinge.position.y=.82;hatchPivot.add(hinge);
  const truckTires=new THREE.InstancedMesh(new THREE.TorusGeometry(.43,.13,mobile?8:10,mobile?16:24),tireMat,18);
  const truckRims=new THREE.InstancedMesh(new THREE.CylinderGeometry(.25,.25,.22,mobile?12:16),metalMat,18);
  truckTires.instanceMatrix.setUsage(THREE.DynamicDrawUsage);truckRims.instanceMatrix.setUsage(THREE.DynamicDrawUsage);truckTires.frustumCulled=false;truckRims.frustumCulled=false;truckTires.castShadow=!mobile;truckRims.castShadow=!mobile;truck.add(truckTires,truckRims);
  let truckWheelIndex=0;
  function addTruckAxle(parent,z){
    const parentZ=parent.position.z||0;
    for(const side of [-1,1]){
      dummy.position.set(side*1.34,.55,z+parentZ);dummy.rotation.set(0,Math.PI/2,0);dummy.scale.set(1,1,1);dummy.updateMatrix();truckTires.setMatrixAt(truckWheelIndex,dummy.matrix);
      dummy.rotation.set(0,0,Math.PI/2);dummy.updateMatrix();truckRims.setMatrixAt(truckWheelIndex,dummy.matrix);truckWheelIndex++;
    }
  }
  // Three tractor axles plus six trailer axles = eighteen visible wheels in two draw calls.
  for(const z of [-4.25,-2.55,-.85])addTruckAxle(truck,z);
  for(const z of [.4,1.4,2.4,3.4,4.4,5.4])addTruckAxle(trailer,z);
  truckTires.instanceMatrix.needsUpdate=true;truckRims.instanceMatrix.needsUpdate=true;
  // Tractor steering axle pair: 18 wheels total across nine axles.
  truck.position.set(3.7,0,-138);
  let hatchPhase=0,truckClock=0,pourClock=0,gravelCursor=0;
  const gravelGeo=new THREE.IcosahedronGeometry(.11,0);
  const gravelMat=new THREE.MeshStandardMaterial({color:0x77766f,roughness:1});
  const gravelCapacity=mobile?150:280;
  const gravel=new THREE.InstancedMesh(gravelGeo,gravelMat,gravelCapacity);gravel.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(gravel);
  const gravelBits=Array.from({length:gravelCapacity},()=>({active:false,settled:false,p:new THREE.Vector3(),v:new THREE.Vector3(),rot:new THREE.Euler(),scale:.5+Math.random()*1.1}));
  function pourGravel(){
    let spawned=0;
    for(let k=0;k<3;k++){
      let bit=gravelBits[gravelCursor++%gravelCapacity];
      bit.active=true;bit.settled=false;
      const local=new THREE.Vector3((Math.random()-.5)*1.5,3.3,13.5+Math.random()*.7);
      bit.p.copy(local.applyMatrix4(truck.matrixWorld));
      bit.v.set((Math.random()-.5)*1.4,-.5-Math.random()*1.5,.8+Math.random()*1.8);
      bit.rot.set(Math.random()*6,Math.random()*6,Math.random()*6);
      spawned++;
    }
  }
  let gravelOpenTimer=0;
  const gravelTrail=[];

  function spawnFirework(player, firstPerson, time){
    const burst=fireworks.find(f=>!f.active)||fireworks[Math.floor(Math.random()*fireworks.length)];
    burst.active=true;burst.phase=0;burst.life=3.0;burst.exploded=false;burst.points.visible=true;
    const ahead=firstPerson?112:166;
    const yaw=player.rotation?.y||0;
    const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
    const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const lateral=(Math.random()-.5)*(firstPerson?40:66),forwardDistance=ahead+Math.random()*35;
    const x=player.position.x+forward.x*forwardDistance+right.x*lateral;
    const y=firstPerson?43+Math.random()*15:58+Math.random()*20;
    const z=player.position.z+forward.z*forwardDistance+right.z*lateral;
    burst.origin=new THREE.Vector3(x,y,z);burst.launchOrigin=new THREE.Vector3(x,3,z);
    const baseColor=new THREE.Color(fireworkColors[Math.floor(Math.random()*fireworkColors.length)]);
    burst.vel.length=0;
    for(let i=0;i<burst.positions.length/3;i++){
      const u=Math.random()*2-1,theta=Math.random()*Math.PI*2;
      const r=Math.sqrt(1-u*u),speed=(firstPerson?13:10)+Math.random()*9;
      burst.vel.push(new THREE.Vector3(Math.cos(theta)*r*speed,u*speed,Math.sin(theta)*r*speed));
      colorScratch.copy(baseColor).multiplyScalar(.72+Math.random()*.55);
      burst.colors[i*3]=colorScratch.r;burst.colors[i*3+1]=colorScratch.g;burst.colors[i*3+2]=colorScratch.b;
      burst.positions[i*3]=x;burst.positions[i*3+1]=i===0?3:-9999;burst.positions[i*3+2]=z;
    }
    burst.colors[0]=1;burst.colors[1]=1;burst.colors[2]=1;
    burst.geo.attributes.color.needsUpdate=true;
    burst.geo.attributes.position.needsUpdate=true;
  }

  function update(dt, opts={}){
    const {player,speed=0,travel=0,freeRoam=false,rainOn=false,wetness=0,burnout=false,bike=false,firstPerson=false,wind=.3,time=0}=opts;
    const playerPos=player?.position||new THREE.Vector3();
    // Bars and flags recycle down the expressway with the city corridor.
    if(!freeRoam){
      for(const b of bars){
        b.z+=travel;if(b.z>28)b.z-=720;
        const i=b.index,x=b.x,z=b.z;
        barDummy.position.set(x,3.2,z);barDummy.rotation.set(0,0,0);barDummy.scale.set(1,1,1);barDummy.updateMatrix();canopyBatch.setMatrixAt(i,barDummy.matrix);
        barDummy.position.set(x,2.55,z-1.08);barDummy.updateMatrix();fasciaBatch.setMatrixAt(i,barDummy.matrix);
        barDummy.position.set(x,2.57,z-1.195);barDummy.updateMatrix();signBatch.setMatrixAt(i,barDummy.matrix);
        barDummy.position.set(x-2.5,1.55,z-.7);barDummy.updateMatrix();postBatch.setMatrixAt(i*2,barDummy.matrix);
        barDummy.position.set(x+2.5,1.55,z-.7);barDummy.updateMatrix();postBatch.setMatrixAt(i*2+1,barDummy.matrix);
        barDummy.position.set(x,3.76,z-1.06);barDummy.updateMatrix();stripBatch.setMatrixAt(i,barDummy.matrix);
        barDummy.position.set(x,.018,z+1.5);barDummy.rotation.set(-Math.PI/2,0,0);barDummy.updateMatrix();poolBatch.setMatrixAt(i,barDummy.matrix);
      }
      for(const light of barLights){const bar=bars[light.index];light.light.position.z=bar.z-1.4}
      for(const mesh of barBatches)mesh.instanceMatrix.needsUpdate=true
      for(const f of flags){f.g.position.z+=travel;if(f.g.position.z>28)f.g.position.z-=784}
      for(const p of puddles){p.z+=travel;if(p.z>22)p.z-=312;p.cooldown=Math.max(0,p.cooldown-dt);puddleDummy.position.set(p.x,.026,p.z);puddleDummy.rotation.set(-Math.PI/2,0,0);const scale=(1.7+(p.index%3)*.55)/1.7;puddleDummy.scale.set(1.4*scale,.65*scale,1);puddleDummy.updateMatrix();puddleBatch.setMatrixAt(p.index,puddleDummy.matrix)}puddleBatch.instanceMatrix.needsUpdate=true
    }
    // Verlet cloth simulation with pinned pole edge, wind force, gravity and
    // iterative structural/shear constraints. This is lightweight game cloth, not a full solver.
    for(const flag of flags){
      const {geo,base,sim,previous,constraints,phase,cols}=flag;
      const a=geo.attributes.position;
      for(let i=0;i<a.count;i++){
        const pinned=(i%cols)===0;
        if(pinned){sim[i*3]=base[i*3];sim[i*3+1]=base[i*3+1];sim[i*3+2]=base[i*3+2];previous[i*3]=sim[i*3];previous[i*3+1]=sim[i*3+1];previous[i*3+2]=sim[i*3+2];continue}
        const ix=i*3;
        const vx=(sim[ix]-previous[ix])*.986,vy=(sim[ix+1]-previous[ix+1])*.986,vz=(sim[ix+2]-previous[ix+2])*.986;
        previous[ix]=sim[ix];previous[ix+1]=sim[ix+1];previous[ix+2]=sim[ix+2];
        const gust=wind*(.78+Math.sin(time*1.7+phase)*.25)+Math.max(0,Math.sin(time*.43+phase*3))*.65;
        sim[ix]+=vx+Math.sin(time*2.2+phase)*gust*dt*dt*.35;
        sim[ix+1]+=vy-5.8*dt*dt;
        sim[ix+2]+=vz+gust*dt*dt*(.8+(i%cols)/cols);
      }
      for(let pass=0;pass<(mobile?2:5);pass++)for(const [ia,ib,rest] of constraints){
        const ax=ia*3,bx=ib*3,dx=sim[bx]-sim[ax],dy=sim[bx+1]-sim[ax+1],dz=sim[bx+2]-sim[ax+2];
        const len=Math.max(.0001,Math.hypot(dx,dy,dz)),error=(len-rest)/len*.5;
        const aPinned=(ia%cols)===0,bPinned=(ib%cols)===0;
        if(aPinned&&bPinned)continue;
        if(!aPinned&&!bPinned){sim[ax]+=dx*error;sim[ax+1]+=dy*error;sim[ax+2]+=dz*error;sim[bx]-=dx*error;sim[bx+1]-=dy*error;sim[bx+2]-=dz*error}
        else if(aPinned){sim[bx]-=dx*error*2;sim[bx+1]-=dy*error*2;sim[bx+2]-=dz*error*2}
        else{sim[ax]+=dx*error*2;sim[ax+1]+=dy*error*2;sim[ax+2]+=dz*error*2}
      }
      for(let i=0;i<a.count;i++){a.array[i*3]=sim[i*3];a.array[i*3+1]=sim[i*3+1];a.array[i*3+2]=sim[i*3+2]}
      a.needsUpdate=true;geo.computeVertexNormals();
      if(flag.cloth.material){flag.cloth.material.roughness=THREE.MathUtils.clamp(.9-wetness*.22,.58,.94);}
    }
    // Fireworks launch/burst at the horizon, slightly more prominent from the bike cockpit.
    fireworkClock-=dt;
    if(fireworkClock<=0){spawnFirework(player,firstPerson,time);fireworkClock=4.2+Math.random()*3.4}
    for(const f of fireworks)if(f.active){
      f.life-=dt;f.phase+=dt;
      if(!f.exploded){
        const launch=THREE.MathUtils.clamp(f.phase/.62,0,1);
        f.positions[0]=f.launchOrigin.x;f.positions[1]=THREE.MathUtils.lerp(f.launchOrigin.y,f.origin.y,launch);f.positions[2]=f.launchOrigin.z;
        for(let i=1;i<f.positions.length/3;i++)f.positions[i*3+1]=-9999;
        if(launch>=1){
          f.exploded=true;f.phase=0;
          for(let i=0;i<f.positions.length/3;i++){f.positions[i*3]=f.origin.x;f.positions[i*3+1]=f.origin.y;f.positions[i*3+2]=f.origin.z}
        }
      }else{
        for(let i=0;i<f.vel.length;i++){
          const v=f.vel[i];v.y-=5.8*dt;
          const ix=i*3;f.positions[ix]+=v.x*dt;f.positions[ix+1]+=v.y*dt;f.positions[ix+2]+=v.z*dt;
        }
      }
      f.geo.attributes.position.needsUpdate=true;
      f.points.material.opacity=THREE.MathUtils.clamp(f.life/.8,0,1);
      if(f.life<=0){f.active=false;f.points.visible=false}
    }
    // Puddles create a brief crown of droplets; wet burnouts keep throwing water sideways.
    splashCooldown=Math.max(0,splashCooldown-dt);
    let overWater=false;
    for(const p of puddles){
      if(Math.abs(p.z-playerPos.z)<2.2&&Math.abs(p.x-playerPos.x)<2.4)overWater=true;
    }
    if(overWater&&speed>4&&splashCooldown<=0){spray(playerPos,mobile?12:24,Math.min(11,speed*.28),.9);splashCooldown=.22}
    if(burnout&&wetness>.18&&(overWater||rainOn)&&splashCooldown<=0){if(bike){const rear=player.localToWorld(new THREE.Vector3(0,.35,.12));spray(rear,mobile?14:28,4.4,1.15)}else{const leftRear=player.localToWorld(new THREE.Vector3(-.92,.32,1.18)),rightRear=player.localToWorld(new THREE.Vector3(.92,.32,1.18));spray(leftRear,mobile?7:14,4.4,1.15);spray(rightRear,mobile?7:14,4.4,1.15)}splashCooldown=.16}
    for(let i=0;i<dropPool.length;i++){
      const d=dropPool[i];
      if(d.active){d.life-=dt;d.v.y-=9.81*dt;d.p.addScaledVector(d.v,dt);if(d.p.y<.035){d.p.y=.035;d.v.y=Math.abs(d.v.y)*.16;d.v.x*=.62;d.v.z*=.62;d.life-=.14}if(d.life<=0)d.active=false}
      if(d.active){dummy.position.copy(d.p);dummy.scale.set(d.scale*.62,d.scale*1.7,d.scale*.62);dummy.rotation.set(d.v.z*.04,0,-d.v.x*.04);dummy.updateMatrix();droplets.setMatrixAt(i,dummy.matrix)}
      else{dummy.position.set(0,-20,0);dummy.scale.setScalar(0);dummy.updateMatrix();droplets.setMatrixAt(i,dummy.matrix)}
    }
    droplets.instanceMatrix.needsUpdate=true;
    // Truck rolls through the expressway lane, with an automatic tailgate / gravel-spill cycle.
    truck.visible=true;
    truckClock+=dt;
    if(!freeRoam){
      truck.position.z+=travel*.78;
      if(truck.position.z>34){truck.position.z=-360-Math.random()*100;truck.position.x=(Math.random()>.5?3.7:-3.7);truckClock=0;hatchPhase=0;hatchPivot.rotation.x=0}
    }else if(truck.position.z>playerPos.z+35||playerPos.z-truck.position.z>360){
      truck.position.set(playerPos.x+(Math.random()>.5?3.7:-3.7),0,playerPos.z-180);
      truckClock=0;hatchPhase=0;hatchPivot.rotation.x=0;
    }
    const openAt=freeRoam?1.5:4,closeAt=freeRoam?13:17;
    if(truckClock>openAt&&truckClock<closeAt){hatchPhase=THREE.MathUtils.damp(hatchPhase,1,2.2,dt);hatchPivot.rotation.x=-hatchPhase*1.1;pourClock+=dt;if(pourClock>.055){pourClock=0;truck.updateMatrixWorld(true);pourGravel()}}
    else{hatchPhase=THREE.MathUtils.damp(hatchPhase,0,2.2,dt);pourClock=0}
    truck.updateMatrixWorld(true);
    // Settling gravel pieces form a visible trail; a passing vehicle kicks them up in a fan.
    for(let i=0;i<gravelBits.length;i++){
      const bit=gravelBits[i];
      if(bit.active){
        bit.p.z+=travel;
        if(!bit.settled){
          bit.v.y-=9.81*dt;bit.p.addScaledVector(bit.v,dt);
          if(bit.p.y<=.12){bit.p.y=.12;bit.v.y*= -.24;if(Math.abs(bit.v.y)<.8){bit.v.y=0;bit.settled=true;bit.v.x*=.2;bit.v.z=0}}
        }else if(!freeRoam&&speed>7&&Math.abs(bit.p.z-playerPos.z)<2.4&&Math.abs(bit.p.x-playerPos.x)<2.1){
          bit.settled=false;bit.v.set((bit.p.x-playerPos.x)*2+(Math.random()-.5)*6,3+Math.random()*5,1+Math.random()*4);bit.p.y+=.06;
          if(Math.random()<.28)spray(bit.p,mobile?3:6,3,.6);
        }else if(Math.abs(bit.p.z-playerPos.z)>280||bit.p.z>playerPos.z+22){bit.active=false}
        if(bit.active){
          dummy.position.copy(bit.p);dummy.rotation.copy(bit.rot);dummy.scale.setScalar(bit.scale);dummy.updateMatrix();gravel.setMatrixAt(i,dummy.matrix);
        }
      }
      if(!bit.active){dummy.position.set(0,-30,0);dummy.scale.setScalar(0);dummy.updateMatrix();gravel.setMatrixAt(i,dummy.matrix)}
    }
    gravel.instanceMatrix.needsUpdate=true;
  }
  return {root,bars,flags,puddles,truck,fireworks,gravel,update,diagnostics:()=>({bars:bars.length,flags:flags.length,fireworks:fireworks.length,puddles:puddles.length,waterDropletPool:dropPool.length,gravelPool:gravelCapacity,gravelPieces:gravelBits.filter(x=>x.active).length,truckWheels:18,truckWheelDrawCalls:2,barDrawCalls:6,puddleDrawCalls:1,truckVisible:truck.visible})};
}
