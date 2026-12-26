import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { createWorld, RANCH_PENS, RANCH_SHOOTING_STATIONS } from './world.js';
import { SHOOTING_GEOMETRY } from './shooting-model.js';
import { MOVEMENT } from './online/room.mjs';

test('five 14 × 16.5 pens, their open training pads and the telescope stay accessible', () => {
  const context = new Proxy({}, { get: (_, property) => property === 'createRadialGradient' ? () => ({addColorStop(){}}) : () => {} });
  const documentBefore = globalThis.document;
  globalThis.document = {createElement: () => ({getContext: () => context})};
  let world;
  try { world = createWorld(new Scene()); }
  finally { globalThis.document = documentBefore; }
  assert.equal(world.shootingStations.length, 5);
  assert.equal(world.pen.capacity, 8);
  assert.equal(world.pen.contains(new Vector3(0,0,-18.5)), true);
  assert.equal(world.pen.contains(new Vector3(0,0,-19.6)), false);
  const radius = .39;
  const inside = (x,z,box) => x > box.minX-radius && x < box.maxX+radius && z > box.minZ-radius && z < box.maxZ+radius;
  const blocked = (x,z) => world.boxes.some(box=>inside(x,z,box));
  const routeClear = (ax,az,bx,bz) => {
    const steps = Math.max(1,Math.ceil(Math.hypot(ax-bx,az-bz)/.1));
    for (let i=0;i<=steps;i++) {
      const x=ax+(bx-ax)*i/steps,z=az+(bz-az)*i/steps;
      assert.ok(!blocked(x,z), 'obstructed at '+x+', '+z);
      assert.ok(x>=MOVEMENT.minX&&x<=MOVEMENT.maxX&&z>=MOVEMENT.minZ&&z<=MOVEMENT.maxZ);
    }
  };
  const handles=world.shootingStations.map(s=>s.target);
  for (const [index, pen] of RANCH_PENS.entries()) {
    const station = world.shootingStations[index];
    const layout = RANCH_SHOOTING_STATIONS[index];
    assert.equal(station.id, pen.id);
    assert.equal(pen.width,14);
    assert.equal(pen.front-pen.rear,16.5);
    assert.deepEqual(station.spot.toArray(),[layout.x,SHOOTING_GEOMETRY.padTop,layout.z]);
    const stand=station.root.getObjectByName('mannequin-stand').getWorldPosition(new Vector3());
    assert.ok(Math.abs(stand.z-2.10)<1e-9,'mannequin did not move toward the pen');
    assert.ok(Math.abs(station.spot.z-stand.z-3.55)<1e-9,'player stands 3.55 units from mannequin');
    assert.ok(station.spot.z-stand.z>2.4*1.45,'distance visibly exceeds the prior 2.4 units');
    assert.ok(blocked(station.x,station.z+SHOOTING_GEOMETRY.targetZ),'actual mannequin is solid');
    assert.ok(station.root.getObjectByName('training-pad-'+station.id+'-tile'));
    // Every pen gate connects to its own clear mat and the same telescope avenue.
    routeClear(pen.x,-17.5,pen.x,7.5);
    routeClear(pen.x,7.5,station.x,7.5);
    routeClear(station.x,7.5,station.spot.x,station.spot.z);
    routeClear(station.x-1.42,station.spot.z,station.x+1.42,station.spot.z);
    routeClear(station.x,7.5,0,7.5);
  }
  routeClear(0,7.5,0,12.6);
  for(const tier of [5,87,174]){
    world.setShootingLevel(tier);
    world.shootingStations.forEach((s,i)=>{
      assert.equal(s.level,tier);
      assert.equal(s.target,handles[i]);
      assert.equal(s.root.userData.rank,tier);
      assert.equal(s.root.userData.stage,(tier-1)%3+1);
      assert.equal(blocked(s.x,s.z),false);
    });
  }
});
