/**
 * Compact planar vehicle-body model for the browser driving simulation.
 * SI units throughout. This is a tunable game-physics model, not an OEM-validated
 * multibody solver. It separates yaw inertia, grip-limited yaw response, drift
 * recovery and rear limited-slip torque allocation from presentation code.
 */
export function createVehicleBodyDynamics({
  massKg = 1350,
  wheelbaseM = 2.65,
  trackWidthM = 1.68,
  yawInertiaScale = 1.08,
  frontCorneringStiffness = 65000,
  rearCorneringStiffness = 68000,
  yawDamping = 0.22,
  maxYawAcceleration = 8.5,
  maxYawRate = 2.4,
  rearDifferentialBias = 2.5
} = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const yawInertia = Math.max(1, massKg * (wheelbaseM * wheelbaseM + trackWidthM * trackWidthM) / 12 * yawInertiaScale);
  let yawRate = 0;
  let yawAcceleration = 0;
  let lastTargetYawRate = 0;
  let lastRecovery = 0;
  let lastYawMoment = 0;
  let lastFrontLateralForce = 0;
  let lastRearLateralForce = 0;

  function distributeRearTorque(totalTorque, leftSlipRatio = 0, rightSlipRatio = 0, lock = 0.72) {
    const demandL = 1 / (1 + Math.abs(leftSlipRatio) * 4);
    const demandR = 1 / (1 + Math.abs(rightSlipRatio) * 4);
    const idealLeft = demandL / Math.max(1e-6, demandL + demandR);
    // Blend open-differential equality with a limited-slip response. The bias
    // cap prevents the low-slip tire receiving an implausible unlimited share.
    const bias = clamp(rearDifferentialBias, 1, 4);
    const minShare = 1 / (1 + bias);
    const maxShare = bias / (1 + bias);
    const limitedShare = clamp(idealLeft, minShare, maxShare);
    const leftShare = .5 + (limitedShare - .5) * clamp(lock, 0, 1);
    const torque = Number.isFinite(totalTorque) ? totalTorque : 0;
    return { left: torque * leftShare, right: torque * (1 - leftShare), totalTorque: torque,
      leftShare, rightShare: 1 - leftShare, torqueConserved: true };
  }

  function step(dt, {
    speedMps = 0,
    yawRateRadS = yawRate,
    lateralVelocityMps = 0,
    steeringAngleRad = 0,
    surfaceGrip = 1,
    handbrake = false,
    counterSteer = false
  } = {}) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, .0333);
    const speed = Number.isFinite(speedMps) ? speedMps : 0;
    yawRate = Number.isFinite(yawRateRadS) ? yawRateRadS : yawRate;
    const grip = clamp(Number.isFinite(surfaceGrip) ? surfaceGrip : 1, .12, 1.35);
    const steering = clamp(Number.isFinite(steeringAngleRad) ? steeringAngleRad : 0, -.62, .62);
    const desired = Math.abs(speed) > .25 ? speed / wheelbaseM * Math.tan(steering) : 0;
    const gripLimitedTarget = clamp(desired, -9.81 * grip / Math.max(3, Math.abs(speed)),
      9.81 * grip / Math.max(3, Math.abs(speed)));
    lastTargetYawRate = gripLimitedTarget;
    // Two-axle bicycle model: axle slip angles generate lateral tire forces,
    // which create a yaw moment through their CG lever arms. The rear axle
    // loses capacity under handbrake, allowing controllable rotation.
    const frontArm = wheelbaseM * .52;
    const rearArm = wheelbaseM - frontArm;
    const forwardSpeed = Math.max(2, Math.abs(speed));
    const frontSlipAngle = steering - Math.atan2(lateralVelocityMps + frontArm * yawRate, forwardSpeed);
    const rearSlipAngle = -Math.atan2(lateralVelocityMps - rearArm * yawRate, forwardSpeed);
    const frontLoad = massKg * 9.81 * rearArm / wheelbaseM;
    const rearLoad = massKg * 9.81 * frontArm / wheelbaseM;
    const frontLimit = frontLoad * grip;
    const rearLimit = rearLoad * grip * (handbrake ? .42 : 1);
    lastFrontLateralForce = clamp(frontCorneringStiffness * frontSlipAngle, -frontLimit, frontLimit);
    lastRearLateralForce = clamp(rearCorneringStiffness * rearSlipAngle, -rearLimit, rearLimit);
    lastYawMoment = frontArm * lastFrontLateralForce - rearArm * lastRearLateralForce;
    yawAcceleration = clamp(lastYawMoment / yawInertia - yawDamping * yawRate,
      -maxYawAcceleration, maxYawAcceleration);
    if (safeDt > 0) yawRate = clamp(yawRate + yawAcceleration * safeDt, -maxYawRate, maxYawRate);
    // Countersteer and releasing the handbrake increase lateral velocity decay;
    // this avoids the old abrupt snap-to-heading behavior after a drift.
    const lateralSpeed = Number.isFinite(lateralVelocityMps) ? lateralVelocityMps : 0;
    const recovery = (handbrake ? .62 : 1.85) + (counterSteer ? 1.25 : 0)
      + clamp(Math.abs(lateralSpeed) / 18, 0, .7);
    lastRecovery = recovery;
    return {
      yawRate,
      yawAcceleration,
      targetYawRate: gripLimitedTarget,
      yawInertiaKgM2: yawInertia,
      lateralRecoveryRate: recovery,
      lateralAcceleration: (lastFrontLateralForce + lastRearLateralForce) / massKg,
      gripLimited: Math.abs(desired - gripLimitedTarget) > .001
    };
  }

  function reset() {
    yawRate = 0;
    yawAcceleration = 0;
    lastTargetYawRate = 0;
    lastRecovery = 0;
    lastYawMoment = 0;
    lastFrontLateralForce = 0;
    lastRearLateralForce = 0;
  }

  function diagnostics() {
    return { model: 'planar-yaw-inertia-limited-slip-differential', yawInertiaKgM2: yawInertia,
      yawRate, yawAcceleration, targetYawRate: lastTargetYawRate,
      lateralRecoveryRate: lastRecovery, yawMomentNm: lastYawMoment,
      frontLateralForceN: lastFrontLateralForce, rearLateralForceN: lastRearLateralForce,
      rearDifferentialBias };
  }

  return { step, reset, diagnostics, distributeRearTorque };
}
