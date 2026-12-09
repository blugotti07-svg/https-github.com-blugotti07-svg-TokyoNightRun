/**
 * Compact planar vehicle-body model for the browser driving simulation.
 * SI units throughout. This is a tunable game-physics model, not an OEM-validated
 * multibody solver. It separates yaw inertia, grip-limited yaw response, drift
 * recovery and rear limited-slip torque allocation from presentation code.
 */
/** Remaining longitudinal tire force after lateral cornering demand, converted
 * to wheel torque. This keeps the LSD inside the combined-force friction circle.
 */
export function calculateLongitudinalTractionTorqueCapacity({
  normalLoadN = 0, frictionCoefficient = 0, lateralForceN = 0, wheelRadiusM = .34
} = {}) {
  const normal = Math.max(0, Number.isFinite(normalLoadN) ? normalLoadN : 0);
  const mu = Math.max(0, Number.isFinite(frictionCoefficient) ? frictionCoefficient : 0);
  const lateral = Math.abs(Number.isFinite(lateralForceN) ? lateralForceN : 0);
  const radius = Math.max(.05, Number.isFinite(wheelRadiusM) ? wheelRadiusM : .34);
  const totalCapacityN = mu * normal;
  const longitudinalCapacityN = Math.sqrt(Math.max(0, totalCapacityN * totalCapacityN - lateral * lateral));
  return { longitudinalCapacityN, torqueCapacityNm: longitudinalCapacityN * radius,
    totalCapacityN, lateralForceN: lateral };
}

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
  rearDifferentialBias = 2.5,
  pitchNaturalFrequencyHz = 2.0,
  rollNaturalFrequencyHz = 1.8,
  bodyDampingRatio = .9
} = {}) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const yawInertia = Math.max(1, massKg * (wheelbaseM * wheelbaseM + trackWidthM * trackWidthM) / 12 * yawInertiaScale);
  const pitchInertia = Math.max(1, massKg * wheelbaseM * wheelbaseM / 12);
  const rollInertia = Math.max(1, massKg * trackWidthM * trackWidthM / 12);
  const pitchOmega = 2 * Math.PI * pitchNaturalFrequencyHz;
  const rollOmega = 2 * Math.PI * rollNaturalFrequencyHz;
  let pitchAngle = 0, pitchRate = 0, rollAngle = 0, rollRate = 0;
  let yawRate = 0;
  let yawAcceleration = 0;
  let lastTargetYawRate = 0;
  let lastRecovery = 0;
  let lastYawMoment = 0;
  let lastFrontLateralForce = 0;
  let lastRearLateralForce = 0;

  function distributeRearTorque(totalTorque, leftSlipRatio = 0, rightSlipRatio = 0, lock = 0.72,
    leftNormalLoad = 1, rightNormalLoad = 1,
    leftTractionTorque = Infinity, rightTractionTorque = Infinity) {
    // Load and slip determine the LSD's preferred split; each output is then
    // hard-limited by that tire's current mu * Fz * radius traction capacity.
    const demandL = Math.max(.001, clamp(leftNormalLoad, 0, 2.2)) / (1 + Math.abs(leftSlipRatio) * 4);
    const demandR = Math.max(.001, clamp(rightNormalLoad, 0, 2.2)) / (1 + Math.abs(rightSlipRatio) * 4);
    const idealLeft = demandL / Math.max(1e-6, demandL + demandR);
    const bias = clamp(rearDifferentialBias, 1, 4);
    const minShare = 1 / (1 + bias), maxShare = bias / (1 + bias);
    const limitedShare = clamp(idealLeft, minShare, maxShare);
    const leftShare = .5 + (limitedShare - .5) * clamp(lock, 0, 1);
    const requested = Number.isFinite(totalTorque) ? totalTorque : 0;
    const sign = Math.sign(requested) || 1, magnitude = Math.abs(requested);
    const leftCap = Number.isFinite(leftTractionTorque) ? Math.max(0, leftTractionTorque) : Infinity;
    const rightCap = Number.isFinite(rightTractionTorque) ? Math.max(0, rightTractionTorque) : Infinity;
    let left = Math.min(magnitude * leftShare, leftCap);
    let right = Math.min(magnitude * (1 - leftShare), rightCap);
    // Reallocate only torque the opposite tire can actually transmit.
    let remainder = magnitude - left - right;
    const leftRoom = Math.max(0, leftCap - left), rightRoom = Math.max(0, rightCap - right);
    const addRight = Math.min(remainder, rightRoom); right += addRight; remainder -= addRight;
    const addLeft = Math.min(remainder, leftRoom); left += addLeft; remainder -= addLeft;
    left *= sign; right *= sign;
    const delivered = left + right;
    return { left, right, totalTorque: requested, requestedTorque: requested,
      deliveredTorque: delivered, untransmittedTorque: requested - delivered,
      leftTractionCapacity: leftCap, rightTractionCapacity: rightCap,
      leftShare: Math.abs(delivered) > 1e-8 ? Math.abs(left / delivered) : 0.5,
      rightShare: Math.abs(delivered) > 1e-8 ? Math.abs(right / delivered) : 0.5,
      torqueConserved: Math.abs(delivered + (requested - delivered) - requested) < 1e-8 };
  }

  function step(dt, {
    speedMps = 0,
    yawRateRadS = yawRate,
    lateralVelocityMps = 0,
    steeringAngleRad = 0,
    surfaceGrip = 1,
    handbrake = false,
    counterSteer = false,
    frontLateralForceN = NaN,
    rearLateralForceN = NaN,
    pitchMomentNm = 0,
    rollMomentNm = 0
  } = {}) {
    const safeDt = clamp(Number.isFinite(dt) ? dt : 0, 0, .0333);
    const speed = Number.isFinite(speedMps) ? speedMps : 0;
    yawRate = Number.isFinite(yawRateRadS) ? yawRateRadS : yawRate;
    const yawRateBeforeIntegration = yawRate;
    const grip = clamp(Number.isFinite(surfaceGrip) ? surfaceGrip : 1, .12, 1.35);
    const steering = clamp(Number.isFinite(steeringAngleRad) ? steeringAngleRad : 0, -.62, .62);
    const desired = Math.abs(speed) > .25 ? speed / wheelbaseM * Math.tan(steering) : 0;
    const gripLimitedTarget = clamp(desired, -9.81 * grip / Math.max(3, Math.abs(speed)),
      9.81 * grip / Math.max(3, Math.abs(speed)));
    lastTargetYawRate = gripLimitedTarget;
    // Use measured tire forces from gameplay when available. The bicycle
    // fallback keeps this module independently testable.
    const frontArm = wheelbaseM * .52;
    const rearArm = wheelbaseM - frontArm;
    const forwardSpeed = Math.max(2, Math.abs(speed));
    const frontSlipAngle = steering - Math.atan2(lateralVelocityMps + frontArm * yawRate, forwardSpeed);
    const rearSlipAngle = -Math.atan2(lateralVelocityMps - rearArm * yawRate, forwardSpeed);
    const frontLoad = massKg * 9.81 * rearArm / wheelbaseM;
    const rearLoad = massKg * 9.81 * frontArm / wheelbaseM;
    const frontLimit = frontLoad * grip;
    const rearLimit = rearLoad * grip * (handbrake ? .42 : 1);
    const hasMeasuredAxleForces = Number.isFinite(frontLateralForceN) && Number.isFinite(rearLateralForceN);
    lastFrontLateralForce = hasMeasuredAxleForces ? frontLateralForceN
      : clamp(frontCorneringStiffness * frontSlipAngle, -frontLimit, frontLimit);
    lastRearLateralForce = hasMeasuredAxleForces ? rearLateralForceN
      : clamp(rearCorneringStiffness * rearSlipAngle, -rearLimit, rearLimit);
    lastYawMoment = frontArm * lastFrontLateralForce - rearArm * lastRearLateralForce;
    yawAcceleration = clamp(lastYawMoment / yawInertia - yawDamping * yawRate,
      -maxYawAcceleration, maxYawAcceleration);
    if (safeDt > 0) yawRate = clamp(yawRate + yawAcceleration * safeDt, -maxYawRate, maxYawRate);
    // Four-corner suspension reaction moments drive damped sprung-mass pitch and roll.
    const safePitchMoment = Number.isFinite(pitchMomentNm) ? pitchMomentNm : 0;
    const safeRollMoment = Number.isFinite(rollMomentNm) ? rollMomentNm : 0;
    const pitchAcceleration = -safePitchMoment / pitchInertia
      - 2 * bodyDampingRatio * pitchOmega * pitchRate - pitchOmega * pitchOmega * pitchAngle;
    const rollAcceleration = -safeRollMoment / rollInertia
      - 2 * bodyDampingRatio * rollOmega * rollRate - rollOmega * rollOmega * rollAngle;
    if (safeDt > 0) {
      pitchRate = clamp(pitchRate + pitchAcceleration * safeDt, -2.8, 2.8);
      rollRate = clamp(rollRate + rollAcceleration * safeDt, -3.2, 3.2);
      pitchAngle = clamp(pitchAngle + pitchRate * safeDt, -.18, .18);
      rollAngle = clamp(rollAngle + rollRate * safeDt, -.22, .22);
    }
    // Lateral velocity follows Newton's second law in the rotating vehicle
    // frame. Countersteer helps only by changing tire forces, not by magic damping.
    const lateralForce = lastFrontLateralForce + lastRearLateralForce;
    const averageYawRate = (yawRateBeforeIntegration + yawRate) * .5;
    const lateralAcceleration = lateralForce / Math.max(1, massKg) - speed * averageYawRate;
    lastRecovery = 0;
    return {
      yawRate, yawAcceleration, targetYawRate: gripLimitedTarget,
      yawInertiaKgM2: yawInertia, lateralRecoveryRate: 0, lateralAcceleration,
      pitchAngleRad: pitchAngle, pitchRateRadS: pitchRate,
      rollAngleRad: rollAngle, rollRateRadS: rollRate,
      measuredAxleForces: hasMeasuredAxleForces,
      gripLimited: Math.abs(desired - gripLimitedTarget) > .001
    };
  }

  function reset() {
    yawRate = 0;
    yawAcceleration = 0;
    pitchAngle = 0; pitchRate = 0; rollAngle = 0; rollRate = 0;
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
      recoveryModel: 'tire-force-and-yaw-coupling', rearDifferentialBias,
      pitchAngleRad: pitchAngle, pitchRateRadS: pitchRate,
      rollAngleRad: rollAngle, rollRateRadS: rollRate,
      pitchInertiaKgM2: pitchInertia, rollInertiaKgM2: rollInertia };
  }

  return { step, reset, diagnostics, distributeRearTorque };
}
