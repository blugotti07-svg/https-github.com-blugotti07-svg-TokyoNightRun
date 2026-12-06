import * as THREE from 'three';

/** Original decorative koi ponds with animated fish, ripples and landscaped stone rims. */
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
  const orangeMat = new T.MeshStandardMaterial({ color: 0xe65a25, roughness: .42 });
  const whiteMat = new T.MeshPhysicalMaterial({ color: 0xf1eee2, roughness: .38, clearcoat: .35 });
  const blackMat = new T.MeshStandardMaterial({ color: 0x252b32, roughness: .5 });
  const ponds = [];
  const fishLimit = mobile ? 2 : 3;
  const dummy = new T.Object3D();

  function makeFish(parent, seed, radius) {
    const fish = new T.Group();
    const body = new T.Mesh(new T.SphereGeometry(.34, 14, 10), whiteMat);
    body.scale.set(.72, .62, 1.45);
    fish.add(body);
    for (const [x,y,z,scale] of [[-.12,.15,-.12,.42],[.13,.13,.1,.35],[-.08,-.12,.25,.28]]) {
      const patch = new T.Mesh(new T.SphereGeometry(.2, 10, 8), orangeMat);
      patch.position.set(x,y,z); patch.scale.set(scale,.38,.56); fish.add(patch);
    }
    const tail = new T.Mesh(new T.BufferGeometry(), orangeMat);
    const tailShape = new T.Shape();
    tailShape.moveTo(0,0); tailShape.quadraticCurveTo(-.48,.32,-.62,.02);
    tailShape.quadraticCurveTo(-.45,-.3,0,0);
    tail.geometry = new T.ShapeGeometry(tailShape);
    tail.position.z = .43; tail.position.y = .02; fish.add(tail);
    const fin = new T.Mesh(new T.ConeGeometry(.12,.36,5), whiteMat);
    fin.rotation.x = Math.PI/2; fin.position.set(0,.17,.05); fish.add(fin);
    const eyeMat = new T.MeshBasicMaterial({color:0x080b10});
    for(const side of [-1,1]) {const eye=new T.Mesh(new T.SphereGeometry(.035,7,6),eyeMat);eye.position.set(side*.19,.09,-.34);fish.add(eye)}
    parent.add(fish);
    return { group:fish, tail, phase:seed*1.7, radius, speed:.22+seed*.035, offset:seed*2.1 };
  }

  function addPond(x, z, index, expressway = false) {
    const pond = new T.Group();
    pond.position.set(x, 0, z);
    pond.userData.expressway = expressway;
    const base = new T.Mesh(new T.CylinderGeometry(5.25,5.4,.42,32),stoneMat);
    base.position.y=.02; base.receiveShadow=true; base.castShadow=true; pond.add(base);
    const water = new T.Mesh(new T.CircleGeometry(4.95,48),waterMat);
    water.rotation.x=-Math.PI/2; water.position.y=.245; water.receiveShadow=true; pond.add(water);
    const rim = new T.Mesh(new T.TorusGeometry(5.05,.2,8,48),pebbleMat);
    rim.rotation.x=Math.PI/2; rim.position.y=.3; pond.add(rim);
    const random = (n)=>{const v=Math.sin((index+1)*91.7+n*17.3)*43758.5453;return v-Math.floor(v)};
    for(let i=0;i<18;i++){
      const a=i/18*Math.PI*2, r=5.25+random(i)*.28;
      const rock=new T.Mesh(new T.DodecahedronGeometry(.18+random(i+21)*.2,0),pebbleMat);
      rock.position.set(Math.cos(a)*r,.28,Math.sin(a)*r);rock.scale.y=.55;pond.add(rock);
    }
    for(let i=0;i<3;i++){
      const a=random(i+50)*Math.PI*2,r=2.4+random(i+70)*1.3;
      const lily=new T.Mesh(new T.CircleGeometry(.48+random(i+90)*.18,14,0,Math.PI*1.72),lilyMat);
      lily.rotation.x=-Math.PI/2;lily.rotation.z=a;lily.position.set(Math.cos(a)*r,.29,Math.sin(a)*r);pond.add(lily);
      const flower=new T.Mesh(new T.SphereGeometry(.09,8,6),new T.MeshBasicMaterial({color:i%2?0xffd6e6:0xfff0bf}));
      flower.position.set(lily.position.x,.34,lily.position.z);pond.add(flower);
    }
    const fish=[];
    for(let i=0;i<fishLimit;i++)fish.push(makeFish(pond,index*4+i+1,1.05+random(i+120)*2.2));
    const rippleMat=new T.MeshBasicMaterial({color:0x91d5e9,transparent:true,opacity:.22,depthWrite:false});
    const ripples=[];
    for(let i=0;i<2;i++){
      const ring=new T.Mesh(new T.RingGeometry(.28,.34,32),rippleMat.clone());
      ring.rotation.x=-Math.PI/2;ring.position.set((i?1:-1)*1.7,.265,(i?-.8:.9));pond.add(ring);
      ripples.push({mesh:ring,phase:i*Math.PI});
    }
    root.add(pond);ponds.push({group:pond,fish,ripples,expressway});
  }

  [[-250,-250], [250,-250], [-250,250], [250,250]].forEach(([x,z],i)=>addPond(x,z,i,false));
  [[-78,-180], [78,-420], [-78,-720], [78,-1020]].forEach(([x,z],i)=>addPond(x,z,i+4,true));

  function update(dt, { freeRoam = true, travel = 0 } = {}) {
    for(const pond of ponds){
      pond.group.visible = pond.expressway ? !freeRoam : freeRoam;
      if(pond.expressway){
        pond.group.position.z += travel;
        if(pond.group.position.z > 35) pond.group.position.z -= 1200;
      }
      for(const fish of pond.fish){
        fish.phase += dt*fish.speed;
        const a=fish.phase+fish.offset;
        fish.group.position.set(Math.cos(a)*fish.radius,.43+Math.sin(a*2.1)*.045,Math.sin(a)*fish.radius);
        fish.group.rotation.y=-a+Math.PI/2;
        fish.tail.rotation.y=Math.sin(fish.phase*7)*.34;
      }
      for(const ripple of pond.ripples){
        ripple.phase += dt*.8;
        const pulse=(ripple.phase%(Math.PI*2))/(Math.PI*2);
        ripple.mesh.scale.setScalar(.7+pulse*1.35);
        ripple.mesh.material.opacity=.22*(1-pulse);
      }
    }
  }
  return {
    root, update,
    diagnostics:()=>({ponds:ponds.length,fish:ponds.reduce((n,p)=>n+p.fish.length,0),expresswayPonds:ponds.filter(p=>p.expressway).length,freeRoamPonds:ponds.filter(p=>!p.expressway).length})
  };
}
