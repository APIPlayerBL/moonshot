// Deliberately shaped historic files; no user saves are read.
import { createRanchState, MAX_COINS } from './ranch-state.js';
import { PROGRESSION_ORDER, zoneRequirements, exoResearchRequirement } from './ranch-economy.js';
import { ALL_PROGRESSION_ORDER, NAVIGABLE_PROGRESSION_ORDER, SOLAR_ZONE_IDS, WORLD_ZONE_IDS } from './solar-system.js';
import { HISTORIC_MODIFIER_COUNT } from './pet-modifiers.js';

const fresh=()=>JSON.parse(createRanchState().serializeSave());
export function historic({version=1,balance=12345,pendingCoins=321,remainder=version<5?3456:345,complete=false}={}){
  const sample=fresh();
  const pet={id:'rabbit-1',rarity:'common',slot:0};
  if(version>=2)pet.species='rabbit';
  if(version>=4)pet.legacyBaseRate=false;
  if(version>=6)pet.modifiers=[];
  const old={app:'moonshot-ranch',version,nextId:2,heldPet:null,reserve:[],pen:[pet],
    economy:{balance,pendingCoins,productionRemainder:remainder}};
  if(version>=3){
    const zones=version===3?['moon','mars']:version<8?SOLAR_ZONE_IDS:WORLD_ZONE_IDS;
    old.wildlife={generation:17,...Object.fromEntries(zones.map(zone=>[zone,[...sample.wildlife[zone]].slice(0,version>=7?undefined:zone==='moon'?4:2)]))};
    old.wildlife.moon[0]=1;
  }
  if(version>=5){
    old.unlockedZones=complete?[...(version===9?ALL_PROGRESSION_ORDER:version>=7?NAVIGABLE_PROGRESSION_ORDER:PROGRESSION_ORDER)]:['moon'];
  }
  if(version>=6)old.modifierSeed=sample.modifierSeed.slice(0,version>=8?undefined:HISTORIC_MODIFIER_COUNT);
  if(version>=9)old.progression=complete?
    {telescopeLevel:16,shootingLevel:12,distance:33000,pendingRoll:{dice:Array.from({length:8},()=>({type:'gold',value:4})),product:4**8}}:
    {telescopeLevel:1,shootingLevel:1,distance:0,pendingRoll:null};
  return old;
}

export function nativeSeed({balance=MAX_COINS,pendingCoins=0,remainder=0,pen=false,telescopeLevel=1,shootingLevel=1,distance=0,worldCount=1,research=0}={}){
  const save=fresh();
  if(pen){save.nextId=2;save.pen=[{id:'rabbit-1',species:'rabbit',rarity:'common',slot:0,legacyBaseRate:false,modifiers:[]}];}
  save.economy={balance,pendingCoins,productionRemainder:remainder};
  save.progression={...save.progression,telescopeLevel,shootingLevel,distance,pendingRoll:null,...(save.version>=10?{research,researchSpeciesMask:0}:{})};
  save.unlockedZones=ALL_PROGRESSION_ORDER.slice(0,worldCount);
  return save;
}

export function nearGate(index){
  const destination=ALL_PROGRESSION_ORDER[index], required=zoneRequirements(destination);
  if(index<1||!required)throw Error('Missing world gate '+index);
  return {destination,required,old:ALL_PROGRESSION_ORDER[index-1],raw:nativeSeed({balance:105,
    worldCount:index,telescopeLevel:required.telescopeLevel,distance:required.distance-1,research:exoResearchRequirement(destination)??0})};
}




