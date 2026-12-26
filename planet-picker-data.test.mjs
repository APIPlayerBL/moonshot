import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planetPickerGroups, planetAccess, calibrationText } from './planet-picker-data.js';
import { EXO_SYSTEMS } from './exo-catalog.js';
import { ALL_PROGRESSION_ORDER, NAVIGABLE_PROGRESSION_ORDER } from './solar-system.js';
import { zoneRequirements, exoResearchRequirement, MAX_TELESCOPE_LEVEL } from './ranch-economy.js';

test('planet picker uses all catalog systems and preserves locked planet progression', () => {
  const groups = planetPickerGroups('moon', ['moon'], {telescopeLevel:1,distance:0});
  assert.equal(groups.length, EXO_SYSTEMS.length + 1);
  assert.deepEqual(groups[0].planets.map(p => p.id), NAVIGABLE_PROGRESSION_ORDER);
  const byId = Object.fromEntries(groups[0].planets.map(p => [p.id, p]));
  assert.equal(byId.moon.selectable, false);
  assert.equal(byId.earth, undefined);
  assert.deepEqual(byId.mars.required, zoneRequirements('mars'));
  assert.equal(byId.mars.selectable, true);
  assert.equal(byId.mars.status, 'Нужны улучшения');
  assert.equal(byId.neptune.status, 'Закрыта');
  const exos = groups.slice(1).flatMap(group => group.planets);
  assert.equal(exos.length, 50);
  assert.ok(exos.every(planet => !planet.selectable && planet.status === 'После Нептуна'));
});

test('only the next planet opens at the exact telescope and distance thresholds', () => {
  const {telescopeLevel, distance} = zoneRequirements('mars');
  assert.equal(telescopeLevel, 3);
  const mars = progression => planetPickerGroups('moon', ['moon'], progression)[0].planets.find(p => p.id === 'mars');
  assert.equal(mars({telescopeLevel, distance:distance-1}).status, 'Нужны улучшения');
  assert.equal(mars({telescopeLevel:telescopeLevel-1, distance}).status, 'Нужны улучшения');
  assert.equal(mars({telescopeLevel, distance}).status, 'Можно открыть');
  assert.equal(planetPickerGroups('moon',['moon'],zoneRequirements('neptune'))[0].planets.at(-1).status, 'Закрыта');
});

test('Neptune allows previews while exoplanets still have individual requirements', () => {
  const groups = planetPickerGroups('neptune', NAVIGABLE_PROGRESSION_ORDER, zoneRequirements('neptune'));
  const exos = groups.slice(1).flatMap(group => group.planets);
  assert.ok(exos.every(planet => planet.selectable && planet.required.telescopeLevel > 8));
  assert.equal(exos[0].status, 'Нужна калибровка');
  assert.equal(exos.at(-1).required.telescopeLevel, MAX_TELESCOPE_LEVEL - 3);
  assert.equal(new Set(exos.map(planet => planet.required.telescopeLevel)).size, 50);
  assert.equal(new Set(exos.map(planet => planet.required.distance)).size, 50);
});

test('next EXO reflects only its own frontier, points, and required distance', () => {
  const id = ALL_PROGRESSION_ORDER[NAVIGABLE_PROGRESSION_ORDER.length];
  const next = ALL_PROGRESSION_ORDER[NAVIGABLE_PROGRESSION_ORDER.length+1];
  const goal = zoneRequirements(id), required = exoResearchRequirement(id);
  const p = progress => planetAccess(id,NAVIGABLE_PROGRESSION_ORDER,progress);
  const lower = p({...goal,research:required-1});
  assert.equal(lower.state,'insufficient');
  assert.deepEqual(lower.calibration,{source:'neptune',points:required-1,required});
  assert.match(calibrationText(lower.calibration),/Нептун/);
  assert.equal(p({...goal,research:required}).state,'available');
  assert.equal(p({...goal,research:required,distance:goal.distance-1}).state,'insufficient');
  const later = planetAccess(next,NAVIGABLE_PROGRESSION_ORDER,{...goal,research:required});
  assert.equal(later.state,'prerequisite');
  assert.equal(later.calibration.points,0);
  assert.equal(later.calibration.source,id);
});

test('fully unlocked catalog allows all exoplanet routes except current planet', () => {
  const current = EXO_SYSTEMS[0].planets[0];
  const groups = planetPickerGroups(current, ALL_PROGRESSION_ORDER, zoneRequirements(ALL_PROGRESSION_ORDER.at(-1)));
  assert.ok(groups[0].planets.every(planet => planet.id !== 'moon'));
  const exos = groups.slice(1).flatMap(group => group.planets);
  assert.ok(exos.every(planet => planet.selectable === (planet.id !== current)));
  assert.ok(exos.every(planet => planet.required === undefined));
});
