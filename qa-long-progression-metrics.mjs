import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { ALL_PROGRESSION_ORDER, EXOPLANET_SYSTEMS, NAVIGABLE_PROGRESSION_ORDER } from './solar-system.js';
import { exoResearchRequirement, MAX_COINS, zoneRequirements } from './ranch-economy.js';

const file=process.argv[2]??'previews/long-progression-qa/profiles-300x4.json';
const json=await readFile(file,'utf8');
const runs=JSON.parse(json.replace(/^\uFEFF/,''));
assert.deepEqual(runs.map(s=>s.strategy).sort(),['fast','neutral','selective','slow']);
assert.equal(NAVIGABLE_PROGRESSION_ORDER.length,8);
assert.equal(EXOPLANET_SYSTEMS.length,10);
const results=[];
for(const r of runs){
  assert.ok(r.profiles>=300,r.strategy);
  assert.equal(r.walletCap,MAX_COINS);
  assert.deepEqual(r.rows.map(x=>x.zone),ALL_PROGRESSION_ORDER);
  for(const [i,row] of r.rows.entries()){
    if(!i)continue;
    const goal=zoneRequirements(row.zone);
    assert.deepEqual([row.scope,row.distance,row.research],[goal.telescopeLevel,goal.distance,exoResearchRequirement(row.zone)]);
    assert.equal(row.source,r.rows[i-1].zone);
    assert.ok(row.median>r.rows[i-1].median&&row.p10<=row.median&&row.median<=row.p90&&row.stageMedian>0,row.zone);
    assert.ok(row.extraWaitFunds>=0&&row.walletAtUnlock>=0&&row.walletAtUnlock<=MAX_COINS,row.zone);
    if(i>7)assert.ok(row.captures>=1,row.zone);
  }
  const stat=x=>({p10:x.p10,p50:x.median,p90:x.p90});
  const systemStats=EXOPLANET_SYSTEMS.map(system=>{
    const group=system.planets.map(id=>r.rows.find(x=>x.zone===id));
    const pred=r.rows.find(x=>x.zone===group[0].source);
    return {system:system.id,worlds:group.length,points:group.map(x=>x.research),medianDelta:Math.round((group.at(-1).median-pred.median)*100)/100,stageMedians:group.map(x=>x.stageMedian)};
  });
  assert.ok(systemStats.every(s=>s.worlds===5&&s.medianDelta>0));
  results.push({strategy:r.strategy,profiles:r.profiles,marsMinutes:stat(r.rows[1]),lastMinutes:stat(r.rows.at(-1)),
    neptuneMinutes:stat(r.rows[7]),medianShotsMinutes:r.rows.at(-1).totalTraining,
    finalWalletMedian:r.rows.at(-1).walletAtUnlock,cappedStages:r.rows.at(-1).cumulativeCappedStages,systems:systemStats});
}
const neutral=results.find(r=>r.strategy==='neutral');
assert.ok(neutral.marsMinutes.p50>=3&&neutral.marsMinutes.p50<=5);
assert.ok(neutral.lastMinutes.p50>=1200&&neutral.lastMinutes.p50<=1800);
console.log(JSON.stringify({profileFile:file,simulationReportSha:createHash('sha256').update(json).digest('hex'),worlds:58,simulatedProfiles:results.reduce((a,x)=>a+x.profiles,0),results},null,2));

