import { zoneRequirements } from './ranch-economy.js';

const marsGate = zoneRequirements('mars');
const marsGoal = marsGate
  ? `Набери ${marsGate.distance.toLocaleString('ru-RU')} м дальности в тире и улучши телескоп до ${marsGate.telescopeLevel}-го уровня.`
  : 'Набери дальность в тире и улучши телескоп. Требования для Марса — в «Улучшениях».';

const marsCompactGoal = marsGate
  ? `Тир: ${marsGate.distance.toLocaleString('ru-RU')} м. Телескоп: ур. ${marsGate.telescopeLevel}.`
  : 'Дальность из тира и уровень телескопа.';

const STEPS = Object.freeze({
  telescope: {
    index: 'Обучение · 1 из 3',
    title: 'Найди телескоп',
    pc: 'Подойди к телескопу: WASD или стрелки. Рядом нажми E.',
    phone: 'Джойстиком подойди к телескопу и нажми «Смотреть в телескоп».',
  },
  catch: {
    index: 'Обучение · 2 из 3',
    title: 'Поймай кролика',
    pc: 'Мышью наведи прицел на кролика и держи его в центре 4 с. После улова выбери «Оставить».',
    ranchPc: 'Подойди к телескопу и нажми E. В окуляре держи кролика в центре 4 с.',
    ranchPhone: 'Нажми «Смотреть в телескоп». В окуляре держи кролика в центре 4 с.',
    phone: 'Свайпом наведи прицел на кролика. Оставь его в центре на 4 с, затем выбери «Оставить».',
  },
  pen: {
    index: 'Обучение · 3 из 3',
    title: 'Посели кролика в загоне',
    shortTitle: 'В свой загон',
    shortPc: 'Нажми E. Доход идёт сам.',
    shortPhone: 'Нажми «Поселить». Монеты идут сами.',
    shortReserve: 'Возьми из запаса, затем посели.',
    shortFull: 'Освободи место в «Инвентаре».',
    pc: 'Зайди с кроликом в свой загон и нажми E. Питомцы в загоне сами приносят монеты.',
    phone: 'Зайди с кроликом в свой загон и нажми «Поселить кролика». Питомцы в загоне сами приносят монеты.',
    full: 'Освободи одно место через «Инвентарь», затем посели питомца в загоне.',
    reservePc: 'Зайди в свой загон, нажми E, чтобы взять кролика из запаса, и E ещё раз, чтобы поселить. Доход автоматический.',
    reservePhone: 'В загоне нажми «Взять следующего», затем «Поселить кролика». Доход автоматический.',
  },
  mars: {
    index: 'Следующая цель',
    title: 'Дальше — Марс',
    shortTitle: 'К Марсу',
    short: marsCompactGoal,
    pc: marsGoal,
    phone: marsGoal,
  },
});

// This view never advances the lesson or interrupts movement, aim or an overlay.
export function createTutorialView({ onDismiss, onReplay }) {
  const panel = document.getElementById('tutorialHint');
  const label = document.getElementById('tutorialIndex');
  const title = document.getElementById('tutorialTitle');
  const body = document.getElementById('tutorialText');
  const skip = document.getElementById('tutorialSkip');
  const replay = document.getElementById('tutorialReplay');
  const live = document.getElementById('tutorialAnnouncement');
  const compact = window.matchMedia('(max-width:950px) and (max-height:640px)');
  const shortPortrait = window.matchMedia('(max-width:440px) and (max-height:640px) and (orientation:portrait)');
  const ranchTop = document.querySelector('#ranchHud > .top');
  const ranchNav = ranchTop.querySelector('.ranch-nav');
  const scope = document.getElementById('scopeHud');
  const ranchBottom = document.querySelector('#ranchHud .ranch-bottom');
  const scopeReticle = document.getElementById('scopeAim');
  const ranchAvoid = [ranchBottom,...document.querySelectorAll('#openScope,#penPanel,.touch-joystick,.touch-jump')].filter(Boolean);
  const scopeAvoid = [scopeReticle,...document.querySelectorAll('#scopeHud :is(.scope-heading,.scope-actions,.scope-readout,#findTransitDisk)')].filter(Boolean);
  const listeners = new AbortController();
  let activeStep = null;
  let announcementStep = null;
  const announcedContexts = new Set();
  let captionKey = '';
  let rail = 'ranch';
  let canFit = true;
  let description = '';
  let shortDescription = '';
  let lastDismiss = '';
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

  function fitAndAnnounce() {
    if (panel.hidden || !activeStep) return;
    const host = rail === 'scope' ? scope : shortPortrait.matches ? ranchNav : null;
    if (host) {
      if (panel.parentElement !== host) host.append(panel);
    } else if (panel.previousElementSibling !== ranchTop) {
      ranchTop.after(panel);
    }
    const copy = STEPS[activeStep];
    const short = host === ranchNav;
    setText(title, (short && copy.shortTitle) || copy.title);
    setText(body, (short && shortDescription) || description);
    if (compact.matches) {
      const box = panel.getBoundingClientRect();
      const obstacles = rail === 'scope' ? scopeAvoid : ranchAvoid;
      canFit = !box.height || (box.bottom <= document.documentElement.clientHeight &&
        !obstacles.some(node => {
          const rect = node.getBoundingClientRect();
          if (!rect.width || !rect.height) return false;
          const pad = node === scopeReticle ? 20 : 2;
          return box.top < rect.bottom + pad && box.bottom > rect.top - pad &&
            box.left < rect.right + pad && box.right > rect.left - pad;
        }));
    } else {
      canFit = true;
    }
    panel.toggleAttribute('data-no-room', !canFit);
    if (canFit && !announcedContexts.has(rail)) {
      announcedContexts.add(rail);
      setText(live, STEPS[activeStep].title + '. ' + description);
    }
  }

  const sizing = typeof ResizeObserver === 'function' ? new ResizeObserver(fitAndAnnounce) : null;
  for (const node of new Set([panel,ranchTop,ranchNav,...ranchAvoid,...scopeAvoid])) sizing?.observe(node);
  window.addEventListener('resize', fitAndAnnounce, { signal: listeners.signal });

  skip.addEventListener('click', event => {
    if (!event.isTrusted || panel.hidden || !canFit || !activeStep) return;
    onDismiss?.(event);
  }, { signal: listeners.signal });
  replay.addEventListener('click', event => {
    if (!event.isTrusted) return;
    announcementStep = null;
    announcedContexts.clear();
    live.textContent = '';
    onReplay?.(event);
  }, { signal: listeners.signal });

  return {
    render({ step = null, inputMode = 'pc', visible = true, context = 'ranch', petInReserve = false, penFull = false } = {}) {
      activeStep = step && Object.hasOwn(STEPS, step) ? step : null;
      if (announcementStep !== activeStep) {
        announcementStep = activeStep;
        announcedContexts.clear();
        live.textContent = '';
      }
      if (!activeStep || !visible) {
        if (!panel.hidden) panel.hidden = true;
        return;
      }

      const phone = inputMode === 'phone';
      const copy = STEPS[activeStep];
      const inScope = activeStep === 'catch' && context === 'scope';
      rail = inScope ? 'scope' : 'ranch';
      const key = activeStep + ':' + rail + (phone ? ':phone' : ':pc') + (penFull ? ':full' : petInReserve ? ':reserve' : '');
      description = activeStep === 'pen' && penFull
        ? copy.full
        : activeStep === 'pen' && petInReserve
        ? (phone ? copy.reservePhone : copy.reservePc)
        : activeStep === 'catch' && !inScope ? copy[phone ? 'ranchPhone' : 'ranchPc']
          : copy[phone ? 'phone' : 'pc'];
      shortDescription = activeStep === 'pen'
        ? penFull ? copy.shortFull : petInReserve ? copy.shortReserve : copy[phone ? 'shortPhone' : 'shortPc']
        : copy.short ?? '';
      if (key !== captionKey) {
        panel.dataset.step = activeStep;
        panel.dataset.context = rail;
        setText(label, copy.index);
        captionKey = key;
      }
      const dismiss = activeStep === 'mars' ? 'Понятно' : 'Пропустить';
      if (dismiss !== lastDismiss) {
        lastDismiss = dismiss;
        skip.textContent = dismiss;
        skip.setAttribute('aria-label', activeStep === 'mars' ? 'Закрыть подсказку о Марсе' : 'Пропустить обучение');
      }
      if (panel.hidden) panel.hidden = false;
      fitAndAnnounce();
    },
    canFit() { return canFit; },
    dispose() {
      listeners.abort();
      sizing?.disconnect();
      panel.hidden = true;
      live.textContent = '';
    },
  };
}
