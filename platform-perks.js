// Neutral, in-memory bridge. The standalone and local builds never mount an
// adapter; this state is neither read from save files nor installed on window.
const EMPTY_CARD = Object.freeze({status:'unconfigured',price:null,currencyIcon:null});
const NO_ENTITLEMENTS = Object.freeze({income:false,range:false});
const EMPTY = Object.freeze({income:EMPTY_CARD,range:EMPTY_CARD,busy:null,noteCode:null,entitlements:NO_ENTITLEMENTS});
let source = null, snapshot = EMPTY, unsubscribe = null;
const listeners = new Set();

function publish(next) {
  snapshot = next;
  for (const listener of [...listeners]) {
    try { listener(snapshot); } catch { /* Optional observers are isolated. */ }
  }
}

export function getPlatformPerkState() { return snapshot; }
export function getPlatformPerkEntitlements() { return snapshot.entitlements; }
export function subscribePlatformPerkStore(listener) {
  if (typeof listener !== 'function') throw new TypeError('Expected perk listener');
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function mountPlatformPerkStore(adapter) {
  unsubscribe?.();
  source = adapter;
  const mounted = adapter;
  publish(adapter.getState());
  unsubscribe = adapter.subscribe(next => {
    if (source === mounted) publish(next);
  });
  return () => {
    if (source !== mounted) return;
    unsubscribe?.();
    unsubscribe = null;
    source = null;
    publish(EMPTY);
  };
}

export function purchasePlatformPerk(key,event) {
  return source?.purchase(key,event) ?? Promise.resolve({status:'unavailable'});
}
export function refreshPlatformPerks() {
  return source?.refresh() ?? Promise.resolve(false);
}
