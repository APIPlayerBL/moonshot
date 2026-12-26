import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { PLAYER_MOVE_SPEED, MAX_MOTION_SAMPLE_MS, MAX_MOTION_SAMPLE_MM } from '../motion-config.js';

export const MOVEMENT = Object.freeze({ minX:-38.61, maxX:38.61, minZ:-19.61, maxZ:16.61, speed:PLAYER_MOVE_SPEED, maxSampleMs:MAX_MOTION_SAMPLE_MS });
export const ROOM_CAPACITY = 5;
export const ROOM_LIMIT = 64;
export const ACTIVE_TTL_MS = 8_000;
export const RECONNECT_LEASE_MS = 40_000;

const SPAWNS = [0,1.8,-1.8,3.6,-3.6];
const MIN_INTENT_INTERVAL_MS = 30;
const MIN_RESUME_INTERVAL_MS = 250;
const RESUME_REPLAY_LIMIT = 16;
const SECRET = /^[A-Za-z0-9_-]{16,128}$/;
const NONCE = /^[A-Za-z0-9_-]{20,80}$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const keysMatch = (value,names) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value,key));
const validSecret = token => typeof token === 'string' && SECRET.test(token);
const validNonce = value => typeof value === 'string' && NONCE.test(value);
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const rounded = value => Math.round(value*1000)/1000;
const fail = (status,error) => ({status,body:{error}});
const defaultSecret = () => randomBytes(32).toString('base64url');

export function createRoomService({
  now = () => performance.now(), activeTtlMs = ACTIVE_TTL_MS, leaseMs = RECONNECT_LEASE_MS, maxRooms = ROOM_LIMIT,
  choose = randomInt, makeId = randomUUID, makeToken = defaultSecret,
} = {}) {
  if (!Number.isSafeInteger(activeTtlMs) || activeTtlMs < 1 ||
      !Number.isSafeInteger(leaseMs) || leaseMs <= activeTtlMs || leaseMs > 300_000 ||
      !Number.isSafeInteger(maxRooms) || maxRooms < 1 || maxRooms > ROOM_LIMIT) {
    throw new RangeError('Invalid room service limits');
  }
  const rooms = new Map(), activeIds = new Set(), access = new Map(), resumes = new Map(), joins = new Map();
  const joinLimit = maxRooms * ROOM_CAPACITY * 3 + 64;
  let clock = 0;
  function clockNow() {
    const stamp = now();
    if (Number.isFinite(stamp)) clock = Math.max(clock,stamp);
    return clock;
  }
  function allocate(factory,format,has) {
    for (let attempt=0; attempt<4; attempt++) {
      const value = factory();
      if (typeof value === 'string' && format.test(value) && !has(value)) return value;
    }
    return null;
  }
  function privateToken(other) {
    return allocate(makeToken,SECRET,value => value === other || access.has(value) || resumes.has(value));
  }
  function remove(peer,stamp) {
    const {room} = peer;
    if (peer.active) room.tick++;
    peer.active = false;
    room.members.delete(peer.slot);
    activeIds.delete(peer.id);
    access.delete(peer.token);
    resumes.delete(peer.resumeToken);
    // A delayed join retry after explicit exit cannot silently allocate a new seat.
    joins.set(peer.joinNonce,{peer:null,until:stamp+leaseMs});
    if (room.members.size === 0) {
      rooms.delete(room.id);
      activeIds.delete(room.id);
    }
  }
  function prune(stamp = clockNow()) {
    for (const {members} of rooms.values()) for (const peer of members.values()) {
      if (stamp >= peer.leaseUntil) remove(peer,stamp);
      else if (peer.active && stamp-peer.lastSeen >= activeTtlMs) {
        peer.active = false;
        peer.room.tick++;
      }
    }
    for (const [nonce,entry] of joins) if (entry.peer === null && stamp >= entry.until) joins.delete(nonce);
  }
  function touch(peer,stamp) {
    if (!peer.active) {
      peer.active = true;
      peer.room.tick++;
    }
    peer.lastSeen = stamp;
    peer.leaseUntil = stamp+leaseMs;
  }
  function snapshot(peer) {
    const {room} = peer;
    return {
      roomId:room.id, selfId:peer.id, tick:room.tick,
      peers:[...room.members.values()].filter(p=>p.active).sort((a,b)=>a.slot-b.slot).map(p=>({
        id:p.id, label:'Игрок '+p.slot, colorSlot:p.slot,
        x:rounded(p.x), y:0, z:rounded(p.z), yaw:rounded(p.yaw),
      })),
    };
  }
  function privateSnapshot(peer,status) {
    return {status,body:{...snapshot(peer),token:peer.token,resumeToken:peer.resumeToken}};
  }
  function eligibleRoom() {
    let count = -1;
    let candidates = [];
    for (const room of rooms.values()) {
      const size = room.members.size;
      if (size >= ROOM_CAPACITY || size < count) continue;
      if (size > count) { count=size; candidates=[]; }
      candidates.push(room);
    }
    if (!candidates.length) return null;
    return candidates.length === 1 ? candidates[0] : candidates[choose(candidates.length)] ?? candidates[0];
  }
  function join(input) {
    if (!keysMatch(input,['requestId']) || !validNonce(input.requestId)) return fail(400,'invalid-join');
    const stamp = clockNow();
    prune(stamp);
    const previous = joins.get(input.requestId);
    if (previous !== undefined) {
      if (!previous.peer) return fail(410,'join-expired');
      if (previous.peer.hasResumed) return fail(409,'join-superseded');
      touch(previous.peer,stamp);
      return privateSnapshot(previous.peer,200);
    }
    if (joins.size >= joinLimit) return fail(503,'room-capacity');
    let room = eligibleRoom();
    if (!room && rooms.size >= maxRooms) return fail(503,'room-capacity');
    const fresh = room === null;
    const roomId = room?.id ?? allocate(makeId,ID,value=>activeIds.has(value));
    const id = allocate(makeId,ID,value=>value === roomId || activeIds.has(value));
    const token = privateToken();
    const resumeToken = privateToken(token);
    if (!roomId || !id || !token || !resumeToken) return fail(503,'identity-unavailable');
    if (fresh) {
      room = {id:roomId,tick:0,members:new Map()};
      rooms.set(roomId,room);
      activeIds.add(roomId);
    }
    const slot = SPAWNS.findIndex((_,i)=>!room.members.has(i+1))+1;
    const peer = {
      id,room,slot,x:SPAWNS[slot-1],z:-2,yaw:Math.PI,seq:0,lastIntent:stamp,lastMovement:null,
      token,resumeToken,joinNonce:input.requestId,active:true,lastSeen:stamp,leaseUntil:stamp+leaseMs,
      hasResumed:false,lastResumeId:null,lastResumeAt:-Infinity,resumeAttempts:new Map(),
    };
    room.members.set(slot,peer);
    activeIds.add(id);
    access.set(token,peer);
    resumes.set(resumeToken,peer);
    joins.set(input.requestId,{peer});
    room.tick++;
    return privateSnapshot(peer,201);
  }
  function resume(input) {
    if (!keysMatch(input,['requestId','resumeToken']) || !validNonce(input.requestId) || !validSecret(input.resumeToken)) return fail(400,'invalid-resume');
    const stamp = clockNow();
    prune(stamp);
    const peer = resumes.get(input.resumeToken);
    if (!peer) return fail(401,'session-ended');
    if (input.requestId === peer.lastResumeId) {
      touch(peer,stamp);
      return privateSnapshot(peer,200);
    }
    for (const [nonce,seen] of peer.resumeAttempts) if (stamp-seen >= leaseMs) peer.resumeAttempts.delete(nonce);
    if (peer.resumeAttempts.has(input.requestId)) return fail(409,'stale-resume');
    if (stamp-peer.lastResumeAt < MIN_RESUME_INTERVAL_MS || peer.resumeAttempts.size >= RESUME_REPLAY_LIMIT) return fail(429,'slow-down');
    const token = privateToken();
    if (!token) return fail(503,'identity-unavailable');
    access.delete(peer.token);
    access.set(token,peer);
    peer.token = token;
    peer.hasResumed = true;
    peer.lastResumeId = input.requestId;
    peer.lastResumeAt = stamp;
    peer.resumeAttempts.set(input.requestId,stamp);
    peer.seq = 0;
    peer.lastMovement = null;
    peer.lastIntent = stamp;
    touch(peer,stamp);
    return privateSnapshot(peer,200);
  }
  function intent(input) {
    if (!keysMatch(input,['token','seq','dx','dz']) || !validSecret(input.token) ||
        !Number.isSafeInteger(input.seq) || input.seq <= 0 ||
        !Number.isInteger(input.dx) || !Number.isInteger(input.dz) ||
        Math.hypot(input.dx,input.dz) > MAX_MOTION_SAMPLE_MM) return fail(400,'invalid-intent');
    const stamp = clockNow();
    prune(stamp);
    const peer = access.get(input.token);
    if (!peer?.active) return fail(401,'session-ended');
    const {seq,dx,dz} = input;
    if (seq <= peer.seq) {
      const last = peer.lastMovement;
      if (seq === peer.seq && dx === last?.dx && dz === last?.dz) return {status:200,body:snapshot(peer)};
      return fail(409,'stale-intent');
    }
    const elapsed = stamp-peer.lastIntent;
    if (peer.seq !== 0 && elapsed < MIN_INTENT_INTERVAL_MS) return fail(429,'slow-down');
    peer.seq = seq;
    peer.lastIntent = stamp;
    peer.lastMovement = {dx,dz};
    touch(peer,stamp);
    const length = Math.hypot(dx,dz)/1000;
    if (length > 0) {
      const rateCap = MOVEMENT.speed*Math.min(elapsed,MOVEMENT.maxSampleMs)/1000;
      const scale = Math.min(1,rateCap/length)/1000;
      const x = clamp(peer.x+dx*scale,MOVEMENT.minX,MOVEMENT.maxX);
      const z = clamp(peer.z+dz*scale,MOVEMENT.minZ,MOVEMENT.maxZ);
      if (x !== peer.x || z !== peer.z) {
        peer.yaw = Math.atan2(peer.x-x,peer.z-z);
        peer.x=x;peer.z=z;
      }
    }
    peer.room.tick++;
    return {status:200,body:snapshot(peer)};
  }
  function leave(input) {
    const viaAccess = keysMatch(input,['token']) && validSecret(input.token);
    const viaResume = keysMatch(input,['resumeToken']) && validSecret(input.resumeToken);
    if (!viaAccess && !viaResume) return fail(400,'invalid-leave');
    const stamp = clockNow();
    prune(stamp);
    const peer = viaAccess ? access.get(input.token) : resumes.get(input.resumeToken);
    if (peer) remove(peer,stamp);
    return {status:204};
  }
  return Object.freeze({join,resume,intent,leave,prune});
}
