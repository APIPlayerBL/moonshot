import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ALL_PROGRESSION_ORDER, EXOPLANET_SYSTEMS, NAVIGABLE_PROGRESSION_ORDER } from './solar-system.js';
import { exoResearchRequirement, MAX_COINS, MAX_TELESCOPE_LEVEL, telescopeUpgradeOffer, zoneRequirements } from './ranch-economy.js';

const dir=process.argv[2]??'previews/telescope174-metrics';
const policies=['fast','neutral','selective','slow'];
const results=[];
const stat=x=>({p10:x.p10,p50:x.median,p90:x.p90});
const totalPrice=(first,last,unlocked)=>Array.from({length:last-first},(_,i)=>{
  const offer=telescopeUpgradeOffer(first+i,unlocked,1);
  assert.equal(offer.status,'ready');return offer.cost;
}).reduce((a,b)=>a+b,0);

assert.equal(MAX_TELESCOPE_LEVEL,174);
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
    assert.equal(row.telescopePrice,totalPrice(previous,row.scope,i));
    assert.ok(row.median>r.rows[i-1].median&&row.p10<=row.median&&row.median<=row.p90&&row.stageMedian>0,row.zone);
  }
  const last=r.rows.at(-1), finish=r.finalTelescope;
  assert.equal(last.scope,171);
  assert.equal(finish.landedRank,171);
  assert.equal(finish.rank,174);
  assert.equal(finish.price,totalPrice(171,174,58));
  assert.ok(finish.median>last.median&&finish.afterSenatSeconds>0);
  assert.ok(finish.p10<=finish.median&&finish.median<=finish.p90);
  assert.ok(finish.affordableAtSenatPct>=95);
  assert.equal(finish.additionalCaptures,0);
  const systems=EXOPLANET_SYSTEMS.map(system=>{
    const group=system.planets.map(id=>r.rows.find(x=>x.zone===id));
    const pred=r.rows.find(x=>x.zone===group[0].source);
    return {system:system.id,worlds:group.length,medianDelta:Math.round((group.at(-1).median-pred.median)*100)/100};
  });
  assert.ok(systems.every(s=>s.worlds===5&&s.medianDelta>0));
  results.push({strategy,source:filename,sha256:createHash('sha256').update(json).digest('hex'),
    profiles:r.profiles,marsMinutes:stat(r.rows[1]),senatMinutes:stat(last),rank174Minutes:stat(finish),
    afterSenatSeconds:finish.afterSenatSeconds,priceFor172to174:finish.price,affordableAtSenatPct:finish.affordableAtSenatPct,
    additionalCaptures:finish.additionalCaptures,systems});
}
const n=results.find(r=>r.strategy==='neutral');
assert.ok(n.marsMinutes.p50>=3&&n.marsMinutes.p50<=5);
assert.ok(n.senatMinutes.p50>=1200&&n.senatMinutes.p50<=1800);
assert.ok(n.rank174Minutes.p50>=1200&&n.rank174Minutes.p50<=1800);
console.log(JSON.stringify({profilesTotal:results.reduce((a,x)=>a+x.profiles,0),worlds:58,results},null,2));

