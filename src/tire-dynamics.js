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
  wheelInertia = 1.35
} = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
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
    const slipAngle = Math.atan2(wheelVy, Math.max(1.5, Math.abs(wheelVx)));
    const normalizedLoad = clamp(load / 3500, .12, 2.2);
    const mu = peakFriction * grip * (1 - loadSensitivity * Math.max(0, normalizedLoad - 1));
    let fx = longitudinalStiffness * slipRatio * load;
    let fy = -corneringStiffness * Math.tan(slipAngle) * load;
    const requested = Math.hypot(fx, fy);
    const limit = mu * load;
    if (requested > limit && requested > 0) { const scale = limit / requested; fx *= scale; fy *= scale; }
    const brake = clamp(input.brake || 0, 0, 1);
    const driveTorque = Number.isFinite(input.driveTorque) ? input.driveTorque : 0;
    const brakeTorque = Math.max(0, Number.isFinite(input.brakeTorque)
      ? input.brakeTorque : brake * 2400);
    fx -= wheelVx * rollingResistance * load;
    const finalMagnitude = Math.hypot(fx, fy);
    if (finalMagnitude > limit && finalMagnitude > 0) { const scale = limit / finalMagnitude; fx *= scale; fy *= scale; }
    let state=states.get(id);
    if(!state){state={angularVelocity:omega};states.set(id,state)}
    const dt=clamp(Number.isFinite(input.dt)?input.dt:0,0,.0333);
    const brakeDirection=Math.sign(state.angularVelocity || wheelVx || 1);
    const netWheelTorque=driveTorque-fx*radius-brakeDirection*brakeTorque;
    if(dt>0){
      state.angularVelocity+=netWheelTorque/Math.max(.15,wheelInertia)*dt;
      // A locked wheel cannot continue spinning backwards under a held brake.
      if(brake>0&&Math.sign(state.angularVelocity)!==brakeDirection&&Math.abs(wheelVx)<1.2)state.angularVelocity=0;
      state.angularVelocity=clamp(state.angularVelocity,-260,260);
    }
    state.slipRatio=slipRatio;state.slipAngle=slipAngle;state.frictionCoefficient=mu;
    state.longitudinalForce=fx;state.lateralForce=fy;state.normalLoad=load;
    state.brakeTorque=brakeTorque;state.driveTorque=driveTorque;
    state.saturated=finalMagnitude>=limit*.995;
    return state;
  }

  function step(wheels = []) {
    let fx = 0, fy = 0, ratio = 0, angle = 0, saturatedWheels = 0;
    for (let i = 0; i < wheels.length; i++) {
      const state = solveWheel(wheels[i].id ?? i, wheels[i]);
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
