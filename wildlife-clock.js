export const WILDLIFE_PERIOD_MS = 240_000;
export const WILDLIFE_EPOCH_MS = 0;
const MAX_WALL_MS = 8_640_000_000_000_000;
const LIMIT_32 = 0x100000000;
export const MAX_WILDLIFE_GENERATION = Math.floor(MAX_WALL_MS / WILDLIFE_PERIOD_MS);
const COMMON_SEED = 0x5d75c3a9;

// Deterministic non-security seed mixing, with unrelated salts for Moon and Mars.
function mixSeed(value) {
  let n = value >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export function wildlifeSeedsForGeneration(generation) {
  if (!Number.isSafeInteger(generation) || generation < 0 || generation > MAX_WILDLIFE_GENERATION) {
    throw new RangeError('Invalid wildlife generation');
  }
  const high = Math.floor(generation / LIMIT_32);
  const seed = mixSeed(COMMON_SEED ^ (generation >>> 0) ^ Math.imul(high, 0x9e3779b9));
  return Object.freeze({
    seed,
    moonSeed: mixSeed(seed ^ 0x6d6f6f6e),
    marsSeed: mixSeed(seed ^ 0x6d617273),
  });
}

export const WILDLIFE_INITIAL_SEEDS = wildlifeSeedsForGeneration(0);

export function createWildlifeClock({ now = () => Date.now() } = {}) {
  // UNIX epoch is universal; neither persistence, network nor profile entropy is consulted.
  let lastTimeMs = WILDLIFE_EPOCH_MS;
  let lastGeneration = -1;
  let seeds = WILDLIFE_INITIAL_SEEDS;

  function read() {
    try {
      const current = now();
      if (typeof current === 'number' && Number.isFinite(current) && current >= WILDLIFE_EPOCH_MS && current <= MAX_WALL_MS) {
        // A bad or backwards sample cannot replay wildlife already replaced in this session.
        lastTimeMs = Math.max(lastTimeMs, Math.floor(current));
      }
    } catch { /* Keep the last valid time. */ }

    const generation = Math.floor((lastTimeMs - WILDLIFE_EPOCH_MS) / WILDLIFE_PERIOD_MS);
    const deadlineMs = WILDLIFE_EPOCH_MS + (generation + 1) * WILDLIFE_PERIOD_MS;
    if (generation !== lastGeneration) {
      seeds = wildlifeSeedsForGeneration(generation);
      lastGeneration = generation;
    }
    return Object.freeze({ generation, remainingMs: deadlineMs - lastTimeMs, deadlineMs, ...seeds });
  }

  return Object.freeze({ read, sample: read });
}
