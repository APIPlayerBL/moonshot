// Optional, event-driven first-run guide. This sidecar describes only the guide;
// the game save, account, room membership and gameplay are never modified here.
export const TUTORIAL_VERSION = 1;
export const TUTORIAL_STORAGE_KEY = 'moonshot-ranch:tutorial:v1';
export const ROOM_TUTORIAL_STORAGE_KEY = 'moonshot-ranch:tutorial:mp:v1';
export const TUTORIAL_STEPS = Object.freeze(['telescope','catch','pen','mars']);
export const MARS_HINT_VISIBLE_MS = 22_000;

const activeSteps = TUTORIAL_STEPS.slice(0,3);
const keys = ['version','status','step','replay'];

function record(status,step=null,replay=false) {
  return Object.freeze({version:TUTORIAL_VERSION,status,step,replay});
}
function fromStorage(raw) {
  if(typeof raw!=='string'||raw.length>180)return null;
  let value;
  try { value=JSON.parse(raw); } catch { return null; }
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||
      !keys.every(key=>Object.hasOwn(value,key))||value.version!==TUTORIAL_VERSION||typeof value.replay!=='boolean')return null;
  if(value.status==='active'&&activeSteps.includes(value.step))return record('active',value.step,value.replay);
  if((value.status==='complete'||value.status==='skipped')&&value.step===null&&!value.replay)return record(value.status);
  return null;
}

export function createTutorialProgressStorage({
  room=false, getStorage=()=>room?globalThis.sessionStorage:globalThis.localStorage,
}={}) {
  const key=room?ROOM_TUTORIAL_STORAGE_KEY:TUTORIAL_STORAGE_KEY;
  return Object.freeze({
    read(){
      try { return getStorage().getItem(key); } catch { return null; }
    },
    write(raw){
      if(!fromStorage(raw))return false;
      try { getStorage().setItem(key,raw);return true; } catch { return false; }
    },
  });
}

function ownsAUsefulPen(snapshot) {
  return Boolean(snapshot?.pen?.length>0&&snapshot?.economy?.coinsPerPeriod>0);
}
function hasPlayed(snapshot) {
  const progression=snapshot?.progression, economy=snapshot?.economy;
  return Boolean(snapshot?.total>0||snapshot?.pen?.length>0||snapshot?.heldPet||snapshot?.reserve?.length>0||
    snapshot?.unlockedZones?.some(zone=>zone!=='moon')||economy?.balance>0||economy?.pendingCoins>0||
    progression?.distance>0||progression?.telescopeLevel>1||progression?.shootingLevel>1);
}
function isPet(value) {
  return value!==null&&typeof value==='object'&&typeof value.id==='string'&&value.id.length>0;
}

export function createTutorialController({
  storage, snapshot=null, discardInherited=false, protectExisting=false,
}={}) {
  let saved=null,marsTime=0;
  if(!discardInherited){
    try { saved=fromStorage(storage?.read()); } catch { /* Optional storage. */ }
  }
  let state=protectExisting?record('complete'):saved??(hasPlayed(snapshot)?record('complete'):record('active','telescope'));

  function persist(){
    try { storage?.write(JSON.stringify(state)); } catch { /* Work in memory if storage is unavailable. */ }
  }
  function set(status,step=null,replay=false){
    state=record(status,step,replay);persist();
  }
  function showMars(){
    marsTime=MARS_HINT_VISIBLE_MS;
    // Completion is durable right away, not dependent on a later trip or
    // on whether the fourth card can be seen before the page is closed.
    set('complete');
  }
  if(state.status==='active'&&!state.replay){
    if(snapshot?.unlockedZones?.includes('mars'))set('complete');
    else if(ownsAUsefulPen(snapshot))showMars();
    else if(snapshot?.total>0&&state.step!=='pen')set('active','pen');
    else if(state.step==='pen'&&snapshot?.total===0)set('active','telescope');
  }
  if(discardInherited)persist();

  function telescopeOpened(){
    if(state.status!=='active'||state.step!=='telescope')return false;
    set('active','catch',state.replay);return true;
  }
  function petCaught(pet){
    if(state.status!=='active'||state.step!=='catch'||!isPet(pet))return false;
    set('active','pen',state.replay);return true;
  }
  function petPlaced(result,after){
    if(state.status!=='active'||state.step!=='pen'||result?.status!=='placed'||!isPet(result.pet)||
        !ownsAUsefulPen(after)||!after.pen.some(pet=>pet?.id===result.pet.id))return false;
    showMars();return true;
  }
  function marsOpened(){
    if(state.status!=='active'&&marsTime<=0)return false;
    marsTime=0;
    if(state.status==='active')set('complete');
    return true;
  }
  function replay(){
    marsTime=0;
    set('active','telescope',true);
  }
  function dismiss(){
    if(marsTime>0){marsTime=0;return;}
    if(state.status==='active')set('skipped');
  }
  function adoptImportedSave(imported){
    marsTime=0;
    if(state.status!=='active')return;
    if(hasPlayed(imported))set('complete');
    else set('active','telescope',state.replay);
  }
  function advanceVisible(activeMs){
    if(marsTime>0&&Number.isFinite(activeMs)&&activeMs>0)marsTime=Math.max(0,marsTime-Math.min(activeMs,250));
  }
  return Object.freeze({
    getStep:()=>marsTime>0?'mars':state.step, telescopeOpened,petCaught,petPlaced,marsOpened,replay,dismiss,
    adoptImportedSave,advanceVisible,
  });
}
