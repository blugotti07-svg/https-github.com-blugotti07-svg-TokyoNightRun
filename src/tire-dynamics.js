/**
 * Compact brush/Pacejka-inspired tire model for the browser prototype.
 * Inputs and outputs are SI units. Forces are friction-circle limited and
 * load-sensitive; this is a controllable game model, not a validated tire rig.
 */
export function createTireDynamics({
  peakFriction = 1.12,
  longitudinalStiffness = 10.5,
  corneringStiffness = 7.8,
  loadSensitivity = .12,
  rollingResistance = .014,
  maxSteerAngle = .58,
  wheelInertia = 1.35,
  referenceLoad = 3500,
  peakSlipRatio = .12,
  peakSlipAngleRad = .14,
  postPeakFalloff = .65
} = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const curveWithPeak = (slip, peakSlip, stiffness, mu) => {
    const peak = Math.max(.01, peakSlip);
    const magnitude = Math.abs(slip);
    const peakResponse = Math.tanh(stiffness * peak / Math.max(.05, mu));
    const normalizedResponse = Math.tanh(stiffness * Math.min(magnitude, peak) / Math.max(.05, mu))
      / Math.max(1e-6, peakResponse);
    const postPeak = Math.exp(-Math.max(0, postPeakFalloff) * Math.max(0, magnitude / peak - 1));
    return Math.sign(slip) * normalizedResponse * postPeak;
  };
  const states = new Map();
  let last = { wheels: 0, totalLongitudinalForce: 0, totalLateralForce: 0, peakSlipRatio: 0, peakSlipAngle: 0 };

  function solveWheel(id, input = {}) {
    const vx = Number.isFinite(input.longitudinalVelocity) ? input.longitudinalVelocity : 0;
    const vy = Number.isFinite(input.lateralVelocity) ? input.lateralVelocity : 0;
    const omega = Number.isFinite(input.angularVelocity) ? input.angularVelocity : 0;
    const radius = Math.max(.05, input.radius || .34);
    const load = Math.max(0, input.normalLoad || 0);
    const grip = clamp(input.surfaceGrip ?? 1, .05, 1.5);
    const steer = clamp(input.steerAngle || 0, -maxSteerAngle, maxSteerAngle);
    const cos = Math.cos(steer), sin = Math.sin(steer);
    const wheelVx = vx * cos + vy * sin;
    const wheelVy = -vx * sin + vy * cos;
    const wheelSurfaceSpeed = omega * radius;
    const slipRatio = (wheelSurfaceSpeed - wheelVx) / Math.max(2.5, Math.abs(wheelVx), Math.abs(wheelSurfaceSpeed));
    const rawSlipAngle = Math.atan2(wheelVy, Math.max(1.5, Math.abs(wheelVx)));
    const dt = clamp(Number.isFinite(input.dt) ? input.dt : 0, 0, .0333);
    const ambientTemperature = Number.isFinite(input.ambientTemperature) ? input.ambientTemperature : 22;
    let state = states.get(id);
    if (!state) {
      state = { angularVelocity: omega, temperature: ambientTemperature,
        brakeTemperature: ambientTemperature, filteredSlipRatio: 0, filteredSlipAngle: 0,
        wetness: clamp(input.wetness ?? 0, 0, 1), wear: clamp(input.wear ?? 0, 0, 1) };
      states.set(id, state);
    }
    // Tire carcass relaxation delays force buildup after steering or torque
    // changes. The time constant scales with speed and is bounded at low speed.
    const relaxationLength = clamp(input.relaxationLength ?? 0.42, 0.12, 1.2);
    const relaxationTime = relaxationLength / Math.max(5, Math.abs(wheelVx));
    const relaxationAlpha = dt > 0 ? 1 - Math.exp(-dt / relaxationTime) : 0;
    state.filteredSlipRatio = (state.filteredSlipRatio || 0) + (slipRatio - (state.filteredSlipRatio || 0)) * relaxationAlpha;
    state.filteredSlipAngle = (state.filteredSlipAngle || 0) + (rawSlipAngle - (state.filteredSlipAngle || 0)) * relaxationAlpha;
    const effectiveSlipRatio = state.filteredSlipRatio;
    const slipAngle = state.filteredSlipAngle;
    const normalizedLoad = clamp(load / Math.max(1, referenceLoad), .12, 2.2);
    state.wetness = clamp(state.wetness + (clamp(input.wetness ?? 0, 0, 1) - state.wetness) * (1 - Math.exp(-dt / .65)), 0, 1);
    state.wear = Math.max(state.wear || 0, clamp(input.wear ?? 0, 0, 1));
    const priorTemperature = state.temperature;
    const priorThermalGrip = priorTemperature < 55
      ? .88 + .12 * clamp((priorTemperature - 15) / 40, 0, 1)
      : priorTemperature <= 95 ? 1
      : clamp(1 - (priorTemperature - 95) * .006, .72, 1);
    // Water film builds and drains continuously; high-speed deep water adds a
    // bounded hydroplaning penalty instead of switching grip on/off with rain.
    const waterGrip = 1 - state.wetness * .32;
    const hydroplaneRisk = clamp((Math.abs(wheelVx) - 22) / 18, 0, 1) * clamp((state.wetness - .58) / .42, 0, 1);
    const hydroplaneGrip = 1 - hydroplaneRisk * .12;
    const wearGrip = 1 - clamp(state.wear, 0, 1) * .18;
    const mu = peakFriction * grip * waterGrip * hydroplaneGrip * wearGrip
      * (1 - loadSensitivity * Math.max(0, normalizedLoad - 1)) * priorThermalGrip;
    // Smooth nonlinear slip curves preserve the small-slip stiffness while
    // approaching the temperature/surface/load-dependent friction limit without
    // a hard linear-to-clamp corner. The combined-force circle remains the final cap.
    const limit = mu * load;
    const safeMu = Math.max(.05, mu);
    // Tire force rises to a measurable peak slip, then falls progressively as
    // the contact patch slides. This captures the post-peak loss of grip that a
    // monotonic tanh saturation cannot represent.
    const longitudinalCurve = curveWithPeak(effectiveSlipRatio, peakSlipRatio, longitudinalStiffness, safeMu);
    const lateralCurve = curveWithPeak(Math.tan(slipAngle), Math.tan(peakSlipAngleRad), corneringStiffness, safeMu);
    let fx = limit * longitudinalCurve;
    let fy = -limit * lateralCurve;
    const requested = Math.hypot(fx, fy);
    if (requested > limit && requested > 0) { const scale = limit / requested; fx *= scale; fy *= scale; }
    const brake = clamp(input.brake || 0, 0, 1);
    const driveTorque = Number.isFinite(input.driveTorque) ? input.driveTorque : 0;
    const requestedBrakeTorque = Math.max(0, Number.isFinite(input.brakeTorque)
      ? input.brakeTorque : brake * 2400);
    const brakeTemperature = Number.isFinite(state.brakeTemperature) ? state.brakeTemperature : ambientTemperature;
    const brakeFade = clamp(1 - Math.max(0, brakeTemperature - 420) * .00072, .58, 1);
    // A lightweight ABS controller releases brake pressure as the tire approaches
    // lock. It targets a useful braking slip band instead of allowing sustained lock.
    // Disable ABS below 2.5 m/s (9 km/h). At parking-lot speeds the
    // wheel-speed denominator is intentionally floored for numerical stability;
    // continuing ABS pulsing there can hold a small residual crawl indefinitely.
    const absEnabled = input.abs !== false && brake > 0 && Math.abs(wheelVx) > 2.5;
    const brakingSlip = Math.max(0, -effectiveSlipRatio);
    const absFactor = absEnabled
      ? clamp(1 - Math.max(0, brakingSlip - .12) / .2, .12, 1)
      : 1;
    const brakeTorque = requestedBrakeTorque * absFactor * brakeFade;
    fx -= wheelVx * rollingResistance * load;
    const finalMagnitude = Math.hypot(fx, fy);
    if (finalMagnitude > limit && finalMagnitude > 0) { const scale = limit / finalMagnitude; fx *= scale; fy *= scale; }
    
    const brakeDirection=Math.sign(state.angularVelocity || wheelVx || 1);
    const netWheelTorque=driveTorque-fx*radius-brakeDirection*brakeTorque;
    if(dt>0){
      state.angularVelocity+=netWheelTorque/Math.max(.15,wheelInertia)*dt;
      // A locked wheel cannot continue spinning backwards under a held brake.
      if(brake>0&&Math.sign(state.angularVelocity)!==brakeDirection)state.angularVelocity=0;
      state.angularVelocity=clamp(state.angularVelocity,-260,260);
    }
    const tireTemperature = Number.isFinite(state.temperature) ? state.temperature : ambientTemperature;
    const slipPower = Math.abs(fx * wheelVx) + Math.abs(fy * wheelVy);
    // Brake rotor heat follows friction work; airflow cools it, while sustained
    // high-energy stops progressively fade torque instead of staying constant.
    const brakeWork = brakeTorque * Math.abs(state.angularVelocity || omega) * dt;
    const brakeCooling = (0.012 + Math.abs(wheelVx) * .0008) * Math.max(0, brakeTemperature - ambientTemperature);
    state.brakeTemperature = clamp(brakeTemperature + brakeWork * .00008 - brakeCooling * dt, ambientTemperature, 900);
    state.brakeFade = brakeFade;
    const cooling = clamp(Number.isFinite(input.cooling) ? input.cooling : .24, .08, 1.5);
    // Airflow cools a rolling tire more effectively than a stationary one.
    // Keep this bounded so speed changes cannot produce an unstable thermal snap.
    const airflowCooling = 1 + Math.min(2, Math.abs(wheelVx) * .025);
    const coolingRate = cooling * airflowCooling;
    const heatGeneration = slipPower * .000075;
    state.temperature = clamp(tireTemperature + (heatGeneration
      - (tireTemperature - ambientTemperature) * coolingRate * .018) * dt, ambientTemperature, 180);
    // Wear is accumulated from dissipated slip work and rises faster when the
    // tread is overheated. It is permanent for the life of this tire state.
    const wearTemperatureFactor = 1 + clamp((state.temperature - 80) / 80, 0, 1.25);
    const wearIncrement = slipPower * dt * 1.5e-9 * wearTemperatureFactor;
    state.wear = clamp(state.wear + wearIncrement, 0, 1);
    state.wearRate = dt > 0 ? wearIncrement / dt : 0;
    state.wearGrip = 1 - state.wear * .18;
    state.wetGrip = waterGrip * hydroplaneGrip;
    const thermalGrip = state.temperature < 55
      ? .88 + .12 * clamp((state.temperature - 15) / 40, 0, 1)
      : state.temperature <= 95 ? 1
      : clamp(1 - (state.temperature - 95) * .006, .72, 1);
    state.slipRatio=slipRatio;state.slipAngle=rawSlipAngle;state.effectiveSlipRatio=effectiveSlipRatio;state.effectiveSlipAngle=slipAngle;state.frictionCoefficient=mu;
    state.longitudinalCurveUtilization=longitudinalCurve;state.lateralCurveUtilization=lateralCurve;
    state.longitudinalPostPeak = Math.abs(effectiveSlipRatio) > peakSlipRatio;
    state.lateralPostPeak = Math.abs(Math.tan(slipAngle)) > Math.tan(peakSlipAngleRad);
    state.temperatureGrip=thermalGrip;state.heatGeneration=heatGeneration;state.coolingRate=coolingRate;state.wearGrip=1-state.wear*.18;state.wetGrip=waterGrip*hydroplaneGrip;state.wearRate=state.wearRate||0;state.absActive=absEnabled && absFactor<.995;
    state.absFactor=absFactor;state.requestedBrakeTorque=requestedBrakeTorque;state.brakeTemperature=state.brakeTemperature;state.brakeFade=brakeFade;
    state.longitudinalForce=fx;state.lateralForce=fy;state.normalLoad=load;
    state.brakeTorque=brakeTorque;state.driveTorque=driveTorque;
    state.saturated=finalMagnitude>=limit*.995;
    return state;
  }

  function step(wheels = []) {
    let fx = 0, fy = 0, ratio = 0, angle = 0, saturatedWheels = 0, absWheels = 0, averageTemperature = 0, averageBrakeTemperature = 0;
    for (let i = 0; i < wheels.length; i++) {
      const state = solveWheel(wheels[i].id ?? i, wheels[i]);
      fx += state.longitudinalForce; fy += state.lateralForce;
      ratio = Math.max(ratio, Math.abs(state.slipRatio));
      angle = Math.max(angle, Math.abs(state.slipAngle));
      if(state.saturated)saturatedWheels++;
      if(state.absActive)absWheels++;
      averageTemperature+=state.temperature||22; averageBrakeTemperature+=state.brakeTemperature||22;
    }
    last.wheels=wheels.length;last.totalLongitudinalForce=fx;last.totalLateralForce=fy;
    last.peakSlipRatio=ratio;last.peakSlipAngle=angle;last.saturatedWheels=saturatedWheels;
    last.absActiveWheels=absWheels;last.averageTireTemperature=averageTemperature/Math.max(1,wheels.length);last.averageTireWear=wheels.reduce((sum,w,index)=>sum+(states.get(w.id??index)?.wear||0),0)/Math.max(1,wheels.length);last.averageBrakeTemperature=averageBrakeTemperature/Math.max(1,wheels.length);last.minimumBrakeFade=wheels.reduce((value,w,index)=>Math.min(value,states.get(w.id??index)?.brakeFade??1),1);
    return last;
  }

  return { solveWheel, step, getState: id => states.get(id) || null, diagnostics: () => ({ ...last, model: 'load-sensitive-peak-and-post-peak-friction-circle-brush', peakFriction, longitudinalStiffness, corneringStiffness,
    peakSlipRatio, peakSlipAngleRad, postPeakFalloff }) };
}
