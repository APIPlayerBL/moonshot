import {isPlayableZone} from './solar-system.js';

export const PLANET_FLIGHT_NORMAL_MS = 1000;
export const PLANET_FLIGHT_REDUCED_MS = 420;

const clamp01 = value => Math.max(0, Math.min(1, value));
const smooth01 = value => { const t = clamp01(value); return t * t * (3 - 2 * t); };
const validTime = value => Number.isFinite(value) && value >= 0;

function makeFrame(flight) {
  const { id, from, to, reducedMotion, durationMs, elapsedMs } = flight;
  const progress = elapsedMs / durationMs;
  let phase, phaseProgress;
  if (reducedMotion) {
    phase = 'fade'; phaseProgress = progress;
  } else if (progress < .25) {
    phase = 'depart'; phaseProgress = progress / .25;
  } else if (progress < .72) {
    phase = 'cruise'; phaseProgress = (progress - .25) / (.72 - .25);
  } else {
    phase = 'arrive'; phaseProgress = (progress - .72) / (1 - .72);
  }
  phaseProgress = clamp01(phaseProgress);
  const fadeOpacity = reducedMotion ? smooth01(1 - Math.abs(2 * progress - 1)) : 0;
  return Object.freeze({
    id, from, to, reducedMotion, durationMs, elapsedMs, progress, phase, phaseProgress,
    easedPhase: smooth01(phaseProgress), fadeOpacity, done: elapsedMs === durationMs,
  });
}

export function createPlanetFlight() {
  let sequence = 0, pending = null;

  // Only an already confirmed optical route should reach begin(). No zone changes are performed here.
  function begin(options) {
    if (pending || sequence === Number.MAX_SAFE_INTEGER || !options || typeof options !== 'object' || Array.isArray(options)) return null;
    const { from, to, now } = options;
    if (!isPlayableZone(from) || !isPlayableZone(to) || from === to || !validTime(now)) return null;
    const reducedMotion = options.reducedMotion === true;
    const durationMs = reducedMotion ? PLANET_FLIGHT_REDUCED_MS : PLANET_FLIGHT_NORMAL_MS;
    pending = { id: ++sequence, from, to, reducedMotion, durationMs, startedAt: now, elapsedMs: 0 };
    return makeFrame(pending);
  }

  function sample(now) {
    if (!pending) return null;
    if (validTime(now)) {
      // RAF and input callbacks may arrive out of timestamp order; never rewind a visible flight.
      pending.elapsedMs = Math.min(pending.durationMs, Math.max(pending.elapsedMs, now - pending.startedAt));
    }
    return makeFrame(pending);
  }

  function skip() {
    if (!pending) return null;
    pending.elapsedMs = pending.durationMs;
    return makeFrame(pending);
  }

  function complete(id) {
    if (!pending || pending.id !== id || pending.elapsedMs !== pending.durationMs) return null;
    const { from, to } = pending;
    pending = null;
    return Object.freeze({ id, from, to });
  }

  function cancel(id) {
    if (!pending || pending.id !== id) return false;
    pending = null;
    return true;
  }

  return Object.freeze({ begin, sample, skip, complete, cancel });
}
