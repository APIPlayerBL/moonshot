import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoomService, ROOM_CAPACITY, ACTIVE_TTL_MS, RECONNECT_LEASE_MS, MOVEMENT } from './room.mjs';
import { INTENT_LIMIT, makeMotionSample } from './transport.js';
import { PLAYER_MOVE_SPEED, MAX_MOTION_SAMPLE_MS, MAX_MOTION_SAMPLE_MM } from '../motion-config.js';

const nonce = value => 'confirmed-session-'.padEnd(24,'_')+value;
const own = result => result.body.peers.find(p=>p.id===result.body.selfId);
const join = (service,key) => service.join({requestId:nonce(key)});
const intent = (service,session,seq,dx=0,dz=0) => service.intent({token:session.body.token,seq,dx,dz});
const resume = (service,session,key) => service.resume({requestId:nonce(key),resumeToken:session.body.resumeToken});
const leave = (service,session) => service.leave({resumeToken:session.body.resumeToken});
function fixture(options = {}) {
  let time=0;
  return {service:createRoomService({now:()=>time,...options}),tick(ms=100){time+=ms;}};
}

test('eleven principals form independent 5/5/1 rooms without any public credentials',()=>{
  const {service,tick}=fixture();
  const sessions=Array.from({length:11},(_,i)=>join(service,i));
  assert.ok(sessions.every(result=>result.status===201));
  assert.equal(ROOM_CAPACITY,5);
  assert.equal(new Set(sessions.map(s=>s.body.selfId)).size,11);
  assert.equal(new Set(sessions.map(s=>s.body.token)).size,11);
  assert.equal(new Set(sessions.map(s=>s.body.resumeToken)).size,11);
  const groups = new Map();
  for (const {body} of sessions) groups.set(body.roomId,[...groups.get(body.roomId)??[],body.selfId]);
  assert.deepEqual([...groups.values()].map(ids=>ids.length),[5,5,1]);
  tick();
  for (const session of sessions) {
    const {status,body}=intent(service,session,1);
    assert.equal(status,200);
    assert.equal(body.roomId,session.body.roomId);
    assert.deepEqual(body.peers.map(p=>p.id),groups.get(body.roomId));
    assert.deepEqual(Object.keys(body),['roomId','selfId','tick','peers']);
    for (const [index,p] of body.peers.entries()) {
      assert.deepEqual(Object.keys(p),['id','label','colorSlot','x','y','z','yaw']);
      assert.equal(p.label,'Игрок '+(index+1));
      assert.equal(p.colorSlot,index+1);
    }
  }
  assert.equal(service.join({requestId:nonce('extra'),roomId:sessions[0].body.roomId}).status,400);
  assert.equal(service.intent({token:sessions[0].body.token,seq:2,dx:0,dz:0,roomId:sessions[5].body.roomId}).status,400);
});

test('matchmaking fills the highest reserved occupancy and randomizes only equal candidates',()=>{
  const draws=[];
  const {service}=fixture({choose:count=>{draws.push(count);return count-1;}});
  const sessions=Array.from({length:10},(_,i)=>join(service,i));
  const first=sessions[0].body.roomId, second=sessions[5].body.roomId;
  assert.notEqual(first,second);
  assert.deepEqual(draws,[]);
  for (const i of [1,6]) assert.equal(leave(service,sessions[i]).status,204);
  const equal=join(service,'equal');
  assert.equal(equal.body.roomId,second);
  assert.equal(own(equal).colorSlot,2);
  assert.deepEqual(draws,[2]);
  assert.equal(leave(service,sessions[2]).status,204); // first 3, second 5
  assert.equal(leave(service,sessions[7]).status,204); // first 3, second 4
  assert.equal(join(service,'more-full').body.roomId,second);
  assert.deepEqual(draws,[2]);
});

test('movement is bounded, exact duplicate samples cannot apply twice, and peer pose is server-owned',()=>{
  const {service,tick}=fixture();
  const a=join(service,'a'),b=join(service,'b');
  assert.equal(intent(service,a,1,MAX_MOTION_SAMPLE_MM+1).status,400);
  assert.equal(intent(service,a,1,MAX_MOTION_SAMPLE_MM,MAX_MOTION_SAMPLE_MM).status,400);
  assert.equal(service.intent({token:a.body.token,seq:1,dx:1,dz:1,x:4}).status,400);
  tick();
  const mm=Math.floor(MAX_MOTION_SAMPLE_MM/Math.sqrt(2));
  const moved=intent(service,a,1,mm,mm);
  assert.equal(moved.status,200);
  assert.ok(Math.abs(Math.hypot(own(moved).x-own(a).x,own(moved).z-own(a).z)-PLAYER_MOVE_SPEED*.1)<=.001);
  assert.deepEqual(own(intent(service,a,1,mm,mm)),own(moved));
  assert.equal(intent(service,a,1,0,0).status,409);
  assert.equal(intent(service,a,2,0,0).status,429);
  tick();
  const observer=intent(service,b,1);
  assert.deepEqual(observer.body.peers.find(p=>p.id===a.body.selfId),own(moved));
  let last;
  for(let seq=2;seq<=100;seq++){
    tick(200);
    last=intent(service,a,seq,mm,mm);
    assert.equal(last.status,200);
  }
  assert.equal(own(last).x,MOVEMENT.maxX);
  assert.equal(own(last).z,MOVEMENT.maxZ);
});

test('heartbeat expiry hides a peer, holds its slot, and private resume is atomic and idempotent',()=>{
  const {service,tick}=fixture({maxRooms:1});
  const members=Array.from({length:5},(_,i)=>join(service,i));
  const a=members[0],observer=members[1];
  tick(100);
  const moved=intent(service,a,1,450,0);
  assert.equal(moved.status,200);
  tick(ACTIVE_TTL_MS-1);
  assert.equal(intent(service,observer,1).status,401);
  assert.equal(intent(service,a,2).status,200);
  tick(ACTIVE_TTL_MS);
  assert.equal(intent(service,a,3).status,401);
  assert.equal(join(service,'waiter').status,503,'expired heartbeat is not a released lease');
  const first=resume(service,a,'rejoin-1');
  assert.equal(first.status,200);
  assert.equal(first.body.selfId,a.body.selfId);
  assert.equal(first.body.roomId,a.body.roomId);
  assert.ok(first.body.token!==a.body.token);
  assert.ok(first.body.resumeToken===a.body.resumeToken);
  assert.deepEqual(own(first),own(moved));
  const replay=resume(service,a,'rejoin-1');
  assert.ok(replay.body.token===first.body.token);
  assert.equal(intent(service,a,1).status,401);
  tick(250);
  const next=resume(service,a,'rejoin-2');
  assert.equal(next.status,200);
  assert.ok(next.body.token!==first.body.token);
  assert.equal(resume(service,a,'rejoin-1').status,409);
  assert.equal(join(service,0).status,409);
  tick(100);
  const secondMove=intent(service,next,1,500,0);
  assert.equal(secondMove.status,200);
  const secondReplay=resume(service,a,'rejoin-2');
  assert.ok(secondReplay.body.token===next.body.token);
  assert.equal(intent(service,next,1,0,0).status,409,'same resume retry did not reset the accepted sequence');
  assert.equal(leave(service,a).status,204);
  assert.equal(leave(service,a).status,204);
  assert.equal(resume(service,a,'after-leave').status,401);
  assert.equal(join(service,0).status,410);
  const replacement=join(service,'fresh-replacement');
  assert.equal(replacement.status,201);
  assert.equal(replacement.body.roomId,a.body.roomId);
  assert.equal(own(replacement).colorSlot,1);
});

test('lost join acknowledgment keeps one seat; expired leases remove the empty room',()=>{
  const {service,tick}=fixture({maxRooms:1});
  const a=join(service,'initial'), replay=join(service,'initial');
  assert.equal(replay.status,200);
  assert.equal(replay.body.selfId,a.body.selfId);
  assert.ok(replay.body.token===a.body.token);
  assert.equal(replay.body.peers.length,1);
  const b=join(service,'other');
  assert.equal(own(b).colorSlot,2);
  tick(RECONNECT_LEASE_MS);
  service.prune();
  assert.equal(resume(service,a,'too-late').status,401);
  assert.equal(join(service,'initial').status,410);
  const fresh=join(service,'brand-new');
  assert.equal(fresh.status,201);
  assert.notEqual(fresh.body.roomId,a.body.roomId);
  assert.equal(own(fresh).colorSlot,1);
});

test('player speed, local sampler and authoritative elapsed cap share one motion configuration',()=>{
  assert.equal(PLAYER_MOVE_SPEED,7.2);
  assert.equal(MAX_MOTION_SAMPLE_MS,200);
  assert.equal(INTENT_LIMIT,1440);
  assert.equal(MOVEMENT.speed,PLAYER_MOVE_SPEED);
  assert.equal(MOVEMENT.maxSampleMs,MAX_MOTION_SAMPLE_MS);
  assert.deepEqual(makeMotionSample({x:0,z:0},{x:2,z:0}),{dx:MAX_MOTION_SAMPLE_MM,dz:0});
  assert.deepEqual(makeMotionSample({x:0,z:0},{x:.72,z:0}),{dx:720,dz:0});
  const {service,tick}=fixture();
  const a=join(service,'bound');
  tick(1000);
  assert.equal(own(intent(service,a,1,MAX_MOTION_SAMPLE_MM)).x-own(a).x,MAX_MOTION_SAMPLE_MM/1000);
});
