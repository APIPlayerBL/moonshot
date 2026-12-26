import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DISTANCE, MAX_TELESCOPE_LEVEL, MAX_SHOOTING_LEVEL, exoResearchRequirement, shootingUpgradeCost, telescopeDieFace, telescopeUpgradeCost, zoneRequirements } from './ranch-economy.js';
import { createRanchSaveStorage, RANCH_SAVE_KEY } from './ranch-save.js';
import { createRanchState, MAX_COINS } from './ranch-state.js';
import { EXOPLANET_ZONE_IDS, ALL_PROGRESSION_ORDER, NAVIGABLE_PROGRESSION_ORDER } from './solar-system.js';

const restore = (ranch, save) => assert.equal(ranch.restoreSave(JSON.stringify(save)).status, 'restored');
const saved = ranch => JSON.parse(ranch.serializeSave());
function topUp(ranch) {
  const save = saved(ranch);
  save.economy.balance = MAX_COINS;
  restore(ranch, save);
}

test('a fresh player passes all 58 exact telescope and distance gates for no world fee', () => {
  const ranch = createRanchState();
  topUp(ranch);
  assert.equal(ALL_PROGRESSION_ORDER.length, 58);
  assert.deepEqual(ranch.getSnapshot().unlockedZones, ['moon']);
  for (const [index, zone] of ALL_PROGRESSION_ORDER.entries()) {
    if (index === 0) continue;
    const goal = zoneRequirements(zone);
    const before = ranch.getSnapshot();
    assert.deepEqual(before.unlockedZones, ALL_PROGRESSION_ORDER.slice(0, index));
    if (before.progression.telescopeLevel < goal.telescopeLevel) {
      assert.equal(ranch.purchaseZone(zone).status, 'insufficient-telescope', zone);
      topUp(ranch);
      for (let rank = before.progression.telescopeLevel + 1; rank <= goal.telescopeLevel; rank++) {
        const upgrade = ranch.upgradeTelescope();
        assert.equal(upgrade.status, 'upgraded', zone);
        assert.equal(upgrade.level, rank, zone);
        assert.equal(upgrade.cost, telescopeUpgradeCost(rank - 1), zone);
      }
      assert.equal(ranch.upgradeTelescope().status, 'locked-world', zone);
    }
    if (exoResearchRequirement(zone) > 0) {
      assert.equal(ranch.getSnapshot().progression.research, 0, zone);
      const calibrated = saved(ranch);
      calibrated.progression.research = exoResearchRequirement(zone);
      restore(ranch, calibrated);
    }
    const balance = ranch.getSnapshot().economy.balance;
    const toEdge = goal.distance - 1 - ranch.getSnapshot().progression.distance;
    assert.equal(ranch.trainShooting(toEdge).distanceGain, toEdge, zone);
    assert.equal(ranch.purchaseZone(zone).status, 'insufficient-distance', zone);
    assert.equal(ranch.trainShooting(1).distanceGain, 1, zone);
    const open = ranch.purchaseZone(zone);
    assert.equal(open.status, index < NAVIGABLE_PROGRESSION_ORDER.length ? 'purchased' : 'already-unlocked', zone);
    assert.equal(open.cost, 0, zone);
    assert.equal(open.balance, balance, zone);
  }
  assert.equal(ranch.getSnapshot().progression.distance, zoneRequirements(ALL_PROGRESSION_ORDER.at(-1)).distance);
  const finalLanding = zoneRequirements(ALL_PROGRESSION_ORDER.at(-1)).telescopeLevel;
  assert.equal(ranch.getSnapshot().progression.telescopeLevel, finalLanding);
  assert.equal(finalLanding, 171);
  assert.deepEqual(ranch.getSnapshot().unlockedZones, ALL_PROGRESSION_ORDER);
  for (let rank = finalLanding + 1; rank <= MAX_TELESCOPE_LEVEL; rank++) {
    assert.equal(ranch.upgradeTelescope().level, rank);
  }
  assert.equal(ranch.upgradeTelescope().status, 'max-level');
  const reopened = createRanchState();
  restore(reopened, saved(ranch));
  assert.deepEqual(reopened.getSnapshot().unlockedZones, ALL_PROGRESSION_ORDER);
  assert.equal(reopened.getSnapshot().progression.telescopeLevel, MAX_TELESCOPE_LEVEL);
});

test('legacy v8 ranch resumes, keeps its old pets/world access, and saves level and shots to the same key', () => {
  const oldRanch = createRanchState();
  const pet = oldRanch.catchPet('rare', 'rabbit');
  oldRanch.tryPlaceHeld();
  const legacy = saved(oldRanch);
  legacy.version = 8;
  delete legacy.progression;
  legacy.unlockedZones = [...NAVIGABLE_PROGRESSION_ORDER];
  legacy.economy = { balance: 12_345, pendingCoins: 987, productionRemainder: 321 };
  const oldRaw = JSON.stringify(legacy);
  const fixture = new Map([[RANCH_SAVE_KEY, oldRaw]]);
  const storage = createRanchSaveStorage(() => ({
    getItem: key => fixture.get(key) ?? null,
    setItem: (key, value) => fixture.set(key, value),
  }));
  const ranch = createRanchState();
  assert.equal(storage.read().status, 'valid');
  assert.equal(ranch.restoreSave(storage.read().raw).status, 'restored');
  assert.equal(fixture.get(RANCH_SAVE_KEY), oldRaw, 'load must not overwrite save');
  assert.equal(ranch.getSnapshot().pen[0].id, pet.id);
  assert.deepEqual(ranch.getSnapshot().unlockedZones, [...legacy.unlockedZones, ...EXOPLANET_ZONE_IDS]);
  const totalWallet = legacy.economy.balance + legacy.economy.pendingCoins;
  assert.deepEqual(saved(ranch).economy, {balance:totalWallet,pendingCoins:0,productionRemainder:legacy.economy.productionRemainder});
  const price = shootingUpgradeCost(1);
  assert.deepEqual(ranch.upgradeShooting(), { status: 'upgraded', cost: price, balance: totalWallet - price, level: 2 });
  for (let shot = 0; shot < 130; ++shot) assert.equal(ranch.trainShooting(1).distanceGain, 2);
  assert.equal(storage.write(ranch.serializeSave()).status, 'saved');
  const reload = createRanchState();
  assert.equal(reload.restoreSave(storage.read().raw).status, 'restored');
  assert.equal(reload.getSnapshot().progression.distance, zoneRequirements(ALL_PROGRESSION_ORDER.at(-1)).distance + 260);
  assert.equal(reload.getSnapshot().progression.shootingLevel, 2);
  assert.equal(reload.getSnapshot().pen[0].id, pet.id);
  assert.equal(reload.getSnapshot().economy.balance, totalWallet - price);
});

test('training awards all 174 installed ranks exactly, caps safely, and preserves the previous catch roll', () => {
  const ranch = createRanchState();
  const fixture = saved(ranch);
  fixture.unlockedZones = [...ALL_PROGRESSION_ORDER];
  fixture.progression.telescopeLevel = zoneRequirements(ALL_PROGRESSION_ORDER.at(-1)).telescopeLevel;
  fixture.progression.distance = zoneRequirements(ALL_PROGRESSION_ORDER.at(-1)).distance;
  fixture.economy.balance = MAX_COINS;
  restore(ranch, fixture);
  const first = ranch.rollShooting();
  for (let level = 1; level <= MAX_SHOOTING_LEVEL; ++level) {
    if (level > 1) assert.equal(ranch.upgradeShooting().level, level);
    assert.equal(ranch.trainShooting(1).distanceGain, level);
    assert.deepEqual(ranch.rollShooting(), first);
  }
  const last = ranch.getSnapshot().progression.distance;
  assert.equal(ranch.trainShooting(Number.MAX_SAFE_INTEGER).distanceGain, MAX_DISTANCE - last);
  const capped = ranch.getSnapshot();
  assert.equal(capped.progression.distance, MAX_DISTANCE);
  assert.equal(ranch.trainShooting(1).distanceGain, 0);
  assert.equal(ranch.getSnapshot(), capped);
});

test('telescope dice shared by live game and simulator keep exact 80% golden high faces', () => {
  const count = t => Array.from({ length: 60 }, (_, i) => telescopeDieFace(t, (i + .5) / 60))
    .reduce((acc, face) => (acc[face - 1]++, acc), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(count('normal'), [10, 10, 10, 10, 10, 10]);
  assert.deepEqual(count('gold'), [4, 4, 4, 16, 16, 16]);
  assert.equal(telescopeDieFace('gold', 1 - Number.EPSILON / 2), 6);
});

