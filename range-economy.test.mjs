import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COINS, MAX_DISTANCE, MAX_SHOOTING_LEVEL, LEGACY_MAX_SHOOTING_LEVEL, SHOOTING_RANKS_PER_WORLD,
  legacyZoneRequirements, maxShootingLevelForWorldCount, migrateLegacyRangeDistance, preRange174ZoneRequirements,
  shootingHitGain, shootingRankWorldIndex, shootingUpgradeCost, shootingUpgradeOffer, zoneRequirements,
} from './ranch-economy.js';
import { ALL_PROGRESSION_ORDER } from './solar-system.js';

test('range buys advance one rank in each of the 58 groups, with exact paid prices and +rank', () => {
  assert.equal(MAX_SHOOTING_LEVEL,174);
  assert.equal(LEGACY_MAX_SHOOTING_LEVEL,16);
  assert.equal(SHOOTING_RANKS_PER_WORLD,3);
  assert.deepEqual([shootingUpgradeCost(1),shootingUpgradeCost(2)],[500,700]);
  let previousPrice=0;
  let finalGroup=0;
  for(let rank=1;rank<MAX_SHOOTING_LEVEL;rank++){
    const next=rank+1,index=shootingRankWorldIndex(next),world=ALL_PROGRESSION_ORDER[index];
    const expectedCap=(index+1)*3,cost=shootingUpgradeCost(rank);
    assert.ok(Number.isSafeInteger(cost) && cost>previousPrice && cost<MAX_COINS);
    assert.equal(shootingHitGain(rank),rank);
    assert.equal(maxShootingLevelForWorldCount(index+1),expectedCap);
    assert.deepEqual(shootingUpgradeOffer(rank,index+1),{
      status:'ready',cost,prepaid:false,nextLevel:next,nextRankWorld:world,cap:expectedCap,
    });
    const blocked=shootingUpgradeOffer(rank,index);
    assert.equal(blocked.status,'locked-world');
    assert.equal(blocked.nextRankWorld,world);
    if(index===57) finalGroup+=cost;
    previousPrice=cost;
  }
  assert.equal(finalGroup,88_918_000);
  assert.equal(shootingUpgradeCost(174),null);
  assert.equal(shootingHitGain(174),174);
  assert.equal(shootingUpgradeOffer(174,58).status,'max-level');
});

test('historic threshold versions remain exact and migration is monotone from all 58 anchors to the new gates', () => {
  const anchors=[['moon',0,0],['mars',100,100],['mercury',400,550],['venus',900,1450],['neptune',8000,17285]];
  anchors.push([ALL_PROGRESSION_ORDER[8],8500,18485],[ALL_PROGRESSION_ORDER.at(-1),33000,191635]);
  for(const [zone,oldDist,newDist] of anchors){
    assert.equal(legacyZoneRequirements(zone).distance,oldDist);
    assert.equal(preRange174ZoneRequirements(zone).distance,oldDist);
    assert.equal(zoneRequirements(zone).distance,newDist);
    assert.equal(migrateLegacyRangeDistance(oldDist),newDist);
  }
  for(const [i,zone] of ALL_PROGRESSION_ORDER.entries()){
    const pre=preRange174ZoneRequirements(zone), live=zoneRequirements(zone);
    assert.equal(live.telescopeLevel,pre.telescopeLevel);
    assert.equal(migrateLegacyRangeDistance(pre.distance),live.distance);
    if(i>0){
      const previous=ALL_PROGRESSION_ORDER[i-1];
      const low=preRange174ZoneRequirements(previous).distance;
      const newLow=zoneRequirements(previous).distance;
      assert.ok(live.distance>newLow && pre.distance>low);
      assert.ok((live.distance-newLow)/maxShootingLevelForWorldCount(i)<=360);
      let last=newLow;
      for(let d=low;d<pre.distance;d++){
        const mapped=migrateLegacyRangeDistance(d);
        assert.ok(mapped>=last && mapped<live.distance);
        last=mapped;
      }
    }
  }
  assert.equal(migrateLegacyRangeDistance(33007),191642);
  assert.equal(migrateLegacyRangeDistance(MAX_DISTANCE),MAX_DISTANCE);
  assert.equal(migrateLegacyRangeDistance(-1),null);
});

test('previously installed ranks retain exactly their gain and cannot buy across a world lock', () => {
  assert.equal(shootingHitGain(16),16);
  assert.deepEqual(shootingUpgradeOffer(16,1),{
    status:'locked-world',cost:null,prepaid:false,nextLevel:17,nextRankWorld:'saturn',cap:3,
  });
  assert.equal(shootingUpgradeOffer(16,6).status,'ready');
});
