/**
 * In-game vehicle validation lane and low-overhead telemetry recorder.
 * Visual markers are an overlay on the existing expressway collision surface;
 * the module does not replace or bypass the production vehicle/tire solver.
 */
export function createVehicleTestTrack(THREE, scene, car) {
  const group = new THREE.Group();
  group.name = 'TNR_VehicleValidationTrack';
  group.visible = false;
  const materials = {
    cyan: new THREE.MeshStandardMaterial({ color: 0x36dfff, emissive: 0x087da8, emissiveIntensity: 1.8, metalness: .35, roughness: .28 }),
    pink: new THREE.MeshStandardMaterial({ color: 0xff4f9a, emissive: 0x8d174c, emissiveIntensity: 1.5, metalness: .2, roughness: .35 }),
    white: new THREE.MeshStandardMaterial({ color: 0xeaf4ff, emissive: 0x536c88, emissiveIntensity: .7, roughness: .45 }),
    orange: new THREE.MeshStandardMaterial({ color: 0xffa13a, emissive: 0x8a3c08, emissiveIntensity: 1.2, roughness: .55 })
  };
  const gateZ = [-42, -95, -150, -210, -275];
  function makeGate(z, material, label) {
    const gate = new THREE.Group();
    gate.position.set(0, 0, z);
    for (const x of [-9.5, 9.5]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(.18, 4.2, .22), material);
      post.position.set(x, 2.1, 0);
      gate.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(19.2, .16, .24), material);
    beam.position.y = 4.12;
    gate.add(beam);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(19, .025, 1.25), new THREE.MeshBasicMaterial({ color: material.color, transparent: true, opacity: .32, depthWrite: false }));
    marker.position.y = .035;
    gate.add(marker);
    gate.userData.label = label;
    group.add(gate);
  }
  makeGate(gateZ[0], materials.cyan, 'BRAKING START');
  makeGate(gateZ[1], materials.orange, 'WET / DRY COMPARISON');
  makeGate(gateZ[2], materials.pink, 'BRAKE + TURN');
  makeGate(gateZ[3], materials.cyan, 'STEADY-STATE CORNER');
  makeGate(gateZ[4], materials.pink, 'DRIFT / THERMAL');
  // Reusable cones at the road margins define the validation corridor.
  const coneGeometry = new THREE.ConeGeometry(.22, .72, 8);
  for (let z = -32; z >= -290; z -= 13) {
    for (const x of [-8.8, 8.8]) {
      const cone = new THREE.Mesh(coneGeometry, materials.orange);
      cone.position.set(x, .36, z);
      cone.rotation.z = Math.PI;
      group.add(cone);
    }
  }
  const stopMarker = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .035, 20), materials.pink);
  stopMarker.rotation.x = -Math.PI / 2;
  stopMarker.visible = false;
  group.add(stopMarker);
  scene.add(group);

  const panel = document.getElementById('tnrTestTrackPanel');
  const readouts = {
    speed: document.getElementById('tnrTestSpeed'),
    distance: document.getElementById('tnrTestDistance'),
    temperature: document.getElementById('tnrTestTemperature'),
    slip: document.getElementById('tnrTestSlip'),
    balance: document.getElementById('tnrTestBalance'),
    brake: document.getElementById('tnrTestBrake'),
    lap: document.getElementById('tnrTestLapCount'),
    results: document.getElementById('tnrTestResults')
  };
  let active = false;
  let previousBrake = false;
  let braking = false;
  let brakingDistance = 0;
  let lastTelemetryUpdate = 0;
  let sampleAccumulator = 0;
  let sampleCount = 0;
  let temperatureTotal = 0;
  let gripTotal = 0;
  let maxSlipAngle = 0;
  let maxSlipRatio = 0;
  let speedTotal = 0;
  let lapNumber = 0;
  const laps = [];
  const maxLaps = 100;
  let lastSnapshot = null;

  function setActive(enabled) {
    active = !!enabled;
    group.visible = active;
    if (panel) panel.hidden = !active;
    if (active) {
      stopMarker.visible = false;
      braking = false;
      previousBrake = false;
      brakingDistance = 0;
      lastTelemetryUpdate = 0;
      toastSafe('VEHICLE VALIDATION TRACK · ACTIVE');
    }
    return active;
  }
  function toastSafe(message) {
    const toast = document.getElementById('toast');
    if (toast) { toast.textContent = message; toast.style.opacity = '1'; }
  }
  function resetSession() {
    laps.length = 0;
    lapNumber = 0;
    braking = false;
    previousBrake = false;
    brakingDistance = 0;
    stopMarker.visible = false;
    sampleAccumulator = 0;
    sampleCount = 0;
    temperatureTotal = gripTotal = maxSlipAngle = maxSlipRatio = speedTotal = 0;
    renderLapList();
  }
  function updateFrame(dt, snapshot) {
    if (!active || !snapshot) return;
    lastSnapshot = snapshot;
    const safeDt = Math.min(.0333, Math.max(0, Number(dt) || 0));
    const brakeNow = !!snapshot.brake;
    if (brakeNow && !previousBrake) {
      braking = true;
      brakingDistance = 0;
      stopMarker.visible = false;
    }
    if (braking) {
      brakingDistance += Math.max(0, Math.abs(snapshot.speed || 0)) * safeDt;
      if (Math.abs(snapshot.speed || 0) < .45 && !brakeNow) {
        braking = false;
        stopMarker.position.set(snapshot.x || 0, .065, snapshot.z || 0);
        stopMarker.visible = true;
      }
    }
    previousBrake = brakeNow;
    const frontSlip = Math.abs(snapshot.frontSlipAngle || 0);
    const rearSlip = Math.abs(snapshot.rearSlipAngle || 0);
    let balance = 'BALANCED';
    if (frontSlip > rearSlip + .035) balance = 'UNDERSTEER';
    else if (rearSlip > frontSlip + .035) balance = 'OVERSTEER';
    sampleAccumulator += safeDt;
    if (sampleAccumulator >= .1) {
      sampleAccumulator %= .1;
      sampleCount++;
      temperatureTotal += snapshot.averageTemperature || 22;
      gripTotal += snapshot.averageThermalGrip || 1;
      speedTotal += Math.abs(snapshot.speed || 0);
      maxSlipAngle = Math.max(maxSlipAngle, Math.abs(snapshot.peakSlipAngle || 0));
      maxSlipRatio = Math.max(maxSlipRatio, Math.abs(snapshot.peakSlipRatio || 0));
    }
    if (lastTelemetryUpdate < 0.1) lastTelemetryUpdate += safeDt;
    if (lastTelemetryUpdate >= .1) {
      lastTelemetryUpdate = 0;
      if (readouts.speed) readouts.speed.textContent = (Math.abs(snapshot.speed || 0) * 3.6).toFixed(1) + ' km/h';
      if (readouts.distance) readouts.distance.textContent = brakingDistance.toFixed(1) + ' m';
      if (readouts.temperature) readouts.temperature.textContent = (snapshot.averageTemperature || 22).toFixed(1) + ' °C';
      if (readouts.slip) readouts.slip.textContent = (Math.max(frontSlip, rearSlip) * 180 / Math.PI).toFixed(1) + '°';
      if (readouts.balance) {
        readouts.balance.textContent = balance;
        readouts.balance.dataset.state = balance.toLowerCase();
      }
      if (readouts.brake) readouts.brake.textContent = braking ? 'BRAKING · MEASURING' : stopMarker.visible ? 'STOPPED · DISTANCE CAPTURED' : 'WAITING FOR BRAKING';
    }
  }
  function recordLap() {
    if (!active || !sampleCount || !lastSnapshot || laps.length >= maxLaps) return null;
    lapNumber++;
    const entry = Object.freeze({
      lap: lapNumber,
      averageSpeedKmh: Number((speedTotal / sampleCount * 3.6).toFixed(1)),
      averageTireTemperatureC: Number((temperatureTotal / sampleCount).toFixed(1)),
      averageThermalGrip: Number((gripTotal / sampleCount).toFixed(3)),
      peakSlipAngleDeg: Number((maxSlipAngle * 180 / Math.PI).toFixed(2)),
      peakSlipRatio: Number(maxSlipRatio.toFixed(3)),
      capturedAt: new Date().toISOString()
    });
    laps.push(entry);
    sampleAccumulator = 0;
    sampleCount = 0;
    temperatureTotal = gripTotal = maxSlipAngle = maxSlipRatio = speedTotal = 0;
    renderLapList();
    return entry;
  }
  function renderLapList() {
    if (readouts.lap) readouts.lap.textContent = String(laps.length);
    if (readouts.results) readouts.results.textContent = laps.length
      ? laps.slice(-8).map(row => 'L' + row.lap + '  ' + row.averageTireTemperatureC + '°C  GRIP ' + row.averageThermalGrip + '  SLIP ' + row.peakSlipAngleDeg + '°').join('\n')
      : 'No laps recorded yet.';
  }
  function exportResults() {
    const payload = { route: 'TNR gameplay vehicle validation route', laps: [...laps] };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tnr-vehicle-validation-laps.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function diagnostics() {
    return { active, lapsRecorded: laps.length, braking, brakingDistanceM: Number(brakingDistance.toFixed(2)),
      stopMarkerVisible: stopMarker.visible, telemetryRateHz: 10, perFrameDomWrites: false,
      results: laps.slice(-10), lastSnapshot };
  }
  return Object.freeze({ setActive, resetSession, updateFrame, recordLap, exportResults, diagnostics, get active() { return active; } });
}
