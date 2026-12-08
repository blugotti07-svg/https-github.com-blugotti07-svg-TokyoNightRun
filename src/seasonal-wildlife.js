import * as THREE from 'three';

export function applyWetPaintState(paint, base, wetness) {
  if (!paint || !base) return false;
  const amount = Number.isFinite(Number(wetness)) ? Math.max(0, Math.min(1, Number(wetness))) : 0;
  paint.roughness = base.roughness + (.105 - base.roughness) * amount;
  paint.clearcoat = base.clearcoat + (1 - base.clearcoat) * amount;
  paint.clearcoatRoughness = base.clearcoatRoughness + (.025 - base.clearcoatRoughness) * amount;
  paint.envMapIntensity = base.envMapIntensity + (2.8 - base.envMapIntensity) * amount;
  return true;
}

/**
 * Lightweight seasonal road wildlife and windshield surface simulation.
 * Uses pooled meshes and bounded counts so it scales down on mobile GPUs.
 */
export function createSeasonalWildlife(THREERef, scene, { mobile = false, paint = null, onWindshieldImpact = () => {} } = {}) {
  const T = THREERef || THREE;
  const paintBase = paint ? {
    roughness: Number.isFinite(paint.roughness) ? paint.roughness : .5,
    clearcoat: Number.isFinite(paint.clearcoat) ? paint.clearcoat : 0,
    clearcoatRoughness: Number.isFinite(paint.clearcoatRoughness) ? paint.clearcoatRoughness : .1,
    envMapIntensity: Number.isFinite(paint.envMapIntensity) ? paint.envMapIntensity : 1
  } : null;
  const leafWorldScratch = new T.Vector3();
  const forwardScratch = new T.Vector3();
  const frontScratch = new T.Vector3();
  const root = new T.Group();
  root.name = 'TNR pigeons, windshield water and seasonal debris';
  scene.add(root);

  const bodyMat = new T.MeshStandardMaterial({ color: 0x68727e, roughness: .84 });
  const neckMat = new T.MeshStandardMaterial({ color: 0x344e62, roughness: .72, metalness: .12 });
  const wingMat = new T.MeshStandardMaterial({ color: 0x89919a, roughness: .9 });
  const darkMat = new T.MeshStandardMaterial({ color: 0x202630, roughness: .8 });
  const beakMat = new T.MeshStandardMaterial({ color: 0xd6a34f, roughness: .72 });
  const birds = [];
  const birdCount = mobile ? 10 : 18;
  const sphere = new T.SphereGeometry(1, 10, 8);
  for (let i = 0; i < birdCount; i++) {
    const bird = new T.Group();
    const body = new T.Mesh(sphere, bodyMat);
    body.scale.set(.19, .16, .31); body.position.y = .28; bird.add(body);
    const neck = new T.Mesh(sphere, neckMat);
    neck.scale.set(.09, .16, .09); neck.position.set(0, .4, -.19); bird.add(neck);
    const head = new T.Mesh(sphere, neckMat);
    head.scale.set(.105, .105, .105); head.position.set(0, .51, -.24); bird.add(head);
    const beak = new T.Mesh(new T.ConeGeometry(.035, .12, 5), beakMat);
    beak.rotation.x = -Math.PI / 2; beak.position.set(0, .49, -.36); bird.add(beak);
    for (const side of [-1, 1]) {
      const eye = new T.Mesh(new T.SphereGeometry(.018, 6, 5), darkMat);
      eye.position.set(side * .09, .53, -.27); bird.add(eye);
    }
    const wings = [];
    for (const side of [-1, 1]) {
      const pivot = new T.Group(); pivot.position.set(side * .12, .37, .01); bird.add(pivot);
      const wing = new T.Mesh(new T.BoxGeometry(.34, .035, .24, 2, 1, 2), wingMat);
      wing.position.x = side * .17; wing.rotation.z = side * -.08; pivot.add(wing); wings.push({ pivot, side });
    }
    bird.scale.setScalar(.82 + (i % 4) * .08);
    bird.position.set(((i % 5) - 2) * 2.8, .22, -12 - Math.floor(i / 5) * 24);
    root.add(bird);
    birds.push({ bird, wings, phase: i * 1.73, flying: false, hit: false, cooldown: 0,
      bravery: i % 5 === 0, vx: 0, vz: 0, respawn: 0, type: i % 3 });
  }

  // Small water beads sit just above the player windshield and are cleared by the wiper sweep.
  const droplets = [];
  const dropletMat = new T.MeshPhysicalMaterial({ color: 0xa9d9f3, metalness: .12, roughness: .06, transparent: true, opacity: .72, clearcoat: 1 });
  const dropletGeo = new T.SphereGeometry(.018, 7, 5);
  const dropletRoot = new T.Group(); dropletRoot.name = 'windshield water beads'; root.add(dropletRoot);
  for (let i = 0; i < (mobile ? 18 : 34); i++) {
    const bead = new T.Mesh(dropletGeo, dropletMat);
    bead.position.set((Math.random() - .5) * 1.18, 1.2 + Math.random() * .43, -.735);
    bead.scale.setScalar(.45 + Math.random() * 1.15);
    dropletRoot.add(bead); droplets.push({ mesh: bead, life: 0, active: Math.random() > .24 });
    bead.visible = droplets[i].active;
  }
  let dropletClock = 0, splashCooldown = 0, cleanTimer = 0, leafClock = 0, hitCount = 0, runoverCount = 0;
  const leaves = [];
  const leafMat = new T.MeshStandardMaterial({ color: 0xe5a44b, roughness: .88, side: T.DoubleSide });
  const leafGeo = new T.PlaneGeometry(.13, .08);
  for (let i = 0; i < 12; i++) {
    const leaf = new T.Mesh(leafGeo, leafMat);
    leaf.rotation.x = -Math.PI / 2; leaf.position.set((Math.random() - .5) * 1.4, .98, (Math.random() - .5) * 2.4);
    leaf.visible = false; root.add(leaf); leaves.push(leaf);
  }
  const sparkleCount = mobile ? 18 : 36;
  const sparkleGeo = new T.BufferGeometry();
  const sparklePositions = new Float32Array(sparkleCount * 3);
  sparkleGeo.setAttribute('position', new T.BufferAttribute(sparklePositions, 3));
  const sparkleMat = new T.PointsMaterial({ color: 0xbcefff, size: .13, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
  const sparkles = new T.Points(sparkleGeo, sparkleMat); sparkles.frustumCulled = false; root.add(sparkles);

  function seedDroplets(amount = 2) {
    let added = 0;
    for (const d of droplets) {
      if (d.active) continue;
      d.active = true; d.life = 0; d.mesh.visible = true;
      d.mesh.position.set((Math.random() - .5) * 1.18, 1.18 + Math.random() * .48, -.735);
      d.mesh.scale.setScalar(.45 + Math.random() * 1.25);
      if (++added >= amount) break;
    }
  }
  function update(dt, { player, speed = 0, travel = 0, freeRoam = false, rainOn = false, snowOn = false, wiperSweep = 0, wetness = 0 } = {}) {
    if (!player) return;
    dropletRoot.position.copy(player.position); dropletRoot.rotation.y = player.rotation.y;
    dropletClock -= dt; splashCooldown = Math.max(0, splashCooldown - dt); leafClock += dt; cleanTimer = Math.max(0, cleanTimer - dt);
    if (rainOn && dropletClock <= 0) { seedDroplets(mobile ? 1 : 2); dropletClock = .16 + Math.random() * .2; }
    if (!rainOn && !snowOn) {
      for (const d of droplets) { d.active = false; d.mesh.visible = false; }
    } else {
      for (const d of droplets) if (d.active) {
        d.life += dt;
        const wipeBand = Math.abs(d.mesh.position.x * 1.12 - wiperSweep * .72);
        if (wipeBand < .11 && (rainOn || snowOn)) { d.active = false; d.mesh.visible = false; }
      }
    }

    // Petals/leaves can cling to the paint in sakura streets; a puddle wash clears them.
    if (leafClock > 6.5 && speed > 2) {
      leafClock = 0;
      const leaf = leaves.find(l => !l.visible);
      if (leaf && Math.random() < .56) { leaf.visible = true; leaf.userData.localOffset = new T.Vector3((Math.random() - .5) * 1.45, 1.01, (Math.random() - .5) * 2.7); leaf.rotation.z = Math.random() * 6.28; }
    }
    const zPuddle = Math.abs(((player.position.z + 18) % 72 + 72) % 72 - 36);
    const nearRoadPuddle = Math.abs(player.position.x) < 8.2 && zPuddle < 1.6;
    if (nearRoadPuddle && speed > 7 && splashCooldown <= 0) {
      splashCooldown = 8.5; cleanTimer = 2.8;
      for (const leaf of leaves) leaf.visible = false;
      for (const d of droplets) { d.active = false; d.mesh.visible = false; }

      for (let i = 0; i < sparkleCount; i++) {
        sparklePositions[i * 3] = player.position.x + (Math.random() - .5) * 2.8;
        sparklePositions[i * 3 + 1] = .5 + Math.random() * 1.5;
        sparklePositions[i * 3 + 2] = player.position.z + (Math.random() - .5) * 4.4;
      }
      sparkleGeo.attributes.position.needsUpdate = true; sparkleMat.opacity = .9;
    }
    if (cleanTimer <= 0) sparkleMat.opacity = Math.max(0, sparkleMat.opacity - dt * 1.2);

    const paintWetness = Math.max(
      Number.isFinite(wetness) ? T.MathUtils.clamp(wetness, 0, 1) : 0,
      T.MathUtils.clamp(cleanTimer / 2.8, 0, 1)
    );
    applyWetPaintState(paint, paintBase, paintWetness);
    for (const leaf of leaves) if (leaf.visible && leaf.userData.localOffset) {
      leafWorldScratch.copy(leaf.userData.localOffset);
      leaf.position.copy(player.localToWorld(leafWorldScratch));
      leaf.rotation.y = player.rotation.y;
    }
    forwardScratch.set(0, 0, -1).applyQuaternion(player.quaternion);
    frontScratch.copy(player.position).addScaledVector(forwardScratch, 1.8);
    for (const p of birds) {
      const b = p.bird;
      if (p.cooldown > 0) p.cooldown -= dt;
      if (p.respawn > 0) {
        p.respawn -= dt;
        if (p.respawn <= 0) { p.hit = false; p.flying = false; b.visible = true; b.position.set(player.position.x + (Math.random() - .5) * 16, .22, player.position.z - 12 - Math.random() * 65); }
        continue;
      }
      if (!b.visible) continue;
      if (!freeRoam) b.position.z += travel;
      else if (!p.flying) { b.position.x += Math.sin(p.phase + performance.now() * .0004) * dt * .22; b.position.z += Math.cos(p.phase) * dt * .18; }
      if (freeRoam && !p.flying && Math.hypot(b.position.x-player.position.x,b.position.z-player.position.z)>95) {
        b.position.set(player.position.x+(Math.random()-.5)*18,.22,player.position.z-18-Math.random()*58);
      }
      const dx = b.position.x - frontScratch.x, dz = b.position.z - frontScratch.z;
      const distance = Math.hypot(dx, dz);
      if (!p.flying && distance < 11 && speed > 2 && !p.bravery) {
        p.flying = true; p.vx = Math.sign(dx || (p.phase % 2 ? 1 : -1)) * (2.1 + Math.random() * 2.5); p.vz = 1.8 + Math.random() * 2.5; b.position.y = .8 + Math.random() * .35;
      }
      if (distance < 1.55 && p.cooldown <= 0 && speed > 4) {
        p.hit = true; p.cooldown = 5; p.respawn = 5.5; b.visible = false;
        if (b.position.y > .62 || p.flying) { hitCount++; onWindshieldImpact(new T.Vector3(b.position.x, 1.3, b.position.z), speed); }
        else runoverCount++;
        continue;
      }
      if (p.flying) {
        b.position.x += p.vx * dt; b.position.y = Math.max(.45, b.position.y + Math.sin(performance.now() * .009 + p.phase) * dt * .65);
        b.position.z += p.vz * dt + (freeRoam ? 0 : travel);
        p.vx *= Math.pow(.985, dt * 60); p.vz *= Math.pow(.985, dt * 60);
        for (const w of p.wings) w.pivot.rotation.z = Math.sin(performance.now() * .035 + p.phase) * .62 * w.side;
        if (distance > 24) { p.flying = false; b.position.y = .22; }
      } else {
        b.position.y = .22 + Math.sin(performance.now() * .003 + p.phase) * .018;
        for (const w of p.wings) w.pivot.rotation.z = 0;
      }
      b.rotation.y = Math.atan2(p.vx, -Math.max(.1, p.vz)) + (p.flying ? 0 : Math.sin(p.phase) * .15);
      if (b.position.z > player.position.z + 20) b.position.z = player.position.z - 90 - Math.random() * 55;
    }
  }
  return {
    update,
    diagnostics: () => ({ pigeons: birds.length, windshieldDroplets: droplets.length, leavesOnVehicle: leaves.filter(l => l.visible).length, windshieldHits: hitCount, runovers: runoverCount, puddleCleaning: cleanTimer > 0 })
  };
}
