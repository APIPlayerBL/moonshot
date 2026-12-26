import { PET_MODIFIERS, petQualityOddsExact, petRevealDuration, petRevealTier } from './pet-modifiers.js';
import { petIncomePerPeriod, PRODUCTION_PERIOD_MS } from './ranch-state.js';
import { PET_RARITY_META } from './ranch-economy.js';
import { catchDisplayScore, catchMilestone, describeCatchNumber, EXO_MILESTONE_FX, makeCatchCount } from './exo-vfx.js';
import { createCatchScore3D } from './catch-score-3d.js';
import { formatMoney, formatMoneyExact } from './money-format.js';

const MINI_FRAME_MS = 34;
const MODIFIER_WINDOW = 2.6;
const MODIFIER_MAX_STEP = .34;
const MODIFIER_SCORE_REST = .17;
const SUMMARY_REST = .44;

export function startCatchReveal(pet, onSkip = () => {}, options = {}) {
  const root = document.getElementById('catch-reveal');
  if (!root) return { duration: 0, update() {}, dispose() {} };
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduced = Boolean(options.reducedMotion ?? motion?.matches);
  const low = Boolean(options.lowEffects);
  const rarity = PET_RARITY_META[pet.rarity] ?? PET_RARITY_META.common;
  const exactOdds = petQualityOddsExact(pet);
  const exactScore = catchDisplayScore(exactOdds, pet);
  const sampleCount = makeCatchCount(exactScore);
  const finalScore = describeCatchNumber(exactScore);
  const oddsText = describeCatchNumber(exactOdds);
  const modifiers = [...new Set(pet.modifiers ?? [])]
    .filter(id => Object.hasOwn(PET_MODIFIERS, id))
    .map(id => PET_MODIFIERS[id]);
  const normalDuration = petRevealDuration(pet);
  const targetTime = Math.max(.15, normalDuration - Math.max(.54, normalDuration * .23));
  const modifierStep = Math.min(MODIFIER_MAX_STEP, MODIFIER_WINDOW / (modifiers.length || 1));
  const duration = reduced ? .4 : modifiers.length
    ? Math.max(normalDuration, targetTime + MODIFIER_SCORE_REST + modifierStep * modifiers.length + SUMMARY_REST)
    : normalDuration;
  const number = root.querySelector('#catchScore');
  const numericText = document.createElement('span');
  number.replaceChildren(numericText);
  number.dataset.renderMode = 'text';
  let score3d = null;
  if (!reduced) {
    try { score3d = createCatchScore3D(number, numericText, { low }); } catch { /* The truthful text always remains. */ }
  }
  const odds = root.querySelector('#catchOdds');
  const quality = root.querySelector('.catch-reveal-quality');
  const panel = root.querySelector('.catch-reveal-panel');
  const traitArea = root.querySelector('.catch-reveal-traits');
  const currentTrait = root.querySelector('#catchModifierCurrent');
  const trail = root.querySelector('#catchModifierTrail');
  const history = root.querySelector('#catchModifierHistory');
  const historyCount = history.querySelector('summary');
  const historyList = history.querySelector('ul');
  const income = root.querySelector('.catch-reveal-income');
  const announcer = root.querySelector('#catchRevealAnnounce');
  const skip = root.querySelector('.catch-reveal-skip');
  const effects = root.querySelector('.catch-reveal-effects');
  const rate = petIncomePerPeriod(pet) * 1000 / PRODUCTION_PERIOD_MS;
  const exactRate = formatMoneyExact(rate) + ' монет в секунду в загоне';
  const oddsCaption = oddsText.exact ? 'Шанс ≈ 1 из ' + oddsText.text : 'Шанс не рассчитан';
  odds.textContent = oddsCaption;
  odds.title = oddsText.exact ? '1 из ' + oddsText.exact : '';
  quality.textContent = rarity.label;
  quality.style.color = rarity.color;
  const incomeNumber = document.createElement('span');
  incomeNumber.className = 'money-value';
  incomeNumber.title = '+' + exactRate;
  incomeNumber.textContent = '+' + formatMoney(rate);
  incomeNumber.setAttribute('aria-hidden', 'true');
  const incomeUnit = document.createElement('span');
  incomeUnit.textContent = ' мон./с в загоне';
  incomeUnit.setAttribute('aria-hidden', 'true');
  const incomeExact = document.createElement('span');
  incomeExact.className = 'money-exact';
  incomeExact.textContent = '+' + exactRate;
  income.replaceChildren(incomeNumber, incomeUnit, incomeExact);
  panel.hidden = traitArea.hidden = currentTrait.hidden = trail.hidden = history.hidden = true;
  history.open = false;
  historyList.replaceChildren();
  currentTrait.textContent = trail.textContent = historyCount.textContent = '';
  announcer.textContent = '';
  const fxLimit = reduced ? 0 : low ? 3 : 10;
  const oldEffectsLayer = effects.style.zIndex;
  if (!reduced) effects.style.zIndex = '1'; // Keep the local sparks above the score.
  const sparks = Array.from({ length: fxLimit }, () => document.createElement('i'));
  effects.replaceChildren(...sparks);
  root.dataset.rarity = pet.rarity;
  root.dataset.tier = String(petRevealTier(pet));
  root.dataset.fxDensity = reduced ? 'static' : low ? 'low' : 'full';
  root.style.setProperty('--glow', rarity.glow);
  root.dataset.stage = 'handoff';
  root.dataset.milestone = '0';
  root.dataset.traitsRevealed = '0';
  delete root.dataset.modifier;
  root.style.setProperty('--score-accent', EXO_MILESTONE_FX[0].tint);
  root.hidden = false;
  skip.addEventListener('click', onSkip);
  history.addEventListener('keydown', useNativeHistoryKeys);
  const animations = [];
  let lastStage = 0;
  let lastPaintMs = -Infinity;
  let settled = false, summarized = false, opened = false, quiet = reduced;
  let lastValue = -1n, beatAt = -Infinity, sampledTime = 0;
  let scoreFrom = 0, scoreTo = targetTime, scoreAt = Infinity, scoreFrameShown = false;
  let activeModifierId = null, shownModifiers = 0, modifierFrom = 0, traitFrameShown = true;
  let fallbackPulse = null, finishPulse = null, traitPulse = null;
  const scoreFrame = { time:0, progress:0, rank:rarity.rank, stage:0, beat:0, settled:false, opacity:1 };

  function useNativeHistoryKeys(event) {
    // The animation's global skip shortcut must not intercept this disclosure's own activation.
    if (event.code === 'Space' || event.code === 'Enter') event.stopPropagation();
  }
  function stopEffects() {
    fallbackPulse?.cancel();
    finishPulse?.cancel();
    traitPulse?.cancel();
    fallbackPulse = finishPulse = traitPulse = null;
    for (const animation of animations.splice(0)) animation.cancel();
  }
  function stagePulse(stage) {
    if (quiet || typeof number.animate !== 'function') return;
    const accent = EXO_MILESTONE_FX[stage];
    beatAt = sampledTime;
    stopEffects();
    const scale = low ? 1 + (accent.scale - 1) * .5 : accent.scale;
    if (!score3d?.visible) {
      fallbackPulse = number.animate([
        { transform: 'scale(1)' }, { transform: 'scale(' + scale + ')', offset: .36 }, { transform: 'scale(1)' },
      ], { duration: 190 + stage * 7, easing: 'ease-out' });
    }
    const count = Math.min(accent.sparks, sparks.length);
    for (let i = 0; i < count; i++) {
      const spark = sparks[i], angle = i * 2.39996 + stage * .55;
      const travel = Math.min(78, accent.travel * (1 + stage * .067)) * (i % 2 ? .72 : 1) * (low ? .78 : 1);
      const x = Math.round(Math.cos(angle) * travel), y = Math.round(Math.sin(angle) * travel * .53);
      animations.push(spark.animate([
        { opacity: .64, transform: 'translate(0,0) scale(.80)' },
        { opacity: 0, transform: 'translate(' + x + 'px,' + y + 'px) scale(.20)' },
      ], { duration: 210 + stage * 11, easing: 'ease-out' }));
    }
  }
  function paint(value, pulse) {
    if (value !== lastValue) {
      numericText.textContent = (value === exactScore ? finalScore : describeCatchNumber(value)).text;
      lastValue = value;
    }
    const stage = catchMilestone(value);
    if (root.dataset.milestone !== String(stage)) {
      root.dataset.milestone = String(stage);
      root.style.setProperty('--score-accent', EXO_MILESTONE_FX[stage].tint);
    }
    score3d?.setText(numericText.textContent, EXO_MILESTONE_FX[stage].tint);
    if (pulse && stage > lastStage) stagePulse(stage);
    lastStage = stage;
  }
  function announceResult() {
    let line = rarity.label + '. ' + oddsCaption + '. ' + exactRate + '.';
    if (finalScore.exact) line = 'Счёт улова: ' + finalScore.exact + '. ' + line;
    if (modifiers.length) line += ' Модификаторов: ' + modifiers.length + '.' +
      (modifiers.length <= 3 ? ' ' + modifiers.map(mod => mod.label).join(', ') + '.' : ' Полный список в результате.');
    announcer.textContent = line;
  }
  function finishScore(t, animate) {
    if (settled) return;
    settled = true;
    scoreAt = t;
    fallbackPulse?.cancel();
    fallbackPulse = null;
    paint(exactScore, false);
    number.title = finalScore.exact;
    if (!quiet && animate && typeof number.animate === 'function') {
      finishPulse = number.animate([
        { transform: 'scale(1)' },
        { transform: low ? 'scale(1.04)' : 'scale(1.09,.98)', offset: .32 },
        { transform: 'scale(.985,1.015)', offset: .68 },
        { transform: 'scale(1)' },
      ], { duration: 260, easing: 'ease-out' });
    }
  }
  function showModifier() {
    const index = shownModifiers;
    const mod = modifiers[index];
    shownModifiers++;
    currentTrait.textContent = mod.label;
    currentTrait.style.setProperty('--bonus-color', mod.color);
    trail.textContent = shownModifiers + ' / ' + modifiers.length +
      (index ? ' · ' + modifiers[index - 1].label : '');
    traitArea.hidden = currentTrait.hidden = trail.hidden = false;
    root.dataset.stage = 'modifier';
    root.dataset.modifier = mod.id;
    root.dataset.traitsRevealed = String(shownModifiers);
    activeModifierId = mod.id;
    traitFrameShown = false;
    traitPulse?.cancel();
    if (!quiet && typeof currentTrait.animate === 'function') {
      // A single short local lift, no repetitive luminance flash or global camera movement.
      traitPulse = currentTrait.animate([
        { transform: 'translateY(0)' }, { transform: 'translateY(-2px)', offset: .35 },
        { transform: 'translateY(0)' },
      ], { duration: Math.min(160, modifierStep * 920), easing: 'ease-out' });
    }
  }
  function summarize() {
    if (summarized) return;
    summarized = true;
    activeModifierId = null;
    delete root.dataset.modifier;
    root.dataset.stage = 'summary';
    root.dataset.traitsRevealed = String(modifiers.length);
    traitPulse?.cancel();
    traitPulse = null;
    currentTrait.hidden = trail.hidden = true;
    if (modifiers.length) {
      // No future traits enter the visible document during countdown. The final list is exact.
      historyCount.textContent = 'Модификаторы: ' + modifiers.length;
      historyList.replaceChildren(...modifiers.map(mod => {
        const item = document.createElement('li');
        item.textContent = mod.label;
        item.style.setProperty('--bonus-color', mod.color);
        return item;
      }));
      traitArea.hidden = history.hidden = false;
    }
    announceResult();
  }
  function updateScorePose(t, opacity) {
    if (!score3d) return;
    scoreFrame.time = t;
    scoreFrame.progress = Math.max(0, Math.min(1, (t - scoreFrom) / (scoreTo - scoreFrom)));
    scoreFrame.stage = lastStage;
    scoreFrame.beat = Math.max(0,1-(t-beatAt)/.26)**2;
    scoreFrame.settled = settled;
    scoreFrame.opacity = opacity;
    score3d.setFrame(scoreFrame);
  }
  number.title = '';

  return {
    duration,
    get activeModifierId() { return activeModifierId; },
    update(t, { settle = false, opacity = 1, palmReady = false, palmAt = t } = {}) {
      // This comes from the previous successful world draw, not from an assumed lift time.
      if (!opened && !palmReady) return;
      sampledTime = t;
      if (!opened) {
        opened = true;
        scoreFrom = Number.isFinite(palmAt) ? Math.max(0, Math.min(t, palmAt)) : t;
        scoreTo = Math.max(scoreFrom + .22, targetTime);
        panel.hidden = false;
        root.dataset.stage = 'score';
      }
      if (motion?.matches && !quiet) {
        quiet = true;
        root.dataset.fxDensity = 'static';
        stopEffects();
        score3d?.dispose();
        score3d = null;
      }
      if (settle || document.hidden) {
        stopEffects();
        finishScore(t, false);
        summarize();
      } else if (!settled) {
        if (quiet || t >= scoreTo) finishScore(t, !quiet);
        else if (t * 1000 - lastPaintMs >= MINI_FRAME_MS) {
          lastPaintMs = t * 1000;
          paint(sampleCount((t - scoreFrom) / (scoreTo - scoreFrom)), true);
        }
      } else if (!summarized && scoreFrameShown) {
        if (quiet || !modifiers.length) summarize();
        else if (t >= scoreAt + MODIFIER_SCORE_REST) {
          if (!shownModifiers) modifierFrom = t;
          if (t >= duration - SUMMARY_REST + .08 ||
              (shownModifiers === modifiers.length && t >= modifierFrom + shownModifiers * modifierStep)) {
            // A stalled render settles rather than replaying a burst of old trait cues.
            summarize();
          } else if (traitFrameShown && shownModifiers < modifiers.length &&
                     t >= modifierFrom + shownModifiers * modifierStep) {
            showModifier();
          }
        }
      }
      updateScorePose(t, opacity);
    },
    render(renderer) {
      if (!opened) return;
      score3d?.render(renderer);
      if (settled) scoreFrameShown = true;
      if (activeModifierId !== null) traitFrameShown = true;
      if (score3d?.visible && fallbackPulse) {
        fallbackPulse.cancel();
        fallbackPulse = null;
      }
    },
    dispose() {
      stopEffects();
      score3d?.dispose();
      score3d = null;
      effects.style.zIndex = oldEffectsLayer;
      skip.removeEventListener('click', onSkip);
      history.removeEventListener('keydown', useNativeHistoryKeys);
      root.hidden = true;
      panel.hidden = traitArea.hidden = true;
      history.open = false;
      activeModifierId = null;
      delete root.dataset.modifier;
      announcer.textContent = '';
      effects.replaceChildren();
    },
  };
}
