import assert from 'node:assert/strict';
import test from 'node:test';
import { createYandexLifecycle } from './yandex.js';

function setup() {
  const calls = [], tag = new EventTarget(), inventory = {open:false};
  const doc = Object.assign(new EventTarget(), {
    focus:true, visibilityState:'visible', hasFocus(){return this.focus;},
    getElementById(id){return id==='moonshot-yandex-sdk' ? tag : id==='inventoryDialog' ? inventory : null;},
  });
  const win = new EventTarget();
  const sdk = { features:{
    LoadingAPI:{ready(){calls.push('ready');}},
    GameplayAPI:{start(){calls.push('start');},stop(){calls.push('stop');}},
  }};
  return {calls, tag, inventory, doc, win, sdk};
}
const settle = () => new Promise(resolve => setImmediate(resolve));
test('SDK ready requires successful render and initialized SDK; active gameplay is balanced', async () => {
  const {calls,tag,inventory,doc,win,sdk}=setup();
  const lifecycle=createYandexLifecycle({win,doc});
  lifecycle.frame();
  assert.deepEqual(calls,[]);
  win.YaGames={init:async()=>sdk}; tag.dispatchEvent(new Event('load')); await settle();
  assert.deepEqual(calls,['ready','start']);
  lifecycle.frame(); lifecycle.frame();
  inventory.open=true; lifecycle.frame();
  inventory.open=false; lifecycle.frame();
  doc.focus=false; win.dispatchEvent(new Event('blur')); lifecycle.frame();
  doc.focus=true; win.dispatchEvent(new Event('focus'));
  doc.visibilityState='hidden'; doc.dispatchEvent(new Event('visibilitychange'));
  lifecycle.dispose(); lifecycle.frame();
  assert.deepEqual(calls,['ready','start','stop','start','stop','start','stop']);
});
test('already initialized SDK cannot mark readiness before first render; absent or failed sdk is safe', async () => {
  const setupA=setup();
  setupA.win.YaGames={init:async()=>setupA.sdk};
  const lifecycleA=createYandexLifecycle(setupA); await settle();
  assert.deepEqual(setupA.calls,[]);
  lifecycleA.frame(); lifecycleA.dispose();
  assert.deepEqual(setupA.calls,['ready','start','stop']);
  const setupB=setup();
  const lifecycleB=createYandexLifecycle(setupB);
  lifecycleB.frame(); assert.deepEqual(setupB.calls,[]);
  setupB.win.YaGames={init:async()=>{throw Error('offline');}};
  setupB.tag.dispatchEvent(new Event('load')); await settle();
  lifecycleB.frame(); lifecycleB.dispose();
  assert.deepEqual(setupB.calls,[]);
});


test('SDK startup ad pauses real gameplay before Ready and never resumes through another open menu', async () => {
  const {calls, tag, inventory, doc, win, sdk} = setup();
  const subscribers = new Map(), paused = [];
  sdk.on = (event, listener) => subscribers.set(event, listener);
  sdk.off = (event, listener) => { if (subscribers.get(event) === listener) subscribers.delete(event); };
  win.YaGames = { init: async () => sdk };
  const game = createYandexLifecycle({win,doc,updatePause:value=>paused.push(value)});
  tag.dispatchEvent(new Event('load'));
  await settle();
  const pause = subscribers.get('game_api_pause'), resume = subscribers.get('game_api_resume');
  assert.equal(typeof pause,'function');
  assert.equal(typeof resume,'function');
  pause();
  pause();
  assert.deepEqual(paused,[true]);
  game.frame();
  assert.deepEqual(calls,['ready']);
  inventory.open = true;
  resume();
  assert.deepEqual(paused,[true,false]);
  assert.deepEqual(calls,['ready']);
  inventory.open = false;
  game.frame();
  assert.deepEqual(calls,['ready','start']);
  pause();
  assert.deepEqual(calls,['ready','start','stop']);
  game.dispose();
  assert.deepEqual(paused,[true,false,true,false]);
  resume();
  assert.equal(subscribers.size,0);
  assert.deepEqual(calls,['ready','start','stop']);
});


test('SDK ad resume does not release an in-flight checkout or double-count pause', async () => {
  const { calls, doc, win, sdk }=setup();
  const events=new Map(), pause=[], sessions=[];
  sdk.on=(name,cb)=>events.set(name,cb);
  sdk.off=name=>events.delete(name);
  win.YaGames={init:async()=>sdk};
  let hooks;
  const game=createYandexLifecycle({win,doc,updatePause:value=>pause.push(value),createSession(value){
    hooks=value;
    return {
      initialize(value){assert.equal(value,sdk);sessions.push('initialized');},
      refresh(){sessions.push('refreshed');},
      dispose(){sessions.push('disposed');},
    };
  }});
  await settle();
  game.frame();
  assert.equal(hooks.canInteract(),true);
  hooks.setPaused(true);
  events.get('game_api_pause')();
  assert.equal(hooks.canInteract(),false);
  events.get('game_api_resume')();
  assert.equal(hooks.canInteract(),true);
  assert.deepEqual(pause,[true]);
  assert.deepEqual(calls,['ready','start','stop']);
  hooks.setPaused(false);
  assert.deepEqual(pause,[true,false]);
  assert.deepEqual(calls,['ready','start','stop','start']);
  doc.visibilityState='hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(hooks.canInteract(),false);
  doc.visibilityState='visible';
  doc.dispatchEvent(new Event('visibilitychange'));
  game.dispose();
  assert.equal(events.size,0);
  assert.equal(hooks.canInteract(),false);
  assert.equal(sessions[0],'initialized');
  assert.equal(sessions.at(-1),'disposed');
  assert.ok(sessions.filter(entry=>entry==='refreshed').length>=1);
});

test('missing async SDK marks review store unavailable without blocking a rendered frame', async () => {
  const {tag, doc, win} = setup();
  const states=[];
  const game=createYandexLifecycle({doc,win,createSession(){ return {
    markUnavailable(){states.push('unavailable');},
    dispose(){states.push('disposed');},
  }; }});
  game.frame();
  tag.dispatchEvent(new Event('error'));
  assert.deepEqual(states,['unavailable']);
  game.dispose();
  assert.deepEqual(states,['unavailable','disposed']);
});
