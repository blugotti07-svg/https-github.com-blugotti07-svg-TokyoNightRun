import * as THREE from 'three';

/**
 * Builds a modular, data-driven Tokyo-inspired city belt for the current
 * forward-scrolling prototype. Each 200 m district chunk recycles as the
 * player advances, keeping the scene bounded for mobile hardware while
 * preserving a clear migration path to UE5 World Partition / PCG.
 */
export function createOpenWorld(THREERef, scene) {
  const T = THREERef || THREE;
  const CHUNK_LENGTH = 200;
  const LOOP_LENGTH = CHUNK_LENGTH * 9;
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
    { id: 'ueno', name: 'UENO · PARK AND CULTURE', palette: [0x354337, 0x4a4c3d, 0x252f2d], sign: 0xd7b56d, height: .88 }
  ];

  const asphalt = new T.MeshStandardMaterial({ color: 0x252b35, roughness: .9, metalness: .08 });
  const sidewalk = new T.MeshStandardMaterial({ color: 0x555563, roughness: .92 });
  const curb = new T.MeshStandardMaterial({ color: 0x9aa2ad, roughness: .8 });
  const concrete = new T.MeshStandardMaterial({ color: 0x4b5360, roughness: .85 });
  const steel = new T.MeshStandardMaterial({ color: 0x4d5a68, metalness: .82, roughness: .3 });
  const glass = new T.MeshPhysicalMaterial({ color: 0x18283b, metalness: .58, roughness: .18, clearcoat: .8 });
  const neonMaterials = [0xff397d, 0x24c9ff, 0xa46cff, 0xffb84d, 0x70e0c1].map(color =>
    new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: .28 })
  );

  function rng(seed) {
    let n = seed >>> 0;
    return () => { n = (n * 1664525 + 1013904223) >>> 0; return n / 4294967296; };
  }
  function box(parent, w, h, d, material, x, y, z, cast = true) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function makeFacadeTexture(seed, warm) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#111a29'; ctx.fillRect(0, 0, 256, 512);
    const random = rng(seed);
    for (let y = 12; y < 500; y += 27) for (let x = 10; x < 250; x += 24) {
      const lit = random() > .34;
      ctx.fillStyle = lit ? (warm ? (random() > .5 ? '#ffc879' : '#ff9f70') : (random() > .5 ? '#72dfff' : '#e78cbd')) : '#101827';
      ctx.fillRect(x, y, 13, 17);
      if (lit) { ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x + 2, y + 2, 2, 13); }
    }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(1, 1);
    return texture;
  }
  const facadeTextures = new Map();
  function makeTower(parent, random, district, x, z, warm = false) {
    const w = 9 + random() * 13;
    const d = 10 + random() * 13;
    const h = (12 + random() * 35) * district.height;
    const textureKey = district.id + (warm ? '-warm' : '-cool');
    if (!facadeTextures.has(textureKey)) facadeTextures.set(textureKey, makeFacadeTexture(9301 + districts.indexOf(district) * 97, warm));
    const mat = new T.MeshStandardMaterial({
      color: district.palette[Math.floor(random() * district.palette.length)],
      map: facadeTextures.get(textureKey),
      emissive: district.palette[0], emissiveIntensity: .12,
      roughness: .68, metalness: .24
    });
    const tower = box(parent, w, h, d, mat, x, h / 2, z);
    tower.userData.worldAsset = 'procedural-building';
    if (random() > .3) {
      box(parent, w * .72, .85, .28, neonMaterials[Math.floor(random() * neonMaterials.length)],
        x, Math.min(h - 1.5, h * (.34 + random() * .3)), z + d / 2 + .18, false);
    }
    if (h > 32) {
      box(parent, w * .18, 2.2, d * .18, steel, x, h + 1.1, z, false);
      box(parent, w * .12, .18, d * .12, neonMaterials[2], x, h + 2.3, z, false);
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

  districts.forEach((district, index) => {
    const random = rng(9301 + index * 1777);
    const root = new T.Group();
    root.position.z = -index * CHUNK_LENGTH;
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

    // District gateway pylons make transitions legible from the road.
    for (const side of [-1, 1]) {
      box(root, 1.1, 13, 1.1, neonMaterials[index % neonMaterials.length], side * 18, 6.5, -8, false);
      box(root, 8, .5, .7, neonMaterials[index % neonMaterials.length], side * 18, 13, -8, false);
    }
    scene.add(root);
    chunks.push({ root, district });
  });

  let distanceTravelled = 0;
  function update(travel) {
    distanceTravelled += Math.max(0, travel || 0);
    for (const chunk of chunks) {
      chunk.root.position.z += travel || 0;
      if (chunk.root.position.z > 90) chunk.root.position.z -= LOOP_LENGTH;
    }
  }
  function getDistrictName(distance = distanceTravelled) {
    const index = Math.floor(Math.max(0, distance) / CHUNK_LENGTH) % districts.length;
    return districts[index].name;
  }
  return {
    chunks,
    districts,
    update,
    getDistrictName,
    diagnostics: () => ({ districtCount: districts.length, cityChunks: chunks.length, districtNames: districts.map(d => d.name) })
  };
}
