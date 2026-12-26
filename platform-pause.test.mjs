import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlatformPauseState } from './platform-pause.js';

test('platform pause freezes gameplay time, emits only transitions and never catches up', () => {
  let now=1000;
  const clock=createPlatformPauseState({now:()=>now});
  const changes=[];
  const unsubscribe=clock.subscribe(paused=>changes.push([paused,clock.time()]));
  assert.equal(clock.isPaused(),false);
  assert.equal(clock.time(),1000);
  clock.setPaused(true);
  clock.setPaused(true);
  now=31000;
  assert.equal(clock.time(),1000);
  clock.setPaused(false);
  assert.equal(clock.time(),1000);
  now+=125;
  assert.equal(clock.time(),1125);
  assert.deepEqual(changes,[[true,1000],[false,1000]]);
  unsubscribe();
  clock.setPaused(true);
  assert.equal(changes.length,2);
});
