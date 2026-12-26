import { MAX_WILDLIFE_GENERATION } from './wildlife-clock.js';
import { WORLD_ZONE_IDS, SOLAR_ZONES, EXOPLANET_ZONE_IDS, NAVIGABLE_PROGRESSION_ORDER } from './solar-system.js';

// A 100,000-bin table: 1 unit = .001 percentage points. Rarer tiers retain progressively smaller shares.
const RARITY_UNITS = Object.freeze({
  common: 39000, rare: 36000, epic: 14000, legendary: 4000,
  mythic: 3500, celestial: 2000, astral: 1000, divine: 400, singularity: 100,
});
export const WILD_RARITY_WEIGHTS = Object.freeze(Object.fromEntries(
  Object.entries(RARITY_UNITS).map(([id, units]) => [id, units / 1000])
));
export const WILD_SLOT_SPECIES = Object.freeze(Object.fromEntries(
  WORLD_ZONE_IDS.map(id => {
    const species = SOLAR_ZONES[id].species;
    // Keep original slots 0 and 1 (and all existing Moon slots) stable for saved rolls.
    return [id, id === 'moon' ? species : Object.freeze([...species, ...species])];
  })
));
export const MAX_WILD_ORDINAL = 4096;
const ZONE_SALTS = Object.freeze({
  moon: 0x4d4f4f4e, mercury: 0x4d455243, venus: 0x56454e55,
  earth: 0x45415254, mars: 0x4d415253, jupiter: 0x4a555049,
  saturn: 0x53415455, uranus: 0x5552414e, neptune: 0x4e455054,
});
const EXO_ZONE_SALTS = Object.freeze(Object.fromEntries(EXOPLANET_ZONE_IDS.map(id => {
  let tag = 0x584f5a4e;
  for (let i = 0; i < id.length; i++) tag = Math.imul(tag ^ id.charCodeAt(i), 0x01000193);
  return [id, mix32(tag ^ 0x6a09e667)];
})));
const UINT_RANGE = 0x100000000;
const TOTAL_RARITY_UNITS = 100_000;
const RARITY_ORDER = ['common', 'mythic', 'celestial', 'astral', 'divine', 'singularity', 'rare', 'epic', 'legendary'];
let rarityEnd = 0;
const RARITY_BINS = Object.freeze(RARITY_ORDER.map(id => {
  const quantize = units => Math.ceil(units * UINT_RANGE / TOTAL_RARITY_UNITS);
  const old = rarityEnd;
  rarityEnd += RARITY_UNITS[id];
  const end = quantize(rarityEnd);
  return Object.freeze({ id, end, size: end - quantize(old) });
}));
const RARITY_DRAW_COUNT = Object.freeze(Object.fromEntries(RARITY_BINS.map(bin => [bin.id, bin.size])));

export function worldRarityDepth(zone) {
  const index = NAVIGABLE_PROGRESSION_ORDER.indexOf(zone);
  return index >= 0 ? index : zone === 'earth' ? 3 : 8 + Math.max(0, EXOPLANET_ZONE_IDS.indexOf(zone)) * 0.15;
}

const binsByZone = new Map();
function zoneBins(zone) {
  const depth = worldRarityDepth(zone);
  if (!depth) return RARITY_BINS;
  if (binsByZone.has(zone)) return binsByZone.get(zone);
  const factor = 0.88 ** Math.min(depth, 25);
  const counts = Object.fromEntries(RARITY_BINS.filter(bin => bin.id !== 'common').map(bin => [bin.id, Math.max(1, Math.floor(bin.size * factor))]));
  counts.common = UINT_RANGE - Object.values(counts).reduce((sum, count) => sum + count, 0);
  let end = 0;
  const bins = RARITY_BINS.map(({id}) => ({ id, size: counts[id], end: end += counts[id] }));
  if (WORLD_ZONE_IDS.includes(zone)) binsByZone.set(zone, bins);
  return bins;
}

export function wildRarityDrawCount(rarity, zone = 'moon') {
  return typeof rarity === 'string' && Object.hasOwn(RARITY_DRAW_COUNT, rarity) ? zoneBins(zone).find(bin => bin.id === rarity).size : 0;
}

export function validWildlifeGeneration(generation) {
  return Number.isSafeInteger(generation) && generation >= 0 && generation <= MAX_WILDLIFE_GENERATION;
}

export function validWildlifeOrdinal(ordinal) {
  return Number.isInteger(ordinal) && ordinal >= 0 && ordinal <= MAX_WILD_ORDINAL;
}

export function wildSlotSpecies(zone, slot) {
  if (typeof zone !== 'string' || !Object.hasOwn(WILD_SLOT_SPECIES, zone) ||
      !Number.isInteger(slot) || slot < 0 || slot >= WILD_SLOT_SPECIES[zone].length) return null;
  return WILD_SLOT_SPECIES[zone][slot];
}

function mix32(value) {
  let n = value >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

// Fixed non-security roll per spawn; view, diagnostics and restarts do not change it.
export function rollWildlifeRarity(generation, zone, slot, ordinal) {
  if (!validWildlifeGeneration(generation) || !validWildlifeOrdinal(ordinal) || !wildSlotSpecies(zone, slot)) return null;
  const gh = Math.floor(generation / UINT_RANGE);
  let draw;
  if (Object.hasOwn(ZONE_SALTS, zone)) {
    // All historical Sol inputs and arithmetic remain byte-for-byte identical.
    const a = mix32((generation >>> 0) ^ Math.imul(gh + 1, 0x9e3779b9) ^ ZONE_SALTS[zone]);
    const b = mix32(Math.imul(slot + 1, 0x517cc1b7) ^ Math.imul(ordinal + 1, 0x85ebca6b));
    draw = mix32(a ^ b);
  } else {
    const domain = EXO_ZONE_SALTS[zone];
    const epoch = mix32(((generation >>> 0) + domain) >>> 0) ^
      mix32(Math.imul(gh + 1, 0x9e3779b9) ^ domain ^ 0x63d83595);
    const spawn = mix32((Math.imul(slot + 1, 0x517cc1b7) +
      mix32(Math.imul(ordinal + 1, 0x85ebca6b) ^ domain ^ 0x7f4a7c15)) >>> 0);
    draw = mix32(epoch ^ spawn);
  }
  for (const { id, end } of zoneBins(zone)) if (draw < end) return id;
  return 'legendary';
}
