import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShootingClock } from './shooting-clock.js';

test('one shot per active second, independent of frame rate or round length', () => {
  const clock = createShootingClock(125);
  assert.equal(clock.step(1124), 0);
  assert.equal(clock.step(1125), 1);
  assert.equal(clock.step(1126), 0);
  assert.equal(clock.step(121125), 120);
  assert.equal(clock.step(121125), 0);
});

test('hidden time does not accumulate or trigger a volley on return', () => {
  const clock = createShootingClock(0);
  assert.equal(clock.step(800), 0);
  clock.setVisible(false, 800);
  assert.equal(clock.step(51000), 0);
  clock.setVisible(true, 51000);
  assert.equal(clock.step(51001), 0);
  assert.equal(clock.step(51200), 1);
});
