import { DEFAULT_PET_SPECIES, PET_SPECIES, validPetSpecies } from './pet-species.js';
import { NAVIGABLE_PROGRESSION_ORDER, ALL_PROGRESSION_ORDER, SOLAR_ZONE_IDS, WORLD_ZONE_IDS, EXOPLANET_ZONE_IDS, EXOPLANET_GATE_ZONE, isExoplanetZone, isPlayableZone, isZoneUnlocked, } from './solar-system.js';
import { PROGRESSION_ORDER, PET_INCOME_RATES, PRODUCTION_PERIOD_MS, PET_SALE_PERIODS, telescopeUpgradeOffer, shootingUpgradeOffer, shootingHitGain, zoneRequirements, legacyZoneRequirements, preRange174ZoneRequirements, migrateLegacyRangeDistance, exoResearchRequirement, exoResearchValue, EXO_RESEARCH_FIRST_SPECIES_BONUS, telescopeDice, legacyTelescopeDice, telescopeOpticalLevel, legacyPaidRank, maxTelescopeLevelForWorldCount, telescopeDieFace, MAX_TELESCOPE_LEVEL, MAX_TELESCOPE_OPTICAL_LEVEL, MAX_SHOOTING_LEVEL, LEGACY_MAX_SHOOTING_LEVEL, maxShootingLevelForWorldCount, MAX_DISTANCE, MAX_COINS } from './ranch-economy.js';
export { PET_INCOME_RATES, PRODUCTION_PERIOD_MS, MAX_COINS } from './ranch-economy.js';
import { rollWildlifeRarity, validWildlifeGeneration, validWildlifeOrdinal, wildSlotSpecies, WILD_SLOT_SPECIES } from './wildlife-rarity.js';

import { PET_MODIFIERS, createModifierSeed, extendModifierSeed, validModifierSeed, validPetModifiers, rollPetModifiers, petModifierMultiplier } from './pet-modifiers.js';

export const PEN_CAPACITY = 8;
const HISTORIC_RARITIES = Object.freeze(['common', 'rare', 'epic', 'legendary']);
export const RABBIT_RARITIES = Object.freeze(Object.keys(PET_INCOME_RATES));
const LEGACY_MAX_COINS = 999_999_999;
export const MAX_OWNED_RABBITS = 4_096;
export const MAX_SAVE_LENGTH = 2 * 1_024 * 1_024;

const SAVE_APP = 'moonshot-ranch';
const SAVE_VERSION = 12;
const PRE_RANGE174_VERSION = 11;
const PRE_OPTICS_VERSION = 10;
const PRE_RESEARCH_VERSION = 9;
const EXOWORLD_SAVE_VERSION = 8;
const SOL_FOUR_SLOT_SAVE_VERSION = 7;
const MODIFIER_SAVE_VERSION = 6;
const ZONE_SAVE_VERSION = 5;
const BASE_RATE_SAVE_VERSION = 4;
const PREVIOUS_LEDGER_SAVE_VERSION = 3;
const SPECIES_SAVE_VERSION = 2;
const LEGACY_SAVE_VERSION = 1;
const LEGACY_PRODUCTION_PERIOD_MS = 10_000;
const SAVE_KEYS = ['app', 'version', 'nextId', 'heldPet', 'reserve', 'pen', 'economy'];
const PREVIOUS_ZONES = Object.freeze(['moon', 'mars']);
const PREVIOUS_SPECIES = Object.freeze(['rabbit', 'mars-fox', 'mars-tortoise']);
const WILD_TOKEN_KEYS = ['generation', 'zone', 'slot', 'ordinal', 'species', 'rarity'];
const LEGACY_PET_KEYS = ['id', 'rarity'];
const LEGACY_PEN_PET_KEYS = ['id', 'rarity', 'slot'];
const SPECIES_PET_KEYS = ['id', 'rarity', 'species'];
const SPECIES_PEN_PET_KEYS = ['id', 'rarity', 'species', 'slot'];
const PET_KEYS = ['id', 'rarity', 'species', 'legacyBaseRate'];
const PEN_PET_KEYS = ['id', 'rarity', 'species', 'slot', 'legacyBaseRate'];
const validCoins = (number, cap) => Number.isSafeInteger(number) && number >= 0 && number <= cap;
const validRarity = rarity => typeof rarity === 'string' && Object.hasOwn(PET_INCOME_RATES, rarity);
const exactKeys = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

const EMPTY_ORDINALS = Object.freeze(Object.fromEntries(WORLD_ZONE_IDS.map(zone =>
  [zone, Object.freeze(WILD_SLOT_SPECIES[zone].map(() => 0))])));
const INITIAL_LEDGER = Object.freeze({ generation: 0, ...EMPTY_ORDINALS });

function validUnlockPrefix(zones, order) {
  return Array.isArray(zones) && zones.length > 0 && zones.length <= order.length &&
    zones.every((zone, i) => zone === order[i]);
}

function activeWorldCount(zones) {
  return zones.reduce((count, zone) => count + (isPlayableZone(zone) ? 1 : 0), 0);
}

function exoplanetFrontier(zones) {
  if (!zones.includes(EXOPLANET_GATE_ZONE)) return null;
  const index = EXOPLANET_ZONE_IDS.findIndex(zone => !zones.includes(zone));
  if (index < 0) return null;
  const destination = EXOPLANET_ZONE_IDS[index];
  return { destination, source: EXOPLANET_ZONE_IDS[index - 1] ?? EXOPLANET_GATE_ZONE,
    required: exoResearchRequirement(destination) };
}

function validLedger(ledger, total, zones, expandedLedger) {
  return exactKeys(ledger, ['generation', ...zones]) &&
    validWildlifeGeneration(ledger.generation) &&
    zones.every(zone => Array.isArray(ledger[zone]) &&
      ledger[zone].length === (expandedLedger ? WILD_SLOT_SPECIES[zone].length : zone === 'moon' ? 4 : 2) && ledger[zone].every(validWildlifeOrdinal)) &&
    zones.reduce((sum, zone) => sum + ledger[zone].reduce((n, ordinal) => n + ordinal, 0), 0) <= total;
}

function makeLedger(generation, ordinals) {
  return Object.freeze({ generation, ...Object.fromEntries(WORLD_ZONE_IDS.map(zone =>
    [zone, Object.freeze(WILD_SLOT_SPECIES[zone].map((_, slot) => ordinals[zone]?.[slot] ?? 0))])) });
}

function petBaseRate(pet) {
  if (!pet || !validRarity(pet.rarity) || !validPetSpecies(pet.species)) return 0;
  const { zone, multiplier } = PET_SPECIES[pet.species];
  // Migrated Mars pets keep their original base income. No arbitrary rate is stored.
  const rateMultiplier = pet.legacyBaseRate === true && zone === 'mars' ? 1 : multiplier;
  return PET_INCOME_RATES[pet.rarity] * rateMultiplier;
}

const ACTIVE_ZONE_INCOME_MULTIPLIER = 5;

export function petIncomePerPeriod(pet) {
  const base = petBaseRate(pet);
  const income = base > 0 ? base * petModifierMultiplier(pet) : 0;
  return income > 0 && isPlayableZone(PET_SPECIES[pet.species].zone)
    ? income * ACTIVE_ZONE_INCOME_MULTIPLIER : income;
}

export function petSalePrice(pet) {
  const base = petBaseRate(pet);
  const modifiers = pet?.modifiers ?? [];
  if (!base || !validPetModifiers(modifiers)) return 0;
  // A one-time sale counts every distinct trait even above the recurring-rate cap, with no recurring ×5.
  const rawTraitMultiplier = modifiers.reduce((sum, id) => sum + PET_MODIFIERS[id].bonus, 1);
  const amount = base * rawTraitMultiplier * PET_SALE_PERIODS;
  return Number.isSafeInteger(amount) && amount > 0 ? amount : 0;
}

function decodeSave(raw) {
  const invalid = { status: 'invalid' };
  if (typeof raw !== 'string') return invalid;
  if (raw.length > MAX_SAVE_LENGTH) return { status: 'too-large' };
  let data;
  try { data = JSON.parse(raw); } catch { return invalid; }
  if (data?.app !== SAVE_APP || !Number.isSafeInteger(data.version)) return invalid;
  const noSpecies = data.version === LEGACY_SAVE_VERSION;
  const hasRange174 = data.version === SAVE_VERSION;
  const hasOptics = hasRange174 || data.version === PRE_RANGE174_VERSION;
  const hasResearch = hasOptics || data.version === PRE_OPTICS_VERSION;
  const hasProgression = hasResearch || data.version === PRE_RESEARCH_VERSION;
  const exoworldLedger = hasProgression || data.version === EXOWORLD_SAVE_VERSION;
  const expandedLedger = exoworldLedger || data.version === SOL_FOUR_SLOT_SAVE_VERSION;
  const hasModifiers = expandedLedger || data.version === MODIFIER_SAVE_VERSION;
  const current = hasModifiers || data.version === ZONE_SAVE_VERSION;
  const oldLedger = data.version === PREVIOUS_LEDGER_SAVE_VERSION;
  const hasBaseRate = current || data.version === BASE_RATE_SAVE_VERSION;
  const hasLedger = hasBaseRate || oldLedger;
  if (!noSpecies && data.version !== SPECIES_SAVE_VERSION && !hasLedger) return { status: 'unsupported-version' };
  if (!exactKeys(data, hasModifiers ? [...SAVE_KEYS, 'wildlife', 'unlockedZones', 'modifierSeed', ...(hasProgression ? ['progression'] : [])] : current ? [...SAVE_KEYS, 'wildlife', 'unlockedZones'] : hasLedger ? [...SAVE_KEYS, 'wildlife'] : SAVE_KEYS)) return invalid;
  if (hasModifiers && !validModifierSeed(data.modifierSeed, { legacy: !exoworldLedger })) return invalid;
  if (!Array.isArray(data.reserve) || !Array.isArray(data.pen) || data.pen.length > PEN_CAPACITY) return invalid;
  const total = data.reserve.length + data.pen.length + (data.heldPet === null ? 0 : 1);
  if (total > MAX_OWNED_RABBITS || !Number.isSafeInteger(data.nextId) ||
      (current ? data.nextId < total + 1 : data.nextId !== total + 1)) return invalid;

  const ids = new Set();
  const slots = new Set();
  function checkPet(pet, placed = false) {
    const fields = noSpecies
      ? (placed ? LEGACY_PEN_PET_KEYS : LEGACY_PET_KEYS)
      : hasBaseRate ? (placed ? PEN_PET_KEYS : PET_KEYS) : (placed ? SPECIES_PEN_PET_KEYS : SPECIES_PET_KEYS);
    const hasRollProduct = hasProgression && Object.hasOwn(pet ?? {}, 'rollProduct');
    if (hasRollProduct && (!Number.isSafeInteger(pet.rollProduct) || pet.rollProduct < 1 || pet.rollProduct > 6 ** 8)) return false;
    if (!exactKeys(pet, hasModifiers ? [...fields, 'modifiers', ...(hasRollProduct ? ['rollProduct'] : [])] : fields) || !validRarity(pet.rarity) || typeof pet.id !== 'string') return false;
    if (!noSpecies && (!validPetSpecies(pet.species) || (!hasBaseRate && !PREVIOUS_SPECIES.includes(pet.species)))) return false;
    const origin = noSpecies ? 'moon' : PET_SPECIES[pet.species].zone;
    const historicPet = !exoworldLedger || origin === 'earth';
    if (historicPet && (isExoplanetZone(origin) || !HISTORIC_RARITIES.includes(pet.rarity))) return false;
    if (hasBaseRate && (typeof pet.legacyBaseRate !== 'boolean' ||
        (pet.legacyBaseRate && origin !== 'mars'))) return false;
    if (hasModifiers && !validPetModifiers(pet.modifiers, { legacy: historicPet })) return false;
    const serial = Number(pet.id.slice(7));
    if (!Number.isInteger(serial) || serial < 1 || serial >= data.nextId || pet.id !== 'rabbit-' + serial || ids.has(pet.id)) return false;
    ids.add(pet.id);
    if (!placed) return true;
    if (!Number.isInteger(pet.slot) || pet.slot < 0 || pet.slot >= PEN_CAPACITY || slots.has(pet.slot)) return false;
    slots.add(pet.slot);
    return true;
  }
  if ((data.heldPet !== null && !checkPet(data.heldPet)) ||
      !data.reserve.every(pet => checkPet(pet)) || !data.pen.every(pet => checkPet(pet, true))) return invalid;

  const economy = data.economy;
  if (!exactKeys(economy, ['balance', 'pendingCoins', 'productionRemainder']) ||
      !validCoins(economy.balance, hasResearch ? MAX_COINS : LEGACY_MAX_COINS) || !validCoins(economy.pendingCoins, LEGACY_MAX_COINS) ||
      !Number.isInteger(economy.productionRemainder) || economy.productionRemainder < 0 ||
      economy.productionRemainder >= (current ? PRODUCTION_PERIOD_MS : LEGACY_PRODUCTION_PERIOD_MS) ||
      (!hasResearch && economy.pendingCoins === LEGACY_MAX_COINS && economy.productionRemainder !== 0) ||
      (hasResearch && economy.pendingCoins > 0 && economy.balance !== MAX_COINS)) return invalid;
  const ledgerZones = exoworldLedger ? WORLD_ZONE_IDS : hasBaseRate ? SOLAR_ZONE_IDS : PREVIOUS_ZONES;
  if (hasLedger && !validLedger(data.wildlife, data.nextId - 1, ledgerZones, expandedLedger)) return invalid;
  if (!hasBaseRate) {
    // Migrate only verified prior schemas. Species, identity, slots, counters and wallet stay intact.
    const migrate = pet => {
      const species = noSpecies ? DEFAULT_PET_SPECIES : pet.species;
      return { ...pet, species, legacyBaseRate: PET_SPECIES[species].zone === 'mars' };
    };
    data = {
      ...data,
      heldPet: data.heldPet ? migrate(data.heldPet) : null,
      reserve: data.reserve.map(migrate),
      pen: data.pen.map(migrate),
      wildlife: oldLedger ? makeLedger(data.wildlife.generation, data.wildlife) : INITIAL_LEDGER,
    };
  }
  if (current) {
    // Keep a historical Earth record in place without making it an active prerequisite.
    // Earlier v5/v6 saves used only the historical order; v7/v8 may use either real Sol prefix.
    if (!validUnlockPrefix(data.unlockedZones, PROGRESSION_ORDER) &&
        !(expandedLedger && validUnlockPrefix(data.unlockedZones, NAVIGABLE_PROGRESSION_ORDER)) &&
        !(hasProgression && (validUnlockPrefix(data.unlockedZones, ALL_PROGRESSION_ORDER) || validUnlockPrefix(data.unlockedZones, [...PROGRESSION_ORDER, ...EXOPLANET_ZONE_IDS])))) return invalid;
  } else {
    // Preserve access required by pets and consumed wildlife in older saves.
    const pets = [...data.reserve, ...data.pen, ...(data.heldPet ? [data.heldPet] : [])];
    const visited = SOLAR_ZONE_IDS.filter(zone => pets.some(pet => PET_SPECIES[pet.species].zone === zone) ||
      data.wildlife[zone]?.some(ordinal => ordinal > 0));
    const last = Math.max(0, ...visited.map(zone => PROGRESSION_ORDER.indexOf(zone)));
    data.unlockedZones = PROGRESSION_ORDER.slice(0, last + 1);
    data.economy.productionRemainder = Math.floor(economy.productionRemainder * PRODUCTION_PERIOD_MS / LEGACY_PRODUCTION_PERIOD_MS);
  }
  if (!hasModifiers) {
    const migrate = pet => ({ ...pet, modifiers: [] });
    data = { ...data, modifierSeed: createModifierSeed(), heldPet: data.heldPet ? migrate(data.heldPet) : null, reserve: data.reserve.map(migrate), pen: data.pen.map(migrate) };
  } else if (!exoworldLedger) {
    data = { ...data, modifierSeed: extendModifierSeed(data.modifierSeed) };
  }
  if (exoworldLedger && !data.unlockedZones.includes(EXOPLANET_GATE_ZONE)) {
    const pets = [...data.reserve, ...data.pen, ...(data.heldPet ? [data.heldPet] : [])];
    if (pets.some(pet => isExoplanetZone(PET_SPECIES[pet.species].zone)) ||
        EXOPLANET_ZONE_IDS.some(zone => data.wildlife[zone].some(ordinal => ordinal > 0))) return invalid;
  }
  if (!hasProgression) {
    // Prior releases granted every exoplanet after Neptune. Preserve those destinations.
    if (data.unlockedZones.includes(EXOPLANET_GATE_ZONE)) data.unlockedZones.push(...EXOPLANET_ZONE_IDS);
    const last = data.unlockedZones.filter(isPlayableZone).at(-1);
    data.progression = { ...legacyZoneRequirements(last), shootingLevel: 1, pendingRoll: null };
  }
  const progress = data.progression;
  if (!exactKeys(progress, ['telescopeLevel', 'shootingLevel', 'distance', 'pendingRoll',
      ...(hasResearch ? ['research', 'researchSpeciesMask'] : []), ...(hasOptics ? ['opticalFloor'] : []),
      ...(hasRange174 ? ['legacyRangeFloor'] : [])]) ||
      !Number.isInteger(progress.telescopeLevel) || progress.telescopeLevel < 1 ||
      progress.telescopeLevel > (hasOptics ? MAX_TELESCOPE_LEVEL : MAX_TELESCOPE_OPTICAL_LEVEL) ||
      (hasOptics && (!Number.isInteger(progress.opticalFloor) || progress.opticalFloor < 1 ||
        progress.opticalFloor > MAX_TELESCOPE_OPTICAL_LEVEL ||
        progress.telescopeLevel > maxTelescopeLevelForWorldCount(activeWorldCount(data.unlockedZones)))) ||
      !Number.isInteger(progress.shootingLevel) || progress.shootingLevel < 1 ||
      progress.shootingLevel > (hasRange174 ? MAX_SHOOTING_LEVEL : LEGACY_MAX_SHOOTING_LEVEL) ||
      (hasRange174 && (!Number.isInteger(progress.legacyRangeFloor) || progress.legacyRangeFloor < 1 ||
        progress.legacyRangeFloor > LEGACY_MAX_SHOOTING_LEVEL || progress.shootingLevel < progress.legacyRangeFloor ||
        progress.shootingLevel > Math.max(maxShootingLevelForWorldCount(activeWorldCount(data.unlockedZones)), progress.legacyRangeFloor))) ||
      !Number.isInteger(progress.distance) || progress.distance < 0 || progress.distance > MAX_DISTANCE) return invalid;
  const opticalLevel = hasOptics ? Math.max(progress.opticalFloor, telescopeOpticalLevel(progress.telescopeLevel)) : progress.telescopeLevel;
  if (progress.pendingRoll !== null && !validRoll(progress.pendingRoll, opticalLevel, hasOptics)) return invalid;
  for (const zone of data.unlockedZones) {
    const required = (hasRange174 ? zoneRequirements : hasOptics ? preRange174ZoneRequirements : legacyZoneRequirements)(zone);
    if (required && (progress.distance < required.distance || progress.telescopeLevel < required.telescopeLevel)) return invalid;
  }
  if (hasProgression) {
    const pets = [...data.reserve, ...data.pen, ...(data.heldPet ? [data.heldPet] : [])];
    const locked = EXOPLANET_ZONE_IDS.filter(zone => !data.unlockedZones.includes(zone));
    if (locked.some(zone => data.wildlife[zone].some(ordinal => ordinal > 0) || pets.some(pet => PET_SPECIES[pet.species].zone === zone))) return invalid;
  }
  if (hasResearch) {
    const frontier = exoplanetFrontier(data.unlockedZones);
    if (!Number.isInteger(progress.research) || progress.research < 0 || progress.research > (frontier?.required ?? 0) ||
        !Number.isInteger(progress.researchSpeciesMask) || progress.researchSpeciesMask < 0 ||
        progress.researchSpeciesMask > (progress.research > 0 ? 3 : 0)) return invalid;
  } else {
    // Migrate only after validating the exact original schema. Already accessible
    // worlds remain accessible, including all 50 for pre-v9 Neptune saves.
    data.progression = { ...progress, research: 0, researchSpeciesMask: 0 };
    const transfer = Math.min(economy.pendingCoins, MAX_COINS - economy.balance);
    data.economy = { ...economy, balance: economy.balance + transfer, pendingCoins: economy.pendingCoins - transfer };
  }
  if (!hasOptics) {
    const last = data.unlockedZones.filter(isPlayableZone).at(-1);
    const openCap = maxTelescopeLevelForWorldCount(activeWorldCount(data.unlockedZones));
    const paid = legacyPaidRank(opticalLevel);
    // Keep every already-open world and its old optical pack. Paid steps beyond
    // this group's cap stay prepaid but still must be claimed in order.
    data.progression = {
      ...data.progression, opticalFloor: opticalLevel,
      telescopeLevel: Math.max(zoneRequirements(last).telescopeLevel, Math.min(paid, openCap)),
    };
  }
  if (!hasRange174) {
    // An already installed legacy rank remains exactly as strong, even if it is
    // ahead of its new route gate. Only future purchases are gated.
    // Translate the old distance scale once, preserving its earned absolute minimum.
    data.progression = {
      ...data.progression, legacyRangeFloor: progress.shootingLevel,
      distance: migrateLegacyRangeDistance(progress.distance),
    };
  }
  return { status: 'valid', total, data };
}

export function validateRanchSave(raw) {
  const { status, total } = decodeSave(raw);
  return status === 'valid' ? { status, total } : { status };
}

function validRoll(roll, level, retained = false) {
  if (!exactKeys(roll, ['dice', 'product']) || !Array.isArray(roll.dice) || roll.dice.length < 1 || roll.dice.length > 8) return false;
  // Each earlier pack is uniquely recoverable from count + first type; it stays
  // valid after new optics without changing the saved roll or allowing a redraw.
  const drawnLevel = retained ? 2 * roll.dice.length - Number(roll.dice[0]?.type === 'normal') : level;
  const types = legacyTelescopeDice(drawnLevel);
  return drawnLevel <= level && roll.dice.length === types.length &&
    roll.dice.every((die, index) => exactKeys(die, ['type', 'value']) && die.type === types[index] && Number.isInteger(die.value) && die.value >= 1 && die.value <= 6) &&
    roll.product === roll.dice.reduce((product, die) => product * die.value, 1);
}
function freezeRoll(roll) {
  return roll && Object.freeze({ dice: Object.freeze(roll.dice.map(die => Object.freeze(die))), product: roll.product });
}
export function createRanchState({ getEntitlements = () => null } = {}) {
  let nextId = 1;
  let progression = { telescopeLevel: 1, shootingLevel: 1, distance: 0, pendingRoll: null, research: 0, researchSpeciesMask: 0, opticalFloor: 1, legacyRangeFloor: 1 };
  let modifierSeed = createModifierSeed();
  let heldPet = null;
  const reserve = [];
  const pen = [];
  const counts = Object.fromEntries(RABBIT_RARITIES.map(rarity => [rarity, 0]));
  let snapshot;
  let balance = 0;
  let pendingCoins = 0;
  let coinsPerPeriod = 0;
  let productionRemainder = 0;
  let wildlife = INITIAL_LEDGER;
  let unlockedZones = Object.freeze([PROGRESSION_ORDER[0]]);

  function hasEntitlement(key) {
    try { return getEntitlements()?.[key] === true; }
    catch { return false; }
  }
  function effectiveIncomeRate() {
    return coinsPerPeriod * (hasEntitlement('income') ? 2 : 1);
  }
  function getSnapshot() {
    // The local save and base pet rates are unchanged by SDK state transitions.
    if (snapshot.economy.coinsPerPeriod !== effectiveIncomeRate()) publish();
    return snapshot;
  }
  function publish() {
    snapshot = Object.freeze({
      heldPet,
      reserve: Object.freeze([...reserve]),
      pen: Object.freeze([...pen]),
      counts: Object.freeze({ ...counts }),
      total: (heldPet ? 1 : 0) + reserve.length + pen.length,
      capacity: PEN_CAPACITY,
      unlockedZones,
      progression: Object.freeze({ ...progression }),
      economy: Object.freeze({ balance, pendingCoins, coinsPerPeriod:effectiveIncomeRate() }),
    });
  }

  function canCatch(rarity, species) {
    if (!validRarity(rarity) || !validPetSpecies(species)) return false;
    const zone = PET_SPECIES[species].zone;
    return isPlayableZone(zone) && (!isExoplanetZone(zone) || isZoneUnlocked(unlockedZones, zone)) &&
      nextId < Number.MAX_SAFE_INTEGER && snapshot.total < MAX_OWNED_RABBITS;
  }

  function acquirePet(rarity, species, modifiers = Object.freeze([]), rollProduct = null) {
    const pet = Object.freeze({ id: 'rabbit-' + nextId++, rarity, species, legacyBaseRate: false, modifiers, ...(rollProduct === null ? {} : { rollProduct }) });
    if (heldPet) reserve.push(heldPet);
    heldPet = pet;
    counts[rarity]++;
    return pet;
  }

  function catchPet(rarity, species = DEFAULT_PET_SPECIES) {
    if (!canCatch(rarity, species)) return null;
    const pet = acquirePet(rarity, species);
    publish();
    return pet;
  }

  function getWildlifeOrdinals(generation) {
    if (!validWildlifeGeneration(generation) || generation !== wildlife.generation) return EMPTY_ORDINALS;
    return Object.freeze(Object.fromEntries(WORLD_ZONE_IDS.map(zone => [zone, wildlife[zone]])));
  }

  function catchWildPet(token) {
    if (!exactKeys(token, WILD_TOKEN_KEYS)) return null;
    const { generation, zone, slot, ordinal, species, rarity } = token;
    if (!validWildlifeGeneration(generation) || generation < wildlife.generation ||
        !validWildlifeOrdinal(ordinal) || !validWildlifeOrdinal(ordinal + 1) || !isZoneUnlocked(unlockedZones, zone) || !canCatch(rarity, species) || wildSlotSpecies(zone, slot) !== species ||
        rollWildlifeRarity(generation, zone, slot, ordinal) !== rarity) return null;
    const ordinals = getWildlifeOrdinals(generation);
    if (ordinals[zone][slot] !== ordinal) return null;
    const updated = [...ordinals[zone]];
    updated[slot]++;
    const nextLedger = makeLedger(generation, { ...ordinals, [zone]: updated });
    // Owned identity, held/collection state and the consumed spawn are one synchronous mutation.
    const roll = progression.pendingRoll ?? rollShooting();
    const pet = acquirePet(rarity, species, rollPetModifiers(generation, zone, slot, ordinal, modifierSeed, roll.product), roll.product);
    progression.pendingRoll = null;
    wildlife = nextLedger;
    const frontier = exoplanetFrontier(unlockedZones);
    if (frontier?.source === zone) {
      // Only a completed, unique wild catch contributes; plain grants, duplicate
      // tokens and catches on already completed worlds do not change the stage.
      const speciesIndex = WILD_SLOT_SPECIES[zone].indexOf(species);
      const flag = speciesIndex === 0 || speciesIndex === 1 ? 1 << speciesIndex : 0;
      const bonus = flag && !(progression.researchSpeciesMask & flag) ? EXO_RESEARCH_FIRST_SPECIES_BONUS : 0;
      progression.researchSpeciesMask |= flag;
      progression.research = Math.min(frontier.required, progression.research + exoResearchValue(rarity) + bonus);
      unlockEligibleExoplanets();
    }
    publish();
    return pet;
  }

  function placeInPen(ownedPet) {
    let slot = 0;
    while (pen.some(pet => pet.slot === slot)) slot++;
    const pet = Object.freeze({ ...ownedPet, slot });
    pen.push(pet);
    coinsPerPeriod += petIncomePerPeriod(pet);
    return pet;
  }

  function tryPlaceHeld() {
    if (!heldPet) return { status: 'empty-hands', pet: null };
    if (pen.length >= PEN_CAPACITY) return { status: 'pen-full', pet: null };
    const pet = placeInPen(heldPet);
    heldPet = null;
    publish();
    return { status: 'placed', pet };
  }

  function tryPlaceFromReserve(id) {
    const index = reserve.findIndex(pet => pet.id === id);
    if (index < 0) return { status: 'not-found', pet: null };
    if (pen.length >= PEN_CAPACITY) return { status: 'pen-full', pet: null };
    const pet = placeInPen(reserve.splice(index, 1)[0]);
    publish();
    return { status: 'placed', pet };
  }

  function storeHeld() {
    if (!heldPet) return { status: 'empty-hands', pet: null };
    const pet = heldPet;
    reserve.push(pet);
    heldPet = null;
    publish();
    return { status: 'stored', pet };
  }

  function storePenPet(id) {
    const index = pen.findIndex(pet => pet.id === id);
    if (index < 0) return { status: 'not-found', pet: null };
    const [placed] = pen.splice(index, 1);
    const { slot, ...stored } = placed;
    const pet = Object.freeze(stored);
    coinsPerPeriod -= petIncomePerPeriod(pet);
    reserve.push(pet);
    publish();
    return { status: 'stored', pet };
  }

  function takeFromReserve(id) {
    if (heldPet) return { status: 'hands-full', pet: null };
    const index = reserve.findIndex(pet => pet.id === id);
    if (index < 0) return { status: 'not-found', pet: null };
    heldPet = reserve.splice(index, 1)[0];
    publish();
    return { status: 'taken', pet: heldPet };
  }

  function takeNextFromReserve() {
    if (heldPet) return { status: 'hands-full', pet: null };
    if (!reserve.length) return { status: 'reserve-empty', pet: null };
    heldPet = reserve.shift();
    publish();
    return { status: 'taken', pet: heldPet };
  }

  // The caller supplies only sampled, focused foreground time. No wall clock is read here.
  function advanceProduction(activeMs) {
    if (!Number.isSafeInteger(activeMs) || activeMs <= 0 || balance === MAX_COINS) return 0;
    const rate = effectiveIncomeRate();
    if (!rate) return 0;
    // Split whole periods first to keep even extreme safe-integer input exact.
    const partialMs = activeMs % PRODUCTION_PERIOD_MS;
    const wholePeriods = (activeMs - partialMs) / PRODUCTION_PERIOD_MS;
    const accumulated = productionRemainder + partialMs * rate;
    const capacity = MAX_COINS - balance;
    const credited = wholePeriods > Math.floor(capacity / rate) ? capacity : Math.min(
      capacity, wholePeriods * rate + Math.floor(accumulated / PRODUCTION_PERIOD_MS)
    );
    productionRemainder = accumulated % PRODUCTION_PERIOD_MS;
    if (credited > 0) {
      balance += credited;
      publish();
    }
    return credited;
  }

  function reclaimPendingOverflow() {
    // This bucket can only contain already-earned legacy coins. Newly produced
    // coins never overflow the wallet into a hidden second balance.
    const transfer = Math.min(pendingCoins, MAX_COINS - balance);
    balance += transfer;
    pendingCoins -= transfer;
  }


  function sellPet(id) {
    const penIndex = pen.findIndex(pet => pet.id === id);
    const reserveIndex = reserve.findIndex(pet => pet.id === id);
    const pet = heldPet?.id === id ? heldPet : pen[penIndex] ?? reserve[reserveIndex];
    if (!pet) return { status: 'not-found', pet: null, amount: 0, balance };
    const amount = petSalePrice(pet);
    if (!amount) return { status: 'invalid-sale', pet, amount: 0, balance };
    if (amount > MAX_COINS - balance) return { status: 'balance-full', pet, amount: 0, balance };
    if (pet === heldPet) heldPet = null;
    else if (penIndex >= 0) {
      pen.splice(penIndex, 1);
      coinsPerPeriod -= petIncomePerPeriod(pet);
    } else reserve.splice(reserveIndex, 1);
    counts[pet.rarity]--;
    balance += amount;
    publish();
    return { status: 'sold', pet, amount, balance };
  }

  function unlockEligibleExoplanets() {
    const frontier = exoplanetFrontier(unlockedZones);
    if (!frontier || progression.research < frontier.required) return;
    const required = zoneRequirements(frontier.destination);
    if (progression.telescopeLevel < required.telescopeLevel || progression.distance < required.distance) return;
    unlockedZones = Object.freeze([...unlockedZones, frontier.destination]);
    // Never carry excess points into another world or open a chain on one catch.
    progression.research = 0;
    progression.researchSpeciesMask = 0;
  }
  function upgrade(levelKey, cost) {
    if (cost === null) return { status: 'max-level', cost, balance };
    if (balance < cost) return { status: 'insufficient-funds', cost, balance };
    balance -= cost;
    reclaimPendingOverflow();
    progression[levelKey]++;
    // An already drawn roll belongs to the next valid catch, not a shop visit.
    if (levelKey === 'telescopeLevel') unlockEligibleExoplanets();
    publish();
    return { status: 'upgraded', cost, balance, level: progression[levelKey] };
  }
  function upgradeTelescope() {
    const count = activeWorldCount(unlockedZones);
    const offer = telescopeUpgradeOffer(progression.telescopeLevel, count, progression.opticalFloor);
    if (offer.status === 'locked-world') {
      return { status: offer.status, cost: null, balance, zone: ALL_PROGRESSION_ORDER[count] };
    }
    return upgrade('telescopeLevel', offer.cost);
  }
  function upgradeShooting() {
    const count = activeWorldCount(unlockedZones);
    const offer = shootingUpgradeOffer(progression.shootingLevel, count, progression.legacyRangeFloor);
    if (offer.status === 'locked-world') {
      return { status: offer.status, cost: null, balance, zone: offer.nextRankWorld };
    }
    return upgrade('shootingLevel', offer.cost);
  }
  function rollShooting() {
    if (!progression.pendingRoll) {
      const dice = telescopeDice(progression.telescopeLevel, progression.opticalFloor).map(type => {
        const value = telescopeDieFace(type, Math.random());
        return { type, value };
      });
      progression.pendingRoll = freezeRoll({ dice, product: dice.reduce((product, die) => product * die.value, 1) });
      publish();
    }
    return { status: 'rolled', ...progression.pendingRoll };
  }
  function cancelShootingRoll() {
    // Retain the already drawn result until a catch consumes it, preventing repeated rerolls.
    return { status: 'retained' };
  }
  function trainShooting(shots) {
    if (!Number.isSafeInteger(shots) || shots < 0) return { status: 'invalid-score', ok: false, distanceGain: 0 };
    const available = MAX_DISTANCE - progression.distance;
    const level = shootingHitGain(progression.shootingLevel, progression.legacyRangeFloor) * (hasEntitlement('range') ? 2 : 1);
    // Clamp before multiplying: even a large imported/test input stays exact.
    const distanceGain = shots > Math.floor(available / level) ? available : shots * level;
    if (!distanceGain) return { status: 'trained', ok: true, distanceGain: 0 };
    progression.distance += distanceGain;
    unlockEligibleExoplanets();
    publish();
    return { status: 'trained', ok: true, distanceGain };
  }
  function purchaseZone(zone) {
    const index = ALL_PROGRESSION_ORDER.indexOf(zone);
    const cost = index >= 0 ? 0 : null;
    const requirements = zoneRequirements(zone);
    const activeCount = activeWorldCount(unlockedZones);
    let status;
    if (index < 0) status = 'invalid-zone';
    else if (index < activeCount) status = 'already-unlocked';
    else if (index !== activeCount) status = 'locked-prerequisite';
    else if (progression.telescopeLevel < requirements.telescopeLevel) status = 'insufficient-telescope';
    else if (progression.distance < requirements.distance) status = 'insufficient-distance';
    else if (progression.research < exoResearchRequirement(zone)) status = 'insufficient-research';
    else {
      // A destination requires telescope and distance, never an additional fee.
      unlockedZones = Object.freeze([...unlockedZones, zone]);
      progression.research = 0;
      progression.researchSpeciesMask = 0;
      publish();
      status = 'purchased';
    }
    return { status, zone, cost, balance };
  }

  function serializeSave() {
    return JSON.stringify({
      app: SAVE_APP,
      version: SAVE_VERSION,
      nextId, heldPet, reserve, pen, wildlife, unlockedZones, modifierSeed, progression,
      economy: { balance, pendingCoins, productionRemainder },
    });
  }

  function restoreSave(raw) {
    const { status, data } = decodeSave(raw);
    if (status !== 'valid') return { status };
    const freezePet = pet => Object.freeze({ ...pet, modifiers: Object.freeze(pet.modifiers) });
    const restoredHeld = data.heldPet ? freezePet(data.heldPet) : null;
    const restoredReserve = data.reserve.map(freezePet);
    const restoredPen = data.pen.map(freezePet);
    progression = { ...data.progression, pendingRoll: freezeRoll(data.progression.pendingRoll) };
    modifierSeed = data.modifierSeed;
    wildlife = makeLedger(data.wildlife.generation, data.wildlife);
    nextId = data.nextId;
    unlockedZones = Object.freeze([...data.unlockedZones]);
    heldPet = restoredHeld;
    reserve.splice(0, reserve.length, ...restoredReserve);
    pen.splice(0, pen.length, ...restoredPen);
    ({ balance, pendingCoins, productionRemainder } = data.economy);
    coinsPerPeriod = pen.reduce((rate, pet) => rate + petIncomePerPeriod(pet), 0);
    for (const rarity of RABBIT_RARITIES) counts[rarity] = 0;
    if (heldPet) counts[heldPet.rarity]++;
    for (const pet of reserve) counts[pet.rarity]++;
    for (const pet of pen) counts[pet.rarity]++;
    publish();
    return { status: 'restored' };
  }

  publish();
  return Object.freeze({
    catchPet, catchWildPet, getWildlifeOrdinals, tryPlaceHeld, takeNextFromReserve, takeFromReserve, storeHeld, storePenPet, tryPlaceFromReserve,
    purchaseZone, upgradeTelescope, upgradeShooting, rollShooting, cancelShootingRoll, trainShooting, sellPet, advanceProduction, serializeSave, restoreSave, getSnapshot,
  });
}
