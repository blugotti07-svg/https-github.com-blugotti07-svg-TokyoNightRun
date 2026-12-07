const BASE = Object.freeze({
  platform: 'web', family: 'unknown', tier: 'mobile-balanced',
  maxPixelRatio: 1.15, targetFps: 60, headroomTarget: .15,
  shadows: false, maxParticles: 180, maxTraffic: 12,
  thermalState: 'unknown', lowPowerMode: false, native: false
});

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

/**
 * Convert native hardware/thermal capabilities into conservative renderer budgets.
 * This is deliberately pure so every device tier can be regression-tested without
 * pretending a browser user-agent is a physical phone.
 */
export function resolveDeviceProfile(info = {}, platform = 'web') {
  const p = { ...BASE, platform, native: true };
  if (platform === 'ios') {
    const families = Array.isArray(info.metalFamilies)
      ? info.metalFamilies.map(value => number(value)).filter(value => value > 0)
      : [];
    const newest = Math.max(0, ...families);
    if (newest >= 9) Object.assign(p, { family: 'apple-gpu-9+', tier: 'mobile-ultra', maxPixelRatio: 1.5, shadows: true, maxParticles: 520, maxTraffic: 28 });
    else if (newest >= 8) Object.assign(p, { family: 'apple-gpu-8', tier: 'mobile-high', maxPixelRatio: 1.32, shadows: true, maxParticles: 420, maxTraffic: 22 });
    else if (newest >= 7) Object.assign(p, { family: 'apple-gpu-7', tier: 'mobile-balanced', maxPixelRatio: 1.12, shadows: false, maxParticles: 280, maxTraffic: 16 });
    else Object.assign(p, { family: newest ? 'apple-gpu-legacy' : 'apple-gpu-unknown', tier: 'mobile-efficient', maxPixelRatio: .9, shadows: false, maxParticles: 120, maxTraffic: 9 });
    p.machine = info.machine || 'unknown';
    p.processorCount = number(info.processorCount);
    p.memoryBytes = number(info.physicalMemoryBytes);
    p.thermalState = info.thermalState || 'unknown';
    p.lowPowerMode = !!info.lowPowerMode;
  } else if (platform === 'android') {
    const soc = String(info.socModel || info.hardware || 'unknown').trim();
    const hardware = String(info.hardware || '');
    const renderer = String(info.gpuRenderer || '');
    const hints = [soc, hardware, renderer, info.manufacturer || ''].join(' ');
    p.socModel = soc;
    p.hardware = hardware || 'unknown';
    p.gpuRenderer = renderer || 'unknown';
    p.processorCount = number(info.processorCount);
    p.manufacturer = info.manufacturer || 'unknown';
    p.model = info.model || 'unknown';
    p.abi = info.abi || 'unknown';
    p.memoryBytes = number(info.totalMemoryBytes);
    p.availableMemoryBytes = number(info.availableMemoryBytes);
    p.thermalState = info.thermalStatus || 'unknown';
    p.lowPowerMode = !!info.powerSaveMode;
    p.lowMemory = !!info.lowMemory;

    const snapdragon = soc.match(/\bSM[- ]?(\d{4})\b/i);
    const dimensity = soc.match(/\b(?:MT|DIMENSITY[- ]?)(\d{4,5})\b/i);
    if (/adreno|snapdragon|qcom|qualcomm/i.test(hints) || (snapdragon && /qcom|qualcomm/i.test(hardware + ' ' + info.manufacturer))) {
      const model = Number(snapdragon?.[1] || 0);
      if (model >= 8000) Object.assign(p, { family: 'android-snapdragon-flagship', tier: 'mobile-ultra', maxPixelRatio: 1.35, shadows: true, maxParticles: 460, maxTraffic: 24 });
      else if (model >= 7000 || !model) Object.assign(p, { family: 'android-adreno', tier: 'mobile-high', maxPixelRatio: 1.2, shadows: true, maxParticles: 360, maxTraffic: 20 });
      else if (model >= 6000) Object.assign(p, { family: 'android-adreno-mid', tier: 'mobile-balanced', maxPixelRatio: 1.05, shadows: false, maxParticles: 240, maxTraffic: 15 });
      else Object.assign(p, { family: 'android-adreno-entry', tier: 'mobile-efficient', maxPixelRatio: .88, shadows: false, maxParticles: 130, maxTraffic: 9 });
    } else if (dimensity) {
      const model = Number(dimensity[1]);
      if (model >= 9000) Object.assign(p, { family: 'android-dimensity-flagship', tier: 'mobile-high', maxPixelRatio: 1.22, shadows: true, maxParticles: 380, maxTraffic: 20 });
      else if (model >= 8000) Object.assign(p, { family: 'android-dimensity-performance', tier: 'mobile-balanced', maxPixelRatio: 1.08, shadows: false, maxParticles: 280, maxTraffic: 16 });
      else Object.assign(p, { family: 'android-dimensity-efficient', tier: 'mobile-efficient', maxPixelRatio: .9, shadows: false, maxParticles: 150, maxTraffic: 10 });
    } else if (/mali|immortalis|tensor|google|gs\d+/i.test(hints)) {
      Object.assign(p, { family: 'android-modern-gpu', tier: 'mobile-balanced', maxPixelRatio: 1.05, shadows: false, maxParticles: 250, maxTraffic: 15 });
    } else {
      Object.assign(p, { family: 'android-generic', tier: 'mobile-efficient', maxPixelRatio: .88, shadows: false, maxParticles: 130, maxTraffic: 9 });
    }
  } else {
    return Object.freeze({ ...BASE, platform, native: false });
  }

  const memoryGiB = p.memoryBytes > 0 ? p.memoryBytes / 1024 ** 3 : 0;
  if (memoryGiB > 0 && memoryGiB < 5) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, .9);
    p.maxParticles = Math.min(p.maxParticles, 140);
    p.maxTraffic = Math.min(p.maxTraffic, 9);
    p.shadows = false;
  } else if (memoryGiB > 0 && memoryGiB < 7) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, 1.02);
    p.maxParticles = Math.min(p.maxParticles, 210);
    p.maxTraffic = Math.min(p.maxTraffic, 13);
    p.shadows = false;
  } else if (memoryGiB >= 7 && memoryGiB < 9) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, 1.28);
    p.maxParticles = Math.min(p.maxParticles, 360);
    p.maxTraffic = Math.min(p.maxTraffic, 18);
  }

  if (p.processorCount > 0 && p.processorCount < 6) {
    p.maxParticles = Math.min(p.maxParticles, 170);
    p.maxTraffic = Math.min(p.maxTraffic, 10);
    p.maxPixelRatio = Math.min(p.maxPixelRatio, 1);
    p.shadows = false;
  }
  if (p.availableMemoryBytes > 0 && p.availableMemoryBytes < 350 * 1024 ** 2) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, .72);
    p.maxParticles = Math.min(p.maxParticles, 80);
    p.maxTraffic = Math.min(p.maxTraffic, 6);
    p.shadows = false;
  } else if (p.availableMemoryBytes > 0 && p.availableMemoryBytes < 700 * 1024 ** 2) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, .85);
    p.maxParticles = Math.min(p.maxParticles, 130);
    p.maxTraffic = Math.min(p.maxTraffic, 10);
    p.shadows = false;
  }
  if (p.lowMemory) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, .8);
    p.maxParticles = Math.min(p.maxParticles, 100);
    p.maxTraffic = Math.min(p.maxTraffic, 8);
    p.shadows = false;
  }
  if (p.lowPowerMode) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, .85);
    p.maxParticles = Math.floor(p.maxParticles * .6);
    p.maxTraffic = Math.floor(p.maxTraffic * .7);
    p.shadows = false;
  }
  if (/serious|critical|severe|shutdown|emergency/i.test(String(p.thermalState))) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, .8);
    p.maxParticles = Math.floor(p.maxParticles * .5);
    p.maxTraffic = Math.floor(p.maxTraffic * .65);
    p.shadows = false;
  } else if (/fair|light|moderate/i.test(String(p.thermalState))) {
    p.maxPixelRatio = Math.min(p.maxPixelRatio, 1);
    p.maxParticles = Math.floor(p.maxParticles * .8);
    p.maxTraffic = Math.floor(p.maxTraffic * .85);
  }
  return Object.freeze(p);
}
