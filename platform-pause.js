// Neutral game clock: the offline and local profiles never set it paused.
// Absolute wildlife generation still uses its own UTC clock.
export function createPlatformPauseState({ now = () => globalThis.performance.now() } = {}) {
  let paused = false, started = 0, pausedTotal = 0;
  const listeners = new Set();

  function isPaused() { return paused; }
  function time(at = now()) { return (paused ? started : at) - pausedTotal; }
  function setPaused(next) {
    if (typeof next !== 'boolean' || next === paused) return;
    const at = now();
    if (next) started = at;
    else pausedTotal += Math.max(0, at - started);
    paused = next;
    for (const listener of [...listeners]) {
      try { listener(next); } catch { /* An optional observer must not block other subsystems. */ }
    }
  }
  function subscribe(listener) {
    if (typeof listener !== 'function') throw new TypeError('Expected pause listener');
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  return Object.freeze({isPaused,time,setPaused,subscribe});
}

const state = createPlatformPauseState();
export const isPlatformPaused = state.isPaused;
export const platformGameplayNow = state.time;
export const setPlatformPaused = state.setPaused;
export const subscribePlatformPause = state.subscribe;
