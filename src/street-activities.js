// Original street-racing crews and deterministic activity rules for Tokyo Night Run.
// All vehicles, crews and manufacturers are fictional game-world creations.

export const STREET_DRIFT_CREWS = Object.freeze([
  {
    id: 'kaminari-no-kai',
    name: 'Kaminari no Kai',
    meaning: 'Thunder Circle',
    district: 'Shinjuku',
    carId: 'raien',
    carName: 'Raien K-7',
    style: '高速スライド · high-speed angle changes',
    color: 0x8d42ff,
    skill: 86,
    temperament: 'aggressive'
  },
  {
    id: 'sakura-ghosts',
    name: 'Sakura Ghosts',
    meaning: 'Blossom Ghosts',
    district: 'Shibuya',
    carId: 'kazetsume',
    carName: 'Kazetsume S-08',
    style: 'smooth tandem transitions',
    color: 0xf18bb7,
    skill: 78,
    temperament: 'technical'
  },
  {
    id: 'iron-current',
    name: 'Iron Current',
    meaning: 'Iron Flow',
    district: 'Daikoku',
    carId: 'tetsukaze',
    carName: 'Tetsukaze T-4',
    style: 'long linked sweepers',
    color: 0x36c8e8,
    skill: 91,
    temperament: 'disciplined'
  },
  {
    id: 'midnight-herons',
    name: 'Midnight Herons',
    meaning: 'Night Herons',
    district: 'Odaiba',
    carId: 'yoruha',
    carName: 'Yoruha Y-11',
    style: 'tight technical hairpins',
    color: 0x9be5f4,
    skill: 82,
    temperament: 'calm'
  },
  {
    id: 'red-comets',
    name: 'Red Comets',
    meaning: 'Scarlet Comets',
    district: 'Ikebukuro',
    carId: 'akatsukaze',
    carName: 'Akatsukaze A-3',
    style: 'fast entries and smoke',
    color: 0xff526d,
    skill: 75,
    temperament: 'showy'
  },
  {
    id: 'white-tide',
    name: 'White Tide',
    meaning: 'White Wave',
    district: 'Yokohama',
    carId: 'shiranami',
    carName: 'Shiranami W-6',
    style: 'wide tandem arcs',
    color: 0xe8edf4,
    skill: 88,
    temperament: 'technical'
  }
]);

export const STREET_EVENT_RULES = Object.freeze({
  meetRadius: 92,
  challengeRadius: 24,
  wantedRadius: 12,
  meetCooldown: 75,
  wantedCooldown: 150,
  goodCitizenTokens: 500,
  minimumWager: 50,
  maximumWager: 5000
});

export function getCrewById(id) {
  return STREET_DRIFT_CREWS.find(crew => crew.id === id) || STREET_DRIFT_CREWS[0];
}

export function getDriftWager(wager, wallet) {
  const amount = Math.floor(Number(wager));
  const balance = Number(wallet);

  if (
    !Number.isFinite(amount) ||
    !Number.isFinite(balance) ||
    amount < STREET_EVENT_RULES.minimumWager ||
    amount > STREET_EVENT_RULES.maximumWager ||
    amount > balance
  ) {
    return {
      ok: false,
      reason: 'Choose a wager between 50 and 5,000 tokens that you can afford.'
    };
  }

  return { ok: true, amount };
}

export function resolveDriftChallenge({
  playerScore = 0,
  opponentSkill = 75,
  wager = 0,
  random = Math.random
} = {}) {
  const validWager = Number.isFinite(Number(wager))
    ? Math.max(0, Math.min(STREET_EVENT_RULES.maximumWager, Math.floor(Number(wager))))
    : 0;
  const randomValue = Number(random());
  const roll = Number.isFinite(randomValue)
    ? Math.max(0, Math.min(0.999999, randomValue))
    : 0;
  const skill = Number.isFinite(Number(opponentSkill))
    ? Math.max(0, Math.min(100, Number(opponentSkill)))
    : 75;
  const opponentScore = skill * 10 * (0.72 + roll * 0.56);
  const score = Number.isFinite(Number(playerScore)) ? Math.max(0, Number(playerScore)) : 0;
  const won = score >= opponentScore;

  return {
    won,
    opponentScore: Math.round(opponentScore),
    tokenDelta: won ? validWager : -validWager,
    bonusTokens: won ? Math.round(validWager * 0.25) : 0
  };
}

export function detectHudPlatform({
  userAgent = '',
  platform = '',
  maxTouchPoints = 0,
  coarsePointer = false,
  gamepadConnected = false
} = {}) {
  if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/Android/i.test(userAgent)) return 'android';
  if (coarsePointer) return 'touch';
  return gamepadConnected ? 'console' : 'desktop';
}

export function getHudProfile(platform = 'desktop') {
  if (platform === 'ios' || platform === 'android' || platform === 'touch') {
    return {
      map: 'top-left',
      speed: 'bottom-right',
      actions: 'bottom-left-stack',
      missions: 'top-left-stack',
      compact: true
    };
  }

  if (platform === 'console') {
    return {
      map: 'bottom-left',
      speed: 'bottom-right',
      actions: 'bottom-center',
      missions: 'top-left-stack',
      compact: false
    };
  }

  return {
    map: 'bottom-left',
    speed: 'bottom-right',
    actions: 'bottom-right-stack',
    missions: 'top-left-stack',
    compact: false
  };
}

export function createStreetActivitySystem({ random = Math.random } = {}) {
  if (typeof random !== 'function') random = Math.random;
  let wanted = null;
  let goodCitizen = false;
  let lastWantedAt = -Infinity;
  let challenge = null;

  return {
    assignCrew(index) {
      const safeIndex = Number.isFinite(Number(index)) ? Math.abs(Math.trunc(Number(index))) : 0;
      return STREET_DRIFT_CREWS[safeIndex % STREET_DRIFT_CREWS.length];
    },

    startWanted(vehicleId, now = 0) {
      const timestamp = Number(now);
      if (typeof vehicleId !== 'string' || !vehicleId.trim() || !Number.isFinite(timestamp) || wanted || timestamp < lastWantedAt || timestamp - lastWantedAt < STREET_EVENT_RULES.wantedCooldown) {
        return false;
      }

      wanted = { vehicleId, startedAt: timestamp, escaped: false };
      goodCitizen = false;
      lastWantedAt = timestamp;
      return true;
    },

    getWanted() {
      return wanted ? { ...wanted } : null;
    },

    interceptWanted(vehicleId) {
      if (!wanted || wanted.vehicleId !== vehicleId || goodCitizen) {
        return false;
      }

      goodCitizen = true;
      wanted = null;
      return true;
    },

    getGoodCitizen() {
      return goodCitizen;
    },

    beginChallenge({ crewId, wager, wallet } = {}) {
      if (challenge) {
        return { ok: false, reason: 'Finish the current challenge first.' };
      }

      const crew = STREET_DRIFT_CREWS.find(candidate => candidate.id === crewId);
      if (!crew) return { ok: false, reason: 'Choose a valid drift crew.' };
      const validation = getDriftWager(wager, wallet);
      if (!validation.ok) return validation;

      challenge = {
        crewId: crew.id,
        wager: validation.amount
      };

      return { ok: true, ...challenge };
    },

    finishChallenge(playerScore) {
      if (!challenge) return null;

      const crew = getCrewById(challenge.crewId);
      const result = resolveDriftChallenge({
        playerScore,
        opponentSkill: crew.skill,
        wager: challenge.wager,
        random
      });

      challenge = null;
      return result;
    },

    cancelChallenge() {
      challenge = null;
    },

    getChallenge() {
      return challenge ? { ...challenge } : null;
    }
  };
}
