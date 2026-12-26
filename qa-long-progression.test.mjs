import test from 'node:test';
import assert from 'node:assert/strict';
import { createRanchState, MAX_COINS, validateRanchSave } from './ranch-state.js';
import { ALL_PROGRESSION_ORDER, EXOPLANET_ZONE_IDS, EXOPLANET_SYSTEMS, NAVIGABLE_PROGRESSION_ORDER } from './solar-system.js';
import { PRODUCTION_PERIOD_MS, shootingUpgradeCost, telescopeDice, legacyTelescopeDice, telescopeDieFace, zoneRequirements, migrateLegacyRangeDistance, exoResearchRequirement, exoResearchValue } from './ranch-economy.js';
import { rollWildlifeRarity, wildSlotSpecies } from './wildlife-rarity.js';
import { WILDLIFE_PERIOD_MS } from './wildlife-clock.js';
import { SHOT_INTERVAL_MS } from './shooting-clock.js';
import { historic, nativeSeed, nearGate } from './qa-long-progression-fixtures.mjs';

const raw=o=>JSON.stringify(o), snap=r=>r.getSnapshot();
function load(data){
  const r=createRanchState(), bytes=typeof data==='string'?data:raw(data);
  assert.equal(validateRanchSave(bytes).status,'valid','fixture fails validation: '+(data.version??'serialized'));
  assert.equal(r.restoreSave(bytes).status,'restored');
  return r;
}

for(const version of Array.from({length:9},(_,i)=>i+1)) {
  test('QA migrated legacy v'+version+' preserves one pet, ledger and pays old pending exactly once',()=>{
    const fixture=historic({version}), r=load(fixture), s=snap(r);
    assert.deepEqual(s.pen.map(p=>[p.id,p.slot,p.species]),[['rabbit-1',0,'rabbit']]);
    assert.equal(s.economy.balance,fixture.economy.balance+fixture.economy.pendingCoins);
    assert.equal(s.economy.pendingCoins,0);
    const remainder=version<5?Math.floor(fixture.economy.productionRemainder/10):fixture.economy.productionRemainder;
    assert.equal(JSON.parse(r.serializeSave()).economy.productionRemainder,remainder);
    if(version>=3)assert.equal(JSON.parse(r.serializeSave()).wildlife.moon[0],1);
    const upgraded=r.serializeSave();
    assert.equal(JSON.parse(upgraded).version,12);
    assert.deepEqual(snap(load(upgraded)),s);
  });
}

for(const version of [5,6,7,8,9]){
  test('QA completed v'+version+' retains every previously unlocked world after rebalance',()=>{
    const fixture=historic({version,complete:true}), r=load(fixture), s=snap(r);
    assert.ok(ALL_PROGRESSION_ORDER.every(x=>s.unlockedZones.includes(x)));
    assert.ok(fixture.unlockedZones.every(x=>s.unlockedZones.includes(x)));
    if(version===9){
      assert.equal(s.progression.distance,migrateLegacyRangeDistance(fixture.progression.distance));
      for(const field of ['shootingLevel','pendingRoll'])assert.deepEqual(s.progression[field],fixture.progression[field],field);
      assert.equal(s.progression.opticalFloor,fixture.progression.telescopeLevel);
      assert.equal(s.progression.telescopeLevel,zoneRequirements(ALL_PROGRESSION_ORDER.at(-1)).telescopeLevel);
    }
    assert.deepEqual(snap(load(r.serializeSave())),s);
  });
}

test('QA synthetic v12 pending overflow at the new cap fills on purchase once and persists',()=>{
  const fixture=nativeSeed({balance:MAX_COINS,pendingCoins:446,remainder:345,pen:true});
  const r=load(fixture);
  assert.equal(snap(r).economy.balance,MAX_COINS);
  assert.equal(snap(r).economy.pendingCoins,446);
  assert.equal(r.advanceProduction(13*PRODUCTION_PERIOD_MS),0);
  assert.deepEqual(JSON.parse(r.serializeSave()).economy,{balance:MAX_COINS,pendingCoins:446,productionRemainder:345});
  const oldCost=shootingUpgradeCost(1), payout=Math.min(oldCost,446);
  const bought=r.upgradeShooting();
  assert.equal(bought.status,'upgraded');assert.equal(bought.cost,oldCost);
  assert.equal(snap(r).economy.balance,MAX_COINS-oldCost+payout);
  assert.equal(snap(r).economy.pendingCoins,446-payout);
  assert.deepEqual(snap(load(r.serializeSave())),snap(r));
});

test('QA fractional active foreground seconds credit immediately, with no pending balance or extra catchup',()=>{
  const r=load(nativeSeed({balance:17,remainder:345,pen:true})), before=snap(r).economy;
  const rate=before.coinsPerPeriod;
  assert.ok(rate>0);
  const untilCoin=Math.ceil((PRODUCTION_PERIOD_MS-345)/rate); assert.ok(untilCoin>=1);
  assert.equal(r.advanceProduction(untilCoin-1),0);
  assert.equal(snap(r).economy.balance,17);
  const paid=Math.floor((345+untilCoin*rate)/PRODUCTION_PERIOD_MS);
  assert.equal(r.advanceProduction(1),paid);
  assert.equal(snap(r).economy.balance,17+paid);
  assert.equal(snap(r).economy.pendingCoins,0);
  assert.equal(JSON.parse(r.serializeSave()).economy.productionRemainder,(345+untilCoin*rate)%PRODUCTION_PERIOD_MS);
  assert.deepEqual(snap(load(r.serializeSave())),snap(r));
});

test('QA structure: 8 Solar + 10 systems of five exoplanets, unique strictly increasing gates and exact endpoints',()=>{
  assert.equal(NAVIGABLE_PROGRESSION_ORDER.length,8);
  assert.equal(EXOPLANET_SYSTEMS.length,10);
  assert.deepEqual(EXOPLANET_SYSTEMS.map(system=>system.planets.length),Array(10).fill(5));
  assert.equal(EXOPLANET_ZONE_IDS.length,50);
  assert.equal(new Set(ALL_PROGRESSION_ORDER).size,58);
  for(const [index,world] of ALL_PROGRESSION_ORDER.entries()){
    if(!index)continue;
    const prev=zoneRequirements(ALL_PROGRESSION_ORDER[index-1]), current=zoneRequirements(world);
    assert.ok(current.distance>prev.distance,world);
    assert.ok(current.telescopeLevel>=prev.telescopeLevel,world);
  }
  for(const zone of EXOPLANET_ZONE_IDS)assert.ok(Number.isInteger(exoResearchRequirement(zone)) && exoResearchRequirement(zone)>0,zone);
  for(const index of [8,12,17,22,27,32,37,42,47,52,57]){
    const f=nearGate(index), ranch=load(f.raw);
    assert.deepEqual(snap(ranch).unlockedZones,ALL_PROGRESSION_ORDER.slice(0,index));
    assert.equal(ranch.trainShooting(1).distanceGain,1);
    assert.deepEqual(snap(ranch).unlockedZones,ALL_PROGRESSION_ORDER.slice(0,index+1));
    assert.equal(snap(ranch).economy.balance,105); assert.equal(snap(ranch).progression.research,0);
  }
});

test('QA anchored tempo and telescope rolls are unchanged',()=>{
  assert.equal(WILDLIFE_PERIOD_MS,240000);assert.equal(SHOT_INTERVAL_MS,1000);
  assert.deepEqual(telescopeDice(1),['normal']);
  assert.deepEqual(legacyTelescopeDice(7),['normal','gold','gold','gold']);
  assert.deepEqual(telescopeDice(174),Array(8).fill('gold'));
  const rolls=Array.from({length:100},(_,i)=>telescopeDieFace('gold',(i+.5)/100));
  assert.equal(rolls.filter(x=>x>=4).length,80);
});


test('QA only a valid wild catch on frontier grants calibration and only one planet opens free',()=>{
  const {raw:fixture,destination,old,required}=nearGate(8);
  const target=exoResearchRequirement(destination);
  const makeToken=(zone)=>({generation:17,zone,slot:0,ordinal:0,species:wildSlotSpecies(zone,0),rarity:rollWildlifeRarity(17,zone,0,0)});
  const onFrontier=makeToken(old);
  fixture.progression.distance=required.distance;
  fixture.progression.research=Math.max(0,target-exoResearchValue(onFrontier.rarity));
  const r=load(fixture), before=snap(r);
  assert.ok(r.catchWildPet(makeToken('moon')));
  assert.equal(snap(r).progression.research,before.progression.research);
  assert.ok(!snap(r).unlockedZones.includes(destination));
  const first=r.catchWildPet(onFrontier);
  assert.ok(first);
  assert.deepEqual(snap(r).unlockedZones,[...before.unlockedZones,destination]);
  assert.equal(snap(r).progression.research,0);
  assert.equal(snap(r).economy.balance,before.economy.balance);
  assert.equal(r.catchWildPet(onFrontier),null);
  assert.deepEqual(snap(load(r.serializeSave())),snap(r));
});

test('QA genuine v9 near its old cap moves all pending to the larger wallet exactly once',()=>{
  const legacyCap=999_999_999;
  const r=load(historic({version:9,balance:legacyCap-5,pendingCoins:451,remainder:345}));
  assert.equal(snap(r).economy.balance,legacyCap+446);
  assert.equal(snap(r).economy.pendingCoins,0);
  assert.deepEqual(snap(load(r.serializeSave())),snap(r));
});

test('QA first occurrence of each frontier species grants +4 exactly once and survives reload',()=>{
  const {raw:fixture,old}=nearGate(8);
  fixture.progression.research=0;
  let ranch=load(fixture);
  const generation=17;
  const token=(slot,ordinal)=>({generation,zone:old,slot,ordinal,
    species:wildSlotSpecies(old,slot),rarity:rollWildlifeRarity(generation,old,slot,ordinal)});
  const a=token(0,0), first=exoResearchValue(a.rarity)+4;
  assert.ok(ranch.catchWildPet(a));
  assert.equal(snap(ranch).progression.research,first);
  assert.notEqual(snap(ranch).progression.researchSpeciesMask,0);
  ranch=load(ranch.serializeSave());
  const again=token(0,1), repeated=exoResearchValue(again.rarity);
  assert.ok(ranch.catchWildPet(again));
  assert.equal(snap(ranch).progression.research,first+repeated);
  const slot=Array.from({length:16},(_,i)=>i).find(i=>wildSlotSpecies(old,i)&&wildSlotSpecies(old,i)!==a.species);
  assert.ok(Number.isInteger(slot),'frontier must have a second species');
  const another=token(slot,0), next=exoResearchValue(another.rarity)+4;
  assert.ok(ranch.catchWildPet(another));
  assert.equal(snap(ranch).progression.research,first+repeated+next);
  assert.equal(snap(ranch).progression.researchSpeciesMask,3);
  assert.equal(snap(ranch).unlockedZones.length,8);
});



