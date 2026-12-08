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
  maxSteerAngle = .58
} = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const finite = (value, fallback) => value == null || !Number.isFinite(Number(value)) ? fallback : Number(value);
  peakFriction = clamp(finite(peakFriction, 1.12), .1, 2);
  longitudinalStiffness = clamp(finite(longitudinalStiffness, 10.5), .1, 50);
  corneringStiffness = clamp(finite(corneringStiffness, 7.8), .1, 50);
  loadSensitivity = clamp(finite(loadSensitivity, .12), 0, .5);
  rollingResistance = clamp(finite(rollingResistance, .014), 0, .1);
  maxSteerAngle = clamp(finite(maxSteerAngle, .58), .05, 1.2);
  const states = new Map();
  let last = { wheels: 0, totalLongitudinalForce: 0, totalLateralForce: 0, peakSlipRatio: 0, peakSlipAngle: 0, saturatedWheels: 0 };

  function solveWheel(id, input = {}) {
    const vx = Number.isFinite(input.longitudinalVelocity) ? input.longitudinalVelocity : 0;
    const vy = Number.isFinite(input.lateralVelocity) ? input.lateralVelocity : 0;
    const omega = Number.isFinite(input.angularVelocity) ? input.angularVelocity : 0;
    const radius = Math.max(.05, finite(input.radius, .34));
    const load = Math.max(0, finite(input.normalLoad, 0));
    const grip = clamp(finite(input.surfaceGrip, 1), .05, 1.5);
    const steer = clamp(finite(input.steerAngle, 0), -maxSteerAngle, maxSteerAngle);
    const cos = Math.cos(steer), sin = Math.sin(steer);
    const wheelVx = vx * cos + vy * sin;
    const wheelVy = -vx * sin + vy * cos;
    const wheelSurfaceSpeed = omega * radius;
    const slipRatio = (wheelSurfaceSpeed - wheelVx) / Math.max(2.5, Math.abs(wheelVx), Math.abs(wheelSurfaceSpeed));
    const slipAngle = Math.atan2(wheelVy, Math.max(1.5, Math.abs(wheelVx)));
    const normalizedLoad = clamp(load / 3500, .12, 2.2);
    // Load sensitivity reduces peak grip as load rises, but must never turn
    // the friction coefficient negative (custom presets may use 0.5 sensitivity).
    const loadFactor = clamp(1 - loadSensitivity * Math.max(0, normalizedLoad - 1), .2, 1);
    const mu = peakFriction * grip * loadFactor;
    let fx = longitudinalStiffness * slipRatio * load;
    let fy = -corneringStiffness * Math.tan(slipAngle) * load;
    const requested = Math.hypot(fx, fy);
    const limit = mu * load;
    if (requested > limit && requested > 0) { const scale = limit / requested; fx *= scale; fy *= scale; }
    const brake = clamp(finite(input.brake, 0), 0, 1);
    const driveTorque = Number.isFinite(input.driveTorque) ? input.driveTorque : 0;
    const brakeForce = brake * Math.min(limit, Math.abs(wheelVx) * 900 + 60);
    fx += driveTorque / radius;
    fx -= Math.sign(wheelVx || omega || 1) * brakeForce;
    fx -= wheelVx * rollingResistance * load;
    const finalMagnitude = Math.hypot(fx, fy);
    if (finalMagnitude > limit && finalMagnitude > 0) { const scale = limit / finalMagnitude; fx *= scale; fy *= scale; }
    let state=states.get(id);
    if(!state){state={};states.set(id,state)}
    state.slipRatio=slipRatio;state.slipAngle=slipAngle;state.frictionCoefficient=mu;
    state.longitudinalForce=fx;state.lateralForce=fy;state.normalLoad=load;state.radius=radius;state.surfaceGrip=grip;
    state.saturated=limit>0&&finalMagnitude>=limit*.995;
    return state;
  }

  function step(wheels = []) {
    let fx = 0, fy = 0, ratio = 0, angle = 0, saturatedWheels = 0;
    for (let i = 0; i < wheels.length; i++) {
      const input = wheels[i] || {};
      const state = solveWheel(input.id ?? i, input);
      fx += state.longitudinalForce; fy += state.lateralForce;
      ratio = Math.max(ratio, Math.abs(state.slipRatio));
      angle = Math.max(angle, Math.abs(state.slipAngle));
      if(state.saturated)saturatedWheels++;
    }
    last.wheels=wheels.length;last.totalLongitudinalForce=fx;last.totalLateralForce=fy;
    last.peakSlipRatio=ratio;last.peakSlipAngle=angle;last.saturatedWheels=saturatedWheels;
    return last;
  }

  return { solveWheel, step, getState: id => states.get(id) || null, diagnostics: () => ({ ...last, model: 'load-sensitive-friction-circle-brush', peakFriction, longitudinalStiffness, corneringStiffness }) };
}
