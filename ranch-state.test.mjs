import test from 'node:test';
import assert from 'node:assert/strict';
import { createRanchState, petIncomePerPeriod, petSalePrice, PRODUCTION_PERIOD_MS, MAX_COINS, validateRanchSave } from './ranch-state.js';
import { zoneRequirements, telescopeUpgradeCost, shootingUpgradeCost, telescopeDice, MAX_SHOOTING_LEVEL, LEGACY_MAX_SHOOTING_LEVEL, MAX_TELESCOPE_LEVEL, maxShootingLevelForWorldCount, shootingUpgradeOffer, preRange174ZoneRequirements, migrateLegacyRangeDistance, PROGRESSION_ORDER, legacyZoneRequirements, legacyTelescopeDice, telescopeOpticalLevel, telescopeUpgradeOffer, maxTelescopeLevelForWorldCount, exoResearchRequirement, exoResearchValue, EXO_RESEARCH_FIRST_SPECIES_BONUS } from './ranch-economy.js';
import { NAVIGABLE_PROGRESSION_ORDER, SOLAR_ZONE_IDS, WORLD_ZONE_IDS, PLAYABLE_ZONE_IDS, EXOPLANET_ZONE_IDS, EXOPLANET_SYSTEMS, SOLAR_ZONES, nextSolarZone, nextTransitZone, transitChoices, isPlayableZone, isZoneUnlocked } from './solar-system.js';
import { rollWildlifeRarity, wildRarityDrawCount, wildSlotSpecies, WILD_RARITY_WEIGHTS } from './wildlife-rarity.js';
import { PET_MODIFIERS, HISTORIC_MODIFIER_COUNT, MODIFIER_SEED_LENGTH, MAX_PET_MODIFIER_MULTIPLIER, petModifierMultiplier, petQualityOddsExact } from './pet-modifiers.js';

function oldSave(ranch, version) {
  const snapshot = JSON.parse(ranch.serializeSave());
  snapshot.version = version;
  snapshot.economy.balance = Math.min(snapshot.economy.balance, 999_999_999);
  delete snapshot.progression;
  const { generation } = snapshot.wildlife;
  snapshot.wildlife = { generation, ...Object.fromEntries(SOLAR_ZONE_IDS.map(zone =>
    [zone, version === 7 || zone === 'moon' ? snapshot.wildlife[zone] : snapshot.wildlife[zone].slice(0, 2)])) };
  if (version < 6) {
    delete snapshot.modifierSeed;
    for (const pet of [snapshot.heldPet, ...snapshot.reserve, ...snapshot.pen].filter(Boolean)) delete pet.modifiers;
  } else snapshot.modifierSeed = snapshot.modifierSeed.slice(0, HISTORIC_MODIFIER_COUNT);
  if (version < 5) delete snapshot.unlockedZones;
  return snapshot;
}

function fundedRanch() {
  const ranch = createRanchState();
  const save = JSON.parse(ranch.serializeSave());
  save.economy.balance = MAX_COINS;
  assert.equal(ranch.restoreSave(JSON.stringify(save)).status, 'restored');
  return ranch;
}

function prepareZone(ranch, zone) {
  const { telescopeLevel, distance } = zoneRequirements(zone);
  while (ranch.getSnapshot().progression.telescopeLevel < telescopeLevel) {
    const snapshot = ranch.getSnapshot();
    const cost = telescopeUpgradeCost(snapshot.progression.telescopeLevel);
    if (snapshot.economy.balance < cost) {
      const save = JSON.parse(ranch.serializeSave());
      save.economy.balance = MAX_COINS;
      assert.equal(ranch.restoreSave(JSON.stringify(save)).status, 'restored');
    }
    const balance = ranch.getSnapshot().economy.balance;
    const purchase = ranch.upgradeTelescope();
    assert.equal(purchase.status, 'upgraded');
    assert.equal(purchase.level, snapshot.progression.telescopeLevel + 1);
    assert.equal(ranch.getSnapshot().economy.balance, balance - purchase.cost);
  }
  const before = ranch.getSnapshot().progression;
  if (before.distance < distance) assert.equal(ranch.trainShooting(Math.ceil((distance-before.distance)/before.shootingLevel)).status, 'trained');
}
function unlockZone(ranch, zone) {
  prepareZone(ranch, zone);
  return ranch.purchaseZone(zone);
}
function unlockAllFixture(save) {
  save.unlockedZones = [...PLAYABLE_ZONE_IDS];
  Object.assign(save.progression, zoneRequirements(PLAYABLE_ZONE_IDS.at(-1)));
}
test('planets unlock in order without charging for the destination and persist', () => {
  const ranch = fundedRanch();
  assert.deepEqual(ranch.getSnapshot().unlockedZones, ['moon']);
  assert.equal(ranch.purchaseZone('moon').status, 'already-unlocked');
  assert.equal(ranch.purchaseZone('mercury').status, 'locked-prerequisite');
  for (const zone of NAVIGABLE_PROGRESSION_ORDER.slice(1)) {
    prepareZone(ranch, zone);
    const balance = ranch.getSnapshot().economy.balance;
    const result = ranch.purchaseZone(zone);
    assert.equal(result.status, 'purchased');
    assert.equal(result.cost, 0);
    assert.equal(result.balance, balance - result.cost);
    assert.equal(ranch.purchaseZone(zone).status, 'already-unlocked');
    assert.equal(ranch.getSnapshot().economy.balance, result.balance);
  }
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.deepEqual(restored.getSnapshot(), ranch.getSnapshot());
});

test('sale removes one pet, retains earned income and allows a new identity', () => {
  const ranch = createRanchState();
  const pet = ranch.catchPet('rare');
  ranch.tryPlaceHeld();
  ranch.advanceProduction(PRODUCTION_PERIOD_MS);
  const before = ranch.getSnapshot();
  const sale = ranch.sellPet(pet.id);
  assert.equal(sale.status, 'sold');
  assert.equal(sale.amount, 120);
  assert.equal(sale.amount, petSalePrice(pet));
  assert.equal(ranch.getSnapshot().total, 0);
  assert.equal(ranch.getSnapshot().counts.rare, 0);
  assert.equal(ranch.getSnapshot().economy.coinsPerPeriod, 0);
  assert.equal(ranch.getSnapshot().economy.pendingCoins, before.economy.pendingCoins);
  assert.equal(ranch.advanceProduction(60_000), 0);
  assert.equal(ranch.sellPet(pet.id).status, 'not-found');
  assert.equal(validateRanchSave(ranch.serializeSave()).status, 'valid');
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.notEqual(restored.catchPet('common').id, pet.id);
});

test('sold wildlife remains consumed after restoring, and locked wildlife cannot be caught', () => {
  const ranch = createRanchState();
  const lunarToken = { generation: 1, zone: 'moon', slot: 0, ordinal: 0, species: 'rabbit', rarity: rollWildlifeRarity(1, 'moon', 0, 0) };
  const mercuryToken = { generation: 1, zone: 'mercury', slot: 0, ordinal: 0, species: 'mercury-sunskink', rarity: rollWildlifeRarity(1, 'mercury', 0, 0) };
  assert.equal(ranch.catchWildPet(mercuryToken), null);
  const pet = ranch.catchWildPet(lunarToken);
  assert.equal(ranch.sellPet(pet.id).status, 'sold');
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.equal(restored.catchWildPet(lunarToken), null);
  assert.equal(restored.getWildlifeOrdinals(1).moon[0], 1);
});

test('fresh progression bypasses Earth while retaining the other prerequisites', () => {
  const ranch = fundedRanch();
  assert.equal(ranch.purchaseZone('jupiter').status, 'locked-prerequisite');
  for (const zone of ['mars', 'mercury', 'venus']) assert.equal(unlockZone(ranch, zone).status, 'purchased');
  assert.equal(ranch.purchaseZone('earth').status, 'invalid-zone');
  assert.equal(ranch.purchaseZone('saturn').status, 'locked-prerequisite');
  prepareZone(ranch, 'jupiter');
  const balance = ranch.getSnapshot().economy.balance;
  const jupiter = ranch.purchaseZone('jupiter');
  assert.deepEqual(jupiter, { status: 'purchased', zone: 'jupiter', cost: 0, balance });
  assert.deepEqual(ranch.getSnapshot().unlockedZones, ['moon', 'mars', 'mercury', 'venus', 'jupiter']);
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.deepEqual(restored.getSnapshot(), ranch.getSnapshot());
});

test('historic Earth saves preserve journal and pen income, without unlocking or catching Earth anew', () => {
  const ranch = fundedRanch();
  const old = oldSave(ranch, 7);
  old.nextId = 8;
  old.unlockedZones = ['moon', 'mars', 'mercury', 'venus', 'earth'];
  old.pen = [{ id: 'rabbit-4', rarity: 'rare', species: 'earth-redpanda', slot: 1, legacyBaseRate: false, modifiers: ['giant', 'water'] }];
  old.wildlife.generation = 9;
  old.wildlife.earth = [1, 0, 1, 0];
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status, 'restored');
  assert.deepEqual(ranch.getSnapshot().pen, old.pen);
  assert.deepEqual(ranch.getWildlifeOrdinals(9).earth, [1, 0, 1, 0]);
  assert.equal(ranch.getSnapshot().economy.coinsPerPeriod, 120);
  assert.equal(ranch.purchaseZone('earth').status, 'invalid-zone');
  assert.equal(ranch.purchaseZone('saturn').status, 'locked-prerequisite');
  assert.equal(ranch.catchWildPet({ generation: 9, zone: 'earth', slot: 0, ordinal: 1, species: 'earth-redpanda', rarity: rollWildlifeRarity(9, 'earth', 0, 1) }), null);
  assert.equal(ranch.catchPet('rare', 'earth-redpanda'), null);
  assert.equal(ranch.advanceProduction(1000), 120);
  assert.equal(unlockZone(ranch, 'jupiter').status, 'purchased');
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.deepEqual(restored.getSnapshot().unlockedZones, [...old.unlockedZones, 'jupiter']);
  assert.deepEqual(restored.getSnapshot().pen, old.pen);
  assert.deepEqual(restored.getWildlifeOrdinals(9).earth, old.wildlife.earth);
  assert.equal(restored.getSnapshot().economy.pendingCoins, 0);
  assert.equal(restored.sellPet('rabbit-4').amount, 7200);
  for (const unlockedZones of [
    ['moon', 'mars', 'mercury', 'earth'],
    ['moon', 'mars', 'mercury', 'venus', 'jupiter', 'earth'],
    ['moon', 'mars', 'mercury', 'venus', 'saturn'],
  ]) assert.equal(validateRanchSave(JSON.stringify({ ...old, unlockedZones })).status, 'invalid');
});

test('pre-purchase saves retain existing pets and corresponding unlocked progress', () => {
  const ranch = createRanchState();
  ranch.catchPet('common', 'mars-fox');
  const old = oldSave(ranch, 4);
  const restored = createRanchState();
  assert.equal(restored.restoreSave(JSON.stringify(old)).status, 'restored');
  assert.deepEqual(restored.getSnapshot().unlockedZones, PROGRESSION_ORDER.slice(0, PROGRESSION_ORDER.indexOf('mars') + 1));
  assert.equal(restored.getSnapshot().heldPet.id, old.heldPet.id);
  assert.equal(validateRanchSave(restored.serializeSave()).status, 'valid');
});

test('insufficient funds and balance capacity preserve state', () => {
  const ranch = createRanchState();
  assert.equal(ranch.purchaseZone(PROGRESSION_ORDER[1]).status, 'insufficient-telescope');
  assert.equal(ranch.upgradeTelescope().status, 'insufficient-funds');
  assert.deepEqual(ranch.getSnapshot().unlockedZones, ['moon']);
  const full = fundedRanch();
  const pet = full.catchPet('common');
  assert.equal(full.sellPet(pet.id).status, 'balance-full');
  assert.equal(full.getSnapshot().total, 1);
  assert.equal(full.getSnapshot().economy.balance, MAX_COINS);
});

test('selling a held or stored pet leaves others in place', () => {
  const ranch = createRanchState();
  const first = ranch.catchPet('common');
  const second = ranch.catchPet('common');
  ranch.tryPlaceHeld();
  const third = ranch.catchPet('rare');
  assert.equal(ranch.sellPet(first.id).status, 'sold');
  assert.equal(ranch.sellPet(third.id).status, 'sold');
  assert.equal(ranch.getSnapshot().total, 1);
  assert.equal(ranch.getSnapshot().pen[0].id, second.id);
  assert.equal(ranch.getSnapshot().economy.coinsPerPeriod, petIncomePerPeriod(second));
});

test('legacy versions 1 to 3 keep balances and receive the boost on their original base', () => {
  const base = { app: 'moonshot-ranch', nextId: 2, reserve: [], pen: [], economy: { balance: 12, pendingCoins: 4, productionRemainder: 0 } };
  for (const version of [1, 2, 3]) {
    const heldPet = { id: 'rabbit-1', rarity: 'rare' };
    if (version > 1) heldPet.species = 'mars-fox';
    const save = { ...base, version, heldPet };
    if (version === 3) save.wildlife = { generation: 1, moon: [0, 0, 0, 0], mars: [1, 0] };
    const ranch = createRanchState();
    assert.equal(ranch.restoreSave(JSON.stringify(save)).status, 'restored');
    assert.equal(ranch.getSnapshot().economy.balance, 16);
    assert.equal(ranch.getSnapshot().economy.pendingCoins, 0);
    assert.equal(petIncomePerPeriod(ranch.getSnapshot().heldPet), 10);
    assert.equal(petSalePrice(ranch.getSnapshot().heldPet), 120);
    assert.equal(validateRanchSave(ranch.serializeSave()).status, 'valid');
  }
});

test('v6 migration preserves Sol counters and modifier seed lanes; v12 persists new slots', () => {
  const ranch = createRanchState();
  const old = oldSave(ranch, 6);
  old.nextId = 5;
  old.unlockedZones = ['moon', 'mars'];
  old.pen = [{ id: 'rabbit-2', rarity: 'rare', species: 'mars-fox', slot: 1, legacyBaseRate: true, modifiers: ['giant'] }];
  old.economy = { balance: 123, pendingCoins: 4, productionRemainder: 917 };
  const generation = old.wildlife.generation = 8;
  old.wildlife.moon = [1, 0, 0, 0];
  for (const zone of PROGRESSION_ORDER.slice(1)) old.wildlife[zone] = [0, 0];
  old.wildlife.mars = [1, 2];
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status, 'restored');
  assert.deepEqual(ranch.getWildlifeOrdinals(generation).mars, [1, 2, 0, 0]);
  assert.deepEqual(ranch.getWildlifeOrdinals(generation).moon, old.wildlife.moon);
  assert.deepEqual(ranch.getSnapshot().pen, old.pen);
  assert.equal(ranch.getSnapshot().economy.coinsPerPeriod, 20);
  const token = { generation, zone: 'mars', slot: 3, ordinal: 0, species: 'mars-tortoise', rarity: rollWildlifeRarity(generation, 'mars', 3, 0) };
  assert.equal(ranch.catchWildPet(token).species, token.species);
  const serialized = ranch.serializeSave();
  const saved = JSON.parse(serialized);
  assert.equal(saved.version, 12);
  assert.deepEqual(saved.wildlife.mars, [1, 2, 0, 1]);
  assert.deepEqual(saved.modifierSeed.slice(0, HISTORIC_MODIFIER_COUNT), old.modifierSeed);
  assert.equal(saved.modifierSeed.length, MODIFIER_SEED_LENGTH);
  assert.deepEqual(saved.economy, {balance:127,pendingCoins:0,productionRemainder:917});
  const restored = createRanchState();
  assert.equal(restored.restoreSave(serialized).status, 'restored');
  assert.deepEqual(restored.getWildlifeOrdinals(generation).mars, [1, 2, 0, 1]);
  assert.equal(restored.catchWildPet(token), null);
  for (const invalid of [[1, 2], [1, 2, 0, 1, 0]]) {
    const malformed = { ...saved, wildlife: { ...saved.wildlife, mars: invalid } };
    assert.equal(validateRanchSave(JSON.stringify(malformed)).status, 'invalid');
  }
});

test('malformed progression cannot be restored and free Luna remains mandatory', () => {
  const ranch = createRanchState();
  const save = JSON.parse(ranch.serializeSave());
  for (const unlockedZones of [[], ['mercury'], ['moon', PROGRESSION_ORDER[2]], ['moon', 'moon']]) {
    assert.equal(ranch.restoreSave(JSON.stringify({ ...save, unlockedZones })).status, 'invalid');
  }
  assert.deepEqual(ranch.getSnapshot().unlockedZones, ['moon']);
});

test('common lunar income is five coins each second and its sale still pays sixty coins', () => {
  const ranch = createRanchState();
  const pet = ranch.catchPet('common');
  ranch.tryPlaceHeld();
  assert.equal(PRODUCTION_PERIOD_MS, 1000);
  assert.equal(ranch.advanceProduction(199), 0);
  assert.equal(ranch.advanceProduction(1), 1);
  assert.equal(ranch.advanceProduction(800), 4);
  assert.equal(ranch.advanceProduction(3000), 15);
  assert.equal(ranch.sellPet(pet.id).amount, 60);
});

test('old ten-second remainder is converted into the new one-second period', () => {
  const ranch = createRanchState();
  ranch.catchPet('common');
  ranch.tryPlaceHeld();
  const old = oldSave(ranch, 4);
  old.economy.productionRemainder = 7500;
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status, 'restored');
  assert.equal(JSON.parse(ranch.serializeSave()).economy.productionRemainder, 750);
  assert.equal(ranch.advanceProduction(49), 0);
  assert.equal(ranch.advanceProduction(1), 1);
});
 
test('modifier quality combines rarity, every positive roll and every negative roll', async () => {
  const { PET_MODIFIERS, petQualityProbability, petQualityOdds, validPetModifiers } = await import('./pet-modifiers.js');
  const pet = { rarity: 'rare', species: 'rabbit', modifiers: ['giant', 'fire'] };
  let expected = 0.36;
  for (const { id, chance } of Object.values(PET_MODIFIERS)) expected *= pet.modifiers.includes(id) ? chance : 1 - chance;
  assert.equal(Object.keys(PET_MODIFIERS).length, 36);
  assert.equal(petQualityProbability(pet), expected);
  assert.equal(petQualityOdds(pet), Math.round(1 / expected));
  assert.equal(petIncomePerPeriod(pet), 40);
  assert.equal(petSalePrice(pet), 480);
  assert.equal(validPetModifiers(['giant', 'giant']), false);
  assert.equal(validPetModifiers(['unknown']), false);
});

test('rolled modifiers persist across placement, storage, sale and save restoration', async () => {
  const { rollPetModifiers } = await import('./pet-modifiers.js');
  const ranch = createRanchState();
  const state = JSON.parse(ranch.serializeSave());
  const token = { generation: 1, zone: 'moon', slot: 0, ordinal: 0, species: 'rabbit', rarity: rollWildlifeRarity(1, 'moon', 0, 0) };
  // Find a deterministic fixture with a nonempty combination.
  for (let i = 0; i < 2000; i++) {
    state.modifierSeed = Array.from({ length: MODIFIER_SEED_LENGTH }, (_, index) => Math.imul(i + 1, 0x9e3779b9 + 2 * index) >>> 0);
    if (rollPetModifiers(1, 'moon', 0, 0, state.modifierSeed).length >= 2) break;
  }
  assert.ok(rollPetModifiers(1, 'moon', 0, 0, state.modifierSeed).length >= 2);
  assert.equal(ranch.restoreSave(JSON.stringify(state)).status, 'restored');
  const roll = ranch.rollShooting();
  const pet = ranch.catchWildPet(token);
  assert.deepEqual(pet.modifiers, rollPetModifiers(1, 'moon', 0, 0, state.modifierSeed, roll.product));
  assert.equal(ranch.tryPlaceHeld().status, 'placed');
  assert.equal(ranch.advanceProduction(1000), petIncomePerPeriod(pet));
  assert.deepEqual(ranch.storePenPet(pet.id).pet.modifiers, pet.modifiers);
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.deepEqual(restored.getSnapshot().reserve[0].modifiers, pet.modifiers);
  assert.equal(Object.isFrozen(restored.getSnapshot().reserve[0].modifiers), true);
  assert.equal(restored.catchWildPet(token), null);
  const malformed = JSON.parse(ranch.serializeSave());
  malformed.reserve[0].modifiers.push(malformed.reserve[0].modifiers[0]);
  assert.equal(validateRanchSave(JSON.stringify(malformed)).status, 'invalid');
  assert.equal(restored.sellPet(pet.id).amount, petSalePrice(pet));
});

test('recurring income increases once on active worlds and unchanged sale prices include historic Earth', () => {
  for (const [species, origin, boost, legacyBaseRate = false] of [
    ['rabbit', 1, 5], ['mars-fox', 3, 5], ['mars-tortoise', 1, 5, true],
    ['mercury-sunskink', 5, 5], ['venus-cloudslug', 8, 5], ['earth-redpanda', 12, 1],
    ['jupiter-stormray', 18, 5], ['saturn-hazecrab', 26, 5], ['uranus-frostshrimp', 38, 5],
    ['neptune-deepwhale', 55, 5],
  ]) {
    for (const [rarity, base] of [['common', 1], ['rare', 2], ['epic', 4], ['legendary', 8]]) {
      const pet = { species, rarity, legacyBaseRate, modifiers: ['giant', 'water'] };
      const previousRate = base * origin * 5; // giant + water changes the trait multiplier from 1 to 5.
      assert.equal(petIncomePerPeriod(pet), previousRate * boost, species + ' ' + rarity);
      assert.equal(petSalePrice(pet), previousRate * 60, species + ' ' + rarity);
    }
  }
  assert.equal(petIncomePerPeriod({ species: 'unknown', rarity: 'rare' }), 0);
  assert.equal(petSalePrice(null), 0);
});

test('mixed v7 pen is re-rated and collected balance, identities, and remainder are preserved', () => {
  const ranch = createRanchState();
  const saved = oldSave(ranch, 7);
  const pet = (id, species, rarity, modifiers = [], legacyBaseRate = false) =>
    ({ id: 'rabbit-' + id, species, rarity, modifiers, legacyBaseRate });
  saved.nextId = 7;
  saved.unlockedZones = [...PROGRESSION_ORDER]; // Valid historical order, including archived Earth.
  saved.pen = [
    { ...pet(1, 'rabbit', 'common'), slot: 0 },
    { ...pet(2, 'mars-tortoise', 'rare', ['giant'], true), slot: 1 },
    { ...pet(3, 'mars-fox', 'rare', ['giant']), slot: 2 },
    { ...pet(4, 'earth-redpanda', 'rare', ['giant', 'water']), slot: 3 },
  ];
  saved.heldPet = pet(5, 'neptune-deepwhale', 'epic', ['fire']);
  saved.reserve = [pet(6, 'venus-cloudslug', 'common', ['water'])];
  saved.economy = { balance: 15000, pendingCoins: 432, productionRemainder: 917 };
  const expectedRate = 5 + 20 + 60 + 120;
  const raw = JSON.stringify(saved);
  assert.equal(ranch.restoreSave(raw).status, 'restored');
  assert.equal(ranch.getSnapshot().economy.coinsPerPeriod, expectedRate);
  const migrated = JSON.parse(ranch.serializeSave());
  assert.equal(migrated.version, 12);
  assert.deepEqual(migrated.economy, {balance:15_432,pendingCoins:0,productionRemainder:917});
  assert.deepEqual(migrated.pen, saved.pen);
  assert.deepEqual(migrated.heldPet, saved.heldPet);
  assert.deepEqual(migrated.reserve, saved.reserve);
  assert.deepEqual(migrated.unlockedZones, [...saved.unlockedZones, ...EXOPLANET_ZONE_IDS]);
  assert.deepEqual(migrated.modifierSeed.slice(0, HISTORIC_MODIFIER_COUNT), saved.modifierSeed);
  const reopened = createRanchState();
  assert.equal(reopened.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.equal(reopened.serializeSave(), ranch.serializeSave());
  assert.equal(reopened.getSnapshot().economy.coinsPerPeriod, expectedRate);
  assert.equal(reopened.advanceProduction(1), 1);
  assert.deepEqual(JSON.parse(reopened.serializeSave()).economy,
    { balance: 15_433, pendingCoins: 0, productionRemainder: 122 });
  assert.equal(reopened.sellPet('rabbit-3').amount, 720);
  assert.equal(reopened.getSnapshot().economy.coinsPerPeriod, 145);
  assert.equal(reopened.storePenPet('rabbit-2').status, 'stored');
  assert.equal(reopened.getSnapshot().economy.coinsPerPeriod, 125);
  assert.equal(reopened.tryPlaceFromReserve('rabbit-6').status, 'placed');
  assert.equal(reopened.getSnapshot().economy.coinsPerPeriod, 285);
  assert.equal(reopened.getSnapshot().heldPet.id, 'rabbit-5');
  assert.equal(reopened.getSnapshot().economy.balance, 16_153);
});

test('modifier chances keep rarity order and inverse income', async () => {
  const { PET_MODIFIERS, petModifierMultiplier, petRevealDuration } = await import('./pet-modifiers.js');
  const ordered = ['giant', 'fire', 'water', 'glowing', 'frost', 'acid', 'toxic', 'electric', 'magnetic', 'shadow', 'crystalline', 'golden', 'cosmic', 'diamond', 'rainbow', 'black-hole'];
  const priorChances = [.035, .025, .023, .019, .016, .009, .008, .007, .005, .004, .003, .002, .0015, .0007, .0003, .0001];
  let previousChance = 1;
  let previousBonus = 0;
  let ordinaryChance = 1;
  for (const [index, id] of ordered.entries()) {
    const { chance, bonus } = PET_MODIFIERS[id];
    assert.ok(chance > priorChances[index] && chance < previousChance);
    assert.ok(Number.isInteger(bonus) && bonus > previousBonus);
    previousChance = chance;
    previousBonus = bonus;
    ordinaryChance *= 1 - chance;
  }
  assert.equal(PET_MODIFIERS['black-hole'].chance, .02);
  assert.ok(ordinaryChance > .3 && ordinaryChance < .4);
  assert.equal(petModifierMultiplier({ modifiers: ordered }), 137);
  assert.ok(petRevealDuration({ rarity: 'common', modifiers: [] }) < petRevealDuration({ rarity: 'common', modifiers: ['black-hole'] }));
});

test('all 50 exoplanets require a unique frontier calibration, open free, and save consumed wildlife', () => {
  const ranch = fundedRanch();
  assert.equal(EXOPLANET_SYSTEMS.length, 10);
  assert.ok(EXOPLANET_SYSTEMS.every(system => system.planets.length === 5 && !isPlayableZone(system.starId)));
  assert.equal(new Set(EXOPLANET_ZONE_IDS).size, 50);
  assert.equal(WORLD_ZONE_IDS.length, 59);
  assert.equal(PLAYABLE_ZONE_IDS.length, 58);
  const zone = EXOPLANET_ZONE_IDS[0], generation = 9, slot = 0, ordinal = 0;
  const token = { generation, zone, slot, ordinal, species: wildSlotSpecies(zone, slot), rarity: rollWildlifeRarity(generation, zone, slot, ordinal) };
  assert.equal(ranch.catchWildPet(token), null);
  assert.equal(ranch.catchPet('common', token.species), null);
  assert.equal(isZoneUnlocked(ranch.getSnapshot().unlockedZones, zone), false);
  for (const id of NAVIGABLE_PROGRESSION_ORDER.slice(1)) assert.equal(unlockZone(ranch, id).status, 'purchased');
  assert.equal(isZoneUnlocked(ranch.getSnapshot().unlockedZones, zone), false);
  assert.equal(ranch.purchaseZone(zone).status, 'insufficient-telescope');
  let lastCatchToken;
  for (const [index, id] of EXOPLANET_ZONE_IDS.entries()) {
    assert.equal(isZoneUnlocked(ranch.getSnapshot().unlockedZones, id), false);
    prepareZone(ranch, id);
    const before = ranch.getSnapshot().economy.balance;
    assert.equal(ranch.purchaseZone(id).status, 'insufficient-research');
    const source = EXOPLANET_ZONE_IDS[index - 1] ?? 'neptune';
    const target = exoResearchRequirement(id);
    assert.ok(target > 0);
    for (let caught = 0; !isZoneUnlocked(ranch.getSnapshot().unlockedZones, id); caught++) {
      assert.ok(caught < target, 'any catch must move calibration forward');
      const slot = caught % 2, ordinal = ranch.getWildlifeOrdinals(generation)[source][slot];
      const wild = { generation, zone:source, slot, ordinal, species:wildSlotSpecies(source, slot),
        rarity:rollWildlifeRarity(generation, source, slot, ordinal) };
      assert.equal(ranch.catchWildPet(wild).species, wild.species);
      lastCatchToken = wild;
    }
    assert.equal(ranch.getSnapshot().progression.research, 0);
    assert.equal(ranch.getSnapshot().progression.researchSpeciesMask, 0);
    assert.ok(!ranch.getSnapshot().unlockedZones.includes(EXOPLANET_ZONE_IDS[index+1]));
    assert.equal(ranch.purchaseZone(id).status, 'already-unlocked');
    assert.equal(ranch.getSnapshot().economy.balance, before);
  }
  assert.equal(ranch.tryPlaceHeld().status, 'placed');
  assert.ok(ranch.getWildlifeOrdinals(generation)[lastCatchToken.zone][lastCatchToken.slot] > lastCatchToken.ordinal);
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.deepEqual(restored.getSnapshot(), ranch.getSnapshot());
  assert.equal(restored.catchWildPet(token), null);
  assert.equal(restored.catchWildPet(lastCatchToken), null);
  const invalid = JSON.parse(restored.serializeSave());
  invalid.unlockedZones = ['moon'];
  assert.equal(validateRanchSave(JSON.stringify(invalid)).status, 'invalid');
});

test('historic v5 and v7 enforce their exact original keys and append zero exoplanet slots', () => {
  const ranch = createRanchState();
  const zone = EXOPLANET_ZONE_IDS[0];
  const era5 = oldSave(ranch, 5);
  era5.unlockedZones = ['moon','mars','mercury','venus','earth'];
  assert.equal(ranch.restoreSave(JSON.stringify(era5)).status, 'restored');
  assert.deepEqual(ranch.getSnapshot().unlockedZones, era5.unlockedZones);
  assert.equal(isZoneUnlocked(ranch.getSnapshot().unlockedZones, zone), false);

  const era7 = oldSave(ranch, 7);
  era7.unlockedZones = [...NAVIGABLE_PROGRESSION_ORDER];
  era7.economy = { balance: 99, pendingCoins: 4, productionRemainder: 111 };
  era7.wildlife.generation = 17;
  assert.equal(ranch.restoreSave(JSON.stringify(era7)).status, 'restored');
  const upgraded = JSON.parse(ranch.serializeSave());
  assert.deepEqual(upgraded.economy, {balance:103,pendingCoins:0,productionRemainder:111});
  assert.deepEqual(upgraded.unlockedZones, [...era7.unlockedZones, ...EXOPLANET_ZONE_IDS]);
  for (const id of EXOPLANET_ZONE_IDS) assert.deepEqual(upgraded.wildlife[id], [0,0,0,0]);
  assert.equal(isZoneUnlocked(upgraded.unlockedZones, zone), true);
  assert.equal(ranch.restoreSave(JSON.stringify(era7)).status, 'restored');
  assert.deepEqual(JSON.parse(ranch.serializeSave()).modifierSeed, upgraded.modifierSeed);

  for (const invalid of [
    { ...era7, wildlife: { ...era7.wildlife, [zone]: [0,0,0,0] } },
    { ...era7, modifierSeed: upgraded.modifierSeed },
    { ...era7, unlockedZones: [...era7.unlockedZones, zone] },
    { ...era7, nextId: 2, heldPet: { id:'rabbit-1', species:'rabbit', rarity:'mythic', legacyBaseRate:false, modifiers:[] } },
    { ...era7, nextId: 2, heldPet: { id:'rabbit-1', species:'rabbit', rarity:'common', legacyBaseRate:false, modifiers:['aurora'] } },
    { ...upgraded, wildlife: { ...upgraded.wildlife, [zone]: [0, 0] } },
  ]) assert.equal(validateRanchSave(JSON.stringify(invalid)).status, 'invalid');
});

test('all nine rarity outcomes and 36 traits are discrete, odds finite, and currency capped', () => {
  assert.deepEqual(WILD_RARITY_WEIGHTS, {
    common:39, rare:36, epic:14, legendary:4, mythic:3.5, celestial:2, astral:1, divine:.4, singularity:.1,
  });
  assert.equal(Object.keys(WILD_RARITY_WEIGHTS).reduce((n, k) => n + wildRarityDrawCount(k), 0), 0x100000000);
  assert.equal(Object.keys(PET_MODIFIERS).length, 36);
  const modifiers = Object.keys(PET_MODIFIERS);
  const zone = EXOPLANET_ZONE_IDS.at(-1), species = SOLAR_ZONES[zone].species[1];
  const pet = { rarity:'singularity', species, modifiers, legacyBaseRate:false };
  assert.equal(petModifierMultiplier(pet), MAX_PET_MODIFIER_MULTIPLIER);
  assert.equal(petIncomePerPeriod(pet), 5*80*72*MAX_PET_MODIFIER_MULTIPLIER);
  assert.equal(petSalePrice(pet), 60*80*72*667);
  const odds = petQualityOddsExact(pet);
  assert.ok(odds > BigInt(Number.MAX_SAFE_INTEGER));
  assert.equal(petQualityOddsExact({ rarity:'invalid' }), 0n);
  const ranch = createRanchState();
  const data = JSON.parse(ranch.serializeSave());
  unlockAllFixture(data);
  data.nextId = 2;
  data.pen = [{ ...pet, id:'rabbit-1', slot:0 }];
  assert.equal(ranch.restoreSave(JSON.stringify(data)).status, 'restored');
  assert.equal(ranch.advanceProduction(Number.MAX_SAFE_INTEGER), MAX_COINS);
  assert.equal(ranch.getSnapshot().economy.pendingCoins, 0);
  assert.equal(ranch.getSnapshot().economy.balance, MAX_COINS);
  assert.equal(validateRanchSave(ranch.serializeSave()).status, 'valid');
});

test('adjacent exoplanet worlds do not clone whole rarity streams when UTC changes', () => {
  const snapshot = (zone, generation) => Array.from({ length: 4 * 32 }, (_, i) =>
    rollWildlifeRarity(generation, zone, i % 4, Math.floor(i / 4)));
  for (let i = 0; i < EXOPLANET_ZONE_IDS.length - 1; i++) {
    const [a, b] = EXOPLANET_ZONE_IDS.slice(i, i + 2);
    for (const generation of [4, 179, 7_490_720]) {
      const expected = snapshot(a, generation);
      assert.deepEqual(snapshot(a, generation), expected);
      assert.notDeepEqual(snapshot(b, generation + 1), expected, a + ' vs ' + b);
      assert.notDeepEqual(snapshot(b, generation), expected, a + ' vs ' + b + ' same UTC');
    }
  }
});

test('sale values all old and new traits beyond the income cap without partial credit', () => {
  const basic = { rarity:'mythic', species:'rabbit', legacyBaseRate:false };
  for (const [modifiers, factor] of [
    [[],1], [['giant'],2], [['giant','water'],5], [['giant','aurora','gravity'],39],
  ]) assert.equal(petSalePrice({ ...basic, modifiers }), 16 * factor * 60);

  const all = Object.keys(PET_MODIFIERS), species = SOLAR_ZONES[EXOPLANET_ZONE_IDS.at(-1)].species[0];
  const maximal = { id:'rabbit-1', rarity:'singularity', species, modifiers:all, legacyBaseRate:false };
  const lower = { ...maximal, modifiers:all.slice(0,-1) };
  assert.equal(petIncomePerPeriod(maximal), petIncomePerPeriod(lower));
  const quote = petSalePrice(maximal);
  assert.equal(quote, 230_515_200);
  assert.equal(petSalePrice(lower), 218_073_600);
  assert.equal(quote - petSalePrice(lower), 80*72*36*60);
  assert.equal(petSalePrice({ ...maximal, modifiers:['aurora','aurora'] }), 0);

  const ranch = createRanchState();
  const raw = JSON.parse(ranch.serializeSave());
  unlockAllFixture(raw);
  raw.nextId = 4;
  raw.heldPet = maximal;
  raw.reserve = [{id:'rabbit-2',rarity:'rare',species:'rabbit',legacyBaseRate:false,modifiers:['giant']}];
  raw.pen = [{id:'rabbit-3',rarity:'common',species:'rabbit',legacyBaseRate:false,modifiers:[],slot:0}];
  raw.economy = { balance:MAX_COINS - quote + 1, pendingCoins:0, productionRemainder:837 };
  assert.equal(ranch.restoreSave(JSON.stringify(raw)).status, 'restored');
  const before = ranch.serializeSave();
  assert.equal(ranch.sellPet(maximal.id).status, 'balance-full');
  assert.equal(ranch.serializeSave(), before);
  raw.economy.balance--;
  assert.equal(ranch.restoreSave(JSON.stringify(raw)).status, 'restored');
  const sold = ranch.sellPet(maximal.id);
  assert.equal(sold.status,'sold');
  assert.equal(sold.amount,quote);
  assert.equal(sold.balance,MAX_COINS);
  assert.deepEqual(JSON.parse(ranch.serializeSave()).economy,
    {balance:MAX_COINS,pendingCoins:0,productionRemainder:837});
  const restored = createRanchState();
  assert.equal(restored.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.equal(restored.sellPet(maximal.id).status, 'not-found');
  assert.deepEqual(restored.getSnapshot().reserve, raw.reserve);
  assert.deepEqual(restored.getSnapshot().pen, raw.pen);
});


test('unlock, travel and selector use the same increasing-distance route', () => {
  const expected = ['moon', 'mars', 'mercury', 'venus', 'jupiter', 'saturn', 'uranus', 'neptune'];
  const ranch = fundedRanch();
  assert.deepEqual(NAVIGABLE_PROGRESSION_ORDER, expected);
  assert.deepEqual(transitChoices('moon', ['moon']), expected.slice(1));
  assert.equal(nextSolarZone('earth'), null);
  assert.equal(nextTransitZone('earth'), null);
  for (let i = 1; i < expected.length; i++) {
    const origin = expected[i - 1], destination = expected[i];
    assert.equal(nextSolarZone(origin), destination);
    assert.equal(nextTransitZone(origin), destination);
    assert.ok(zoneRequirements(destination).distance > zoneRequirements(origin).distance);
    if (expected[i + 1]) assert.equal(ranch.purchaseZone(expected[i + 1]).status, 'locked-prerequisite');
    assert.equal(unlockZone(ranch, destination).status, 'purchased');
    assert.ok(isZoneUnlocked(ranch.getSnapshot().unlockedZones, origin));
  }
  assert.equal(nextSolarZone('neptune'), null);
  assert.equal(nextTransitZone('neptune'), EXOPLANET_ZONE_IDS[0]);
  const unlocked = ranch.getSnapshot().unlockedZones;
  assert.deepEqual(transitChoices('neptune', unlocked), [...expected.slice(1, -1), ...EXOPLANET_ZONE_IDS]);
  assert.ok(transitChoices(EXOPLANET_ZONE_IDS[0], unlocked).includes('neptune'));
  for (let i = 0; i < EXOPLANET_ZONE_IDS.length; i++) {
    assert.equal(nextTransitZone(EXOPLANET_ZONE_IDS[i]), EXOPLANET_ZONE_IDS[i + 1] ?? null);
  }
});


test('the actual transit globe points and raycasts to its selected destination', async () => {
  const { createPlanetTransit } = await import('./planet-transit.js');
  const { Scene, PerspectiveCamera } = await import('three');
  for (const origin of PLAYABLE_ZONE_IDS.slice(1)) {
    const scene = new Scene(), camera = new PerspectiveCamera(45, 1, .1, 150);
    camera.position.set(0, 2.52, 8);
    const transit = createPlanetTransit({ origin, scene, camera, blocked: () => false, pickAnimal: () => null });
    try {
      const expected = nextTransitZone(origin);
      assert.equal(transit.transitDestination, expected);
      if (expected) {
        camera.lookAt(scene.children[0].position);
        camera.updateMatrixWorld(true);
        assert.equal(transit.pickTransit()?.destination, expected);
      } else assert.equal(transit.pickTransit(), null);
      const previous = origin === 'mars' ? 'neptune' : 'mars';
      assert.equal(transit.setTransitDestination(previous), true);
      camera.lookAt(scene.children[0].position);
      camera.updateMatrixWorld(true);
      assert.equal(transit.pickTransit()?.destination, previous);
      assert.equal(transit.setTransitDestination('earth'), false);
      assert.equal(transit.transitDestination, previous);
    } finally { transit.dispose(); }
  }
});

test('range upgrades, distance and a pending catch roll survive v12 restoration', () => {
  const ranch = fundedRanch();
  assert.equal(ranch.upgradeTelescope().level, 2);
  assert.equal(ranch.upgradeTelescope().level, 3);
  assert.equal(ranch.purchaseZone('mars').status, 'insufficient-distance');
  assert.equal(ranch.trainShooting(-1).ok, false);
  assert.equal(ranch.trainShooting(30).distanceGain, 30);
  assert.equal(ranch.upgradeShooting().status, 'upgraded');
  assert.equal(ranch.trainShooting(30).distanceGain, 60);
  assert.equal(ranch.trainShooting(5).distanceGain, 10);
  prepareZone(ranch,'mars');
  assert.equal(ranch.purchaseZone('mars').status, 'purchased');
  for (const zone of NAVIGABLE_PROGRESSION_ORDER.slice(2,6)) assert.equal(unlockZone(ranch,zone).status,'purchased');
  const rangeCap = maxShootingLevelForWorldCount(ranch.getSnapshot().unlockedZones.length);
  for (let level = 2; level <= rangeCap; level++) {
    assert.equal(ranch.getSnapshot().progression.shootingLevel, level);
    const roll = ranch.rollShooting();
    assert.deepEqual(roll.dice.map(die => die.type), telescopeDice(ranch.getSnapshot().progression.telescopeLevel));
    assert.equal(roll.product, roll.dice.reduce((product, die) => product * die.value, 1));
    const raw = ranch.serializeSave();
    const restored = createRanchState();
    assert.equal(restored.restoreSave(raw).status, 'restored');
    assert.deepEqual(restored.rollShooting(), roll);
    const malformed = JSON.parse(raw);
    malformed.progression.pendingRoll.product++;
    assert.equal(validateRanchSave(JSON.stringify(malformed)).status, 'invalid');
    if (level < rangeCap) assert.equal(ranch.upgradeShooting().status, 'upgraded');
  }
  assert.equal(shootingUpgradeCost(MAX_SHOOTING_LEVEL), null);
  assert.equal(ranch.upgradeShooting().status, 'locked-world');
  const roll = ranch.rollShooting();
  const generation = 101, zone = 'mars', slot = 0, ordinal = 0;
  const token = { generation, zone, slot, ordinal, species: wildSlotSpecies(zone, slot), rarity: rollWildlifeRarity(generation, zone, slot, ordinal) };
  const pet = ranch.catchWildPet(token);
  assert.equal(pet.rollProduct, roll.product);
  ranch.tryPlaceHeld();
  assert.equal(ranch.storePenPet(pet.id).pet.rollProduct, roll.product);
  assert.equal(ranch.getSnapshot().progression.pendingRoll, null);
});

test('every successive world reduces rare animal and modifier base odds', async () => {
  const { modifierDrawCount } = await import('./pet-modifiers.js');
  const rare = 'singularity';
  const modifier = 'singularity-mark';
  for (let index = 1; index < PLAYABLE_ZONE_IDS.length; index++) {
    const previous = PLAYABLE_ZONE_IDS[index - 1], current = PLAYABLE_ZONE_IDS[index];
    assert.ok(wildRarityDrawCount(rare, current) < wildRarityDrawCount(rare, previous));
    assert.ok(modifierDrawCount(modifier, current) < modifierDrawCount(modifier, previous));
    assert.ok(modifierDrawCount(modifier, current, 36) > modifierDrawCount(modifier, current, 1));
  }
  assert.equal(telescopeDice(1).length, 1);
  assert.deepEqual(telescopeDice(2), ['normal']);
  assert.deepEqual(telescopeDice(zoneRequirements('mars').telescopeLevel), ['gold']);
  assert.deepEqual(telescopeDice(zoneRequirements('mercury').telescopeLevel), ['normal', 'gold']);
  assert.deepEqual(telescopeDice(MAX_TELESCOPE_LEVEL), Array(8).fill('gold'));
});

test('v8 migration preserves wallet, future worlds and historic records', () => {
  const ranch = fundedRanch();
  const legacy = JSON.parse(ranch.serializeSave());
  legacy.version = 8;
  legacy.economy.balance = 999_999_999;
  delete legacy.progression;
  legacy.unlockedZones = [...NAVIGABLE_PROGRESSION_ORDER];
  const restored = createRanchState();
  assert.equal(restored.restoreSave(JSON.stringify(legacy)).status, 'restored');
  assert.deepEqual(restored.getSnapshot().unlockedZones, [...legacy.unlockedZones, ...EXOPLANET_ZONE_IDS]);
  assert.equal(restored.getSnapshot().economy.balance, legacy.economy.balance);
  assert.deepEqual(restored.getSnapshot().progression, { ...zoneRequirements(EXOPLANET_ZONE_IDS.at(-1)), shootingLevel:1, pendingRoll:null, research:0, researchSpeciesMask:0, opticalFloor:16, legacyRangeFloor:1 });
});


test('v9 save preserves legacy wallet plus waiting income, world prefix, levels, fraction and pending dice', () => {
  const ranch = fundedRanch();
  for (const zone of NAVIGABLE_PROGRESSION_ORDER.slice(1)) assert.equal(unlockZone(ranch, zone).status, 'purchased');
  prepareZone(ranch, EXOPLANET_ZONE_IDS[0]);
  const raw = JSON.parse(ranch.serializeSave());
  const old = { ...raw, version:9, progression:{ ...raw.progression } };
  delete old.progression.research;
  delete old.progression.researchSpeciesMask;
  delete old.progression.opticalFloor;
  delete old.progression.legacyRangeFloor;
  old.progression.telescopeLevel = legacyZoneRequirements(EXOPLANET_ZONE_IDS[0]).telescopeLevel;
  old.progression.distance = legacyZoneRequirements(EXOPLANET_ZONE_IDS[0]).distance;
  const dice = legacyTelescopeDice(old.progression.telescopeLevel).map(type => ({type,value:3}));
  const roll = { status:'rolled', dice, product:3**dice.length };
  old.progression.pendingRoll = {dice,product:roll.product};
  // Old saves had no third gate and could legitimately own this EXO.
  old.unlockedZones.push(EXOPLANET_ZONE_IDS[0]);
  old.economy = {balance:999_999_993,pendingCoins:129,productionRemainder:837};
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status, 'restored');
  assert.deepEqual(ranch.getSnapshot().unlockedZones, old.unlockedZones);
  assert.deepEqual(ranch.getSnapshot().progression, {...old.progression,telescopeLevel:24,
    distance:zoneRequirements(EXOPLANET_ZONE_IDS[0]).distance,research:0,researchSpeciesMask:0,opticalFloor:9,legacyRangeFloor:1});
  assert.deepEqual(ranch.rollShooting(), roll);
  assert.deepEqual(JSON.parse(ranch.serializeSave()).economy,
    {balance:1_000_000_122,pendingCoins:0,productionRemainder:837});
  const canonical = ranch.serializeSave();
  const reload = createRanchState();
  assert.equal(reload.restoreSave(canonical).status, 'restored');
  assert.equal(reload.serializeSave(), canonical);
  old.economy.balance = 1_000_000_000;
  assert.equal(validateRanchSave(JSON.stringify(old)).status, 'invalid');
});

test('direct production keeps integer headroom and the existing fraction, and legacy overflow refills only on spend', () => {
  const ranch = createRanchState();
  ranch.catchPet('common');ranch.tryPlaceHeld();
  const raw = JSON.parse(ranch.serializeSave());
  const price = shootingUpgradeCost(1);
  raw.economy = {balance:MAX_COINS,pendingCoins:price+2,productionRemainder:893};
  assert.equal(ranch.restoreSave(JSON.stringify(raw)).status, 'restored');
  assert.equal(ranch.advanceProduction(Number.MAX_SAFE_INTEGER), 0);
  assert.deepEqual(JSON.parse(ranch.serializeSave()).economy, raw.economy);
  const spend = ranch.upgradeShooting();
  assert.deepEqual(spend, {status:'upgraded',cost:price,balance:MAX_COINS,level:2});
  assert.deepEqual(JSON.parse(ranch.serializeSave()).economy, {balance:MAX_COINS,pendingCoins:2,productionRemainder:893});
  const reload = createRanchState();
  assert.equal(reload.restoreSave(ranch.serializeSave()).status, 'restored');
  const next = reload.upgradeShooting();
  assert.equal(next.balance, MAX_COINS - next.cost + 2);
  assert.equal(reload.advanceProduction(21), 0);
  assert.equal(reload.advanceProduction(1), 1);
  assert.equal(reload.getSnapshot().economy.balance, next.balance + 1);
  assert.equal(reload.getSnapshot().economy.pendingCoins, 0);
  const invalid = JSON.parse(reload.serializeSave());
  invalid.economy.pendingCoins = 1;
  assert.equal(validateRanchSave(JSON.stringify(invalid)).status, 'invalid');
});

test('frontier progress and first-species bonuses survive refresh without replay, credit from old worlds, or excess carry', () => {
  const ranch = fundedRanch();
  for (const id of NAVIGABLE_PROGRESSION_ORDER.slice(1)) assert.equal(unlockZone(ranch, id).status, 'purchased');
  const zone = EXOPLANET_ZONE_IDS[0], required = exoResearchRequirement(zone);
  prepareZone(ranch, zone);
  const make = (state, world, generation, slot) => {
    const ordinal = state.getWildlifeOrdinals(generation)[world][slot];
    return { generation, zone:world, slot, ordinal, species:wildSlotSpecies(world, slot),
      rarity:rollWildlifeRarity(generation, world, slot, ordinal) };
  };
  const unrelated = make(ranch, 'moon', 100, 0);
  assert.ok(ranch.catchWildPet(unrelated));
  assert.ok(ranch.catchPet('epic', wildSlotSpecies('neptune',0)));
  assert.equal(ranch.getSnapshot().progression.research, 0);
  const first = make(ranch, 'neptune', 100, 0);
  assert.ok(ranch.catchWildPet(first));
  assert.equal(ranch.catchWildPet(first), null);
  const afterFirst = exoResearchValue(first.rarity) + EXO_RESEARCH_FIRST_SPECIES_BONUS;
  assert.equal(ranch.getSnapshot().progression.research, afterFirst);
  assert.equal(ranch.getSnapshot().progression.researchSpeciesMask, 1);
  const reload = createRanchState();
  assert.equal(reload.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.equal(reload.catchWildPet(first), null);
  const same = make(reload, 'neptune', 101, 2),other = make(reload, 'neptune', 101, 1);
  assert.ok(reload.catchWildPet(same));
  assert.ok(reload.catchWildPet(other));
  assert.equal(reload.getSnapshot().progression.research,
    afterFirst + exoResearchValue(same.rarity) + exoResearchValue(other.rarity) + EXO_RESEARCH_FIRST_SPECIES_BONUS);
  assert.equal(reload.getSnapshot().progression.researchSpeciesMask, 3);
  assert.equal(reload.purchaseZone(zone).status, 'insufficient-research');
  const near = JSON.parse(reload.serializeSave());
  near.progression.research = required - 1;
  assert.equal(reload.restoreSave(JSON.stringify(near)).status, 'restored');
  assert.ok(reload.catchWildPet(make(reload,'neptune',102,0)));
  assert.ok(reload.getSnapshot().unlockedZones.includes(zone));
  assert.ok(!reload.getSnapshot().unlockedZones.includes(EXOPLANET_ZONE_IDS[1]));
  assert.equal(reload.getSnapshot().progression.research, 0);
  assert.equal(reload.getSnapshot().progression.researchSpeciesMask, 0);
  assert.ok(reload.catchWildPet(make(reload,'neptune',103,0)));
  assert.equal(reload.getSnapshot().progression.research, 0);
});


test('all paid upgrade quotes are integer-safe and both item caps end correctly', () => {
  for (let level = 1; level < MAX_TELESCOPE_LEVEL; level++) {
    const telescope = telescopeUpgradeCost(level);
    assert.ok(Number.isSafeInteger(telescope) && telescope > 0 && telescope < MAX_COINS);
  }
  for (let level = 1; level < MAX_SHOOTING_LEVEL; level++) {
    const range = shootingUpgradeCost(level);
    assert.ok(Number.isSafeInteger(range) && range > 0 && range < MAX_COINS);
  }
  assert.equal(telescopeUpgradeCost(MAX_TELESCOPE_LEVEL), null);
  assert.equal(shootingUpgradeCost(MAX_SHOOTING_LEVEL), null);
});

test('telescope and range buy all 174 ranks in order, and neither can skip a world gate', () => {
  const ranch = fundedRanch();
  const generation = 180, slot = 0;
  let previous = 1;
  for (const [index,world] of PLAYABLE_ZONE_IDS.entries()) {
    const open = index + 1, next = PLAYABLE_ZONE_IDS[index+1];
    const cap = maxTelescopeLevelForWorldCount(open);
    assert.equal(cap, 3 * open);
    assert.equal(ranch.getSnapshot().unlockedZones.length, open);
    for (let target = previous + 1; target <= cap; target++) {
      if (ranch.getSnapshot().economy.balance < telescopeUpgradeCost(target-1)) {
        const fixture = JSON.parse(ranch.serializeSave());
        fixture.economy.balance = MAX_COINS;
        assert.equal(ranch.restoreSave(JSON.stringify(fixture)).status, 'restored');
      }
      const {balance} = ranch.getSnapshot().economy;
      const result = ranch.upgradeTelescope();
      assert.equal(result.status, 'upgraded');
      assert.equal(result.level, target);
      assert.equal(result.balance, balance - telescopeUpgradeCost(target-1));
    }
    previous = cap;
    assert.equal(maxShootingLevelForWorldCount(open),cap);
    while (ranch.getSnapshot().progression.shootingLevel < cap) {
      const current = ranch.getSnapshot();
      const rank = current.progression.shootingLevel;
      const price = shootingUpgradeCost(rank);
      if (current.economy.balance < price) {
        const fixture = JSON.parse(ranch.serializeSave());
        fixture.economy.balance = MAX_COINS;
        assert.equal(ranch.restoreSave(JSON.stringify(fixture)).status, 'restored');
      }
      const balance = ranch.getSnapshot().economy.balance;
      const result = ranch.upgradeShooting();
      assert.deepEqual(result,{status:'upgraded',cost:price,balance:balance-price,level:rank+1});
      assert.equal(ranch.trainShooting(1).distanceGain,rank+1);
    }
    const before = ranch.serializeSave();
    const blocked = ranch.upgradeTelescope();
    assert.equal(blocked.status, next ? 'locked-world' : 'max-level');
    if (next) assert.equal(blocked.zone, next);
    const rangeBlocked = ranch.upgradeShooting();
    assert.equal(rangeBlocked.status,next?'locked-world':'max-level');
    if(next) assert.equal(rangeBlocked.zone,next);
    assert.equal(ranch.serializeSave(), before);
    const rankBypass = JSON.parse(before);
    rankBypass.progression.shootingLevel++;
    assert.equal(validateRanchSave(JSON.stringify(rankBypass)).status,'invalid');
    const invalid = JSON.parse(before);
    invalid.progression.telescopeLevel++;
    assert.equal(validateRanchSave(JSON.stringify(invalid)).status, 'invalid');
    if (!next) continue;
    const gate = zoneRequirements(next);
    assert.equal(gate.telescopeLevel, cap);
    const distanceNeeded = Math.max(0,gate.distance-ranch.getSnapshot().progression.distance);
    const shots = Math.ceil(distanceNeeded/cap);
    assert.equal(ranch.trainShooting(shots).distanceGain,shots*cap);
    if (!exoResearchRequirement(next)) assert.equal(ranch.purchaseZone(next).status,'purchased');
    else {
      assert.equal(ranch.purchaseZone(next).status,'insufficient-research');
      const fixture = JSON.parse(ranch.serializeSave());
      fixture.progression.research = exoResearchRequirement(next)-1;
      assert.equal(ranch.restoreSave(JSON.stringify(fixture)).status,'restored');
      const ordinal = ranch.getWildlifeOrdinals(generation)[world][slot];
      assert.ok(ranch.catchWildPet({generation,zone:world,slot,ordinal,species:wildSlotSpecies(world,slot),
        rarity:rollWildlifeRarity(generation,world,slot,ordinal)}));
      assert.equal(ranch.purchaseZone(next).status,'already-unlocked');
    }
    assert.equal(ranch.getSnapshot().progression.telescopeLevel, cap);
  }
  assert.equal(previous, MAX_TELESCOPE_LEVEL);
  assert.deepEqual(ranch.getSnapshot().unlockedZones, PLAYABLE_ZONE_IDS);
  const reopened = createRanchState();
  assert.equal(reopened.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.equal(reopened.upgradeTelescope().status, 'max-level');
  assert.equal(reopened.upgradeShooting().status, 'max-level');
  assert.equal(reopened.trainShooting(1).distanceGain, 174);
});

test('calibration stages do not reroll a pending catch, and only range upgrades change hit value', () => {
  const ranch = fundedRanch();
  const first = ranch.rollShooting();
  assert.deepEqual(first.dice.map(die => die.type), ['normal']);
  assert.equal(ranch.trainShooting(3).distanceGain, 3);
  assert.equal(ranch.upgradeShooting().status, 'upgraded');
  assert.deepEqual(ranch.rollShooting(), first);
  assert.equal(ranch.trainShooting(3).distanceGain, 6);
  assert.equal(ranch.upgradeTelescope().level, 2);
  assert.deepEqual(ranch.rollShooting(), first);
  const invalid = JSON.parse(ranch.serializeSave());
  invalid.progression.pendingRoll = { dice:[{type:'gold',value:6}], product:6 };
  assert.equal(validateRanchSave(JSON.stringify(invalid)).status, 'invalid');
  assert.equal(ranch.upgradeTelescope().level, 3);
  assert.equal(telescopeOpticalLevel(3),2);
  assert.deepEqual(ranch.rollShooting(), first);
  const reload = createRanchState();
  assert.equal(reload.restoreSave(ranch.serializeSave()).status, 'restored');
  assert.deepEqual(reload.rollShooting(), first);
  const generation = 200, zone = 'moon', slot = 0, ordinal = 0;
  const token = {generation,zone,slot,ordinal,species:wildSlotSpecies(zone,slot),rarity:rollWildlifeRarity(generation,zone,slot,ordinal)};
  assert.equal(reload.catchWildPet(token).rollProduct, first.product);
  assert.equal(reload.catchWildPet(token), null);
  assert.equal(reload.getSnapshot().progression.pendingRoll,null);
  assert.deepEqual(reload.rollShooting().dice.map(die=>die.type),['gold']);
  assert.equal(reload.trainShooting(3).distanceGain, 6);
});

test('v10 legacy rank and dice migrate idempotently; previous purchases remain free only within the route cap', () => {
  const seed = createRanchState();
  const pet = seed.catchPet('rare');seed.tryPlaceHeld();
  const old = JSON.parse(seed.serializeSave());
  old.version = 10;
  delete old.progression.opticalFloor;
  delete old.progression.legacyRangeFloor;
  old.progression.telescopeLevel = 16;
  const dice = legacyTelescopeDice(16).map(type=>({type,value:6}));
  old.progression.pendingRoll = {dice,product:6**8};
  old.progression.distance = legacyZoneRequirements('mars').distance;
  old.progression.shootingLevel = 9;
  old.economy = {balance:MAX_COINS,pendingCoins:42,productionRemainder:964};

  const ranch = createRanchState();
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status,'restored');
  const current = JSON.parse(ranch.serializeSave());
  assert.equal(current.version,12);
  assert.deepEqual(current.economy,old.economy);
  assert.equal(current.pen[0].id,pet.id);
  assert.deepEqual(current.progression,{...old.progression,telescopeLevel:3,opticalFloor:16,legacyRangeFloor:9,distance:zoneRequirements('mars').distance});
  assert.equal(ranch.upgradeTelescope().status,'locked-world');
  assert.equal(ranch.purchaseZone('mars').status,'purchased');
  assert.equal(telescopeUpgradeOffer(3,2,16).prepaid,true);
  assert.deepEqual(ranch.upgradeTelescope(),{status:'upgraded',level:4,cost:0,balance:MAX_COINS});
  assert.deepEqual(ranch.getSnapshot().progression.pendingRoll,old.progression.pendingRoll);
  const raw = ranch.serializeSave(), reopened = createRanchState();
  assert.equal(reopened.restoreSave(raw).status,'restored');
  assert.equal(reopened.serializeSave(),raw);
  const generation=318,zone='mars',slot=0,ordinal=0;
  const token={generation,zone,slot,ordinal,species:wildSlotSpecies(zone,slot),rarity:rollWildlifeRarity(generation,zone,slot,ordinal)};
  assert.equal(reopened.catchWildPet(token).rollProduct,6**8);
  assert.equal(reopened.catchWildPet(token),null);
  assert.equal(reopened.getSnapshot().progression.pendingRoll,null);
  assert.deepEqual(telescopeDice(4,16),Array(8).fill('gold'));

  old.unlockedZones=[...NAVIGABLE_PROGRESSION_ORDER];
  old.progression.distance=legacyZoneRequirements('neptune').distance;
  old.progression.research=7;
  old.progression.researchSpeciesMask=2;
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status,'restored');
  assert.equal(ranch.getSnapshot().progression.telescopeLevel,24);
  assert.equal(ranch.getSnapshot().progression.research,7);
  assert.equal(ranch.getSnapshot().progression.researchSpeciesMask,2);
  assert.equal(ranch.upgradeTelescope().status,'locked-world');

  old.unlockedZones=[...PROGRESSION_ORDER,...EXOPLANET_ZONE_IDS];
  old.progression.distance=legacyZoneRequirements(EXOPLANET_ZONE_IDS.at(-1)).distance;
  old.progression.research=old.progression.researchSpeciesMask=0;
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status,'restored');
  assert.deepEqual(ranch.getSnapshot().unlockedZones,old.unlockedZones);
  assert.equal(ranch.getSnapshot().progression.telescopeLevel,171);
  for (const rank of [172,173,174]){
    const purchased=ranch.upgradeTelescope();
    assert.equal(purchased.level,rank);
    assert.ok(purchased.cost>0);
  }
  assert.equal(ranch.upgradeTelescope().status,'max-level');
  assert.deepEqual(ranch.getSnapshot().progression.pendingRoll,old.progression.pendingRoll);
});


test('v11 migrated installed range level 16 can train at +16 above Lunar cap, but buying past it needs Saturn', () => {
  const snapshot = createRanchState();
  const pet = snapshot.catchPet('rare');snapshot.tryPlaceHeld();
  const old = JSON.parse(snapshot.serializeSave());
  old.version = 11;
  delete old.progression.legacyRangeFloor;
  old.progression.shootingLevel = LEGACY_MAX_SHOOTING_LEVEL;
  const previous = preRange174ZoneRequirements('mars').distance;
  old.progression.distance = previous-1;
  old.progression.pendingRoll = {dice:[{type:'normal',value:4}],product:4};
  old.economy = {balance:MAX_COINS,pendingCoins:31,productionRemainder:989};

  const ranch = createRanchState();
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status,'restored');
  const migrated = JSON.parse(ranch.serializeSave());
  assert.equal(migrated.version,12);
  assert.deepEqual(migrated.economy,old.economy);
  assert.equal(migrated.pen[0].id,pet.id);
  assert.deepEqual(migrated.progression,{...old.progression,legacyRangeFloor:16,distance:migrateLegacyRangeDistance(previous-1)});
  assert.equal(shootingUpgradeOffer(16,1,16).nextRankWorld,'saturn');
  assert.deepEqual(ranch.upgradeShooting(),{status:'locked-world',cost:null,balance:MAX_COINS,zone:'saturn'});
  const bypass = JSON.parse(ranch.serializeSave());
  bypass.progression.shootingLevel++;
  assert.equal(validateRanchSave(JSON.stringify(bypass)).status,'invalid');
  assert.equal(ranch.trainShooting(1).distanceGain,16);
  assert.deepEqual(ranch.getSnapshot().progression.pendingRoll,old.progression.pendingRoll);
  const reopened = createRanchState(), canonical = ranch.serializeSave();
  assert.equal(reopened.restoreSave(canonical).status,'restored');
  assert.equal(reopened.serializeSave(),canonical);
  assert.equal(reopened.trainShooting(1).distanceGain,16);

  old.unlockedZones = NAVIGABLE_PROGRESSION_ORDER.slice(0,6);
  old.progression.telescopeLevel = preRange174ZoneRequirements('saturn').telescopeLevel;
  old.progression.distance = preRange174ZoneRequirements('saturn').distance;
  assert.equal(ranch.restoreSave(JSON.stringify(old)).status,'restored');
  assert.deepEqual(ranch.getSnapshot().unlockedZones,old.unlockedZones);
  assert.equal(ranch.getSnapshot().progression.distance,zoneRequirements('saturn').distance);
  const next = ranch.upgradeShooting();
  assert.equal(next.status,'upgraded');assert.equal(next.level,17);assert.ok(next.cost>0);
  assert.equal(ranch.trainShooting(1).distanceGain,17);
});

test('legacy distance anchors keep all completed world gates and translate partial earned distance monotonically', () => {
  let prev=-1;
  for (const zone of PLAYABLE_ZONE_IDS) {
    const source=preRange174ZoneRequirements(zone).distance;
    const dest=zoneRequirements(zone).distance;
    assert.ok(dest>=source);
    assert.equal(migrateLegacyRangeDistance(source),dest);
    assert.ok(dest>prev);
    if(source>0){
      const justBefore=migrateLegacyRangeDistance(source-1);
      assert.ok(justBefore>=source-1);
      assert.ok(justBefore<dest);
    }
    prev=dest;
  }
});
