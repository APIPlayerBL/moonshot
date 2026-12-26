export const SHOT_INTERVAL_MS = 1000;

// Keep fractional visible play time; consumers that render individual hits may
// drop discontinuities, while deterministic simulations may count full steps.
export function createShootingClock(now, {maxFrameGapMs = Infinity} = {}) {
  let previous = now;
  let remainder = 0;
  return {
    step(time) {
      if (previous == null || !Number.isFinite(time)) return 0;
      const elapsed = time - previous;
      previous = time;
      if (elapsed < 0 || elapsed > maxFrameGapMs) return 0;
      remainder += elapsed;
      const shots = Math.floor(remainder / SHOT_INTERVAL_MS);
      remainder -= shots * SHOT_INTERVAL_MS;
      return shots;
    },
    setVisible(visible, time) {
      previous = visible ? time : null;
    },
  };
}
