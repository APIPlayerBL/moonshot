import { telescopeUpgradeOffer, shootingUpgradeOffer, shootingHitGain, telescopeDice, MAX_TELESCOPE_LEVEL, TELESCOPE_RANKS_PER_WORLD, MAX_SHOOTING_LEVEL, SHOOTING_RANKS_PER_WORLD, zoneRequirements, exoResearchRequirement, EXO_RESEARCH_FIRST_SPECIES_BONUS } from './ranch-economy.js';
import { ALL_PROGRESSION_ORDER, SOLAR_ZONES } from './solar-system.js';

export function nextGoal(unlockedZones) {
  const index = ALL_PROGRESSION_ORDER.findIndex(id => !unlockedZones.includes(id));
  if (index < 0) return null;
  const id = ALL_PROGRESSION_ORDER[index];
  const researchPoints = exoResearchRequirement(id);
  const research = researchPoints > 0
    ? { researchPoints, researchWorld: ALL_PROGRESSION_ORDER[index - 1] }
    : {};
  return { id, label:SOLAR_ZONES[id].label, ...zoneRequirements(id), ...research };
}

function opticalGroup(level) {
  return equipmentGroup(level,TELESCOPE_RANKS_PER_WORLD);
}

function equipmentGroup(level, ranksPerWorld) {
  const offset = level - 1;
  const zone = ALL_PROGRESSION_ORDER[Math.floor(offset / ranksPerWorld)];
  return { world:SOLAR_ZONES[zone].label, rank:offset % ranksPerWorld + 1 };
}

function dicePack(level, dice) {
  const pack = document.createElement('span');
  pack.className = 'telescope-dice-pack';
  const gold = dice.filter(type => type === 'gold').length;
  const normal = dice.length - gold;
  pack.dataset.level = String(level);
  pack.dataset.gold = String(gold);
  pack.dataset.normal = String(normal);
  pack.setAttribute('role','img');
  pack.setAttribute('aria-label','Уровень ' + level + '. Обычных кубиков ' + normal + ', золотых ' + gold);
  for (const [type, count] of [['normal',normal],['gold',gold]]) {
    if (!count) continue;
    const die = document.createElement('i');
    die.className = type;
    die.setAttribute('aria-hidden','true');
    pack.append(die);
    if (count > 1) pack.append('×' + count);
  }
  return pack;
}

function renderDice(level, opticalFloor) {
  const current = telescopeDice(level,opticalFloor);
  document.getElementById('telescopeDice').replaceChildren('Кубики',dicePack(level,current));
  const milestone = document.getElementById('telescopeDiceMilestone');
  milestone.hidden = level === MAX_TELESCOPE_LEVEL;
  if (milestone.hidden) { milestone.replaceChildren(); return; }
  for (let next = level + 1; next <= MAX_TELESCOPE_LEVEL; next++) {
    const dice = telescopeDice(next,opticalFloor);
    if (dice.length === current.length && dice.every((type,index)=>type===current[index])) continue;
    milestone.replaceChildren('Новый набор · ур. ' + next,dicePack(next,dice));
    return;
  }
  milestone.textContent = 'Дальше набор кубиков не меняется.';
}

export function createUpgradeMenu({ onBuy, onClose, setMoneyLine, setMoneyText }) {
  const get = id => document.getElementById(id);
  const dialog = get('upgrades');
  const button = get('openUpgrades');
  const feedback = get('upgradeFeedback');
  const close = get('closeUpgrades');
  const telescope = get('buyTelescope');
  const shooting = get('buyShooting');
  let telescopeCost = null, shootingCost = null;
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    button.setAttribute('aria-expanded', 'false');
    onClose();
  });
  telescope.addEventListener('click', () => onBuy('telescope'));
  shooting.addEventListener('click', () => onBuy('shooting'));
  function syncOfferAvailability(action, cost, balance) {
    const disabled = cost == null || cost > balance;
    if (action.disabled !== disabled) action.disabled = disabled;
  }
  function updateWallet({ balance }) {
    setMoneyLine(get('upgradeBalance'), balance, {prefix:'Баланс · '});
    syncOfferAvailability(telescope, telescopeCost, balance);
    syncOfferAvailability(shooting, shootingCost, balance);
  }

  function meter(key, title, value, target, unit = '') {
    const bar = get(key + 'Meter');
    get(key + 'Label').textContent = title + ' ' + value.toLocaleString('ru-RU') + ' / ' + target.toLocaleString('ru-RU') + unit;
    bar.max = target;
    bar.value = value;
    bar.dataset.ready = String(value >= target);
  }
  function displayTelescope(progression, openCount, balance) {
    const { telescopeLevel:level, opticalFloor = 1 } = progression;
    const offer = telescopeUpgradeOffer(level,openCount,opticalFloor);
    const active = opticalGroup(level);
    get('telescopeLevel').textContent = 'Ур. ' + level + ' из ' + MAX_TELESCOPE_LEVEL;
    get('telescopeWorld').textContent = active.world;
    get('telescopeRank').textContent = active.rank + '/' + TELESCOPE_RANKS_PER_WORLD;
    const steps = get('telescopeRankSteps');
    steps.replaceChildren(...Array.from({length:TELESCOPE_RANKS_PER_WORLD},(_,i)=>{
      const step = document.createElement('span');
      if (i < active.rank) step.className = 'is-reached';
      return step;
    }));
    renderDice(level,opticalFloor);

    telescopeCost = offer.status === 'ready' ? offer.cost : null;
    syncOfferAvailability(telescope,telescopeCost,balance);
    telescope.dataset.offer = offer.status;
    const benefit = get('telescopeBenefit');
    let note = '';
    if (offer.status === 'max-level') {
      setMoneyText(telescope,'Максимальный уровень');
    } else {
      const previousWorldFinished = active.rank === TELESCOPE_RANKS_PER_WORLD;
      const nextWorld = previousWorldFinished ? opticalGroup(offer.nextLevel).world : null;
      if (offer.status === 'locked-world') {
        setMoneyText(telescope,'Открой следующий мир');
        note = 'Для ур. ' + offer.nextLevel + ' сначала открой мир «' + nextWorld + '».';
      } else if (offer.prepaid) {
        setMoneyText(telescope,'Установить ур. ' + offer.nextLevel + ' бесплатно');
        note = (nextWorld ? 'Оптика мира «' + nextWorld + '». ' : '') + 'Этот уровень уже оплачен.';
      } else {
        setMoneyLine(telescope,offer.cost,{prefix:'Купить ур. ' + offer.nextLevel + ' за '});
        if (nextWorld) note = 'Следующая оптика · мир «' + nextWorld + '».';
      }
    }
    benefit.textContent = note;
    benefit.hidden = !note;
  }
  function displayShooting(progression, openCount, balance) {
    const { shootingLevel:level, legacyRangeFloor = 1 } = progression;
    const offer = shootingUpgradeOffer(level,openCount,legacyRangeFloor);
    const active = equipmentGroup(level,SHOOTING_RANKS_PER_WORLD);
    get('shootingLevel').textContent = 'Ур. ' + level + ' из ' + MAX_SHOOTING_LEVEL;
    get('shootingWorld').textContent = active.world;
    get('shootingRank').textContent = active.rank + '/' + SHOOTING_RANKS_PER_WORLD;
    const steps = get('shootingRankSteps');
    steps.replaceChildren(...Array.from({length:SHOOTING_RANKS_PER_WORLD},(_,i)=>{
      const step = document.createElement('span');
      if (i < active.rank) step.className = 'is-reached';
      return step;
    }));
    const currentGain = shootingHitGain(level,legacyRangeFloor);
    const nextGain = offer.nextLevel === null ? null : shootingHitGain(offer.nextLevel,legacyRangeFloor);
    const gainText = 'Каждое попадание: +' + currentGain
      + (nextGain !== null && nextGain !== currentGain ? ' → +' + nextGain : '') + ' м.';
    get('shootingBenefit').textContent = gainText
      + (nextGain === currentGain ? ' Следующий уровень пока не меняет прибавку.' : '');
    shootingCost = offer.status === 'ready' ? offer.cost : null;
    syncOfferAvailability(shooting,shootingCost,balance);
    shooting.dataset.offer = offer.status;
    const benefit = get('shootingOfferHint');
    const notes = level > offer.cap ? ['Установлено ранее.'] : currentGain > level ? ['Прежний бонус сохранён.'] : [];
    if (offer.status === 'max-level') {
      setMoneyText(shooting,'Максимальный уровень');
    } else {
      const nextWorld = SOLAR_ZONES[offer.nextRankWorld]?.label ?? equipmentGroup(offer.nextLevel,SHOOTING_RANKS_PER_WORLD).world;
      if (offer.status === 'locked-world') {
        setMoneyText(shooting,'Открой следующий мир');
        notes.push('Для ур. ' + offer.nextLevel + ' сначала открой мир «' + nextWorld + '».');
      } else {
        if (nextWorld !== active.world) notes.push('Следующий ранг · мир «' + nextWorld + '».');
        if (offer.prepaid) {
          setMoneyText(shooting,'Установить ур. ' + offer.nextLevel + ' бесплатно');
          notes.push('Этот уровень уже оплачен.');
        } else {
          setMoneyLine(shooting,offer.cost,{prefix:'Купить ур. ' + offer.nextLevel + ' за '});
        }
      }
    }
    benefit.textContent = notes.join(' ');
    benefit.hidden = !notes.length;
  }
  function render({progression, unlockedZones, economy}, message = '') {
    const {telescopeLevel, distance, research = 0} = progression;
    const opened = new Set(unlockedZones);
    const openCount = ALL_PROGRESSION_ORDER.reduce((count,id)=>count + Number(opened.has(id)),0);
    const goal = nextGoal(unlockedZones);
    const routeLength = ALL_PROGRESSION_ORDER.length;
    const worldNumber = goal ? ALL_PROGRESSION_ORDER.indexOf(goal.id) + 1 : routeLength;
    get('upgradeDestination').textContent = goal ? 'Следующий мир · ' + goal.label : 'Все миры открыты';
    get('upgradeWorldPosition').textContent = 'Мир ' + worldNumber + ' из ' + routeLength;
    get('upgradeRequirements').hidden = !goal;
    get('upgradeResearchRequirement').hidden = !goal?.researchPoints;
    if (goal) {
      meter('level', 'Телескоп', telescopeLevel, goal.telescopeLevel);
      meter('distance', 'Дальность', distance, goal.distance, ' м');
      if (goal.researchPoints) meter('research', 'Калибровка', research, goal.researchPoints);
    }
    const researchWorld = goal?.researchWorld ? SOLAR_ZONES[goal.researchWorld].label : null;
    const needDistance = goal && distance < goal.distance;
    const needTelescope = goal && telescopeLevel < goal.telescopeLevel;
    get('upgradeGoalHint').textContent = !goal ? 'Дальность зрения ' + distance.toLocaleString('ru-RU') + ' м.'
      : researchWorld ? 'Лови питомцев в мире «' + researchWorld + '»: любой улов даёт очки, редкий — больше, первый каждого вида — ещё +' + EXO_RESEARCH_FIRST_SPECIES_BONUS + '. Когда выполнены все три условия, мир откроется сам и бесплатно.'
      : needDistance && needTelescope ? 'Тренируйся в тире и улучши телескоп. За открытие мира платить не нужно.'
      : needDistance ? 'Уровня телескопа хватает. Добери дальность в тире, чтобы открыть мир бесплатно.'
      : needTelescope ? 'Дальности хватает. Улучши телескоп, чтобы открыть мир бесплатно.'
      : 'Выбери этот глобус в телескопе и удерживай его в центре 4 секунды. Открытие бесплатно.';
    displayTelescope(progression,openCount,economy.balance);
    displayShooting(progression,openCount,economy.balance);
    feedback.textContent = message;
    if (dialog.open && !dialog.contains(document.activeElement)) close.focus({preventScroll:true});
  }
  return {
    button, render, updateWallet,
    get isOpen() { return dialog.open; },
    open(snapshot) {
      render(snapshot);
      dialog.showModal();
      button.setAttribute('aria-expanded','true');
      dialog.querySelector('.upgrade-content').scrollTop = 0;
    },
    close() { dialog.close(); },
  };
}
