import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ALL_PROGRESSION_ORDER, EXOPLANET_SYSTEMS, NAVIGABLE_PROGRESSION_ORDER } from './solar-system.js';
import { exoResearchRequirement, MAX_COINS, MAX_TELESCOPE_LEVEL, MAX_SHOOTING_LEVEL, telescopeUpgradeOffer, shootingUpgradeOffer, zoneRequirements } from './ranch-economy.js';

const dir=process.argv[2]??'previews/range174-metrics';
const policies=['fast','neutral','selective','slow'];
const results=[];
const stat=x=>({p10:x.p10,p50:x.median,p90:x.p90});
const totalPrice=(first,last,unlocked,offerFn)=>Array.from({length:last-first},(_,i)=>{
  const offer=offerFn(first+i,unlocked,1);
  assert.equal(offer.status,'ready');return offer.cost;
}).reduce((a,b)=>a+b,0);

assert.equal(MAX_TELESCOPE_LEVEL,174);
assert.equal(MAX_SHOOTING_LEVEL,174);
assert.equal(NAVIGABLE_PROGRESSION_ORDER.length,8);
assert.equal(EXOPLANET_SYSTEMS.length,10);
for(const strategy of policies){
  const filename=dir+'/'+strategy+'-300.json';
  const json=await readFile(filename,'utf8');
  const [r]=JSON.parse(json.replace(/^\uFEFF/,''));
  assert.equal(r.strategy,strategy);assert.ok(r.profiles>=300);
  assert.equal(r.walletCap,MAX_COINS);
  assert.deepEqual(r.rows.map(x=>x.zone),ALL_PROGRESSION_ORDER);
  for(const [i,row] of r.rows.entries()){
    if(!i)continue;
    const goal=zoneRequirements(row.zone);
    assert.deepEqual([row.scope,row.distance,row.research],[goal.telescopeLevel,goal.distance,exoResearchRequirement(row.zone)]);
    assert.equal(row.scope,3*i);
    assert.equal(row.source,r.rows[i-1].zone);
    const previous=zoneRequirements(r.rows[i-1].zone).telescopeLevel;
    assert.equal(row.telescopePrice,totalPrice(previous,row.scope,i,telescopeUpgradeOffer));
    assert.ok(row.median>r.rows[i-1].median&&row.p10<=row.median&&row.median<=row.p90&&row.stageMedian>0,row.zone);
    assert.ok(row.rangeRankAtUnlock>=1&&row.rangeRankAtUnlock<=3*i,row.zone);
    assert.ok(row.rangeLevelAtDistance>=1&&row.rangeLevelAtDistance<=3*i,row.zone);
  }
  const last=r.rows.at(-1), scope=r.finalTelescope, range=r.finalShooting;
  assert.equal(last.scope,171);
  assert.equal(scope.landedRank,171);
  assert.equal(range.landedRank,last.rangeRankAtUnlock);
  assert.equal(scope.rank,174);assert.equal(range.rank,174);
  assert.equal(scope.price,totalPrice(171,174,58,telescopeUpgradeOffer));
  assert.equal(range.price,totalPrice(range.landedRank,174,58,shootingUpgradeOffer));
  for(const x of [scope,range]){
    assert.ok(x.median>last.median&&x.afterSenatSeconds>0);
    assert.ok(x.p10<=x.median&&x.median<=x.p90);
    assert.equal(x.additionalCaptures,0);
  }
  assert.ok(range.affordableTogetherAtSenatPct>=95);
  const systems=EXOPLANET_SYSTEMS.map(system=>{
    const group=system.planets.map(id=>r.rows.find(x=>x.zone===id));
    const pred=r.rows.find(x=>x.zone===group[0].source);
    return {system:system.id,worlds:group.length,medianDelta:Math.round((group.at(-1).median-pred.median)*100)/100};
  });
  assert.ok(systems.every(s=>s.worlds===5&&s.medianDelta>0));
  results.push({strategy,source:filename,sha256:createHash('sha256').update(json).digest('hex'),
    profiles:r.profiles,marsMinutes:stat(r.rows[1]),senatMinutes:stat(last),trainingMinutes:last.totalTraining,
    telescope174Minutes:stat(scope),range174Minutes:stat(range),
    telescopeAfterSenatSeconds:scope.afterSenatSeconds,rangeAfterSenatSeconds:range.afterSenatSeconds,
    scopePriceFor172to174:scope.price,rangeLandedRank:range.landedRank,rangePriceFinal:range.price,
    rangeOwnBuySeconds:range.ownBuyInteractionSeconds,affordableTogetherAtSenatPct:range.affordableTogetherAtSenatPct,
    additionalCaptures:range.additionalCaptures,systems});
}
const n=results.find(r=>r.strategy==='neutral');
assert.ok(n.marsMinutes.p50>=3&&n.marsMinutes.p50<=5);
for(const key of ['senatMinutes','telescope174Minutes','range174Minutes'])assert.ok(n[key].p50>=1200&&n[key].p50<=1800,key);
assert.ok(n.trainingMinutes>=49&&n.trainingMinutes<=55);
console.log(JSON.stringify({profilesTotal:results.reduce((a,x)=>a+x.profiles,0),worlds:58,results},null,2));

