import { EXO_ZONE_IDS } from './exo-catalog.js';

export const PROGRESSION_ORDER = Object.freeze(['moon', 'mars', 'mercury', 'venus', 'earth', 'jupiter', 'saturn', 'uranus', 'neptune']);
export const PRODUCTION_PERIOD_MS = 1_000;
const rarityEntries = [
  ['common', 'Обычный', 'Обычная', 'Обычное', '#e9f2ff', '#a8bed9', 1],
  ['rare', 'Редкий', 'Редкая', 'Редкое', '#69d5ff', '#32aeff', 2],
  ['epic', 'Эпический', 'Эпическая', 'Эпическое', '#c990ff', '#a85cff', 4],
  ['legendary', 'Легендарный', 'Легендарная', 'Легендарное', '#ffdc60', '#ffb743', 8],
  ['mythic', 'Мифический', 'Мифическая', 'Мифическое', '#ffa16f', '#ff6b54', 16],
  ['celestial', 'Небесный', 'Небесная', 'Небесное', '#5cf5c9', '#1ee0bd', 24],
  ['astral', 'Астральный', 'Астральная', 'Астральное', '#8f9eff', '#6671ff', 36],
  ['divine', 'Божественный', 'Божественная', 'Божественное', '#ff70b6', '#ff4198', 54],
  ['singularity', 'Сингулярный', 'Сингулярная', 'Сингулярное', '#fff2ce', '#ffd484', 80],
];
export const PET_RARITY_META = Object.freeze(Object.fromEntries(rarityEntries.map(
  ([id, name, tier, label, color, glow, rate], rank) => [id, Object.freeze({ name, label, tier, color, glow, rate, rank })]
)));
export const PET_INCOME_RATES = Object.freeze(Object.fromEntries(rarityEntries.map(
  ([id, , , , , , rate]) => [id, rate]
)));
export const PET_SALE_PERIODS = 60;
// Legacy consumers can still query destination prices. Access now has no separate fee.
export const PLANET_PRICES = Object.freeze(Object.fromEntries(
  [...PROGRESSION_ORDER, ...EXO_ZONE_IDS].map(zone => [zone, 0])));

const ACTIVE_ZONES = PROGRESSION_ORDER.filter(zone => zone !== 'earth');
export const LEGACY_MAX_SHOOTING_LEVEL = 16;
export const MAX_UPGRADE_LEVEL = LEGACY_MAX_SHOOTING_LEVEL; // Compatibility for historical save/optics callers.
export const TELESCOPE_RANKS_PER_WORLD = 3;
export const SHOOTING_RANKS_PER_WORLD = 3;
const TELESCOPE_WORLDS = Object.freeze([...ACTIVE_ZONES, ...EXO_ZONE_IDS]);
export const MAX_TELESCOPE_LEVEL = TELESCOPE_RANKS_PER_WORLD * TELESCOPE_WORLDS.length;
export const MAX_SHOOTING_LEVEL = SHOOTING_RANKS_PER_WORLD * TELESCOPE_WORLDS.length;
export const MAX_TELESCOPE_OPTICAL_LEVEL = 16;
export const MAX_DISTANCE = 999_999_999;
export const MAX_COINS = 999_999_999_999;
const legacyTelescopeCosts = [
  16_000, 320_000, 1_200_000, 5_000_000, 17_000_000,
  47_000_000, 75_000_000, 78_000_000, 115_000_000, 135_000_000,
  153_000_000, 160_000_000, 170_000_000, 180_000_000, 210_000_000,
];
const distances = [0, 100, 400, 900, 1800, 3200, 5200, 8000];
// The first two purchases still cost 16,000 in total. Later Solar totals remain
// unchanged; every exoplanet then gets the same gradual curve across its three ranks.
function telescopeGroupBudget(groupIndex) {
  return groupIndex < ACTIVE_ZONES.length ? legacyTelescopeCosts[groupIndex]
    : 82_000_000 + (groupIndex - ACTIVE_ZONES.length) * 4_000_000;
}
export function telescopeUpgradeCost(rank) {
  if (!Number.isInteger(rank) || rank < 1 || rank >= MAX_TELESCOPE_LEVEL) return null;
  if (rank === 1) return 6000;
  if (rank === 2) return 10000;
  const group = Math.floor(rank / TELESCOPE_RANKS_PER_WORLD);
  const step = rank % TELESCOPE_RANKS_PER_WORLD;
  const total = telescopeGroupBudget(group);
  if (group > 5) {
    const middle = Math.round(total / TELESCOPE_RANKS_PER_WORLD);
    return [middle - 100_000, middle, total - 2 * middle + 100_000][step];
  }
  const first = Math.round(total * .25), second = Math.round(total * .33);
  return [first, second, total - first - second][step];
}
export function maxTelescopeLevelForWorldCount(openCount) {
  return Number.isInteger(openCount) && openCount >= 1 && openCount <= TELESCOPE_WORLDS.length
    ? TELESCOPE_RANKS_PER_WORLD * openCount : 0;
}
export function telescopeUpgradeOffer(rank, openCount, opticalFloor = 1) {
  const cap = maxTelescopeLevelForWorldCount(openCount);
  if (rank === MAX_TELESCOPE_LEVEL) return { status: 'max-level', cost: null, prepaid: false, nextLevel: null, cap };
  const nextLevel = Number.isInteger(rank) && rank >= 1 && rank < MAX_TELESCOPE_LEVEL ? rank + 1 : null;
  if (nextLevel === null || nextLevel > cap) return { status: 'locked-world', cost: null, prepaid: false, nextLevel, cap };
  const prepaid = nextLevel <= legacyPaidRank(opticalFloor);
  return { status: 'ready', cost: prepaid ? 0 : telescopeUpgradeCost(rank), prepaid, nextLevel, cap };
}
export function legacyShootingUpgradeCost(level) {
  return Number.isInteger(level) && level >= 1 && level < LEGACY_MAX_SHOOTING_LEVEL
    ? Math.round(1200 * 2.45 ** (level - 1)) : null;
}
export function maxShootingLevelForWorldCount(openCount) {
  return Number.isInteger(openCount) && openCount >= 1 && openCount <= TELESCOPE_WORLDS.length
    ? SHOOTING_RANKS_PER_WORLD * openCount : 0;
}
export function shootingRankWorldIndex(rank) {
  return Number.isInteger(rank) && rank >= 1 && rank <= MAX_SHOOTING_LEVEL
    ? Math.floor((rank - 1) / SHOOTING_RANKS_PER_WORLD) : null;
}
export function shootingHitGain(rank) {
  return shootingRankWorldIndex(rank) !== null ? rank : 0;
}
export function shootingUpgradeCost(rank) {
  if (!Number.isInteger(rank) || rank < 1 || rank >= MAX_SHOOTING_LEVEL) return null;
  if (rank === 1) return 500;
  if (rank === 2) return 700;
  const group = shootingRankWorldIndex(rank + 1), step = rank % SHOOTING_RANKS_PER_WORLD;
  if (group < ACTIVE_ZONES.length) {
    const total = legacyShootingUpgradeCost(group + 1);
    const first = Math.round(total * .25), second = Math.round(total * .33);
    return [first, second, total - first - second][step];
  }
  const exo = group - ACTIVE_ZONES.length;
  const total = 1_600_000 + 900_000 * exo + 18_000 * exo ** 2;
  const middle = Math.round(total / SHOOTING_RANKS_PER_WORLD);
  return [middle - 1000, middle, total - 2 * middle + 1000][step];
}
export function shootingUpgradeOffer(rank, openCount) {
  const cap = maxShootingLevelForWorldCount(openCount);
  if (rank === MAX_SHOOTING_LEVEL) return { status: 'max-level', cost: null, prepaid: false, nextLevel: null, nextRankWorld: null, cap };
  const nextLevel = shootingRankWorldIndex(rank) !== null ? rank + 1 : null;
  const nextRankWorld = nextLevel === null ? null : TELESCOPE_WORLDS[shootingRankWorldIndex(nextLevel)];
  if (nextLevel === null || nextLevel > cap) return { status: 'locked-world', cost: null, prepaid: false, nextLevel, nextRankWorld, cap };
  return { status: 'ready', cost: shootingUpgradeCost(rank), prepaid: false, nextLevel, nextRankWorld, cap };
}
export function legacyZoneRequirements(zone) {
  const index = ACTIVE_ZONES.indexOf(zone);
  if (index >= 0) return { telescopeLevel: index + 1, distance: distances[index] };
  const exoIndex = EXO_ZONE_IDS.indexOf(zone);
  return exoIndex < 0 ? null : { telescopeLevel: 9 + Math.floor(exoIndex * 8 / EXO_ZONE_IDS.length), distance: 8000 + 500 * (exoIndex + 1) };
}
// The immediately prior save schema used 174 lens ranks, but the original distance anchors.
export function preRange174ZoneRequirements(zone) {
  const i = TELESCOPE_WORLDS.indexOf(zone);
  if (i < 0) return null;
  return { telescopeLevel: Math.max(1, TELESCOPE_RANKS_PER_WORLD * i), distance: legacyZoneRequirements(zone).distance };
}
const LEGACY_DISTANCE_ANCHORS = Object.freeze(TELESCOPE_WORLDS.map(id => legacyZoneRequirements(id).distance));
const LIVE_DISTANCE_ANCHORS = (() => {
  const anchors = [0];
  for (let i = 1; i < TELESCOPE_WORLDS.length; i++) {
    const oldIncrement = LEGACY_DISTANCE_ANCHORS[i] - LEGACY_DISTANCE_ANCHORS[i - 1];
    const baselineRange = Math.min(LEGACY_MAX_SHOOTING_LEVEL, legacyZoneRequirements(TELESCOPE_WORLDS[i]).telescopeLevel + 1);
    const previousWorldCap = maxShootingLevelForWorldCount(i);
    const increment = i === 1 ? 100 : Math.round(oldIncrement * previousWorldCap / baselineRange / 5) * 5;
    anchors.push(anchors.at(-1) + increment);
  }
  return Object.freeze(anchors);
})();
export function zoneRequirements(zone) {
  const gate = preRange174ZoneRequirements(zone);
  if (!gate) return null;
  return { ...gate, distance: LIVE_DISTANCE_ANCHORS[TELESCOPE_WORLDS.indexOf(zone)] };
}
export function migrateLegacyRangeDistance(distance) {
  if (!Number.isSafeInteger(distance) || distance < 0 || distance > MAX_DISTANCE) return null;
  const last = LEGACY_DISTANCE_ANCHORS.length - 1;
  if (distance >= LEGACY_DISTANCE_ANCHORS[last]) {
    return Math.min(MAX_DISTANCE, LIVE_DISTANCE_ANCHORS[last] + distance - LEGACY_DISTANCE_ANCHORS[last]);
  }
  const high = LEGACY_DISTANCE_ANCHORS.findIndex(anchor => anchor > distance), low = high - 1;
  const delta = distance - LEGACY_DISTANCE_ANCHORS[low];
  const interval = LEGACY_DISTANCE_ANCHORS[high] - LEGACY_DISTANCE_ANCHORS[low];
  const scaled = (LIVE_DISTANCE_ANCHORS[high] - LIVE_DISTANCE_ANCHORS[low]) * delta;
  return LIVE_DISTANCE_ANCHORS[low] + Math.floor(scaled / interval);
}
// Preserve paid equivalents and dice separately. The former 8-gold upgrade
// historically unlocked at rank-equivalent 156; new players earn it at 174.
const LEGACY_PAID_RANKS = Object.freeze(Array.from({ length: MAX_TELESCOPE_OPTICAL_LEVEL }, (_, i) => {
  if (i === 0) return 1;
  const gate = TELESCOPE_WORLDS.findIndex(id => legacyZoneRequirements(id).telescopeLevel === i + 1);
  if (gate < 0) throw new RangeError('Missing legacy optical gate');
  return TELESCOPE_RANKS_PER_WORLD * gate;
}));
const FRESH_OPTICAL_MILESTONES = Object.freeze([...LEGACY_PAID_RANKS.slice(0, -1), MAX_TELESCOPE_LEVEL]);
export function legacyPaidRank(opticalLevel) {
  return Number.isInteger(opticalLevel) ? LEGACY_PAID_RANKS[opticalLevel - 1] ?? 0 : 0;
}
export const legacyPaidRankForOptical = legacyPaidRank;
export function telescopeOpticalLevel(rank) {
  if (!Number.isInteger(rank) || rank < 1 || rank > MAX_TELESCOPE_LEVEL) return 0;
  return FRESH_OPTICAL_MILESTONES.findLastIndex(level => level <= rank) + 1;
}
export function effectiveTelescopeOpticalLevel(rank, opticalFloor = 1) {
  const fresh = telescopeOpticalLevel(rank);
  return fresh ? Math.max(fresh, legacyPaidRank(opticalFloor) ? opticalFloor : 1) : 0;
}
// Route calibration is based on captures on the previous frontier world, not a fee.
// The first system ramps up gently; later systems add one point per landing.
const FIRST_EXO_SYSTEM_RESEARCH = Object.freeze([24, 34, 43, 50, 54]);
const EXO_SYSTEM_RESEARCH_BASE = Object.freeze([24, 58, 66, 73, 79, 83, 86, 89, 92, 95]);
export const EXO_RESEARCH_FIRST_SPECIES_BONUS = 4;
export function exoResearchRequirement(destination) {
  const index = EXO_ZONE_IDS.indexOf(destination);
  if (index < 0) return 0;
  return FIRST_EXO_SYSTEM_RESEARCH[index] ?? EXO_SYSTEM_RESEARCH_BASE[Math.floor(index / 5)] + index % 5;
}
export function exoResearchValue(rarity) {
  return Object.hasOwn(PET_RARITY_META, rarity) ? Math.min(4, PET_RARITY_META[rarity].rank + 1) : 0;
}
export function legacyTelescopeDice(opticalLevel) {
  if (!legacyPaidRank(opticalLevel)) return [];
  return [...(opticalLevel % 2 ? ['normal'] : []), ...Array(Math.floor(opticalLevel / 2)).fill('gold')];
}
export function telescopeDice(rank, opticalFloor = 1) {
  return legacyTelescopeDice(effectiveTelescopeOpticalLevel(rank, opticalFloor));
}

// A normal die is uniform; gold divides exactly 20% among 1–3 and 80% among 4–6.
export function telescopeDieFace(type, draw) {
  if (type !== 'gold') return 1 + Math.floor(draw * 6);
  return draw < .2 ? 1 + Math.floor(draw * 15) : 4 + Math.min(2, Math.floor((draw - .2) * 3 / .8));
}

// Compatibility alias for existing callers; the argument is the telescope level.
export const shootingDice = telescopeDice;
