import { MAX_MOTION_SAMPLE_MM } from '../motion-config.js';

export const INTENT_LIMIT = MAX_MOTION_SAMPLE_MM;
export const ROOM_CAPACITY = 5;
const MAX_BODY_BYTES = 32_768;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN = /^[A-Za-z0-9_-]{16,128}$/;
const REQUEST_ID = /^[A-Za-z0-9_-]{20,80}$/;
const isMatch = (value, pattern) => typeof value === 'string' && pattern.test(value);
export const isRoomCredential = value => isMatch(value,TOKEN);
export const isRoomRequestId = value => isMatch(value,REQUEST_ID);

export function makeRoomRequestId() {
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto?.getRandomValues !== 'function') throw new Error('Room identity unavailable');
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
}

function validPeer(peer) {
  return peer && isMatch(peer.id,ID) &&
    Number.isInteger(peer.colorSlot) && peer.colorSlot >= 1 && peer.colorSlot <= ROOM_CAPACITY &&
    peer.label === 'Игрок ' + peer.colorSlot &&
    Number.isFinite(peer.x) && Math.abs(peer.x) <= 38.61 &&
    Number.isFinite(peer.y) && peer.y >= 0 && peer.y <= 5 &&
    Number.isFinite(peer.z) && peer.z >= -19.61 && peer.z <= 16.61 &&
    Number.isFinite(peer.yaw) && Math.abs(peer.yaw) <= Math.PI + .002;
}

export function parseRoomSnapshot(value, includeToken = false) {
  if (!value || !isMatch(value.roomId,ID) || !isMatch(value.selfId,ID) ||
      !Number.isSafeInteger(value.tick) || value.tick < 0 ||
      !Array.isArray(value.peers) || value.peers.length === 0 || value.peers.length > ROOM_CAPACITY) {
    throw new Error('Invalid room snapshot');
  }
  const peers = [];
  const ids = new Set(), slots = new Set();
  for (const peer of value.peers) {
    if (!validPeer(peer) || ids.has(peer.id) || slots.has(peer.colorSlot)) throw new Error('Invalid room peer');
    ids.add(peer.id); slots.add(peer.colorSlot);
    const { id, label, colorSlot, x, y, z, yaw } = peer;
    peers.push({ id, label, colorSlot, x, y, z, yaw });
  }
  if (!ids.has(value.selfId)) throw new Error('Room snapshot lacks local player');
  const output = { roomId:value.roomId, selfId:value.selfId, tick:value.tick, peers };
  if (includeToken) {
    if (!isRoomCredential(value.token) || !isRoomCredential(value.resumeToken)) throw new Error('Invalid room credential');
    output.token = value.token;
    output.resumeToken = value.resumeToken;
  }
  return output;
}

export function makeMotionSample(previous, current) {
  if (!previous || !current ||
      ![previous.x, previous.z, current.x, current.z].every(value => Number.isFinite(value) && Math.abs(value) <= 100)) {
    return { dx: 0, dz: 0 };
  }
  const dx = Math.round(current.x * 1000) - Math.round(previous.x * 1000);
  const dz = Math.round(current.z * 1000) - Math.round(previous.z * 1000);
  if (!dx && !dz) return { dx: 0, dz: 0 };
  const length = Math.hypot(dx, dz);
  if (length <= INTENT_LIMIT) return { dx, dz };
  return {
    dx: Math.trunc(dx * INTENT_LIMIT / length) || 0,
    dz: Math.trunc(dz * INTENT_LIMIT / length) || 0,
  };
}

export class RoomHttpError extends Error {
  constructor(status, code) {
    super('Room request failed');
    this.name = 'RoomHttpError';
    this.status = status;
    this.code = typeof code === 'string' && /^[a-z-]{1,48}$/.test(code) ? code : '';
  }
}

async function smallJson(response) {
  if (Number(response.headers?.get?.('Content-Length')) > MAX_BODY_BYTES) {
    await response.body?.cancel?.().catch(()=>{});
    throw new Error('Room response is too large');
  }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) throw new Error('Room response is too large');
    return JSON.parse(text);
  }
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8',{fatal:true});
  let bytes = 0, text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return JSON.parse(text + decoder.decode());
      bytes += value.byteLength;
      if (bytes > MAX_BODY_BYTES) throw new Error('Room response is too large');
      text += decoder.decode(value,{stream:true});
    }
  } catch (error) {
    await reader.cancel().catch(()=>{});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function bareWebOrigin(value) {
  const url = new URL(value);
  if (!['http:','https:'].includes(url.protocol) || url.origin !== value || url.username || url.password) {
    throw new Error('Room endpoint must be a bare web origin');
  }
  return url;
}

export function createRoomTransport({
  origin = globalThis.location?.origin,
  endpoint = origin,
  fetchImpl = globalThis.fetch,
  timeoutMs = 3500,
} = {}) {
  const page = bareWebOrigin(origin), base = bareWebOrigin(endpoint);
  const sameOrigin = page.origin === base.origin;
  if ((!sameOrigin && base.protocol !== 'https:') || typeof fetchImpl !== 'function' ||
      !Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 15_000) {
    throw new Error('Invalid room transport configuration');
  }

  async function post(path, body, { signal, keepalive = false, parse = true } = {}) {
    if (signal?.aborted) throw new Error('Room request cancelled');
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort',abort,{once:true});
    const timer = setTimeout(abort,timeoutMs);
    try {
      const response = await fetchImpl(new URL(path,base.origin),{
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
        signal:controller.signal, keepalive, credentials:'omit', cache:'no-store',
        mode:sameOrigin ? 'same-origin' : 'cors', redirect:'error', referrerPolicy:'no-referrer',
      });
      if (!response.ok) {
        let code;
        try { code = (await smallJson(response))?.error; } catch { /* No raw server details in the UI. */ }
        throw new RoomHttpError(response.status,code);
      }
      return parse ? await smallJson(response) : undefined;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
    }
  }

  return Object.freeze({
    async join(requestId,signal) {
      if (!isRoomRequestId(requestId)) throw new Error('Invalid room request ID');
      return parseRoomSnapshot(await post('/api/join',{requestId},{signal}),true);
    },
    async resume(requestId,resumeToken,signal) {
      if (!isRoomRequestId(requestId) || !isRoomCredential(resumeToken)) throw new Error('Invalid room resume');
      return parseRoomSnapshot(await post('/api/resume',{requestId,resumeToken},{signal}),true);
    },
    async intent(token,input,signal) {
      const { seq, dx, dz } = input;
      if (!isRoomCredential(token) || !Number.isSafeInteger(seq) || seq < 1 ||
          !Number.isInteger(dx) || !Number.isInteger(dz) || Math.hypot(dx,dz) > INTENT_LIMIT) {
        throw new Error('Invalid movement intent');
      }
      return parseRoomSnapshot(await post('/api/intent',{token,seq,dx,dz},{signal}));
    },
    leave(credential, isResume = false) {
      if (!isRoomCredential(credential)) return Promise.reject(new Error('Invalid room leave'));
      return post('/api/leave',isResume ? {resumeToken:credential} : {token:credential},{keepalive:true,parse:false});
    },
  });
}

