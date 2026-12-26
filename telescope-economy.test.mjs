import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COINS, MAX_TELESCOPE_LEVEL, MAX_UPGRADE_LEVEL, TELESCOPE_RANKS_PER_WORLD,
  effectiveTelescopeOpticalLevel, legacyPaidRank, legacyTelescopeDice,
  legacyZoneRequirements, maxTelescopeLevelForWorldCount, preRange174ZoneRequirements, telescopeDice,
  telescopeOpticalLevel, telescopeUpgradeCost, telescopeUpgradeOffer, zoneRequirements,
} from './ranch-economy.js';
import { ALL_PROGRESSION_ORDER } from './solar-system.js';

test('58 worlds have three strictly sequential telescope ranks, independent of range rebalance', () => {
  assert.equal(ALL_PROGRESSION_ORDER.length, 58);
  assert.equal(MAX_TELESCOPE_LEVEL, 174);
  assert.equal(MAX_UPGRADE_LEVEL, 16);
  assert.equal(TELESCOPE_RANKS_PER_WORLD, 3);
  assert.equal(maxTelescopeLevelForWorldCount(0), 0);
  ALL_PROGRESSION_ORDER.forEach((zone, i) => {
    const cap = maxTelescopeLevelForWorldCount(i+1);
    const rank = Math.max(1, i*3);
    assert.deepEqual(preRange174ZoneRequirements(zone), {
      telescopeLevel: rank, distance: legacyZoneRequirements(zone).distance,
    });
    assert.equal(zoneRequirements(zone).telescopeLevel, rank);
    assert.ok(zoneRequirements(zone).distance >= preRange174ZoneRequirements(zone).distance);
    for (let rank = Math.max(1, i*3); rank < cap; rank++) {
      const offer = telescopeUpgradeOffer(rank, i+1);
      assert.equal(offer.status, 'ready');
      assert.equal(offer.nextLevel, rank + 1);
      assert.equal(offer.cap, cap);
      assert.equal(offer.prepaid, false);
    }
    const last = telescopeUpgradeOffer(cap, i+1);
    assert.equal(last.status, i === 57 ? 'max-level' : 'locked-world');
    assert.equal(last.cost, null);
  });
});

test('each telescope price is integer and within wallet; Solar totals and smooth groups are exact', () => {
  const sums = [16000,320000,1200000,5000000,17000000,47000000,75000000,78000000];
  assert.deepEqual([telescopeUpgradeCost(1), telescopeUpgradeCost(2)], [6000,10000]);
  assert.equal(telescopeUpgradeCost(174), null);
  let previous = 0;
  let previousTotal = 0;
  for (let i=0; i<58; i++) {
    let total=0;
    for (let rank=Math.max(1, i*3); rank<(i+1)*3; rank++) {
      const price=telescopeUpgradeCost(rank);
      assert.ok(Number.isSafeInteger(price) && price>previous && price<MAX_COINS);
      previous=price;
      total+=price;
    }
    assert.equal(total,i<8?sums[i]:82_000_000 + 4_000_000*(i-8));
    assert.ok(total>previousTotal);
    previousTotal=total;
  }
});

test('16 optical milestones retain 8-gold endpoint; legacy prepayment is separable and cannot skip a world', () => {
  assert.equal(telescopeOpticalLevel(1), 1);
  assert.equal(telescopeOpticalLevel(3), 2);
  assert.equal(telescopeOpticalLevel(173), 15);
  assert.equal(telescopeOpticalLevel(174), 16);
  assert.equal(legacyPaidRank(16),156);
  assert.equal(effectiveTelescopeOpticalLevel(3,16),16);
  assert.deepEqual(telescopeDice(174),Array(8).fill('gold'));
  assert.deepEqual(telescopeDice(3,16),legacyTelescopeDice(16));
  for (let optics=2; optics<16; optics++) {
    const paid=legacyPaidRank(optics);
    assert.equal(telescopeOpticalLevel(paid), optics);
    assert.equal(telescopeOpticalLevel(paid-1), optics-1);
  }
  assert.equal(telescopeUpgradeOffer(3,1,16).status,'locked-world');
  assert.deepEqual(telescopeUpgradeOffer(154,52,16), {status:'ready',cost:0,prepaid:true,nextLevel:155,cap:156});
  assert.equal(telescopeUpgradeOffer(156,53,16).prepaid,false);
  assert.equal(telescopeUpgradeOffer(171,58,16).cost > 0,true);
});
