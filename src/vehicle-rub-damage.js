/**
 * Time-based vehicle-to-vehicle side-rub damage progression.
 * A contact must remain continuous before glass and vinyl damage advance.
 */
export function createVehicleRubDamage({ glassDelay = 1.35, shatterDelay = 4.8, vinylBurnDelay = 0.9, maxTrackedPairs = 64 } = {}) {
  const contacts = new Map();
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  function step(pairId, { touching = false, dt = 0, relativeSpeed = 0, pressure = 1 } = {}) {
    if (!pairId || !Number.isFinite(dt) || dt <= 0) return null;
    let state = contacts.get(pairId);
    if (!touching) {
      if (state) {
        state.contactSeconds = Math.max(0, state.contactSeconds - dt * 2.5);
        state.sparkCarry = 0;
        if (state.contactSeconds <= 0.015) contacts.delete(pairId);
      }
      return state || null;
    }
    if (!state) {
      if (contacts.size >= maxTrackedPairs) contacts.delete(contacts.keys().next().value);
      state = { contactSeconds: 0, sparkCarry: 0, glassDamage: 0, vinylBurn: 0, shattered: false };
      contacts.set(pairId, state);
    }
    const intensity = clamp((Math.max(0, relativeSpeed) * 0.075 + Math.max(0, pressure) * 0.22), 0.12, 2.4);
    state.contactSeconds += Math.min(dt, 0.1);
    state.sparkCarry += dt * (2.5 + intensity * 8);
    const sparks = Math.min(8, Math.floor(state.sparkCarry));
    state.sparkCarry -= sparks;
    if (state.contactSeconds >= glassDelay && !state.shattered) {
      state.glassDamage = clamp((state.contactSeconds - glassDelay) / Math.max(0.1, shatterDelay - glassDelay), 0, 1);
    }
    const burnProgress = clamp((state.contactSeconds - vinylBurnDelay) / 3.2, 0, 1);
    state.vinylBurn = Math.max(state.vinylBurn, burnProgress * clamp(intensity / 1.4, 0.2, 1));
    const shouldShatter = !state.shattered && state.contactSeconds >= shatterDelay;
    if (shouldShatter) state.shattered = true;
    return { ...state, sparks, intensity, shouldShatter };
  }
  function end(pairId) { contacts.delete(pairId); }
  function reset() { contacts.clear(); }
  return { step, end, reset, diagnostics: () => ({ trackedPairs: contacts.size, maxTrackedPairs }) };
}
