export function getLimitedSlipLeftShare(leftTraction, rightTraction, maxTorqueBias = 1.6) {
  const left = Math.max(0, Number.isFinite(leftTraction) ? leftTraction : 0);
  const right = Math.max(0, Number.isFinite(rightTraction) ? rightTraction : 0);
  const bias = Math.max(1, Math.min(3, Number.isFinite(maxTorqueBias) ? maxTorqueBias : 1.6));
  const total = left + right;
  if (total <= 1e-6) return 0.5;
  const minimumShare = 1 / (1 + bias);
  return Math.max(minimumShare, Math.min(1 - minimumShare, left / total));
}
