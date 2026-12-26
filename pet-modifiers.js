import { WILD_RARITY_WEIGHTS, wildRarityDrawCount, worldRarityDepth } from './wildlife-rarity.js';
import { PET_SPECIES } from './pet-species.js';

// Each modifier is rolled independently. Bonuses add to the base income multiplier.
const entries = [
  ['giant', 'Гигантский', 0.130, 1, '#e6bd8b', 1],
  ['fire', 'Огненный', 0.110, 2, '#ff7040', 1],
  ['water', 'Водяной', 0.10, 3, '#4baeff', 1],
  ['diamond', 'Бриллиантовый', 0.028, 14, '#aaffff', 4],
  ['black-hole', 'Чёрная дыра', 0.02, 16, '#aa66ff', 5],
  ['acid', 'Кислотный', 0.070, 6, '#c2ff42', 2],
  ['frost', 'Ледяной', 0.08, 5, '#a8ddff', 1],
  ['electric', 'Электрический', 0.054, 8, '#ffe668', 2],
  ['cosmic', 'Космический', 0.032, 13, '#a690ff', 3],
  ['golden', 'Золотой', 0.036, 12, '#ffd35c', 3],
  ['shadow', 'Теневой', 0.044, 10, '#9c8afd', 2],
  ['glowing', 'Светящийся', 0.090, 4, '#ffecb3', 1],
  ['crystalline', 'Кристальный', 0.04, 11, '#ff9ce6', 3],
  ['magnetic', 'Магнитный', 0.048, 9, '#ff637a', 2],
  ['toxic', 'Ядовитый', 0.06, 7, '#85d75a', 2],
  ['rainbow', 'Радужный', 0.024, 15, '#ff8bdf', 4],
  ['aurora', 'Полярное сияние', 0.0120, 17, '#80ffc9', 6],
  ['plasma', 'Плазменный', 0.0112, 18, '#ff926b', 6],
  ['nebula', 'Туманный', 0.0104, 19, '#c19cff', 6],
  ['gravity', 'Гравитационный', 0.0096, 20, '#a98bff', 6],
  ['chrono', 'Хронослед', 0.0088, 21, '#64e6ff', 7],
  ['starlight', 'Звёздный свет', 0.0080, 22, '#ffe8a3', 7],
  ['meteor', 'Метеорный', 0.0072, 23, '#ffae65', 7],
  ['comet', 'Кометный', 0.0064, 24, '#95efff', 7],
  ['void', 'Пустотный', 0.0056, 25, '#9d84cb', 8],
  ['prism', 'Призматический', 0.0048, 26, '#bcffe7', 8],
  ['pulsar', 'Пульсар', 0.0040, 27, '#65f4ff', 8],
  ['quasar', 'Квазар', 0.0036, 28, '#a89cff', 8],
  ['supernova', 'Сверхновый', 0.0032, 29, '#ff8876', 9],
  ['white-dwarf', 'Белый карлик', 0.0028, 30, '#effaff', 9],
  ['neutron', 'Нейтронный', 0.0024, 31, '#8eabff', 9],
  ['antimatter', 'Антиматерия', 0.0020, 32, '#fb9df6', 9],
  ['dark-matter', 'Тёмная материя', 0.0016, 33, '#8969bb', 10],
  ['wormhole', 'Кротовая нора', 0.0012, 34, '#7ffaee', 10],
  ['event-horizon', 'Горизонт событий', 0.0008, 35, '#ffb287', 10],
  ['singularity-mark', 'Знак сингулярности', 0.0004, 36, '#fff3cc', 10],
];

export const PET_MODIFIERS = Object.freeze(Object.fromEntries(entries.map(
  ([id, label, chance, bonus, color, tier]) => [id, Object.freeze({ id, label, chance, bonus, color, tier })]
)));
const modifiers = Object.values(PET_MODIFIERS);
const UINT_RANGE = 0x100000000;
const DRAW_RANGE = 0x100000000n;
export const HISTORIC_MODIFIER_COUNT = 16;
export const MODIFIER_SEED_LENGTH = modifiers.length;
export const MAX_PET_MODIFIER_MULTIPLIER = 192;
// The cap applies to earnings, not outcomes: every distinct rolled trait remains visible and saved.
const modifierDrawCounts = modifiers.map(({ chance }) => Math.ceil(chance * UINT_RANGE));
const modifierOrders = Object.freeze(Object.fromEntries(modifiers.map(({ id }, index) => [id, index])));

export function validPetModifiers(ids, { legacy = false } = {}) {
  const limit = legacy ? HISTORIC_MODIFIER_COUNT : MODIFIER_SEED_LENGTH;
  return Array.isArray(ids) && ids.length <= limit &&
    ids.every(id => typeof id === 'string' && Object.hasOwn(modifierOrders, id) && modifierOrders[id] < limit) &&
    new Set(ids).size === ids.length;
}

export function petModifierMultiplier(pet) {
  return Math.min(MAX_PET_MODIFIER_MULTIPLIER, 1 + (pet.modifiers ?? []).reduce((sum, id) => sum + (PET_MODIFIERS[id]?.bonus ?? 0), 0));
}

export function modifierDrawCount(id, zone = 'moon', product = 1) {
  const index = modifierOrders[id];
  if (index === undefined) return 0;
  const depthFactor = 0.9 ** worldRarityDepth(zone);
  const luckFactor = 1 + Math.log2(Math.max(1, product)) * 0.16;
  return Math.min(UINT_RANGE, Math.ceil(modifierDrawCounts[index] * depthFactor * luckFactor));
}

export function petQualityProbability(pet) {
  if (!Object.hasOwn(WILD_RARITY_WEIGHTS, pet.rarity)) return 0;
  const zone = pet.rollProduct ? PET_SPECIES[pet.species]?.zone ?? 'moon' : 'moon';
  let probability = pet.rollProduct ? wildRarityDrawCount(pet.rarity, zone) / UINT_RANGE : WILD_RARITY_WEIGHTS[pet.rarity] / 100;
  for (const modifier of modifiers) {
    const chance = pet.rollProduct ? modifierDrawCount(modifier.id, zone, pet.rollProduct) / UINT_RANGE : modifier.chance;
    probability *= (pet.modifiers ?? []).includes(modifier.id) ? chance : 1 - chance;
  }
  return probability;
}

export function petQualityOdds(pet) {
  return Math.round(1 / petQualityProbability(pet));
}

// Rounded reciprocal of the exact 32-bit-bin odds; presentation only, never persisted or used as currency.
export function petQualityOddsExact(pet) {
  const zone = pet?.rollProduct ? PET_SPECIES[pet.species]?.zone ?? 'moon' : 'moon';
  const rarityCount = wildRarityDrawCount(pet?.rarity, zone);
  if (!rarityCount || !validPetModifiers(pet?.modifiers ?? [])) return 0n;
  const present = new Set(pet.modifiers ?? []);
  let numerator = BigInt(rarityCount);
  let denominator = DRAW_RANGE;
  for (let i = 0; i < modifiers.length; i++) {
    const count = modifierDrawCount(modifiers[i].id, zone, pet.rollProduct ?? 1);
    numerator *= BigInt(present.has(modifiers[i].id) ? count : UINT_RANGE - count);
    denominator *= DRAW_RANGE;
  }
  return (2n * denominator + numerator) / (2n * numerator);
}

export function petRevealTier(pet) {
  const odds = Math.max(1, petQualityOdds(pet) || 1);
  return Math.min(4, Math.max(0, Math.floor(Math.log10(odds) / 2)));
}

export function petRevealDuration(pet) {
  return [1.7, 2.5, 3.5, 4.7, 5.8][petRevealTier(pet)];
}

export function validModifierSeed(seed, { legacy = false } = {}) {
  return Array.isArray(seed) && seed.length === (legacy ? HISTORIC_MODIFIER_COUNT : MODIFIER_SEED_LENGTH) &&
    seed.every(value => Number.isInteger(value) && value >= 0 && value <= 0xffffffff);
}

// Stable v6/v7 migration: retain every historic lane; generate the additional lane seeds once.
export function extendModifierSeed(seed) {
  if (!validModifierSeed(seed, { legacy: true })) return null;
  let state = 0x4c484d53;
  for (let index = 0; index < seed.length; index++) state = hash(state ^ seed[index] ^ Math.imul(index + 1, 0x9e3779b9));
  const result = [...seed];
  for (let index = seed.length; index < MODIFIER_SEED_LENGTH; index++) {
    state = hash(state ^ seed[index % seed.length] ^ Math.imul(index + 1, 0x632be5ab));
    result.push(state);
  }
  return Object.freeze(result);
}

export function createModifierSeed() {
  const values = new Uint32Array(modifiers.length);
  globalThis.crypto.getRandomValues(values);
  return Object.freeze([...values]);
}

function hash(value) {
  let n = value >>> 0;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

export function rollPetModifiers(generation, zone, slot, ordinal, seed, product = 1) {
  let value = hash(hash(generation) ^ hash(Math.floor(generation / 0x100000000) ^ 0x6a09e667));
  for (const char of zone) value = hash(value ^ char.charCodeAt(0));
  value = hash(value ^ hash(slot ^ 0xbb67ae85) ^ hash(ordinal ^ 0x3c6ef372));
  const legacy = validModifierSeed(seed, { legacy: true });
  if (!legacy && !validModifierSeed(seed)) return Object.freeze([]);
  return Object.freeze(modifiers.filter((modifier, index) => index < seed.length &&
    hash(value ^ seed[index] ^ Math.imul(index + 1, 0x9e3779b9)) < modifierDrawCount(modifier.id, zone, product)
  ).map(modifier => modifier.id));
}
