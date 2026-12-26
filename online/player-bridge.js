import { createPlayer as createBasePlayer } from '../player.js';
import { isPlatformPaused, subscribePlatformPause } from '../platform-pause.js';
import { createRemoteAvatars, REMOTE_AVATAR_COLORS } from './remote-avatars.js';
import { createRoomTransport, makeMotionSample, makeRoomRequestId, isRoomCredential, isRoomRequestId, ROOM_CAPACITY } from './transport.js';

const INTENT_PERIOD_MS = 100;
const MOTION_GAP_MS = 460;
const STORE_KEY = 'moonshot:anonymous-room:v1';
const PROFILE = typeof __MOONSHOT_ROOM_PROFILE__ === 'string' ? __MOONSHOT_ROOM_PROFILE__ : 'loopback';
const PUBLIC_ENDPOINT = typeof __MOONSHOT_ROOM_ENDPOINT__ === 'string' ? __MOONSHOT_ROOM_ENDPOINT__ : '';
const slotColor = slot => '#' + REMOTE_AVATAR_COLORS[slot].toString(16).padStart(6,'0');

const panelStyles = [
  '#onlinePanel{position:relative;max-width:min(188px,46vw);border:1px solid #6f9bb2;border-radius:9px;background:#102539f5;color:#edf7ff;font:750 11px/1.35 system-ui;text-align:right;pointer-events:auto;}',
  '#onlineStatus{margin:0;padding:5px 8px;overflow-wrap:anywhere;}',
  '#onlinePanel[data-state=online] #onlineStatus{color:#bbf6cd;}',
  '#onlinePanel[data-state=connecting] #onlineStatus,#onlinePanel[data-state=reconnecting] #onlineStatus{color:#ffe8a6;}',
  '#onlineControls>summary{min-height:44px;display:grid;align-content:center;padding:1px 8px;cursor:pointer;touch-action:manipulation;border-top:1px solid #6f9bb268;}',
  '#onlineControls>summary::marker{content:"";} #onlineControls>summary::-webkit-details-marker{display:none;}',
  '#onlineControls>summary:focus-visible,#onlineControls button:focus-visible{outline:2px solid #ffe494;outline-offset:1px;}',
  '#onlineControls .online-menu{position:absolute;top:calc(100% + 4px);right:0;z-index:10;min-width:min(155px,60vw);padding:7px;border:1px solid #7fa8c1;border-radius:10px;background:#12273cf8;box-shadow:0 6px 15px #09132286;}',
  '#onlineSelf,#onlineRoster{margin:0 0 4px;padding:0;list-style:none;}',
  '#onlineControls button{width:100%;min-height:44px;padding:5px;font:800 12px system-ui;color:#fff;touch-action:manipulation;}',
  // On compact screens the nav's grid must not outgrow its assigned flex column.
  '@media (max-width:600px){',
  '#ranchHud .top-with-room > .ranch-nav{flex:0 0 min(51%,180px);grid-template-columns:minmax(0,1fr);}',
  '#ranchHud .top-with-room > .ranch-nav > *{min-width:0;max-width:100%;}',
  '#ranchHud .top-with-room > :first-child{overflow-wrap:anywhere;}',
  '#ranchHud .top-with-room .actions{width:100%;grid-template-columns:repeat(2,minmax(0,1fr));}',
  '#ranchHud .top-with-room .actions button{min-width:0;overflow-wrap:anywhere;}',
  '}',
].join('\n');

function roomPanel(canvas) {
  const style = document.createElement('style'); style.textContent = panelStyles;
  document.head.append(style);
  const board = document.createElement('aside');
  board.id = 'onlinePanel';
  board.setAttribute('aria-label','Сетевая игра MOONSHOT');
  const status = document.createElement('p');
  status.id = 'onlineStatus'; status.setAttribute('role','status');
  const details = document.createElement('details'); details.id = 'onlineControls';
  const summary = document.createElement('summary'); summary.textContent = 'Комната';
  const menu = document.createElement('div'); menu.className = 'online-menu';
  const own = document.createElement('p'); own.id = 'onlineSelf';
  const roster = document.createElement('ul'); roster.id = 'onlineRoster';
  roster.setAttribute('aria-label','Другие игроки');
  const join = document.createElement('button'); join.id = 'onlineJoin'; join.type = 'button';
  const leave = document.createElement('button'); leave.id = 'onlineLeave'; leave.type = 'button';
  menu.append(own,roster,join,leave); details.append(summary,menu); board.append(status,details);
  const nav = document.querySelector('.ranch-nav');
  if (nav?.parentElement?.classList.contains('top')) nav.parentElement.classList.add('top-with-room');
  (nav ?? canvas.parentElement).append(board);
  let shownRoster = null;

  function setStatus(state, reason = '', count = 0) {
    if (board.dataset.state !== state) board.dataset.state = state;
    if (board.dataset.reason !== reason) board.dataset.reason = reason;
    if (status.dataset.state !== state) status.dataset.state = state;
    const descriptions = {
      connecting:'Подключение…', online:'В комнате · ' + count + '/' + ROOM_CAPACITY,
      reconnecting:'Восстанавливаем связь…', offline:
        reason === 'unconfigured' ? 'Одиночная игра · сервер не настроен' :
        reason === 'left' ? 'Вне комнаты' :
        reason === 'network' ? 'Нет сети · игра доступна' : 'Связи нет · игра доступна',
    };
    if (status.textContent !== descriptions[state]) status.textContent = descriptions[state];
    details.hidden = reason === 'unconfigured';
    join.textContent = reason === 'left' ? 'Подключиться снова' : 'Повторить подключение';
    join.hidden = state !== 'offline' || reason === 'unconfigured';
    leave.textContent = state === 'online' ? 'Выйти из комнаты' : 'Отменить подключение';
    leave.hidden = reason === 'left' || reason === 'unconfigured';
  }
  function showRoster(self, peers = []) {
    const key = JSON.stringify([self && self.colorSlot,peers.map(p=>p.colorSlot)]);
    if (shownRoster === key) return;
    shownRoster = key;
    own.hidden = !self;
    own.textContent = self ? 'Ты: ' + self.label : '';
    own.style.color = self ? slotColor(self.colorSlot) : '';
    if (self) own.dataset.colorSlot = String(self.colorSlot);
    else delete own.dataset.colorSlot;
    roster.hidden = !self || !peers.length;
    roster.replaceChildren(...peers.map(peer=>{
      const item = document.createElement('li');
      item.dataset.colorSlot = String(peer.colorSlot);
      item.style.color = slotColor(peer.colorSlot);
      item.textContent = peer.label;
      return item;
    }));
  }
  function closeMenu() {
    details.open = false;
    canvas.focus({preventScroll:true});
  }
  document.addEventListener('pointerdown',event=>{
    if (details.open && !board.contains(event.target)) details.open = false;
  },true);
  details.addEventListener('keydown',event=>{
    if (event.key === 'Escape' && details.open) {
      event.preventDefault(); event.stopPropagation();
      details.open = false; summary.focus({preventScroll:true});
    }
  });
  return { join,leave,setStatus,showRoster,closeMenu };
}

function readRoomPreference(endpoint) {
  // A fresh tab opened by another page can receive a copy of sessionStorage.
  // Resume only from a real reload; BFCache keeps the original live bridge.
  try {
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return null;
    const value = JSON.parse(sessionStorage.getItem(STORE_KEY));
    if (!value || value.endpoint !== endpoint) return null;
    if (value.left === true) return { left:true };
    if (isRoomCredential(value.resumeToken)) {
      return { resumeToken:value.resumeToken, resumeId:isRoomRequestId(value.resumeId) ? value.resumeId : null };
    }
    if (isRoomRequestId(value.joinId)) return { joinId:value.joinId };
  } catch { /* Ephemeral room still works with blocked storage. */ }
  return null;
}

export function createPlayer(scene,camera,canvas,boxes) {
  const player = createBasePlayer(scene,camera,canvas,boxes);
  const panel = roomPanel(canvas);
  const endpoint = PROFILE === 'yandex' ? PUBLIC_ENDPOINT : globalThis.location?.origin;
  let transport;
  try {
    if (endpoint) transport = createRoomTransport({endpoint});
  } catch { /* Local gameplay does not require the room server. */ }
  panel.showRoster(null);
  if (!transport) {
    panel.setStatus('offline','unconfigured');
    return player;
  }

  const remembered = readRoomPreference(endpoint);
  let desired = !remembered?.left;
  let joinId = remembered?.joinId ?? null;
  let resumeId = remembered?.resumeId ?? null;
  let resumeToken = remembered?.resumeToken ?? null;
  let membership = null;
  let previouslyOnline = false, previousIdentity = null;
  let activeRequest = null, wakeTimer = null, failures = 0;
  let pageActive = true, platformPaused = isPlatformPaused(), movementEnabled = true;
  let alignPending = false, resetPending = false;
  let avatars = null, animation = null, previousFrame = 0;
  let baseline = null, previousMotionTime = null;
  const motionPoint = () => ({x:player.root.position.x,z:player.root.position.z});
  const canContact = () => desired && pageActive && !document.hidden && !platformPaused && navigator.onLine !== false;
  const reconnectionState = () => previouslyOnline || resumeToken ? 'reconnecting' : 'connecting';

  function persist() {
    try {
      sessionStorage.setItem(STORE_KEY,JSON.stringify(desired
        ? {endpoint,joinId,resumeId,resumeToken}
        : {endpoint,left:true}));
    } catch { /* No game or wallet save is touched. */ }
  }
  function forgetLease() {
    membership = null; joinId = null; resumeId = null; resumeToken = null;
    alignPending = false; resetPending = false;
    persist();
  }
  function resetMotion() {
    baseline = motionPoint();
    previousMotionTime = null;
  }
  function stopTimer() {
    if (wakeTimer !== null) clearTimeout(wakeTimer);
    wakeTimer = null;
  }
  function abortCurrent(leaveIfGranted = false) {
    if (!activeRequest) return;
    activeRequest.leaveIfGranted ||= leaveIfGranted;
    activeRequest.controller.abort();
    activeRequest = null;
  }
  function hidePeers() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null; previousFrame = 0;
    avatars?.dispose();
    avatars = null;
    panel.showRoster(null);
  }
  function renderPeers(now) {
    if (!avatars) return;
    const elapsed = previousFrame ? (now - previousFrame) / 1000 : 0;
    previousFrame = now;
    avatars.update(Math.max(0,Math.min(.1,elapsed)));
    animation = requestAnimationFrame(renderPeers);
  }
  function alignToRoomPosition() {
    if (!membership?.pose || !movementEnabled || !canContact()) return false;
    const {x,y,z,yaw} = membership.pose;
    player.reset(x,z,yaw);
    player.root.position.y = y;
    resetMotion();
    return true;
  }
  function applySnapshot(snapshot) {
    if (!membership || snapshot.selfId !== membership.id || snapshot.roomId !== membership.roomId || snapshot.tick < membership.tick) {
      throw new Error('Stale room snapshot');
    }
    membership.tick = snapshot.tick;
    membership.pose = snapshot.peers.find(peer=>peer.id===membership.id);
    const others = snapshot.peers.filter(peer=>peer.id!==membership.id);
    if (!avatars) {
      avatars = createRemoteAvatars(scene,{ownId:membership.id});
      animation = requestAnimationFrame(renderPeers);
    }
    avatars.setPeers(others);
    panel.showRoster(membership.pose,others);
    panel.setStatus('online','',snapshot.peers.length);
    if ((alignPending || resetPending) && alignToRoomPosition()) alignPending = resetPending = false;
  }
  function schedule(delay = 0) {
    stopTimer();
    if (!canContact() || activeRequest) return;
    wakeTimer = setTimeout(()=>{wakeTimer=null;void step();},delay);
  }
  function backoff() {
    return Math.min(8000,400 * 2 ** Math.min(failures - 1,4)) + Math.floor(Math.random()*250);
  }
  function onConnectionFailure(job,error) {
    resetMotion();
    hidePeers();
    failures++;
    if (job.kind === 'intent' && error?.status !== 429) {
      // Keep the private resume proof and start a single idempotent resume attempt.
      membership = null; resumeId = null; persist();
    } else if (job.kind === 'resume' && (error?.status === 401 || error?.status === 409 || error?.status === 410)) {
      forgetLease();
    } else if (job.kind === 'join' && (error?.status === 410 || error?.status === 409)) {
      joinId = null; persist();
    }
    if (navigator.onLine === false) panel.setStatus('offline','network');
    else if (failures >= 3) panel.setStatus('offline','retrying');
    else panel.setStatus(reconnectionState());
    return backoff();
  }

  async function step() {
    if (!canContact() || activeRequest) return;
    const kind = membership ? 'intent' : resumeToken ? 'resume' : 'join';
    const job = { kind,controller:new AbortController(),leaveIfGranted:false };
    activeRequest = job;
    const started = performance.now();
    let nextDelay = INTENT_PERIOD_MS;
    try {
      let snapshot;
      if (kind === 'intent') {
        const current = motionPoint();
        const moving = movementEnabled && document.hasFocus() && previousMotionTime !== null &&
          started - previousMotionTime >= 0 && started - previousMotionTime <= MOTION_GAP_MS;
        const {dx,dz} = moving ? makeMotionSample(baseline,current) : {dx:0,dz:0};
        baseline = current;
        previousMotionTime = movementEnabled && document.hasFocus() ? started : null;
        snapshot = await transport.intent(membership.token,{seq:++membership.seq,dx,dz},job.controller.signal);
      } else {
        if (failures < 3) panel.setStatus(reconnectionState());
        if (kind === 'resume') {
          resumeId ??= makeRoomRequestId(); persist();
          snapshot = await transport.resume(resumeId,resumeToken,job.controller.signal);
        } else {
          joinId ??= makeRoomRequestId(); persist();
          snapshot = await transport.join(joinId,job.controller.signal);
        }
      }
      if (activeRequest !== job) {
        if (job.leaveIfGranted && snapshot.resumeToken) void transport.leave(snapshot.resumeToken,true).catch(()=>{});
        return;
      }
      if (kind !== 'intent') {
        const same = previousIdentity?.id === snapshot.selfId && previousIdentity.roomId === snapshot.roomId;
        const pose = snapshot.peers.find(peer=>peer.id===snapshot.selfId);
        const here = motionPoint();
        // Reconcile meaningful offline drift once. Defer it while the local
        // telescope, training pose, modal, or platform interruption owns input.
        const drift = Math.hypot(pose.x-here.x,pose.z-here.z);
        if (!previouslyOnline || !same || (kind === 'resume' && drift > .42)) alignPending = true;
        previouslyOnline = true;
        previousIdentity = {id:snapshot.selfId,roomId:snapshot.roomId};
        membership = {id:snapshot.selfId,roomId:snapshot.roomId,token:snapshot.token,seq:0,tick:-1,pose:null};
        resumeToken = snapshot.resumeToken; resumeId = null; joinId = null; persist();
        resetMotion();
      }
      applySnapshot(snapshot);
      failures = 0;
      nextDelay = Math.max(35,INTENT_PERIOD_MS-(performance.now()-started));
    } catch (error) {
      if (activeRequest === job) nextDelay = onConnectionFailure(job,error);
    } finally {
      if (activeRequest === job) {
        activeRequest = null;
        schedule(nextDelay);
      }
    }
  }

  function surfaceChanged() {
    resetMotion();
    if (!canContact()) {
      stopTimer(); abortCurrent(); hidePeers();
      if (desired && navigator.onLine === false) panel.setStatus('offline','network');
      else if (desired && pageActive) panel.setStatus(reconnectionState());
      return;
    }
    if (!membership || !avatars) panel.setStatus(reconnectionState());
    schedule();
  }
  function abandon() {
    desired = false;
    stopTimer(); abortCurrent(true);
    const credential = resumeToken;
    forgetLease();
    hidePeers(); resetMotion();
    previouslyOnline = false; previousIdentity = null; failures = 0;
    panel.setStatus('offline','left');
    if (credential) void transport.leave(credential,true).catch(()=>{});
  }
  panel.join.addEventListener('click',()=>{
    desired = true; failures = 0; persist();
    panel.closeMenu(); surfaceChanged();
  });
  panel.leave.addEventListener('click',()=>{
    abandon(); panel.closeMenu();
  });
  window.addEventListener('pagehide',()=>{
    pageActive = false;
    surfaceChanged();
  });
  window.addEventListener('pageshow',()=>{
    pageActive = true;
    surfaceChanged();
  });
  document.addEventListener('visibilitychange',surfaceChanged);
  window.addEventListener('offline',()=>{
    if (membership && resumeToken) {
      // A quick network flap can leave the access token usable, but the
      // authoritative pose may be behind local movement during the outage.
      membership = null; resumeId = null; persist();
    }
    surfaceChanged();
  });
  window.addEventListener('online',surfaceChanged);
  window.addEventListener('focus',resetMotion);
  window.addEventListener('blur',resetMotion);
  subscribePlatformPause(value=>{
    platformPaused = value;
    surfaceChanged();
  });

  if (desired) { panel.setStatus(reconnectionState()); queueMicrotask(surfaceChanged); }
  else panel.setStatus('offline','left');

  return {
    ...player,
    setEnabled(value) {
      movementEnabled = Boolean(value);
      player.setEnabled(value);
      resetMotion();
      if (movementEnabled && (alignPending || resetPending) && alignToRoomPosition()) alignPending = resetPending = false;
    },
    reset(...args) {
      if (!membership) {
        player.reset(...args);
        resetMotion();
      } else if (activeRequest?.kind === 'intent') resetPending = true;
      else if (!alignToRoomPosition()) resetMotion();
    },
  };
}

