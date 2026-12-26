import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTutorialController,createTutorialProgressStorage,TUTORIAL_STORAGE_KEY,ROOM_TUTORIAL_STORAGE_KEY,MARS_HINT_VISIBLE_MS,
} from './tutorial.js';
import {createRanchState} from './ranch-state.js';
import {rollWildlifeRarity,wildSlotSpecies} from './wildlife-rarity.js';

function inMemory(initial=[]) {
  const values=new Map(initial);let writes=0;
  return {values,writes:()=>writes,getItem:key=>values.get(key)??null,setItem(key,value){writes++;values.set(key,value);}};
}
function capture(ranch,slot=0){
  const generation=55,zone='moon',ordinal=ranch.getWildlifeOrdinals(generation)[zone][slot];
  const token={generation,zone,slot,ordinal,species:wildSlotSpecies(zone,slot),rarity:rollWildlifeRarity(generation,zone,slot,ordinal)};
  return ranch.catchWildPet(token);
}

test('actual catch and effective placement lead to a durable finish at Mars instructions, not a purchase',()=>{
  const io=inMemory(), storage=createTutorialProgressStorage({getStorage:()=>io});
  const ranch=createRanchState();
  const controller=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  assert.equal(controller.getStep(),'telescope');
  assert.equal(io.writes(),0);
  assert.equal(controller.petCaught({id:'ignored'}),false);
  assert.equal(controller.telescopeOpened(),true);
  assert.equal(controller.getStep(),'catch');
  assert.equal(controller.telescopeOpened(),false);
  assert.equal(controller.petCaught(null),false);
  const pet=capture(ranch);
  assert.equal(controller.petCaught(pet),true);
  assert.equal(controller.getStep(),'pen');
  assert.equal(ranch.storeHeld().status,'stored');
  assert.equal(controller.petPlaced({status:'stored',pet},ranch.getSnapshot()),false);
  assert.equal(controller.petPlaced({status:'placed',pet},ranch.getSnapshot()),false);
  const result=ranch.tryPlaceFromReserve(pet.id);
  const snapshot=ranch.getSnapshot();
  assert.ok(snapshot.economy.coinsPerPeriod>0);
  assert.equal(controller.petPlaced(result,snapshot),true);
  assert.equal(controller.getStep(),'mars');
  assert.deepEqual(snapshot.unlockedZones,['moon']);
  assert.equal(snapshot.progression.telescopeLevel,1);
  assert.equal(snapshot.progression.distance,0);
  assert.deepEqual(JSON.parse(io.values.get(TUTORIAL_STORAGE_KEY)),{version:1,status:'complete',step:null,replay:false});
  assert.equal(createTutorialController({storage,snapshot}).getStep(),null,'completed guides do not repeat upon reload');
  // Simulated accidental multi-second elapsed cannot expire the card before it is read.
  controller.advanceVisible(90_000);
  assert.equal(controller.getStep(),'mars');
  for(let visible=250;visible<MARS_HINT_VISIBLE_MS;visible+=250)controller.advanceVisible(250);
  assert.equal(controller.getStep(),null);
});

test('open-scope and skip persist across reload; explicit replay never resets the ranch',()=>{
  const io=inMemory(), storage=createTutorialProgressStorage({getStorage:()=>io});
  const ranch=createRanchState();
  const raw=ranch.serializeSave();
  let guide=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  guide.telescopeOpened();
  guide=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  assert.equal(guide.getStep(),'catch');
  guide.dismiss();
  assert.equal(guide.getStep(),null);
  guide=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  assert.equal(guide.getStep(),null);
  guide.replay();
  assert.equal(guide.getStep(),'telescope');
  assert.deepEqual(JSON.parse(io.values.get(TUTORIAL_STORAGE_KEY)),{version:1,status:'active',step:'telescope',replay:true});
  assert.equal(ranch.serializeSave(),raw);
  guide.telescopeOpened();
  guide=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  assert.equal(guide.getStep(),'catch');
});

test('old progress suppresses only automatic tutorial; empty/pre-progress still gets it independent of save revision',()=>{
  const storage=createTutorialProgressStorage({getStorage:()=>inMemory()});
  const ranch=createRanchState();
  assert.equal(createTutorialController({storage,snapshot:ranch.getSnapshot()}).getStep(),'telescope');
  ranch.trainShooting(1);
  let guide=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  assert.equal(guide.getStep(),null);
  guide.replay();
  assert.equal(guide.getStep(),'telescope');
  guide.adoptImportedSave({total:1,unlockedZones:['moon']});
  assert.equal(guide.getStep(),null);
  assert.equal(createTutorialController({storage,snapshot:{},protectExisting:true}).getStep(),null);
});

test('active sidecar reconciles an already placed pet after a reload between game save and guide write',()=>{
  const io=inMemory(), storage=createTutorialProgressStorage({getStorage:()=>io});
  const ranch=createRanchState();
  const guide=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  guide.telescopeOpened();
  guide.petCaught(capture(ranch));
  assert.equal(ranch.tryPlaceHeld().status,'placed');
  const reconciled=createTutorialController({storage,snapshot:ranch.getSnapshot()});
  assert.equal(reconciled.getStep(),'mars');
  reconciled.dismiss();
  assert.equal(reconciled.getStep(),null);
  assert.equal(createTutorialController({storage,snapshot:ranch.getSnapshot()}).getStep(),null);
});

test('tab sidecar is independent of local save flags; fresh cloned tabs do not inherit dismissed guide',()=>{
  const local=inMemory();
  const first=inMemory(), second=inMemory();
  const localGuide=createTutorialController({storage:createTutorialProgressStorage({getStorage:()=>local})});
  localGuide.dismiss();
  const backing=tab=>createTutorialProgressStorage({room:true,getStorage:()=>tab});
  const a=createTutorialController({storage:backing(first)});
  const b=createTutorialController({storage:backing(second)});
  assert.equal(a.getStep(),'telescope');
  a.dismiss();
  assert.equal(b.getStep(),'telescope');
  assert.equal(createTutorialController({storage:backing(first)}).getStep(),null);
  assert.equal(first.values.has(TUTORIAL_STORAGE_KEY),false);
  assert.equal(first.values.has(ROOM_TUTORIAL_STORAGE_KEY),true);
  const inherited=inMemory(first.values);
  const fresh=createTutorialController({storage:backing(inherited),discardInherited:true});
  assert.equal(fresh.getStep(),'telescope');
  assert.equal(createTutorialController({storage:backing(inherited)}).getStep(),'telescope');
  assert.equal(createTutorialController({storage:backing(first)}).getStep(),null);
});

test('invalid sidecar or denied browser storage cannot interrupt the live event sequence',()=>{
  const io=inMemory([[TUTORIAL_STORAGE_KEY,JSON.stringify({version:99,status:'active',step:'mars',replay:true})]]);
  const storage=createTutorialProgressStorage({getStorage:()=>io});
  assert.equal(createTutorialController({storage}).getStep(),'telescope');
  const live=createTutorialController({storage:createTutorialProgressStorage({getStorage:()=>{throw Error('disabled');}})});
  assert.equal(live.telescopeOpened(),true);
  assert.equal(live.getStep(),'catch');
  live.dismiss();
  assert.equal(live.getStep(),null);
});
