export function safeInteger(value, fallback = 0) {
  try {
    const number = Number(value);
    return Number.isFinite(number) ? Math.trunc(number) : fallback;
  } catch {
    return fallback;
  }
}

export function nonNegativeInteger(value, fallback = 0) {
  return Math.max(0, safeInteger(value, fallback));
}

export function readStoredInteger(storage, key, fallback = 0) {
  try {
    return nonNegativeInteger(storage?.getItem(key), fallback);
  } catch {
    return fallback;
  }
}

export function readStoredObject(storage, key) {
  try {
    const parsed = JSON.parse(storage?.getItem(key) || 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
