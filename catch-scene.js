import { MathUtils } from 'three';
import { startCatchReveal } from './catch-reveal.js';
import { createCatchJoyPose } from './catch-joy.js';
import { createCatchLighting } from './catch-lighting.js';

export function beginCatchScene(player, pet, reduced, { lowEffects = false } = {}) {
  let time = 0, end = Infinity, skipped = false, done = false;
  let palmAt = null, palmFrame = null;
  const skip = () => { skipped = true; end = Math.min(end, time); };
  const key = event => {
    if (event.defaultPrevented || !['Escape', 'Space', 'Enter'].includes(event.code)) return;
    if (event.code !== 'Escape' && event.target?.closest?.('#catchModifierHistory')) return;
    event.preventDefault();
    skip();
  };
  const hud = startCatchReveal(pet, skip, { reducedMotion: reduced, lowEffects });
  const overlay = document.getElementById('catch-reveal');
  end = hud.duration;
  const strength = Math.min(1, end / 5.8);
  // No pre-reveal carousel of every trait's color.
  player.showCatch([], { reducedMotion: reduced });
  const presentation = player.getCatchPresentation();
  const motion = reduced ? null : window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let joy = null, lighting = null;
  if (presentation && !reduced && !motion?.matches) {
    try {
      joy = createCatchJoyPose(presentation.actor, {
        species: pet.species ?? 'rabbit', rarity: pet.rarity, reducedMotion: reduced, lowEffects, seated: true,
      });
    } catch { /* Optional decorative pose. */ }
  }
  if (presentation) {
    try { lighting = createCatchLighting({ ...presentation, rarity: pet.rarity, modifierIds: pet.modifiers, reducedMotion: reduced, lowEffects }); }
    catch { /* Optional presentation lights. */ }
  }
  const clearJoy = () => {
    const current = joy;
    joy = null;
    try { current?.reset(); } catch { /* Continue existing catch completion. */ }
  };
  const clearLights = () => {
    const current = lighting;
    lighting = null;
    try { current?.dispose(); } catch { /* Continue existing catch completion. */ }
  };
  window.addEventListener('keydown', key);
  return {
    render(renderer) {
      if (done) return;
      // This hook runs only *after* the actual ranch render of the frame.
      if (palmAt === null && palmFrame !== null && !document.hidden && !renderer.getContext?.()?.isContextLost?.()) {
        palmAt = palmFrame;
      }
      hud.render?.(renderer);
    },
    update(dt) {
      if (done) return true;
      time += Math.min(dt, .1);
      const out = reduced ? Number(time >= end) : MathUtils.smoothstep(time - end, 0, .44);
      const mix = reduced ? 1 - out : MathUtils.smootherstep(Math.max(.01, time), 0, .7) * (1 - out);
      const lift = reduced ? mix : MathUtils.smoothstep(time, .19, .68) * (1 - out);
      const beat = reduced ? 0 : Math.sin(time * 4) * .022 +
        (.06 + .08 * strength) * Math.exp(-(((time - .68) / .12) ** 2));
      const shownTime = Math.min(time, end);
      const seat = reduced ? mix : MathUtils.smoothstep(shownTime, .075, .44);
      player.frameCatch(Math.min(dt, .05), shownTime, mix, lift * (1 + beat), beat * lift * .45, seat);
      const active = player.getCatchPresentation();
      palmFrame = active?.ready && out < 1 ? shownTime : null;
      hud.update(shownTime, { settle: skipped, opacity: 1 - out, palmReady: palmAt !== null, palmAt });
      if (overlay) overlay.style.opacity = String(1 - out);
      if (joy) {
        if (out >= 1 || motion?.matches || active !== presentation || !presentation.actor.parent) clearJoy();
        else if (palmAt !== null) {
          try {
            const elapsed = Math.max(0, shownTime - palmAt);
            joy.update(elapsed, { weight: MathUtils.smoothstep(elapsed, 0, .06) * (1 - out) });
          } catch { clearJoy(); }
        }
      }
      if (lighting) {
        if (out >= 1 || active !== presentation || !presentation.actor.parent) clearLights();
        else {
          try {
            lighting.update({
              time: shownTime,
              weight: seat * (1 - out),
              modifierId: palmAt === null || skipped || motion?.matches ? null : hud.activeModifierId ?? null,
            });
          } catch { clearLights(); }
        }
      }
      if (out < 1) return false;
      done = true;
      window.removeEventListener('keydown', key);
      hud.dispose();
      if (overlay) overlay.style.opacity = "";
      return true;
    }
  };
}
