import { beginCatchScene } from './catch-scene.js';
import { PET_MODIFIERS, petModifierMultiplier } from './pet-modifiers.js';
import * as THREE from 'three';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createMoon, SCOPE_PITCH_LIMIT, SCOPE_YAW_LIMIT } from './moon.js';
import { createMars } from './mars.js';
import { createPlanetZone } from './planet-zone.js';
import { SOLAR_ZONES, SOLAR_ZONE_IDS, EXOPLANET_GATE_ZONE, transitChoices, isNavigableSolarZone, isPlayableZone, isZoneUnlocked, wildlifeSeedForZone } from './solar-system.js';
import { EXO_SYSTEMS, EXO_ZONES, EXO_STARS, isExoZone } from './exo-catalog.js';
import { PET_RARITY_META, telescopeOpticalLevel } from './ranch-economy.js';
import { PET_SPECIES } from './pet-species.js';
import { createRanchState, MAX_COINS, MAX_OWNED_RABBITS, MAX_SAVE_LENGTH, PRODUCTION_PERIOD_MS, petIncomePerPeriod, petSalePrice, validateRanchSave } from './ranch-state.js';
import { WILD_RARITY_WEIGHTS, WILD_SLOT_SPECIES } from './wildlife-rarity.js';
import { createRanchSaveStorage } from './ranch-save.js';
import { createRanchAudio } from './ranch-audio.js';
import { createInputMode } from './input-mode.js';
import { createScopePointerLock } from './scope-pointer-lock.js';
import { createWildlifeClock } from './wildlife-clock.js';
import { createAnimalLabelProjector } from './animal-labels.js';
import { createPlanetFlight } from './planet-flight.js';
import { createPlanetFlightVisuals } from './planet-flight-visuals.js';
import { paintFeedback } from './exo-vfx.js';
import { createPlanetPicker } from './planet-picker.js';
import { planetPickerGroups, planetAccess, requirementText, calibrationText } from './planet-picker-data.js';
import { createUpgradeMenu, nextGoal } from './upgrades.js';
import { createShootingRange } from './shooting-range.js';
import { formatMoney, formatMoneyExact } from './money-format.js';
import { createAnimalIncomeLabel } from './animal-income-label.js';
import { isPlatformPaused, platformGameplayNow, subscribePlatformPause } from './platform-pause.js';
import { createPerkShop } from './perk-shop.js';
import { createTutorialController, createTutorialProgressStorage } from './tutorial.js';
import { createTutorialView } from './tutorial-view.js';
import { getPlatformPerkState, getPlatformPerkEntitlements, subscribePlatformPerkStore, purchasePlatformPerk, refreshPlatformPerks } from './platform-perks.js';

const game = document.querySelector('#game');
const animalLabelLayer = document.querySelector('#animalLabelLayer');
const ranchHud = document.querySelector('#ranchHud');
const help = document.querySelector('#help');
const controls = document.querySelector('#controls');
const tutorialHint = document.querySelector('#tutorialHint');
const inputModeControls = document.querySelector('#inputModeControls');
const inputModeStatus = document.querySelector('#inputModeStatus');
const objective = document.querySelector('#objective');
const overview = document.querySelector('#overview');
const openScope = document.querySelector('#openScope');
const interactionLabel = openScope.querySelector('span');
const penPanel = document.querySelector('#penPanel');
const penAction = document.querySelector('#penAction');
const penActionLabel = document.querySelector('#penActionLabel');
const penPrompt = document.querySelector('#penPrompt');
const catchChoice = document.querySelector('#catchChoice');
const keepCaughtPet = document.querySelector('#keepCaughtPet');
const storeCaughtPet = document.querySelector('#storeCaughtPet');
const catchChoiceStatus = document.querySelector('#catchChoiceStatus');
const penIncome = document.querySelector('#penIncome');
const penFeedback = document.querySelector('#penFeedback');
const penCount = document.querySelector('#penCount');
const penFree = document.querySelector('#penFree');
const heldPet = document.querySelector('#heldPet');
const reserveCount = document.querySelector('#reserveCount');
const coinBalance = document.querySelector('#coinBalance');

const coinRate = document.querySelector('#coinRate');


const inventoryButton = document.querySelector('#openInventory');
const inventoryDialog = document.querySelector('#inventoryDialog');
const inventoryClose = document.querySelector('#closeInventory');
const inventoryPets = document.querySelector('#inventoryPets');
const inventoryTabs = document.querySelector('#inventoryTabs');
const inventoryTabButtons = Array.from(inventoryTabs.querySelectorAll('[role=tab]'));
const [inventoryTabReserve, , inventoryTabSave] = inventoryTabButtons;
const inventoryPanels = new Map(inventoryTabButtons.map(tab => [tab, document.getElementById(tab.getAttribute('aria-controls'))]));
const inventoryLists = {
  held: document.querySelector('#inventoryHeld'),
  reserve: document.querySelector('#inventoryReserve'),
  pen: document.querySelector('#inventoryPen'),
};
const audioMute = document.querySelector('#audioMute');
const audioVolume = document.querySelector('#audioVolume');
const audioVolumeValue = document.querySelector('#audioVolumeValue');
const inventoryPenRate = document.querySelector('#inventoryPenRate');
const rarityGuideRows = document.querySelector('#rarityGuideRows');
const planetMultipliers = document.querySelector('#planetMultipliers');
const inventoryHint = document.querySelector('#inventoryHint');
const inventoryFeedback = document.querySelector('#inventoryFeedback');
const reservePages = document.querySelector('#reservePages');
const reservePrevious = document.querySelector('#reservePrevious');
const reserveNext = document.querySelector('#reserveNext');
const reservePageNumber = document.querySelector('#reservePageNumber');
const saveStatus = document.querySelector('#saveStatus');
const inventorySaveStatus = document.querySelector('#inventorySaveStatus');
const saveExport = document.querySelector('#saveExport');
const saveOriginal = document.querySelector('#saveOriginal');
const saveChoose = document.querySelector('#saveChoose');
const saveImportFile = document.querySelector('#saveImportFile');
const saveImportReview = document.querySelector('#saveImportReview');
const saveImportSummary = document.querySelector('#saveImportSummary');
const saveImportConfirm = document.querySelector('#saveImportConfirm');
const saveImportCancel = document.querySelector('#saveImportCancel');
const exitScope = document.querySelector('#exitScope');
const exitScopeKey = document.querySelector('#exitScopeKey');
const backMoon = document.querySelector('#backMoon');
const backMoonKey = document.querySelector('#backMoonKey');
const scopeTitle = document.querySelector('#scopeTitle');
const scopeHeading = document.querySelector('.scope-heading');
const findTransitDisk = document.querySelector('#findTransitDisk');
const scopePreviousTarget = document.querySelector('#scopePreviousTarget');
const scopeNextTarget = document.querySelector('#scopeNextTarget');
const openExoSystems = document.querySelector('#openExoSystems');
const closeExoSystems = document.querySelector('#closeExoSystems');
const exoSystemsDialog = document.querySelector('#exoSystemsDialog');
const exoSystemPicker = document.querySelector('#exoSystemPicker');
const exoSystemChoice = document.querySelector('#exoSystemChoice');
const exoWorldChoice = document.querySelector('#exoWorldChoice');
const exoHostReadout = document.querySelector('#exoHostReadout');
const observeExoStar = document.querySelector('#observeExoStar');
const scopePurchase = document.querySelector('#scopePurchase');
const scopePurchaseLabel = document.querySelector('#scopePurchaseLabel');
const scopePurchaseProgress = document.querySelector('#scopePurchaseProgress');
const scopePurchaseStatus = document.querySelector('#scopePurchaseStatus');
const catchCount = document.querySelector('#catchCount');
const scopeHud = document.querySelector('#scopeHud');
const scopeApertureVeil = document.querySelector('#scopeApertureVeil');
const flightCurtain = document.querySelector('#flightCurtain');
const flightStatus = document.querySelector('#flightStatus');
const scopeStage = document.querySelector('#scopeStage');
const scopeLens = document.querySelector('#scopeLens');
const scopeAim = document.querySelector('#scopeAim');
const scopeNavAim = document.querySelector('#scopeNavAim');
const scopeStatus = document.querySelector('#scopeStatus');
const scopeLockHint = document.querySelector('#scopeLockHint');
const scopeAccessHint = document.querySelector('#scopeAccessHint');
const error = document.querySelector('#error');
const wildlifeTimers = ['#ranchWildlifeTime', '#scopeWildlifeTime'].map(id => document.querySelector(id));
const wildlifeNote = document.querySelector('#ranchWildlifeNote');
const wildlifeAnnounce = document.querySelector('#wildlifeAnnounce');

const HOLD_MS = 4000;
const PLANET_HOLD_MS = 1600;
const PLANET_PURCHASE_MS = 4000;
const MAX_PURCHASE_FRAME_GAP_MS = 250;
const FLIGHT_REVEAL_MS = 180;
const DEFAULT_DESTINATION = 'mars';
const EXO_SYSTEM_BY_ID = new Map(EXO_SYSTEMS.map(system => [system.id, system]));
const MAX_CACHED_EXO_SCENES = 3;
const WILDLIFE_NOTICE_MS = 2800;
const ANIMAL_LABEL_SAMPLE_MS = 1000 / 12;
const ANIMAL_LABEL_LIMIT = 8;
const MAX_PRODUCTION_GAP_MS = 1500;
const AUTOSAVE_ACTIVE_MS = 5000;
const RESERVE_PAGE_SIZE = 24;
const formatCount = new Intl.NumberFormat('ru-RU');
const formatChanceWeight = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const TELESCOPE = new THREE.Vector2(0, 16);
const TELESCOPE_REACH = 3.4;
const RARITIES = PET_RARITY_META;

function petTitle(pet) {
  const species = pet.species ?? 'rabbit';
  const rarity = RARITIES[pet.rarity];
  return species === 'rabbit' ? `${rarity.name} кролик` : `${PET_SPECIES[species].label} · ${rarity.tier.toLowerCase()}`;
}
function petHome(pet) {
  return SOLAR_ZONES[PET_SPECIES[pet.species ?? 'rabbit'].zone];
}
function productionPerSecond(rate) {
  return rate * (1000 / PRODUCTION_PERIOD_MS);
}

const moneyUnits = Object.freeze({
  bare: ['', ' монет'],
  coins: [' мон.', ' монет'],
  rate: [' мон./с', ' монет в секунду'],
});
const moneyLines = new WeakMap();

function setMoneyLine(node, value, { prefix = '', suffix = '', unit = 'coins', plus = false } = {}) {
  let line = moneyLines.get(node);
  if (!line || line.prefix !== prefix || line.suffix !== suffix || line.unit !== unit || line.plus !== plus) {
    const shown = document.createElement('span');
    shown.className = 'money-value';
    shown.setAttribute('aria-hidden', 'true');
    const exact = document.createElement('span');
    exact.className = 'money-exact';
    const visualUnit = document.createElement('span');
    visualUnit.setAttribute('aria-hidden', 'true');
    visualUnit.textContent = moneyUnits[unit][0];
    node.replaceChildren(prefix, shown, visualUnit, exact, suffix);
    line = { prefix, suffix, unit, plus, shown, exact, value: undefined };
    moneyLines.set(node, line);
  }
  if (Object.is(line.value, value)) return;
  const exact = formatMoneyExact(value) + moneyUnits[unit][1];
  line.shown.title = (plus ? '+' : '') + exact;
  const compact = (plus ? '+' : '') + formatMoney(value);
  if (line.shown.textContent !== compact) line.shown.textContent = compact;
  line.exact.textContent = (plus ? 'плюс ' : '') + exact;
  line.value = value;
}

function setMoneyText(node, text = '') {
  moneyLines.delete(node);
  if (node.textContent !== text) node.textContent = text;
}
function rectsOverlap(a, b, gap = 4) {
  return a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;
}
function placeAnimalPill(point, size, viewport, lens, blocked) {
  if (!size.width || !size.height) return null;
  const inset = 4;
  const circle = lens ? {
    x: (lens.left + lens.right) / 2,
    y: (lens.top + lens.bottom) / 2,
    radius: Math.min(lens.width, lens.height) / 2 - inset,
  } : null;
  const half = size.width / 2;
  for (const rise of [0, 15, 29, 43]) {
    for (const offset of [0, -16, 16, -30, 30]) {
      const left = point.x - half + offset;
      const bottom = point.y - 3 - rise;
      const box = { left, top: bottom - size.height, right: left + size.width, bottom };
      if (box.left < viewport.left + inset || box.right > viewport.right - inset ||
          box.top < viewport.top + inset || box.bottom > viewport.bottom - inset) continue;
      if (circle) {
        const farX = Math.max(Math.abs(box.left - circle.x), Math.abs(box.right - circle.x));
        const farY = Math.max(Math.abs(box.top - circle.y), Math.abs(box.bottom - circle.y));
        if (Math.hypot(farX, farY) > circle.radius) continue;
      }
      if (!blocked.some(other => rectsOverlap(box, other))) return box;
    }
  }
  return null;
}
function renderRarityGuide() {
  const rows = Object.entries(RARITIES).map(([rarity, visual]) => {
    const row = document.createElement('li');
    row.dataset.rarity = rarity;
    row.style.setProperty('--coat', visual.color);
    setMoneyLine(row, productionPerSecond(petIncomePerPeriod({ rarity, species: 'rabbit' })), {
      prefix: `${visual.tier}: ${formatChanceWeight.format(WILD_RARITY_WEIGHTS[rarity])}% · `, unit: 'rate', plus: true,
    });
    return row;
  });
  rarityGuideRows.replaceChildren(...rows);
  const planets = SOLAR_ZONE_IDS.map(id => {
    const item = document.createElement('li');
    const { label, multiplier } = SOLAR_ZONES[id];
    item.dataset.planet = id;
    item.textContent = isNavigableSolarZone(id) ? `${label} ×${multiplier}` : `${label} · архивный доход без повышения`;
    return item;
  });
  planetMultipliers.replaceChildren(...planets);
}

function toggleHelp() {
  controls.hidden = !controls.hidden;
  help.setAttribute('aria-expanded', String(!controls.hidden));
}
help.addEventListener('click', toggleHelp);

function run() {
  const wildlifeClock = createWildlifeClock();
  let wildlifeCycle = wildlifeClock.read();
  const realizedWildlife = new WeakMap();
  let wildlifeDisplay = '';
  let publishedWildlifeGeneration = -1;
  let wildlifeNoticePending = false;
  let wildlifeNoticeUntil = 0;
  let wildlifeNoticeVisible = false;
  const inputPreferences = createInputMode();
  let effectiveInputMode = inputPreferences.get().effective;
  document.documentElement.dataset.inputMode = effectiveInputMode;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 420);
  const mapCamera = new THREE.PerspectiveCamera(57, 1, 0.1, 420);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.tabIndex = 0;
  game.append(renderer.domElement);

  const world = createWorld(scene);
  const range = createShootingRange({ scene, renderer, stations:world.shootingStations });
  const player = createPlayer(scene, camera, renderer.domElement, world.boxes);
  player.setInputMode(effectiveInputMode);
  const tutorialRoom = document.getElementById('onlinePanel');
  const tutorialRoomControls = document.getElementById('onlineControls');
  let tutorial = null, tutorialView = null, tutorialPageActive = true, tutorialPaintKey = '';
  const ranch = createRanchState({getEntitlements:getPlatformPerkEntitlements});
  const storage = createRanchSaveStorage();
  const audio = createRanchAudio();
  let audioCueSerial = 0;
  let inventoryTab = inventoryTabReserve;
  let inventoryOpener = null;
  let saveDirty = false;
  let saveActiveMs = 0;
  let saveMode = 'ready';
  let protectedSaveRaw = null;
  let pendingImport = null;
  let importRequest = 0;
  let reservePage = 0;
  let ranchSnapshot = ranch.getSnapshot();
  let lastProductionSample = null;

  const counterList = document.querySelector('#rarityCounters');
  const rarityCounters = Object.fromEntries(Object.entries(RARITIES).map(([rarity, visual]) => {
    const existing = document.getElementById(`count-${rarity}`);
    if (existing) return [rarity, { value: existing, extra: false }];
    const group = document.createElement('span');
    const dot = document.createElement('i');
    const value = document.createElement('span');
    group.className = 'rarity-counter';
    group.title = visual.tier;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', visual.tier);
    group.style.setProperty('--color', visual.color);
    group.hidden = true;
    dot.setAttribute('aria-hidden', 'true');
    value.id = `count-${rarity}`;
    value.textContent = '0';
    group.append(dot, value);
    counterList.append(group);
    return [rarity, { value, group, extra: true }];
  }));
  let overviewMode = false;
  let scopeActive = false;
  const flightTimeline = createPlanetFlight();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activeFlight = null;
  let flightRevealStart = null;
  let flightNoticeTimer;
  const scopeScenes = new Map();
  const animalLabelProjector = createAnimalLabelProjector();
  const animalPills = new Map();
  const ranchLabelObstacles = [
    document.querySelector('#ranchHud .top > :first-child'),
    document.querySelector('.ranch-nav'), penPanel, openScope, catchChoice, controls, document.querySelector('.quick-camera'), tutorialHint,
  ];
  const scopeLabelObstacles = [scopeHeading, document.querySelector('.scope-actions'), document.querySelector('.scope-readout'), findTransitDisk, scopePurchase, scopeAim, scopeNavAim, tutorialHint];
  let labelContext = '';
  let labelTargetsSignature = '';
  let labelProtectionKey = '';
  let lastLabelSample = -Infinity;
  let scopeZone = 'moon';
  let moonTransitDestination = DEFAULT_DESTINATION;
  let rememberedExoSystem = EXO_SYSTEMS[0]?.id ?? '';
  let exoMenuOpener = null;
  let planetPickerOpener = null;
  const planetPicker = createPlanetPicker({
    onSelect(destination) {
      if (!planetPicker.isOpen || !scopeActive || !scopeCanObserve()) return false;
      try {
        if (!chooseScopeDestination(destination)) return false;
      } catch (error) {
        console.error('Unable to choose telescope destination:', destination, error);
        return false;
      }
      if (isExoZone(destination)) rememberedExoSystem = EXO_ZONES[destination].systemId;
      planetPickerOpener = renderer.domElement;
      return true;
    },
    onClose() {
      if (scopeActive && scopeCanObserve()) restoreModalFocus(planetPickerOpener);
      planetPickerOpener = null;
    },
  });
  document.querySelector('.scope-actions').prepend(planetPicker.button);
  planetPicker.button.addEventListener('click', showPlanetPicker);
  for (const [button, title] of [[scopePreviousTarget, 'Предыдущий глобус'], [scopeNextTarget, 'Следующий глобус']]) {
    button.removeAttribute('aria-keyshortcuts');
    button.title = title;
  }
  let moonReturnYaw = 0;
  let moonReturnPitch = 0;
  let transitArmed = false;
  let transitCentered = false;
  let purchasedAim = null;
  let purchaseDwell = null;
  let goalFound = false;
  let focusTarget = null;
  let focusWildToken = null;
  let focusSince = 0;
  let focusProgress = 0;
  let scopeMessage = '';
  let scopeYaw = 0;
  let scopePitch = 0;
  let lensDiameter = 1;
  let panPointer = null;
  let hoverPointer = null;
  let catchScene = null;
  let rangeMode = null;
  let upgradeOpener = null;
  let progressionTask = '';
  const upgrades = createUpgradeMenu({
    setMoneyLine, setMoneyText, onBuy:buyUpgrade,
    onClose() {
      player.setEnabled(!overviewMode && !scopeActive && !inventoryDialog.open && !rangeMode && !catchScene);
      updateRanchHud();
      restoreModalFocus(upgradeOpener);
      upgradeOpener = null;
    },
  });
  let catchChoicePetId = null;
  let catchChoicePress = null;
  let elapsed = 0;
  const scopeLock = createScopePointerLock(scopeStage, {
    eligible: () => scopeActive && !scopeHud.hidden && effectiveInputMode === 'pc' && canAimScope() && !inventoryDialog.open,
    onChange: state => {
      if (state === 'locked') releasePan();
      if (state === 'free') cancelCenteredPurchase();
      if (scopeActive) updateScopeHud();
    },
  });

  function clearAnimalLabels() {
    if (animalPills.size) animalLabelLayer.replaceChildren();
    animalPills.clear();
    labelContext = '';
    labelTargetsSignature = '';
    labelProtectionKey = '';
    lastLabelSample = -Infinity;
  }
  function animalLabelObstacles(wild, viewport) {
    const rects = (wild ? scopeLabelObstacles : ranchLabelObstacles)
      .map(node => node?.getBoundingClientRect())
      .filter(rect => rect && rect.width && rect.height);
    if (!wild && effectiveInputMode === 'phone') {
      // The touch sticks are separate from the HUD; don't place a plate above them.
      rects.push(
        { left: viewport.left, right: viewport.left + 130, top: viewport.bottom - 130, bottom: viewport.bottom },
        { left: viewport.right - 102, right: viewport.right, top: viewport.bottom - 110, bottom: viewport.bottom },
      );
    }
    return rects;
  }
  function labelPillFor(target, wild) {
    const key = target.key ?? target.id;
    let entry = animalPills.get(key);
    if (!entry) {
      const node = document.createElement('div');
      node.className = 'animal-label';
      node.style.visibility = 'hidden';
      const tier = document.createElement('strong');
      tier.className = 'animal-label-tier';
      const income = document.createElement('span');
      income.className = 'animal-label-income';
      const incomeLabel = createAnimalIncomeLabel(income);
      node.append(tier, income);
      animalLabelLayer.append(node);
      entry = { node, tier, incomeLabel, content: '', size: null, transform: '' };
      animalPills.set(key, entry);
    }
    const rarity = RARITIES[target.rarity];
    const record = wild ? { rarity: target.rarity, species: target.species, legacyBaseRate: false } : target.pet;
    if (entry.incomeLabel.set(productionPerSecond(perkPetIncome(record)), wild)) entry.size = null;
    const content = `${target.rarity}:${target.species}:${wild}`;
    if (entry.content !== content) {
      entry.content = content;
      entry.tier.textContent = rarity.tier;
      entry.node.style.setProperty('--coat', rarity.color);
      entry.node.dataset.rarity = target.rarity;
      entry.node.dataset.species = target.species;
      entry.node.dataset.context = wild ? 'wild' : 'owned';
      entry.node.dataset.labelKey = String(key);
      entry.size = null;
    }
    return entry;
  }
  function drawAnimalLabels(now, labelCamera, scopedScene = null) {
    if (document.hidden || overviewMode || inventoryDialog.open || upgrades.isOpen || rangeMode || catchScene || planetPicker.isOpen) {
      clearAnimalLabels();
      return;
    }
    const wild = scopedScene !== null;
    const context = wild ? `${scopeZone}:${wildlifeCycle.generation}` : 'ranch';
    if (labelContext !== context) {
      clearAnimalLabels();
      labelContext = context;
    }
    const targets = (wild ? scopedScene.getAnimalLabelTargets() : world.pen.getAnimalLabelTargets())
      .filter(target => target?.root?.visible && (target.key ?? target.id) != null && Object.hasOwn(RARITIES, target.rarity) && (wild || target.pet));
    const signature = targets.map(target => target.key ?? target.id).join('|');
    const protection = wild ? String(scopeNavAim.hidden) : `${effectiveInputMode}:${penPanel.hidden}:${openScope.hidden}`;
    if (signature === labelTargetsSignature && protection === labelProtectionKey && now - lastLabelSample < ANIMAL_LABEL_SAMPLE_MS) return;
    labelTargetsSignature = signature;
    labelProtectionKey = protection;
    lastLabelSample = now;
    if (!targets.length) {
      if (animalPills.size) clearAnimalLabels();
      return;
    }

    const viewport = renderer.domElement.getBoundingClientRect();
    const lens = wild ? scopeLens.getBoundingClientRect() : null;
    const labelScene = wild ? scopedScene.scene : scene;
    const isOccluded = wild ? (from, to) => scopedScene.isAnimalLabelOccluded(from, to) : null;
    const points = animalLabelProjector.project({ scene: labelScene, camera: labelCamera, targets, viewport, lens, isOccluded })
      .slice().sort((a, b) => a.depth - b.depth).slice(0, ANIMAL_LABEL_LIMIT);
    const activeKeys = new Set(points.map(({ target }) => target.key ?? target.id));
    for (const [key, entry] of animalPills) {
      if (activeKeys.has(key)) continue;
      entry.node.remove();
      animalPills.delete(key);
    }

    // Batch element writes, then read measurements, then place without pushing the HUD around.
    const entries = points.map(point => [point, labelPillFor(point.target, wild)]);
    for (const [, entry] of entries) {
      if (!entry.size) entry.size = { width: entry.node.offsetWidth, height: entry.node.offsetHeight };
    }
    const blocked = animalLabelObstacles(wild, viewport);
    for (const [point, entry] of entries) {
      const box = placeAnimalPill(point, entry.size, viewport, lens, blocked);
      if (!box) {
        if (entry.node.style.visibility !== 'hidden') entry.node.style.visibility = 'hidden';
        continue;
      }
      blocked.push(box);
      const transform = `translate(${Math.round(box.left)}px, ${Math.round(box.top)}px)`;
      if (entry.transform !== transform) {
        entry.transform = transform;
        entry.node.style.transform = transform;
      }
      if (entry.node.style.visibility !== 'visible') entry.node.style.visibility = 'visible';
    }
  }
  function nearTelescope() {
    return Math.hypot(player.root.position.x - TELESCOPE.x, player.root.position.z - TELESCOPE.y) <= TELESCOPE_REACH;
  }
  function ranchContext() {
    if (overviewMode || scopeActive || inventoryDialog.open || upgrades.isOpen || rangeMode || catchScene) return null;
    if (world.pen.contains(player.root.position)) return 'pen';
    if (range.nearest(player.root.position)) return 'range';
    return nearTelescope() ? 'telescope' : null;
  }
  function showUpgrades(event) {
    if (scopeActive || inventoryDialog.open || upgrades.isOpen || rangeMode || catchScene) return;
    dismissCatchChoice();
    clearAnimalLabels();
    upgradeOpener = event?.currentTarget === upgrades.button ? upgrades.button : null;
    player.setEnabled(false);
    upgrades.open(ranch.getSnapshot());
    syncEconomyHud();
    updateRanchHud();
  }
  function buyUpgrade(item) {
    if (!upgrades.isOpen || !scopeCanObserve()) return;
    tickProduction();
    const previous = ranch.getSnapshot().progression;
    const result = item === 'telescope' ? ranch.upgradeTelescope() : ranch.upgradeShooting();
    if (result.status === 'locked-world') {
      upgrades.render(ranch.getSnapshot(), 'Сначала открой мир «' + SOLAR_ZONES[result.zone].label + '».');
      return;
    }
    if (result.status !== 'upgraded') return;
    saveChange();
    syncRanchHud();
    audio.playCue('coin', ++audioCueSerial);
    const newOptics = item === 'telescope' && effectiveOptics(ranchSnapshot.progression) > effectiveOptics(previous);
    let feedback = item === 'telescope' ? 'Телескоп ур. ' + result.level
      : 'Тир ур. ' + result.level + ' · Каждое попадание добавляет ' + result.level * (getPlatformPerkEntitlements().range ? 2 : 1) + ' м дальности.';
    if (item === 'telescope' && result.cost === 0) feedback += ' · Оплачено ранее';
    if (newOptics) feedback += previous.pendingRoll ? ' · Новый набор после сохранённого броска.' : ' · Новый набор кубиков.';
    upgrades.render(ranchSnapshot, feedback);
  }
  function startTraining() {
    const station = range.nearest(player.root.position);
    if (!station || range.active || document.hidden || isPlatformPaused()) return;
    dismissCatchChoice();
    clearAnimalLabels();
    const hudWasHidden = ranchHud.hidden, labelsWereHidden = animalLabelLayer.hidden;
    rangeMode = 'training';
    player.setEnabled(false);
    ranchHud.hidden = animalLabelLayer.hidden = true;
    const {progression, unlockedZones} = ranch.getSnapshot();
    function onShots(shots) {
      // Only a completed visual pulse reaches this callback. Never credit on
      // launch, on leaving, or by multiplying elapsed time by the shot rate.
      if (rangeMode !== 'training' || shots !== 1) return null;
      const {distanceGain} = ranch.trainShooting(1);
      if (distanceGain) saveChange();
      audio.playCue('training-hit', ++audioCueSerial);
      const snapshot = ranch.getSnapshot();
      return { distanceGain, distance:snapshot.progression.distance, next:nextGoal(snapshot.unlockedZones) };
    }
    function finish() {
      if (rangeMode !== 'training') return;
      rangeMode = null;
      syncRanchHud();
      ranchHud.hidden = hudWasHidden;
      animalLabelLayer.hidden = labelsWereHidden;
      player.setEnabled(!overviewMode && !scopeActive && !inventoryDialog.open && !upgrades.isOpen && !catchScene);
      updateRanchHud();
      renderer.domElement.focus({preventScroll:true});
    }
    if (!range.train({station, player, distance:progression.distance, next:nextGoal(unlockedZones),
      onShots, onFinish:finish, onCancel:finish})) finish();
  }
  function showPenFeedback(status, message) {
    penFeedback.dataset.status = status;
    penFeedback.textContent = message;
    if (status === 'placed') paintFeedback(penFeedback, 'pen', reducedMotion.matches);
  }
  function perkPetIncome(pet) {
    return petIncomePerPeriod(pet) * (getPlatformPerkEntitlements().income ? 2 : 1);
  }
  function syncEconomyHud() {
    const { balance, coinsPerPeriod } = ranch.getSnapshot().economy;
    setMoneyLine(coinBalance, balance, { unit: 'bare' });

    setMoneyLine(coinRate, productionPerSecond(coinsPerPeriod), { unit: 'rate', plus: true });
    if (upgrades.isOpen) upgrades.updateWallet({ balance });
  }
  function setSaveStatus(status) {
    saveMode = status;
    const descriptions = {
      ready: ['Сохранения ещё нет', 'Прогресс сохранится в этом браузере после первого изменения.'],
      saved: ['Автосохранение работает', 'Последняя запись в этом браузере успешна.'],
      unavailable: ['Сохранение недоступно', 'Прогресс в этой вкладке доступен. Скачай копию, чтобы его не потерять.'],
      'invalid-existing': ['Старая копия не изменена', 'Локальная копия повреждена, слишком велика или другой версии. Она не перезаписана.'],
      'invalid-data': ['Сохранить не удалось', 'Данные не прошли проверку и не были записаны в браузер.'],
    };
    const [label, detail] = descriptions[status] ?? descriptions.unavailable;
    saveStatus.textContent = label;
    inventorySaveStatus.textContent = detail;
    saveStatus.dataset.status = inventorySaveStatus.dataset.status = status;
    saveOriginal.hidden = typeof protectedSaveRaw !== 'string';
  }
  function loadSavedRanch() {
    const saved = storage.read();
    if (saved.status === 'valid' && ranch.restoreSave(saved.raw).status === 'restored') {
      setSaveStatus('saved');
      if (ranch.serializeSave() !== saved.raw) saveChange();
    } else if (saved.status === 'empty') {
      setSaveStatus('ready');
    } else if (saved.status === 'unavailable') {
      setSaveStatus('unavailable');
    } else {
      protectedSaveRaw = saved.raw ?? null;
      setSaveStatus('invalid-existing');
    }
  }
  function saveProgress(replaceInvalid = false) {
    if (!saveDirty) return saveMode === 'saved';
    saveActiveMs = 0;
    if (saveMode === 'invalid-existing' && !replaceInvalid) return false;
    const result = storage.write(ranch.serializeSave(), { replaceInvalid });
    if (result.status === 'invalid-existing' && typeof protectedSaveRaw !== 'string') {
      protectedSaveRaw = result.raw ?? storage.read().raw ?? null;
    }
    setSaveStatus(result.status);
    if (result.status === 'saved') saveDirty = false;
    return result.status === 'saved';
  }
  function saveChange() {
    saveDirty = true;
    saveProgress();
  }
  function resetProductionClock() {
    lastProductionSample = null;
  }
  function tickProduction() {
    if (!scopeCanObserve()) {
      resetProductionClock();
      return;
    }
    const now = Math.floor(platformGameplayNow());
    const previous = lastProductionSample;
    if (previous !== null && now <= previous) return;
    lastProductionSample = now;
    if (previous === null || now - previous > MAX_PRODUCTION_GAP_MS) return;
    const { coinsPerPeriod, balance } = ranch.getSnapshot().economy;
    if (!coinsPerPeriod || balance >= MAX_COINS) return;
    if (ranch.advanceProduction(now - previous) > 0) syncEconomyHud();
    saveDirty = true;
    saveActiveMs += now - previous;
    if (saveActiveMs >= AUTOSAVE_ACTIVE_MS) saveProgress();
  }
  function effectiveOptics({telescopeLevel, opticalFloor}) {
    return Math.max(opticalFloor, telescopeOpticalLevel(telescopeLevel));
  }
  function syncRanchHud() {
    const previousPet = ranchSnapshot.heldPet;
    ranchSnapshot = ranch.getSnapshot();
    const {telescopeLevel, shootingLevel, distance, research} = ranchSnapshot.progression;
    world.setTelescopeLevel(telescopeLevel, effectiveOptics(ranchSnapshot.progression));
    range.setLevel(shootingLevel);
    world.setShootingLevel(shootingLevel);
    const next = nextGoal(ranchSnapshot.unlockedZones);
    progressionTask = !next ? '' : next.researchPoints && research < next.researchPoints
      ? 'Калибровка · ' + SOLAR_ZONES[next.researchWorld].label + ' · ' + research + ' / ' + next.researchPoints
      : distance < next.distance ? 'Тренируй зрение в тире'
      : telescopeLevel < next.telescopeLevel ? 'Улучши телескоп' : 'Открой мир · ' + next.label;
    const { heldPet: current, reserve, pen, counts, total, capacity } = ranchSnapshot;
    if (catchChoicePetId !== null && catchChoicePetId !== current?.id) dismissCatchChoice();
    if (current?.id !== previousPet?.id || current?.rarity !== previousPet?.rarity || current?.species !== previousPet?.species || (current?.modifiers??[]).join() !== (previousPet?.modifiers??[]).join()) {
      player.carry(current?.rarity ?? null, current?.species ?? 'rabbit', current?.modifiers ?? []);
    }
    for (const [rarity, { value, group, extra }] of Object.entries(rarityCounters)) {
      const count = counts[rarity] ?? 0;
      if (value.textContent !== String(count)) value.textContent = String(count);
      if (extra && group.hidden !== !count) group.hidden = !count;
    }
    catchCount.textContent = String(total);
    penCount.textContent = `${pen.length}/${capacity}`;
    penFree.textContent = String(capacity - pen.length);
    heldPet.textContent = current ? `В руках: ${petTitle(current)} · ×${petModifierMultiplier(current)}` : 'Руки свободны';
    heldPet.dataset.petId = current?.id ?? '';
    heldPet.dataset.species = current ? current.species ?? 'rabbit' : '';
    heldPet.dataset.rarity = current?.rarity ?? '';
    heldPet.dataset.planet = current ? petHome(current).id : '';
    setMoneyLine(penIncome, productionPerSecond(ranchSnapshot.economy.coinsPerPeriod), { unit: 'rate', plus: true });
    reserveCount.hidden = reserve.length === 0;
    reserveCount.textContent = `В запасе: ${reserve.length}`;
    syncEconomyHud();
    if (inventoryDialog.open) renderInventory();
  }
  function inventoryResult(status, message, amount = null) {
    inventoryFeedback.dataset.status = status;
    if (amount === null) setMoneyText(inventoryFeedback, message);
    else setMoneyLine(inventoryFeedback, amount, { prefix: message });
  }
  function renderInventory() {
    const { heldPet: current, reserve, pen, capacity, economy } = ranchSnapshot;
    setMoneyLine(inventoryPenRate, productionPerSecond(economy.coinsPerPeriod), { unit: 'rate', plus: true });
    const nearPen = world.pen.contains(player.root.position);
    inventoryHint.textContent = nearPen
      ? `Мой загон: ${pen.length}/${capacity}. Можно поселять и забирать питомцев.`
      : 'Чтобы поселить или забрать питомца, зайди в «Мой загон».';
    const pageCount = Math.max(1, Math.ceil(reserve.length / RESERVE_PAGE_SIZE));
    reservePage = Math.max(0, Math.min(reservePage, pageCount - 1));
    reservePages.hidden = pageCount === 1;
    reservePrevious.disabled = reservePage === 0;
    reserveNext.disabled = reservePage === pageCount - 1;
    reservePageNumber.textContent = `${reservePage + 1} / ${pageCount}`;
    const groups = [
      ['В руках', current ? [current] : [], current ? 1 : 0, 'held'],
      ['В запасе', reserve.slice(reservePage * RESERVE_PAGE_SIZE, (reservePage + 1) * RESERVE_PAGE_SIZE), reserve.length, 'reserve'],
      ['В загоне', pen, pen.length, 'pen'],
    ];
    function action(text, code, pet, disabled) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.dataset.action = code;
      button.dataset.petId = pet.id;
      button.disabled = Boolean(disabled);
      return button;
    }
    for (const [location, pets, total, kind] of groups) {
      const group = document.createElement('section');
      const heading = document.createElement('h3');
      heading.textContent = `${location} · ${total}`;
      group.append(heading);
      if (!pets.length) {
        const empty = document.createElement('p');
        empty.className = 'pet-empty';
        empty.textContent = 'Нет питомцев';
        group.append(empty);
      } else {
        const list = document.createElement('ul');
        list.className = 'pet-list';
        for (const pet of pets) {
          const row = document.createElement('li');
          row.className = 'pet-row';
          row.dataset.petId = pet.id;
          row.dataset.location = kind;
          row.dataset.species = pet.species ?? 'rabbit';
          row.dataset.rarity = pet.rarity;
          const home = petHome(pet);
          row.dataset.planet = home.id;
          row.dataset.legacyBaseRate = String(Boolean(pet.legacyBaseRate));
          if (kind === 'pen') row.dataset.slot = String(pet.slot);
          row.style.setProperty('--coat', RARITIES[pet.rarity].color);
          const identity = document.createElement('div');
          identity.className = 'pet-identity';
          const title = document.createElement('strong');
          title.textContent = `${PET_SPECIES[row.dataset.species].label} · №${pet.id.slice('rabbit-'.length)}`;
          const income = document.createElement('span');
          income.className = 'pet-income';
          const conditional = kind === 'pen' ? '' : ' в загоне';
          const legacy = pet.legacyBaseRate ? ' · без множителя Марса' : '';
          const modifier = kind === 'pen' ? '' : ` · ×${petModifierMultiplier(pet)}`;
          setMoneyLine(income, productionPerSecond(perkPetIncome(pet)), {
            prefix: `${RARITIES[pet.rarity].tier} · ${home.label} · `,
            suffix: `${modifier}${conditional}${legacy}`, unit: 'rate', plus: true,
          });
          identity.append(title, income);
          for (const id of pet.modifiers ?? []) {
            const bonus = PET_MODIFIERS[id];
            const badge = document.createElement('span');
            badge.className = 'pet-income';
            badge.style.color = bonus.color;
            badge.textContent = `${bonus.label} +${bonus.bonus * 100}%`;
            identity.append(badge);
          }
          row.append(identity);
          const buttons = document.createElement('div');
          buttons.className = 'pet-buttons';
          if (kind === 'held') buttons.append(action('В запас', 'store-held', pet));
          if (kind === 'reserve') buttons.append(
            action('Взять', 'take', pet, current),
            action('Поселить', 'place-reserve', pet, !nearPen || pen.length >= capacity),
          );
          if (kind === 'pen') buttons.append(action('Забрать в запас', 'store-pen', pet, !nearPen));
          const salePrice = petSalePrice(pet);
          const sell = action('', 'sell', pet);
          setMoneyLine(sell, salePrice, { prefix: 'Продать · ' });
          buttons.append(sell);
          row.append(buttons);
          list.append(row);
        }
        group.append(list);
      }
      inventoryLists[kind].replaceChildren(group);
    }
  }
  function selectInventoryTab(tab) {
    if (!inventoryPanels.has(tab)) return;
    if (inventoryTab === inventoryTabSave && tab !== inventoryTabSave) {
      resetImportPreview();
      inventoryResult('', '');
    }
    inventoryTab = tab;
    for (const [button, panel] of inventoryPanels) {
      const selected = button === tab;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      panel.hidden = !selected;
    }
    inventoryHint.hidden = tab === inventoryTabSave;
    inventoryDialog.scrollTop = 0;
  }
  function restoreModalFocus(opener) {
    const target = opener?.isConnected && !opener.disabled && opener.getClientRects().length
      ? opener : renderer.domElement;
    target.focus({ preventScroll: true });
  }
  function openPetInventory(event) {
    if (scopeActive || inventoryDialog.open || upgrades.isOpen || rangeMode || catchScene) return;
    dismissCatchChoice();
    inventoryOpener = event?.currentTarget === inventoryButton ? inventoryButton : null;
    clearAnimalLabels();
    reservePage = 0;
    inventoryResult('', '');
    selectInventoryTab(inventoryTabReserve);
    inventoryDialog.showModal();
    inventoryButton.setAttribute('aria-expanded', 'true');
    player.setEnabled(false);
    updateRanchHud();
    renderInventory();
  }
  function handlePetAction(event) {
    const button = event.target.closest?.('button[data-action]');
    if (!inventoryDialog.open || !button || button.disabled) return;
    const { action, petId } = button.dataset;
    const penAction = action === 'store-pen' || action === 'place-reserve';
    if (penAction && !world.pen.contains(player.root.position)) {
      inventoryResult('not-in-pen', 'Сначала зайди в свой загон.');
      return;
    }
    let result;
    if (action === 'sell') {
      tickProduction();
      result = ranch.sellPet(petId);
    }
    if (action === 'take') result = ranch.takeFromReserve(petId);
    if (action === 'store-held' && ranchSnapshot.heldPet?.id === petId) result = ranch.storeHeld();
    if (penAction) {
      tickProduction();
      result = action === 'store-pen' ? ranch.storePenPet(petId) : ranch.tryPlaceFromReserve(petId);
    }
    const status = result?.status ?? 'not-found';
    const messages = {
      'balance-full': 'В кошельке недостаточно места для продажи.',
      taken: 'Питомец теперь в руках.',
      stored: 'Питомец перемещён в запас.',
      placed: 'Питомец в загоне.',
      'hands-full': 'Сначала освободи руки.',
      'pen-full': 'В загоне нет свободных мест.',
      'empty-hands': 'Руки уже свободны.',
      'not-found': 'Этот питомец больше не здесь.',
    };
    if (status === 'sold') inventoryResult(status, 'Питомец продан за ', result.amount);
    else inventoryResult(status, messages[status] ?? messages['not-found']);
    if (status === 'placed') tutorial?.petPlaced(result, ranch.getSnapshot());
    if (status === 'placed' || status === 'stored') paintFeedback(inventoryFeedback, 'pen', reducedMotion.matches);
    if (status === 'taken' || status === 'stored' || status === 'placed' || status === 'sold') {
      saveChange();
      syncRanchHud();
      if (penAction || status === 'sold') world.pen.setRabbits(ranchSnapshot.pen);
      updateRanchHud();
      inventoryFeedback.focus({ preventScroll: true });
    }
  }
  function resetImportPreview() {
    importRequest++;
    pendingImport = null;
    saveImportReview.hidden = true;
    saveImportFile.value = '';
  }
  function downloadSave(raw, name) {
    if (typeof raw !== 'string') return;
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function reviewImportedFile() {
    const file = saveImportFile.files[0];
    resetImportPreview();
    if (!file || !inventoryDialog.open || inventoryTab !== inventoryTabSave) return;
    const request = importRequest;
    if (file.size > MAX_SAVE_LENGTH) {
      inventoryResult('too-large', 'Файл слишком большой. Прогресс не изменён.');
      return;
    }
    let raw;
    try {
      raw = await file.text();
    } catch {
      if (request === importRequest) inventoryResult('read-error', 'Не удалось прочитать файл. Прогресс не изменён.');
      return;
    }
    if (!inventoryDialog.open || inventoryTab !== inventoryTabSave || request !== importRequest) return;
    const checked = validateRanchSave(raw);
    if (checked.status !== 'valid') {
      const reason = checked.status === 'unsupported-version' ? 'Эта версия копии не поддерживается.'
        : checked.status === 'too-large' ? 'Файл слишком большой.' : 'Это не действительная копия MOONSHOT.';
      inventoryResult(checked.status, `${reason} Прогресс не изменён.`);
      return;
    }
    pendingImport = raw;
    saveImportSummary.textContent = `Файл проверен. Питомцев в копии: ${formatCount.format(checked.total)}. Загрузка заменит текущий прогресс.`;
    saveImportReview.hidden = false;
    inventoryResult('import-ready', 'Импорт не применён. Подтверди замену ниже.');
    saveImportSummary.focus({ preventScroll: true });
  }
  function confirmImport() {
    if (!inventoryDialog.open || inventoryTab !== inventoryTabSave || pendingImport === null) return;
    const raw = pendingImport;
    resetImportPreview();
    if (ranch.restoreSave(raw).status !== 'restored') {
      inventoryResult('invalid', 'Копию не удалось применить. Прогресс не изменён.');
      return;
    }
    resetProductionClock();
    tutorial?.adoptImportedSave(ranch.getSnapshot());
    syncRanchHud();
    world.pen.setRabbits(ranchSnapshot.pen);
    updateRanchHud();
    saveDirty = true;
    const saved = saveProgress(true);
    inventoryResult('restored', saved ? 'Копия загружена и сохранена в браузере.'
      : 'Копия загружена в эту вкладку, но запись в браузер не удалась.');
    inventoryFeedback.focus({ preventScroll: true });
  }
  function updateRanchHud() {
    if (nearTelescope()) goalFound = true;
    const context = ranchContext();
    const { heldPet: current, reserve, pen, capacity } = ranchSnapshot;
    const task = current ? (current.species === 'rabbit' ? 'Занеси кролика в свой загон' : 'Занеси питомца в свой загон')
      : reserve.length ? 'Забери следующего питомца в своём загоне'
      : pen.length ? progressionTask : goalFound ? '' : 'Найди телескоп';
    const objectiveHidden = overviewMode || scopeActive || context === 'pen' || !task;
    if (objective.hidden !== objectiveHidden) objective.hidden = objectiveHidden;
    if (task && objective.textContent !== task) objective.textContent = task;
    const interaction = context === 'range' ? 'В тир · ' + formatCount.format(ranchSnapshot.progression.distance) + ' м'
      : context === 'telescope' ? 'Смотреть в телескоп' : '';
    if (interaction && interactionLabel.textContent !== interaction) interactionLabel.textContent = interaction;
    if (openScope.hidden !== !interaction) openScope.hidden = !interaction;

    if (context === 'pen' && penPanel.hidden) showPenFeedback('', '');
    if (penPanel.hidden !== (context !== 'pen')) penPanel.hidden = context !== 'pen';
    if (context !== 'pen') return;
    const actionHidden = !current && !reserve.length;
    if (penAction.hidden !== actionHidden) penAction.hidden = actionHidden;
    const label = current ? (current.species === 'rabbit' ? 'Поселить кролика' : 'Поселить питомца') : 'Взять следующего';
    if (penActionLabel.textContent !== label) penActionLabel.textContent = label;
    const prompt = current && pen.length === capacity ? 'Загон полон'
      : !current && !reserve.length ? 'Поймай питомца через телескоп'
      : 'Мой загон';
    if (penPrompt.textContent !== prompt) penPrompt.textContent = prompt;
  }
  function interactAtRanch(event) {
    const context = ranchContext();
    if (context === 'range') {
      startTraining();
      return;
    }
    if (context === 'telescope') {
      enterScope(event);
      return;
    }
    if (context !== 'pen') return;
    dismissCatchChoice();
    if (ranchSnapshot.heldPet) {
      // Attribute the elapsed time to the old set of placed pets.
      tickProduction();
      const result = ranch.tryPlaceHeld();
      if (result.status === 'placed') {
        tutorial?.petPlaced(result, ranch.getSnapshot());
        saveChange();
        syncRanchHud();
        world.pen.setRabbits(ranchSnapshot.pen);
        showPenFeedback('placed', `${petTitle(result.pet)} теперь в загоне.`);
      } else if (result.status === 'pen-full') {
        showPenFeedback('pen-full', 'Загон полон. Питомец остался в руках.');
      }
    } else {
      const result = ranch.takeNextFromReserve();
      if (result.status === 'taken') {
        saveChange();
        syncRanchHud();
        showPenFeedback('taken', `${petTitle(result.pet)} теперь в руках.`);
      } else {
        showPenFeedback('reserve-empty', 'Сначала поймай питомца через телескоп');
      }
    }
    updateRanchHud();
    renderer.domElement.focus({ preventScroll: true });
  }
  function setOverview(mode) {
    if (rangeMode === 'training') return;
    if (mode) dismissCatchChoice();
    overviewMode = mode;
    player.setEnabled(!mode && !scopeActive && !inventoryDialog.open);
    overview.setAttribute('aria-pressed', String(mode));
    overview.textContent = mode ? 'К игроку' : 'Карта';
    updateRanchHud();
    renderer.domElement.focus({ preventScroll: true });
  }
  function reset() {
    player.reset(0, -2, Math.PI);
    goalFound = false;
    setOverview(false);
  }
  function clearFocus() {
    focusTarget = null;
    focusWildToken = null;
    focusSince = 0;
    focusProgress = 0;
    purchaseDwell = null;
  }
  function cancelCenteredPurchase() {
    if (!purchaseDwell) return;
    if (scopeCanObserve()) transitArmed = false;
    clearFocus();
  }
  function releasePan() {
    const captured = panPointer?.id;
    panPointer = null;
    hoverPointer = null;
    if (captured !== undefined && scopeStage.hasPointerCapture(captured)) {
      scopeStage.releasePointerCapture(captured);
    }
  }
  function interruptPan() {
    releasePan();
    clearFocus();
    updateScopeHud();
  }
  function refreshLensDiameter() {
    if (scopeActive) lensDiameter = scopeLens.getBoundingClientRect().width;
  }
  function scopeCanObserve() {
    return !isPlatformPaused() && !document.hidden && document.hasFocus();
  }
  function applyInputPreference({ selected, effective, canPersist }) {
    const label = effective === 'pc' ? 'ПК' : 'Телефон';
    const caption = selected === 'auto' ? `Авто: ${label}` : `Режим: ${label}`;
    inputModeStatus.textContent = canPersist ? caption : `${caption} · только сейчас`;
    for (const button of inputModeControls.querySelectorAll('button[data-control-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.controlMode === selected));
    }
    if (effectiveInputMode === effective) return;
    effectiveInputMode = effective;
    document.documentElement.dataset.inputMode = effective;
    player.setInputMode(effective);
    clearScopeAperture();
    scopeLock.release();
    if (scopeActive && !activeFlight) interruptPan();
  }
  function reconcileWildlifeZone() {
    const scene = activeScopeScene();
    const generation = wildlifeCycle.generation;
    if (!scene || generation <= (realizedWildlife.get(scene) ?? 0)) return;
    if (focusTarget && !isPlanetRoute(focusTarget)) clearFocus();
    // Scene modules may honor an explicit diagnostic seed; ordinary play shares the current UTC seed.
    scene.applyGeneration(generation, wildlifeSeedForZone(generation, scopeZone), ranch.getWildlifeOrdinals(generation)[scopeZone]);
    realizedWildlife.set(scene, generation);
    updateScopeHud();
  }
  function syncWildlifeClock(reconcile = true) {
    const next = wildlifeClock.read();
    if (next.generation !== wildlifeCycle.generation) wildlifeNoticePending = true;
    wildlifeCycle = next;
    const remaining = Math.ceil(next.remainingMs / 1000);
    const display = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
    if (display !== wildlifeDisplay) {
      wildlifeDisplay = display;
      for (const timer of wildlifeTimers) timer.textContent = display;
    }
    if (publishedWildlifeGeneration !== next.generation) {
      publishedWildlifeGeneration = next.generation;
      for (const timer of wildlifeTimers) timer.dataset.generation = String(next.generation);
    }
    const now = platformGameplayNow();
    if (wildlifeNoticePending && !document.hidden) {
      wildlifeNoticePending = false;
      wildlifeNoticeUntil = now + WILDLIFE_NOTICE_MS;
      wildlifeAnnounce.textContent = 'Животные обновились';
    }
    const visible = now < wildlifeNoticeUntil;
    if (wildlifeNoticeVisible !== visible) {
      wildlifeNoticeVisible = visible;
      wildlifeNote.hidden = !visible;
      if (!visible) wildlifeAnnounce.textContent = '';
    }
    if (reconcile && scopeActive && !activeFlight && !document.hidden) reconcileWildlifeZone();
  }
  function activeScopeScene() {
    return scopeScenes.get(scopeZone);
  }
  function getScopeScene(zone) {
    if (!isPlayableZone(zone)) throw new RangeError('Planet unavailable');
    if (scopeScenes.has(zone)) {
      const cached = scopeScenes.get(zone);
      if (isExoZone(zone)) {
        scopeScenes.delete(zone);
        scopeScenes.set(zone, cached);
      }
      return cached;
    }
    const options = { wildlifeSeed: wildlifeSeedForZone(0, zone) };
    const scene = zone === 'moon' ? createMoon(options) : zone === 'mars' ? createMars(options) : createPlanetZone(zone, options);
    scopeScenes.set(zone, scene);
    return scene;
  }
  function trimExoScopeScenes(priorZone) {
    const candidates = [...scopeScenes.keys()].filter(isExoZone);
    let count = candidates.length;
    for (const id of candidates) {
      if (count <= MAX_CACHED_EXO_SCENES) break;
      if (id === scopeZone || id === priorZone) continue;
      const scene = scopeScenes.get(id);
      scopeScenes.delete(id);
      try { scene.dispose?.(); } catch { /* An unused area's resources cannot interrupt a flight. */ }
      count--;
    }
  }
  function exoAccessOpen() {
    return EXO_SYSTEMS.length > 0 && isZoneUnlocked(ranchSnapshot.unlockedZones, EXOPLANET_GATE_ZONE);
  }
  function currentTransitDestination() {
    const view = activeScopeScene();
    if (view?.starObservation) return null;
    const destination = scopeZone === 'moon' ? moonTransitDestination : view?.transitDestination;
    if (!isPlayableZone(destination) || destination === 'moon' || destination === scopeZone) return null;
    return !isExoZone(destination) || exoAccessOpen() ? destination : null;
  }
  function isPlanetRoute(target) {
    const destination = currentTransitDestination();
    return destination !== null && target?.kind === 'planet' && target.destination === destination;
  }
  function canAimScope() {
    return !activeFlight && scopeCanObserve() && !inventoryDialog.open && !exoSystemsDialog.open && !planetPicker.isOpen;
  }
  function isCurrentWildTarget(target) {
    return target != null && target.zone === scopeZone && target.generation === wildlifeCycle.generation &&
      Number.isInteger(target.slot) && WILD_SLOT_SPECIES[scopeZone][target.slot] === target.species &&
      Number.isSafeInteger(target.spawnOrdinal) && target.spawnOrdinal >= 0 &&
      Object.hasOwn(RARITIES, target.rarity);
  }
  function wildTokenFor(target) {
    if (!isCurrentWildTarget(target)) return null;
    const { generation, zone, slot, spawnOrdinal: ordinal, species, rarity } = target;
    return Object.freeze({ generation, zone, slot, ordinal, species, rarity });
  }
  function matchesScopeFocus(target) {
    if (target !== focusTarget) return false;
    if (!target || isPlanetRoute(target)) return true;
    const token = focusWildToken;
    return isCurrentWildTarget(target) && token != null &&
      target.zone === token.zone && target.slot === token.slot && target.generation === token.generation &&
      target.spawnOrdinal === token.ordinal && target.species === token.species && target.rarity === token.rarity;
  }
  function pickScopeTarget() {
    const scene = activeScopeScene();
    if (scene.starObservation) {
      transitCentered = false;
      return null;
    }
    const picked = scene.pick();
    const animal = isCurrentWildTarget(picked) ? picked : null;
    const destination = currentTransitDestination();
    const globe = destination ? scene.pickTransit() : null;
    const route = isPlanetRoute(globe) ? globe : null;
    transitCentered = Boolean(route);
    if (destination && !transitCentered) {
      const samePurchase = purchasedAim?.destination === destination;
      // A blocked sightline is not leaving the disk. Check its raw sphere after deliberate movement.
      const leftPurchasedDisk = samePurchase && (scopeYaw !== purchasedAim.yaw || scopePitch !== purchasedAim.pitch) &&
        scene.alignedTransit?.(destination) === false;
      if (!samePurchase || leftPurchasedDisk) {
        purchasedAim = null;
        transitArmed = true;
      }
    }
    // An animal wins the center, but does not rearm a globe still under the same ray.
    if (!animal && transitArmed && route) return route;
    return scopeMessage ? null : animal;
  }
  function turnScope(dx, dy, dragScene) {
    if (!canAimScope() || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    syncWildlifeClock();
    // Touch moves the image with the finger. A mouse moves the view in its own direction.
    const gain = (dragScene ? -1 : 1) * 1.4 / Math.max(180, lensDiameter);
    const yaw = THREE.MathUtils.clamp(scopeYaw + dx * gain, -SCOPE_YAW_LIMIT, SCOPE_YAW_LIMIT);
    const pitch = THREE.MathUtils.clamp(scopePitch - dy * gain, -SCOPE_PITCH_LIMIT, SCOPE_PITCH_LIMIT);
    if (yaw === scopeYaw && pitch === scopePitch) return;
    scopeYaw = yaw;
    scopePitch = pitch;
    activeScopeScene().setAim(yaw, pitch);
    world.setTelescopeAim(yaw, pitch);
    // Catch even brief departures from a target when several input events land in one frame.
    if (focusTarget && !matchesScopeFocus(pickScopeTarget())) {
      clearFocus();
      updateScopeHud();
    } else if (!focusTarget && purchasedAim) {
      // Preserve a deliberate off-disk move even if the player recenters before the next frame.
      pickScopeTarget();
    }
  }
  function scopePurchaseOffer(route) {
    if (!isPlanetRoute(route)) return null;
    return planetAccess(route.destination, ranchSnapshot.unlockedZones, ranchSnapshot.progression);
  }
  function updatePurchaseDwell(now, scene, target, offer) {
    if (offer?.state !== 'available' || flightRevealStart !== null) {
      purchaseDwell = null;
      return;
    }
    if (purchaseDwell?.target !== target || purchaseDwell.scene !== scene || purchaseDwell.zone !== scopeZone ||
        now < purchaseDwell.last || now - purchaseDwell.last > MAX_PURCHASE_FRAME_GAP_MS) {
      purchaseDwell = { target, scene, zone: scopeZone, since: now, last: now, progress: 0 };
      return;
    }
    purchaseDwell.last = now;
    purchaseDwell.progress = Math.min((now - purchaseDwell.since) / PLANET_PURCHASE_MS, 1);
  }
  function syncScopePurchase(offer) {
    if (scopePurchase.hidden !== !offer) scopePurchase.hidden = !offer;
    const planet = offer?.destination ?? '';
    const state = offer?.state ?? '';
    if (scopePurchase.dataset.planet !== planet) scopePurchase.dataset.planet = planet;
    if (scopePurchase.dataset.state !== state) scopePurchase.dataset.state = state;
    setMoneyText(scopePurchaseLabel, offer ? SOLAR_ZONES[planet].label + ' · ' + requirementText(offer.required) : '');
    const progressHint = state === 'insufficient'
      ? (offer.calibration && offer.calibration.points < offer.calibration.required ? calibrationText(offer.calibration)
        : 'Сейчас · ' + requirementText(ranchSnapshot.progression))
      : state === 'prerequisite' ? 'Сначала открой ' + SOLAR_ZONES[offer.next].label : '';
    setMoneyText(scopePurchaseStatus, progressHint);
    const reasonVisible = state === 'prerequisite' || state === 'insufficient';
    const progress = state === 'available' ? 'Открытие · ' + dwellSeconds(purchaseDwell?.progress ?? 0, PLANET_PURCHASE_MS) + ' / 4 с' : '';
    if (scopePurchaseStatus.hidden !== !reasonVisible) scopePurchaseStatus.hidden = !reasonVisible;
    if (scopePurchaseProgress.textContent !== progress) scopePurchaseProgress.textContent = progress;
    if (scopePurchaseProgress.hidden !== !progress) scopePurchaseProgress.hidden = !progress;
  }
  function dwellSeconds(progress, duration) {
    return (Math.floor(progress * duration / 100) / 10).toFixed(1).replace('.', ',');
  }
  function updateScopeHud() {
    const onPlanet = isPlanetRoute(focusTarget);
    const offer = scopeActive && canAimScope() && transitCentered ? scopePurchaseOffer(focusTarget) : null;
    const buying = offer?.state === 'available';
    const navigating = onPlanet && !offer;
    const rarity = focusTarget && !onPlanet ? RARITIES[focusTarget.rarity] : null;
    scopeAim.style.setProperty('--progress', `${onPlanet ? 0 : focusProgress * 360}deg`);
    scopeAim.style.setProperty('--rarity', rarity?.color ?? '#f1f8ff');
    scopeNavAim.hidden = !buying && !navigating;
    const purpose = buying ? 'purchase' : navigating ? 'transit' : '';
    if (scopeNavAim.dataset.purpose !== purpose) scopeNavAim.dataset.purpose = purpose;
    const navProgress = buying ? purchaseDwell?.progress ?? 0 : navigating ? focusProgress : 0;
    scopeNavAim.style.setProperty('--nav-progress', `${navProgress * 360}deg`);
    const focusedRarity = rarity ? focusTarget.rarity : '';
    if (scopeHud.dataset.rarity !== focusedRarity) scopeHud.dataset.rarity = focusedRarity;
    const destinationId = currentTransitDestination();
    const destination = destinationId ? SOLAR_ZONES[destinationId].label : '';
    const observation = activeScopeScene()?.starObservation;
    const observedStar = observation ? EXO_STARS[observation.id] : null;
    const canPickExo = scopeActive && exoAccessOpen();
    if (openExoSystems.hidden !== !canPickExo) openExoSystems.hidden = !canPickExo;
    syncScopePurchase(offer);
    if (scopeHud.dataset.transitDestination !== (destinationId ?? '')) scopeHud.dataset.transitDestination = destinationId ?? '';
    if (findTransitDisk.hidden !== !destination) findTransitDisk.hidden = !destination;
    const armed = String(Boolean(destinationId && transitArmed));
    if (scopeHud.dataset.transitArmed !== armed) scopeHud.dataset.transitArmed = armed;
    const pc = effectiveInputMode === 'pc';
    const locked = pc && scopeLock.locked;
    const pending = pc && scopeLock.state === 'pending';
    const inputState = pc ? locked ? 'locked' : panPointer ? 'dragging' : 'hover' : 'touch';
    if (scopeStage.dataset.aimState !== inputState) scopeStage.dataset.aimState = inputState;
    const ownsEscape = locked || pending;
    if (exitScopeKey.hidden !== (scopeZone !== 'moon' || ownsEscape)) exitScopeKey.hidden = scopeZone !== 'moon' || ownsEscape;
    if (backMoonKey.hidden !== ownsEscape) backMoonKey.hidden = ownsEscape;
    if (scopeLockHint.hidden !== !pc) scopeLockHint.hidden = !pc;
    const lockHint = locked ? 'Esc — отпустить мышь' : pending ? 'Закрепляем мышь…'
      : !scopeLock.supported ? 'Тяни мышью с зажатой кнопкой'
        : scopeLock.state === 'fallback' ? 'Клик — повторить · тяни мышью' : 'Клик в окуляре — закрепить · ПКМ — вести';
    if (pc && scopeLockHint.textContent !== lockHint) scopeLockHint.textContent = lockHint;
    const gesture = !pc ? 'Смахивай пальцем для обзора.'
      : locked ? 'Управляй прицелом мышью. Первый Escape освобождает указатель.'
        : scopeLock.supported ? 'Щёлкни в окуляре, чтобы закрепить мышь, или тяни с зажатой правой кнопкой.'
          : 'Перетаскивай с зажатой ЛКМ или ПКМ.';
    const hint = gesture + ' Держи питомца в центре 4 секунды. Когда круг заполнится, выпадут кубики твоего телескопа.' + (destination
      ? (isExoZone(destinationId)
        ? ' Экзопланета откроется бесплатно сама: нужны дальность, уровень телескопа и калибровка по уловам на предыдущем мире. Для перелёта наведи на глобус на 1,6 секунды.'
        : ' Когда хватит дальности и уровня телескопа, держи глобус в центре 4 секунды, чтобы открыть планету бесплатно. Для перелёта наведи снова на 1,6 секунды.') : '');
    if (scopeAccessHint.textContent !== hint) scopeAccessHint.textContent = hint;
    const seconds = dwellSeconds(focusProgress, navigating ? PLANET_HOLD_MS : HOLD_MS);
    const blocked = !transitArmed && (transitCentered || purchasedAim !== null);
    const kind = navigating ? 'transit' : scopeMessage ? 'notice' : rarity ? 'capture' : blocked ? 'notice' : 'route';
    const selected = observedStar ? 'Звезда: ' + observedStar.label + ' · наблюдение'
      : destination ? (scopeZone === 'moon' ? 'Глобус: ' : 'Дальше: ') + destination : 'Конец маршрута';
    const status = navigating ? destination + ' · ' + seconds + ' / 1,6 с'
      : scopeMessage || (rarity ? 'Улов · ' + seconds + ' / 4 с'
        : purchasedAim ? 'Открыто: ' + destination + ' · Для перелёта отведи прицел и наведи снова на 1,6 с'
          : blocked ? 'Отведи прицел от глобуса' : selected);
    if (scopeStatus.dataset.kind !== kind) scopeStatus.dataset.kind = kind;
    if (scopeStatus.textContent !== status) scopeStatus.textContent = status;
  }
  function needsContact(event) {
    return event?.pointerType === 'touch' || event?.pointerType === 'pen';
  }
  function scopePointerFits(event) {
    return effectiveInputMode === 'phone' ? needsContact(event) : event.pointerType === 'mouse';
  }
  function inScopeLens(x, y) {
    const rect = scopeLens.getBoundingClientRect();
    const radius = Math.min(rect.width, rect.height) / 2;
    return radius > 0 && Math.hypot(x - rect.left - rect.width / 2, y - rect.top - rect.height / 2) <= radius;
  }
  function activateScopeZone(zone, yaw = 0, pitch = 0) {
    if (!isPlayableZone(zone) || !isZoneUnlocked(ranch.getSnapshot().unlockedZones, zone)) throw new Error('Planet unavailable');
    syncWildlifeClock(false);
    const priorZone = scopeZone;
    const scene = getScopeScene(zone);
    activeScopeScene()?.setStarObservation?.(null);
    scene.setStarObservation?.(null);
    scopeZone = zone;
    scopeHud.dataset.scopeZone = zone;
    if (zone !== 'moon') scene.setTransitDestination(null);
    const { label } = SOLAR_ZONES[zone];
    scopeTitle.textContent = zone === 'moon' ? 'ЛУННАЯ ПОВЕРХНОСТЬ'
      : zone === 'mars' ? 'ПОВЕРХНОСТЬ МАРСА' : label.toUpperCase();
    backMoon.hidden = zone === 'moon';
    scopeMessage = '';
    transitArmed = false;
    transitCentered = false;
    purchasedAim = null;
    if (zone === 'moon' && currentTransitDestination()) scene.setTransitDestination(moonTransitDestination);
    interruptPan();
    refreshLensDiameter();
    scopeYaw = yaw;
    scopePitch = pitch;
    syncWildlifeClock(false);
    reconcileWildlifeZone();
    scene.setWildlifeOrdinals(wildlifeCycle.generation, ranch.getWildlifeOrdinals(wildlifeCycle.generation)[zone]);
    scene.beginSession();
    scene.resetFocus();
    scene.setAim(yaw, pitch);
    world.setTelescopeAim(yaw, pitch);
    scene.update(0, elapsed, camera.aspect, null, 0);
    trimExoScopeScenes(priorZone);
  }
  function clearScopeAperture() {
    scopeApertureVeil.removeAttribute('data-phase');
  }
  function showScopeAperture(phase) {
    if (reducedMotion.matches || document.hidden || !document.hasFocus() || activeFlight || flightRevealStart !== null) {
      clearScopeAperture();
      return;
    }
    // This opacity animation is paint-only. No view or input state waits for it.
    scopeApertureVeil.dataset.phase = phase;
  }
  function setFlightCurtain(opacity) {
    flightCurtain.hidden = opacity <= 0;
    flightCurtain.style.opacity = String(opacity);
  }
  function showFlightNotice(text) {
    clearTimeout(flightNoticeTimer);
    flightStatus.textContent = text;
    if (text) flightNoticeTimer = setTimeout(() => { flightStatus.textContent = ''; }, 4500);
  }
  function paintFlightCurtain(frame) {
    const opacity = frame.reducedMotion
      ? .30 + .64 * THREE.MathUtils.smoothstep(frame.progress, 0, .72)
      : .06 + .88 * Math.max(
        1 - THREE.MathUtils.smoothstep(frame.progress, 0, .22),
        THREE.MathUtils.smoothstep(frame.progress, .76, 1),
      );
    setFlightCurtain(opacity);
  }
  function startScopeFlight(destination) {
    if (!scopeActive || activeFlight || !isPlayableZone(destination) || destination !== currentTransitDestination() ||
        !isZoneUnlocked(ranch.getSnapshot().unlockedZones, destination)) return;
    const origin = scopeZone;
    let reduced = reducedMotion.matches;
    let visual = null;
    if (!reduced) {
      try {
        visual = createPlanetFlightVisuals({ origin, destination });
      } catch {
        reduced = true; // Quiet fallback if decorative WebGL assets cannot be initialized.
      }
    }
    const first = flightTimeline.begin({ from: origin, to: destination, now: platformGameplayNow(), reducedMotion: reduced });
    if (!first) {
      visual?.dispose();
      clearFocus();
      return;
    }
    activeFlight = { id: first.id, visual, originYaw: scopeYaw, originPitch: scopePitch, finalFramePainted: false };
    flightRevealStart = null;
    clearScopeAperture();
    scopeLock.release();
    interruptPan();
    clearAnimalLabels();
    scopeHud.hidden = true;
    flightCurtain.style.pointerEvents = 'auto';
    paintFlightCurtain(first);
    showFlightNotice(`Перелёт. Отправление: ${SOLAR_ZONES[origin].label}. Назначение: ${SOLAR_ZONES[destination].label}.`);
  }
  function finishScopeFlight(skip = false) {
    if (!activeFlight) return;
    const current = activeFlight;
    if (skip) flightTimeline.skip();
    const trip = flightTimeline.complete(current.id);
    if (!trip) return;
    activeFlight = null;
    try { current.visual?.dispose(); } catch { /* Cleanup must never strand the player in transit. */ }
    flightCurtain.style.pointerEvents = 'none';
    scopeHud.hidden = false;
    transitArmed = false;
    transitCentered = false;
    interruptPan();
    flightRevealStart = document.hidden ? null : platformGameplayNow();
    setFlightCurtain(flightRevealStart === null ? 0 : .94);
    try {
      activateScopeZone(trip.to);
    } catch {
      const message = `Не удалось открыть «${SOLAR_ZONES[trip.to].label}».`;
      try {
        activateScopeZone(trip.from, current.originYaw, current.originPitch);
        showFlightNotice(`${message} Возврат к предыдущему виду.`);
      } catch {
        leaveScope();
        showFlightNotice(`${message} Возврат на ранчо.`);
      }
    }
    if (!document.hidden && document.hasFocus()) renderer.domElement.focus({ preventScroll: true });
  }
  function drawScopeFlight(now) {
    const current = activeFlight;
    if (!current) return;
    const frame = flightTimeline.sample(now);
    if (!frame) return;
    if (frame.done && current.finalFramePainted) {
      finishScopeFlight();
      return;
    }
    paintFlightCurtain(frame);
    if (current.visual) {
      try {
        current.visual.sample(frame.progress, camera.aspect);
        renderer.render(current.visual.scene, current.visual.camera);
      } catch {
        finishScopeFlight(true);
        return;
      }
    }
    // Present the dark end frame before actually switching the rendered scene.
    if (frame.done) {
      if (!current.visual) finishScopeFlight();
      else current.finalFramePainted = true;
    }
  }
  function drawFlightReveal(now) {
    if (activeFlight || flightRevealStart === null) return;
    const fraction = Math.max(0, Math.min(1, (now - flightRevealStart) / FLIGHT_REVEAL_MS));
    setFlightCurtain(.94 * (1 - THREE.MathUtils.smoothstep(fraction, 0, 1)));
    if (fraction >= 1) flightRevealStart = null;
  }
  function locateTransitDisk() {
    if (!scopeActive || !canAimScope() || !currentTransitDestination()) return;
    transitArmed = false;
    transitCentered = false;
    interruptPan();
    // In all scenes the disk is visible but deliberately off the neutral center.
    scopeYaw = 0;
    scopePitch = 0;
    const scene = activeScopeScene();
    scene.resetFocus();
    scene.setAim(0, 0);
    world.setTelescopeAim(0, 0);
    renderer.domElement.focus({ preventScroll: true });
  }
  function resetScopeSelection() {
    transitArmed = false;
    transitCentered = false;
    purchasedAim = null;
    interruptPan();
    clearAnimalLabels();
  }
  function chooseScopeDestination(destination, focusCanvas = false) {
    if (!scopeActive || activeFlight || !scopeCanObserve() || !isPlayableZone(destination) || destination === 'moon' ||
        destination === scopeZone || (isExoZone(destination) && !exoAccessOpen())) return false;
    const scene = activeScopeScene();
    const current = scopeZone === 'moon' ? moonTransitDestination : scene.transitDestination;
    if (current !== destination && !scene.setTransitDestination(destination)) return false;
    scene.setStarObservation?.(null);
    if (scopeZone === 'moon') moonTransitDestination = destination;
    resetScopeSelection();
    if (focusCanvas) renderer.domElement.focus({ preventScroll: true });
    return true;
  }
  function cycleScopeDestination(delta, fromPointer = false) {
    if (!scopeActive || !canAimScope()) return;
    const current = currentTransitDestination();
    const choices = transitChoices(scopeZone, ranch.getSnapshot().unlockedZones);
    const index = choices.indexOf(current);
    const next = index < 0 ? (delta < 0 ? choices.length - 1 : 0) : (index + delta + choices.length) % choices.length;
    if (choices[next]) chooseScopeDestination(choices[next], fromPointer);
  }
  function optionNode(id, label) {
    const node = document.createElement('option');
    node.value = id;
    node.textContent = label;
    return node;
  }
  function listExoWorlds(preferred = '') {
    const system = EXO_SYSTEM_BY_ID.get(exoSystemChoice.value);
    const worlds = system?.planets.filter(id => id !== scopeZone) ?? [];
    exoWorldChoice.replaceChildren(...worlds.map(id => optionNode(id, EXO_ZONES[id].label)));
    if (worlds.includes(preferred)) exoWorldChoice.value = preferred;
    const star = system ? EXO_STARS[system.starId] : null;
    exoHostReadout.textContent = star ? 'Звезда: ' + star.label + '. Наблюдение без посадки.' : '';
    observeExoStar.disabled = !star || typeof activeScopeScene()?.setStarObservation !== 'function';
  }
  function showPlanetPicker(event) {
    if (!scopeActive || !canAimScope() || flightRevealStart !== null) return;
    const { unlockedZones, progression } = ranch.getSnapshot();
    planetPickerOpener = event?.currentTarget === planetPicker.button ? planetPicker.button : renderer.domElement;
    transitArmed = false;
    interruptPan();
    clearAnimalLabels();
    scopeLock.release();
    planetPicker.open(planetPickerGroups(scopeZone, unlockedZones, progression), scopeZone, currentTransitDestination(), progression);
  }
  function showExoSystems(event) {
    if (!scopeActive || !canAimScope() || !exoAccessOpen()) return;
    const active = currentTransitDestination();
    const observation = activeScopeScene()?.starObservation;
    const systemId = EXO_ZONES[active]?.systemId ?? EXO_STARS[observation?.id]?.systemId ?? EXO_ZONES[scopeZone]?.systemId ?? rememberedExoSystem;
    exoSystemChoice.replaceChildren(...EXO_SYSTEMS.map(system => optionNode(system.id, system.label)));
    exoSystemChoice.value = EXO_SYSTEM_BY_ID.has(systemId) ? systemId : EXO_SYSTEMS[0].id;
    listExoWorlds(active);
    exoMenuOpener = event?.currentTarget === openExoSystems ? openExoSystems : renderer.domElement;
    // Opening the menu cancels progress, but cannot clear the same-disk post-purchase latch.
    transitArmed = false;
    interruptPan();
    clearAnimalLabels();
    scopeLock.release();
    exoSystemsDialog.showModal();
    openExoSystems.setAttribute('aria-expanded', 'true');
  }
  function selectExoWorld(event) {
    event.preventDefault();
    if (!exoSystemsDialog.open || !exoAccessOpen()) return;
    const system = EXO_SYSTEM_BY_ID.get(exoSystemChoice.value);
    const destination = exoWorldChoice.value;
    if (!system?.planets.includes(destination)) return;
    try {
      if (!chooseScopeDestination(destination)) return;
    } catch {
      exoHostReadout.textContent = 'Не удалось показать выбранный глобус.';
      return;
    }
    rememberedExoSystem = system.id;
    exoMenuOpener = renderer.domElement;
    exoSystemsDialog.close();
  }
  function startStarObservation() {
    if (!exoSystemsDialog.open || !scopeActive || !scopeCanObserve() || !exoAccessOpen()) return;
    const system = EXO_SYSTEM_BY_ID.get(exoSystemChoice.value);
    const star = system && EXO_STARS[system.starId];
    const scene = activeScopeScene();
    if (!star || !(scene.starObservation?.id === star.id || scene.setStarObservation?.(star.id))) return;
    rememberedExoSystem = system.id;
    resetScopeSelection();
    // This is a separate, read-only view of the actual star sphere, not aimed travel.
    const direction = scene.starObservation?.direction;
    if (Number.isFinite(direction?.yaw) && Number.isFinite(direction?.pitch)) {
      scopeYaw = THREE.MathUtils.clamp(direction.yaw, -SCOPE_YAW_LIMIT, SCOPE_YAW_LIMIT);
      scopePitch = THREE.MathUtils.clamp(direction.pitch, -SCOPE_PITCH_LIMIT, SCOPE_PITCH_LIMIT);
      scene.resetFocus();
      scene.setAim(scopeYaw, scopePitch);
      world.setTelescopeAim(scopeYaw, scopePitch);
    }
    exoMenuOpener = renderer.domElement;
    exoSystemsDialog.close();
  }
  function completePlanetPurchase() {
    const dwell = purchaseDwell;
    if (!dwell || dwell.progress < 1 || !scopeActive || !canAimScope() || flightRevealStart !== null) return;
    // A fauna refresh matters only if it actually breaks the current sightline.
    syncWildlifeClock();
    if (purchaseDwell !== dwell) return;
    const target = pickScopeTarget();
    const offer = scopePurchaseOffer(target);
    if (target !== dwell.target || target !== focusTarget || dwell.scene !== activeScopeScene() ||
        dwell.zone !== scopeZone || offer?.state !== 'available' ||
        ranch.purchaseZone(offer.destination).status !== 'purchased') {
      clearFocus();
      updateScopeHud();
      return;
    }
    if (offer.destination === 'mars') tutorial?.marsOpened();
    // A successful purchase must not turn a purchase hold into a flight hold.
    transitArmed = false;
    transitCentered = true;
    purchasedAim = { destination: offer.destination, yaw: scopeYaw, pitch: scopePitch };
    clearFocus();
    saveChange();
    syncRanchHud();
    updateScopeHud();
    paintFeedback(scopeStatus, 'purchase', reducedMotion.matches);
  }
  function stepBackScope() {
    if (!scopeActive || activeFlight) return;
    if (scopeZone === 'moon') {
      leaveScope();
      return;
    }
    scopeLock.release();
    activateScopeZone('moon', moonReturnYaw, moonReturnPitch);
    renderer.domElement.focus({ preventScroll: true });
  }
  function enterScope(event) {
    if (scopeActive || overviewMode || inventoryDialog.open || !nearTelescope()) return;
    dismissCatchChoice();
    scopeActive = true;
    player.setEnabled(false);
    ranchHud.hidden = true;
    scopeHud.hidden = false;
    renderer.domElement.focus({ preventScroll: true });
    activateScopeZone('moon');
    tutorial?.telescopeOpened();
    showScopeAperture('enter');
    if (effectiveInputMode === 'pc' && event?.pointerType === 'mouse') {
      hoverPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
    const desktopEntry = event?.type === 'keydown' && event.code === 'KeyE' || event?.type === 'click' &&
      (event.pointerType === 'mouse' || !event.pointerType && event.detail > 0);
    if (effectiveInputMode === 'pc' && desktopEntry) scopeLock.request(event);
  }
  function leaveScope() {
    if (!scopeActive || activeFlight) return;
    if (exoSystemsDialog.open) exoSystemsDialog.close();
    if (planetPicker.isOpen) planetPicker.close();
    activeScopeScene()?.setStarObservation?.(null);
    scopeActive = false;
    purchasedAim = null;
    scopeLock.release();
    interruptPan();
    scopeHud.hidden = true;
    ranchHud.hidden = false;
    player.setEnabled(true);
    renderer.domElement.focus({ preventScroll: true });
    updateRanchHud();
    showScopeAperture('exit');
  }
  function dismissCatchChoice(restoreFocus = true) {
    if (catchChoicePetId === null) return;
    const wasFocused = catchChoice.contains(document.activeElement);
    catchChoicePetId = null;
    catchChoicePress = null;
    catchChoice.hidden = true;
    catchChoiceStatus.textContent = '';
    lastLabelSample = -Infinity;
    if (restoreFocus && wasFocused) renderer.domElement.focus({ preventScroll: true });
  }
  function showCatchChoice(petId, progressNotice = '') {
    if (!petId || !scopeCanObserve() || scopeActive || overviewMode || inventoryDialog.open ||
        ranch.getSnapshot().heldPet?.id !== petId) return;
    catchChoicePetId = petId;
    catchChoice.hidden = false;
    catchChoiceStatus.textContent = progressNotice || 'Питомец в руках. Можно оставить его или отправить в запас.';
    lastLabelSample = -Infinity;
  }
  function keepCatchOnInterruption() {
    if (rangeMode === 'rolling') range.cancel();
    // Don't reopen an old choice if the app was left during the reveal.
    if (catchScene) catchScene.petId = null;
    dismissCatchChoice(false);
  }
  function chooseCaughtPet(event) {
    const button = event.currentTarget;
    const id = catchChoicePetId;
    if (!event.isTrusted || !id || catchScene || scopeActive || overviewMode || inventoryDialog.open ||
        !scopeCanObserve()) return;
    if (event.detail > 0) {
      const press = catchChoicePress;
      if (!press?.released || press.button !== button || press.petId !== id ||
          (event.pointerId > 0 && event.pointerId !== press.pointerId)) return;
    }
    // Consume first so a second click or release can never act on another pet.
    dismissCatchChoice();
    if (ranch.getSnapshot().heldPet?.id !== id) return;
    if (button === storeCaughtPet) {
      if (ranch.storeHeld().status !== 'stored') return;
      saveChange();
      syncRanchHud();
      updateRanchHud();
      catchChoiceStatus.textContent = 'Питомец перемещён в запас.';
      paintFeedback(reserveCount, 'pen', reducedMotion.matches);
    } else {
      catchChoiceStatus.textContent = 'Питомец остался в руках.';
    }
  }
  function collectScopePet(target, token) {
    if (!matchesScopeFocus(target) || token !== focusWildToken || !token) return;
    // Draw and consume one result in the validated capture. No wildlife refresh can split these steps.
    const before = ranch.getSnapshot();
    const roll = before.total < MAX_OWNED_RABBITS ? ranch.rollShooting() : null;
    const pet = roll && ranch.catchWildPet(token);
    if (!pet) {
      clearFocus();
      if (ranch.getSnapshot().total >= MAX_OWNED_RABBITS) {
        scopeMessage = 'Лимит питомцев достигнут. Новый улов не добавлен.';
      } else {
        const generation = wildlifeCycle.generation;
        activeScopeScene().setWildlifeOrdinals(generation, ranch.getWildlifeOrdinals(generation)[scopeZone]);
      }
      updateScopeHud();
      return;
    }
    const after = ranch.getSnapshot();
    const opened = after.unlockedZones.length > before.unlockedZones.length ? after.unlockedZones.at(-1) : null;
    const goal = nextGoal(after.unlockedZones);
    const progressNotice = opened ? 'Открыт мир: ' + SOLAR_ZONES[opened].label
      : after.progression.research > before.progression.research && goal?.researchPoints
        ? 'Калибровка · ' + after.progression.research + ' / ' + goal.researchPoints : '';
    activeScopeScene().markCaught(target, token.ordinal + 1);
    tutorial?.petCaught(pet);
    saveChange();
    leaveScope();
    player.setEnabled(false);
    ranchHud.hidden = animalLabelLayer.hidden = true;
    rangeMode = 'rolling';
    function reveal() {
      if (rangeMode !== 'rolling') return;
      rangeMode = null;
      syncRanchHud();
      audio.playCue('catch', ++audioCueSerial);
      catchScene = { animation: beginCatchScene(player, pet, reducedMotion.matches, { lowEffects: resolution <= .88 }), petId: pet.id, progressNotice };
    }
    range.roll({roll, onFinish:reveal, onCancel:reveal});
  }
  scopeStage.addEventListener('pointerenter', event => {
    if (scopeActive && !activeFlight && effectiveInputMode === 'pc' && scopePointerFits(event) &&
        !panPointer && !scopeLock.locked) {
      hoverPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  scopeStage.addEventListener('pointermove', event => {
    if (!scopeActive || activeFlight || !scopePointerFits(event) || scopeLock.locked) return;
    if (panPointer) {
      if (panPointer.id !== event.pointerId) return;
      if (!panPointer.touch && event.buttons === 0) {
        releasePan();
        hoverPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
        return;
      }
      turnScope(event.clientX - panPointer.x, event.clientY - panPointer.y, panPointer.touch);
      panPointer.x = event.clientX;
      panPointer.y = event.clientY;
      return;
    }
    if (effectiveInputMode === 'phone') return;
    if (hoverPointer?.id === event.pointerId) {
      turnScope(event.clientX - hoverPointer.x, event.clientY - hoverPointer.y, false);
    }
    hoverPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  scopeStage.addEventListener('pointerdown', event => {
    if (!scopeActive || activeFlight || !scopePointerFits(event) || scopeLock.locked) return;
    const touch = needsContact(event);
    if (!touch && event.button !== 0 && event.button !== 2) return;
    event.preventDefault();
    if (panPointer) return;
    hoverPointer = null;
    panPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, touch };
    scopeStage.setPointerCapture(event.pointerId);
    if (!touch && event.isTrusted && event.button === 0 && inScopeLens(event.clientX, event.clientY)) {
      renderer.domElement.focus({ preventScroll: true });
      // Never wait on the browser; pending/denied requests leave ordinary drag available.
      scopeLock.request(event);
    }
  });
  scopeStage.addEventListener('pointerup', event => {
    if (!panPointer || event.pointerId !== panPointer.id || !scopePointerFits(event)) return;
    const touch = panPointer.touch;
    turnScope(event.clientX - panPointer.x, event.clientY - panPointer.y, touch);
    releasePan(); // A normal release keeps the current aim and dwell time.
    if (!touch) hoverPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  function onPanLost(event) {
    if (event.pointerId !== panPointer?.id) return;
    if (!panPointer.touch && (scopeLock.locked || scopeLock.state === 'pending')) {
      // Native lock may take over mouse capture before its change event arrives.
      releasePan();
      return;
    }
    interruptPan();
  }
  scopeStage.addEventListener('lostpointercapture', onPanLost);
  scopeStage.addEventListener('pointercancel', onPanLost);
  scopeStage.addEventListener('pointerleave', event => {
    if (event.pointerId === hoverPointer?.id) hoverPointer = null;
  });
  scopeStage.addEventListener('contextmenu', event => event.preventDefault());
  document.addEventListener('mousemove', event => {
    if (event.isTrusted && scopeActive && !activeFlight && effectiveInputMode === 'pc' && scopeLock.locked) {
      turnScope(event.movementX, event.movementY, false);
    }
  });
  window.addEventListener('blur', () => {
    if (isPlatformPaused()) return;
    keepCatchOnInterruption();
    clearScopeAperture();
    scopeLock.release();
    if (activeFlight) finishScopeFlight(true);
    else if (scopeActive) interruptPan();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || isPlatformPaused()) return;
    keepCatchOnInterruption();
    clearScopeAperture();
    scopeLock.release();
    if (activeFlight) finishScopeFlight(true);
    else if (scopeActive) interruptPan();
  });
  window.addEventListener('pagehide', () => {
    if (rangeMode === 'training') range.cancel();
    keepCatchOnInterruption();
    clearScopeAperture();
    scopeLock.release();
    if (scopeActive) interruptPan();
  });
  reducedMotion.addEventListener?.('change', event => {
    if (!event.matches) return;
    clearScopeAperture();
    if (activeFlight?.visual) finishScopeFlight(true);
  });
  catchChoice.addEventListener('pointerdown', event => {
    const button = event.target.closest('button');
    if (!event.isTrusted || event.button !== 0 || !catchChoicePetId || !button) return;
    catchChoicePress = { button, pointerId: event.pointerId, petId: catchChoicePetId, released: false };
  });
  catchChoice.addEventListener('pointerup', event => {
    const press = catchChoicePress;
    if (!event.isTrusted || press?.pointerId !== event.pointerId) return;
    const { left, top, right, bottom } = press.button.getBoundingClientRect();
    press.released = event.target.closest('button') === press.button &&
      event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
  });
  catchChoice.addEventListener('pointercancel', event => {
    if (event.isTrusted && catchChoicePress?.pointerId === event.pointerId) catchChoicePress = null;
  });
  keepCaughtPet.addEventListener('click', chooseCaughtPet);
  storeCaughtPet.addEventListener('click', chooseCaughtPet);
  openScope.addEventListener('click', interactAtRanch);
  upgrades.button.addEventListener('click', showUpgrades);
  penAction.addEventListener('click', interactAtRanch);

  inputModeControls.addEventListener('click', event => {
    const choice = event.target.closest?.('button[data-control-mode]');
    if (!choice || scopeActive || inventoryDialog.open) return;
    inputPreferences.select(choice.dataset.controlMode);
    if (event.detail > 0) renderer.domElement.focus({ preventScroll: true });
  });
  inputPreferences.subscribe(applyInputPreference);
  function syncAudioControls(settings = audio.getSettings()) {
    const percent = Math.round(settings.volume * 100);
    audioMute.setAttribute('aria-pressed', String(settings.muted));
    audioVolume.value = String(percent);
    audioVolume.setAttribute('aria-valuetext', percent + '%');
    audioVolumeValue.value = percent + '%';
  }
  function unlockAudio(event) {
    if (!isPlatformPaused() && event.isTrusted && !event.repeat) audio.unlock(event);
  }
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) document.addEventListener(type, unlockAudio, true);
  function syncAudioVisibility() {
    audio.setHidden(document.hidden || !document.hasFocus() || isPlatformPaused());
    if (!isPlatformPaused() && !document.hidden && document.hasFocus() && rangeMode === 'training') audio.resume();
  }
  document.addEventListener('visibilitychange', syncAudioVisibility);
  window.addEventListener('blur', () => audio.setHidden(true));
  window.addEventListener('focus', syncAudioVisibility);
  window.addEventListener('pagehide', () => audio.setHidden(true));
  window.addEventListener('pageshow', syncAudioVisibility);
  syncAudioVisibility();
  syncAudioControls();
  audioMute.addEventListener('click', event => {
    const updated = audio.setMuted(!audio.getSettings().muted);
    syncAudioControls(updated);
    if (!updated.muted) unlockAudio(event);
  });
  audioVolume.addEventListener('input', () => syncAudioControls(audio.setVolume(audioVolume.valueAsNumber / 100)));
  inventoryButton.addEventListener('click', openPetInventory);
  inventoryClose.addEventListener('click', () => inventoryDialog.close());
  inventoryDialog.addEventListener('close', () => {
    resetImportPreview();
    inventoryButton.setAttribute('aria-expanded', 'false');
    player.setEnabled(!overviewMode && !scopeActive);
    updateRanchHud();
    restoreModalFocus(inventoryOpener);
    inventoryOpener = null;
  });
  inventoryTabs.addEventListener('click', event => {
    const tab = event.target.closest?.('[role=tab]');
    if (inventoryDialog.open && inventoryPanels.has(tab)) {
      selectInventoryTab(tab);
      tab.focus({ preventScroll: true });
    }
  });
  inventoryTabs.addEventListener('keydown', event => {
    if (!inventoryDialog.open || !inventoryPanels.has(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
    const length = inventoryTabButtons.length;
    const index = inventoryTabButtons.indexOf(event.target);
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? length - 1
      : offset ? (index + offset + length) % length : -1;
    if (next === -1) return; // Enter and Space activate the native button.
    event.preventDefault();
    for (const [i, tab] of inventoryTabButtons.entries()) tab.tabIndex = i === next ? 0 : -1;
    inventoryTabButtons[next].focus({ preventScroll: true });
  });
  inventoryTabs.addEventListener('focusout', event => {
    if (inventoryTabs.contains(event.relatedTarget)) return;
    for (const tab of inventoryTabButtons) tab.tabIndex = tab === inventoryTab ? 0 : -1;
  });
  inventoryPets.addEventListener('click', handlePetAction);
  function changeReservePage(delta, button, otherButton) {
    reservePage += delta;
    renderInventory();
    if (button.disabled && !otherButton.disabled) otherButton.focus({ preventScroll: true });
  }
  reservePrevious.addEventListener('click', () => changeReservePage(-1, reservePrevious, reserveNext));
  reserveNext.addEventListener('click', () => changeReservePage(1, reserveNext, reservePrevious));
  saveExport.addEventListener('click', () => {
    tickProduction();
    downloadSave(ranch.serializeSave(), 'moonshot-save.json');
  });
  saveOriginal.addEventListener('click', () => downloadSave(protectedSaveRaw, 'moonshot-previous-save.json'));
  saveChoose.addEventListener('click', () => {
    resetImportPreview();
    saveImportFile.click();
  });
  saveImportFile.addEventListener('change', reviewImportedFile);
  saveImportCancel.addEventListener('click', () => {
    resetImportPreview();
    inventoryResult('cancelled', 'Загрузка отменена. Прогресс не изменён.');
    saveChoose.focus({ preventScroll: true });
  });
  saveImportConfirm.addEventListener('click', confirmImport);
  window.addEventListener('blur', () => saveProgress());
  window.addEventListener('pagehide', () => saveProgress());
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveProgress(); });
  for (const event of ['focus', 'blur', 'pageshow', 'pagehide']) {
    window.addEventListener(event, resetProductionClock);
  }
  document.addEventListener('visibilitychange', resetProductionClock);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncWildlifeClock(); });
  window.addEventListener('focus', () => syncWildlifeClock());
  window.addEventListener('pageshow', () => syncWildlifeClock());
  exitScope.addEventListener('click', leaveScope);
  backMoon.addEventListener('click', () => { if (scopeZone !== 'moon') stepBackScope(); });
  findTransitDisk.addEventListener('click', locateTransitDisk);
  scopePreviousTarget.addEventListener('click', event => cycleScopeDestination(-1, event.detail > 0));
  scopeNextTarget.addEventListener('click', event => cycleScopeDestination(1, event.detail > 0));
  openExoSystems.addEventListener('click', showExoSystems);
  closeExoSystems.addEventListener('click', () => exoSystemsDialog.close());
  exoSystemChoice.addEventListener('change', () => listExoWorlds());
  exoSystemPicker.addEventListener('submit', selectExoWorld);
  observeExoStar.addEventListener('click', startStarObservation);
  exoSystemsDialog.addEventListener('close', () => {
    openExoSystems.setAttribute('aria-expanded', 'false');
    if (scopeActive && scopeCanObserve()) restoreModalFocus(exoMenuOpener);
    exoMenuOpener = null;
  });
  overview.addEventListener('click', () => setOverview(!overviewMode));
  window.addEventListener('keydown', event => {
    if (catchScene || rangeMode || event.repeat) return;
    const plainKey = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (activeFlight) {
      if (event.code === 'Escape') {
        event.preventDefault();
        if (event.isTrusted) finishScopeFlight(true);
      }
      return;
    }
    if (inventoryDialog.open) {
      if (plainKey && event.code === 'KeyI') {
        event.preventDefault();
        inventoryDialog.close();
      }
      return; // Native Escape closes the modal. No gameplay shortcuts pass through.
    }
    if (upgrades.isOpen) {
      if (plainKey && event.code === 'KeyU') {
        event.preventDefault();
        upgrades.close();
      }
      return;
    }
    if (planetPicker.isOpen) {
      if (plainKey && event.code === 'KeyM') {
        event.preventDefault();
        planetPicker.close();
      }
      return; // Native dialog owns Escape, focus and selection.
    }
    if (exoSystemsDialog.open) return; // Native selects and Escape own keyboard input.
    if (scopeActive) {
      if (plainKey && event.code === 'KeyG' && exoAccessOpen()) {
        event.preventDefault();
        showExoSystems(event);
      } else if (plainKey && event.code === 'KeyM') {
        event.preventDefault();
        showPlanetPicker(event);
      } else if (plainKey && event.code === 'KeyF') {
        event.preventDefault();
        locateTransitDisk();
      } else if (event.code === 'Escape') {
        event.preventDefault();
        cancelCenteredPurchase();
        if (!scopeLock.consumeEscape(event)) stepBackScope();
      } else if (event.code === 'KeyE') {
        event.preventDefault();
        stepBackScope();
      }
      return;
    }
    if (event.code === 'Escape' && event.isTrusted && catchChoicePetId !== null) {
      event.preventDefault();
      dismissCatchChoice();
      return;
    }
    if (event.code === 'KeyI' && plainKey) {
      event.preventDefault();
      openPetInventory();
    }
    if (event.code === 'KeyU' && plainKey) {
      event.preventDefault();
      showUpgrades(event);
    }
    if (event.code === 'KeyE') {
      event.preventDefault();
      interactAtRanch(event);
    }

    if (event.code === 'KeyR') reset();
    if (event.code === 'KeyH') toggleHelp();
    if (event.code === 'KeyV') setOverview(!overviewMode);
  });
  loadSavedRanch();
  startTutorial();
  renderRarityGuide();
  syncRanchHud();
  world.pen.setRabbits(ranchSnapshot.pen);
  reset();
  syncWildlifeClock();

  let resolution = Math.min(window.devicePixelRatio || 1, 1.65);
  function resize() {
    clearAnimalLabels();
    renderer.setPixelRatio(resolution);
    renderer.setSize(game.clientWidth, game.clientHeight, false);
    camera.aspect = game.clientWidth / Math.max(1, game.clientHeight);
    camera.fov = Math.max(57, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(26)) / camera.aspect)));
    camera.updateProjectionMatrix();
    mapCamera.aspect = camera.aspect;
    mapCamera.fov = mapCamera.aspect < 0.8 ? 78 : 57;
    const scale = mapCamera.aspect < 0.8 ? 2 : 1;
    mapCamera.position.set(0, 51 * scale, -18 * scale);
    mapCamera.lookAt(0, 0, 5);
    mapCamera.updateProjectionMatrix();
    refreshLensDiameter();
  }
  window.addEventListener('resize', () => {
    if (scopeActive && !activeFlight) interruptPan();
    resize();
  });
  resize();

  let previous = platformGameplayNow();
  let measuredFrames = 0, measuredTime = 0, paintedRanch = false;
  let previousInert = null, focusBeforePause = null;
  function applyPlatformPause(paused) {
    previous = platformGameplayNow();
    resetProductionClock();
    if (paused) {
      if (previousInert === null) {
        previousInert = Boolean(document.body.inert);
        focusBeforePause = document.activeElement;
      }
      document.body.inert = true;
      clearFocus();
      clearScopeAperture();
      scopeLock.release();
      if (scopeActive && !activeFlight) interruptPan();
    } else if (previousInert !== null) {
      document.body.inert = previousInert;
      previousInert = null;
      if (document.hasFocus() && focusBeforePause?.isConnected) focusBeforePause.focus?.({preventScroll:true});
      focusBeforePause = null;
    }
    syncAudioVisibility();
    syncTutorial();
  }
  subscribePlatformPause(applyPlatformPause);
  if (isPlatformPaused()) applyPlatformPause(true);

  const perkShop = createPerkShop({onPurchase:purchasePlatformPerk,onRefresh:refreshPlatformPerks});
  let appliedEntitlements = getPlatformPerkEntitlements();
  const unsubscribePerks = subscribePlatformPerkStore(view => {
    perkShop.render(view);
    if (view.entitlements.income === appliedEntitlements.income && view.entitlements.range === appliedEntitlements.range) return;
    appliedEntitlements = view.entitlements;
    // Do not attribute any preceding sample of active time to a newly enabled perk.
    resetProductionClock();
    syncRanchHud();
    if (upgrades.isOpen) upgrades.render(ranchSnapshot);
  });
  perkShop.render(getPlatformPerkState());
  window.addEventListener('pagehide',event=>{
    if(event.persisted)return;
    unsubscribePerks();
    perkShop.dispose();
  });
  function syncTutorial(activeMs = 0) {
    if (!tutorial || !tutorialView) return;
    let step = tutorial.getStep();
    const context = scopeActive ? 'scope' : 'ranch';
    const allowed = tutorialPageActive && scopeCanObserve() &&
      !overviewMode && !activeFlight && flightRevealStart === null &&
      !rangeMode && !range.active && !catchScene && catchChoice.hidden &&
      controls.hidden && !inputModeControls.open && !tutorialRoomControls?.open &&
      tutorialRoom?.dataset.state !== 'connecting' && tutorialRoom?.dataset.state !== 'reconnecting' &&
      !inventoryDialog.open && !upgrades.isOpen && !planetPicker.isOpen && !exoSystemsDialog.open;
    let visible = Boolean(step && allowed && (context === 'ranch' || step === 'catch'));
    if (visible && step === 'mars' && tutorialView.canFit?.() !== false) {
      tutorial.advanceVisible(activeMs);
      step = tutorial.getStep();
      visible = Boolean(step);
    }
    const owned = step === 'pen' ? ranch.getSnapshot() : null;
    const petInReserve = Boolean(owned && !owned.heldPet && owned.reserve.length > 0);
    const penFull = Boolean(owned && owned.pen.length >= owned.capacity);
    const key = [step,effectiveInputMode,context,visible,petInReserve,penFull].join(':');
    if (key === tutorialPaintKey) return;
    tutorialPaintKey = key;
    tutorialView.render({step,inputMode:effectiveInputMode,context,visible,petInReserve,penFull});
    lastLabelSample = -Infinity;
  }
  function startTutorial() {
    // Match the explicit tab isolation of local multiplayer even in a Yandex
    // room profile whose gameplay save itself remains origin-local.
    // The Yandex solo shell also has an informational #onlinePanel. Only the
    // real room bridge supplies #onlineControls and needs per-tab guide flags.
    const room = Boolean(tutorialRoomControls);
    const navigation = performance.getEntriesByType?.('navigation')?.[0]?.type;
    tutorial = createTutorialController({
      storage:createTutorialProgressStorage({room}),
      snapshot:ranch.getSnapshot(),
      protectExisting:saveMode === 'invalid-existing',
      discardInherited:room && navigation === 'navigate',
    });
    tutorialView = createTutorialView({
      onDismiss() {
        tutorial.dismiss();
        syncTutorial();
      },
      onReplay() {
        tutorial.replay();
        if (!controls.hidden) toggleHelp();
        syncTutorial();
      },
    });
    const resume = () => { tutorialPageActive = true;syncTutorial(); };
    const surface = () => syncTutorial();
    document.addEventListener('visibilitychange',surface);
    window.addEventListener('focus',surface);
    window.addEventListener('blur',surface);
    window.addEventListener('pageshow',resume);
    window.addEventListener('pagehide',event=>{
      tutorialPageActive = false;
      syncTutorial();
      if (event.persisted) return;
      document.removeEventListener('visibilitychange',surface);
      window.removeEventListener('focus',surface);
      window.removeEventListener('blur',surface);
      window.removeEventListener('pageshow',resume);
      tutorialView.dispose();
    });
    syncTutorial();
  }
  function renderRanchFrame(view) {
    renderer.render(scene, view);
    paintedRanch = true;
  }
  function frame(stamp) {
    const now = platformGameplayNow(stamp);
    if (isPlatformPaused()) {
      // A startup ad may pause before the first frame; still paint once so Ready can be sent.
      if (!paintedRanch) renderRanchFrame(camera);
      previous = now;
      requestAnimationFrame(frame);
      return;
    }
    const duration = Math.max(0, (now - previous) / 1000);
    previous = now;
    const dt = Math.min(duration, 0.05);
    elapsed += dt;
    syncWildlifeClock();
    tickProduction();
    if (scopeActive && !activeFlight) {
      const observing = canAimScope();
      if (!observing || duration > .75) clearFocus();
      const scene = activeScopeScene();
      const animal = isPlanetRoute(focusTarget) ? null : focusTarget;
      scene.update(dt, elapsed, camera.aspect, animal, animal ? focusProgress : 0);
      const hit = observing ? pickScopeTarget() : null;
      if (!matchesScopeFocus(hit)) {
        focusTarget = hit;
        focusWildToken = wildTokenFor(hit);
        focusSince = hit ? now : 0;
        focusProgress = 0;
      } else if (hit) {
        const route = isPlanetRoute(hit);
        if (route && !isZoneUnlocked(ranchSnapshot.unlockedZones, hit.destination)) {
          focusSince = now;
          focusProgress = 0;
        } else {
          focusProgress = Math.min((now - focusSince) / (route ? PLANET_HOLD_MS : HOLD_MS), 1);
        }
      }
      updatePurchaseDwell(now, scene, hit, scopePurchaseOffer(hit));
      updateScopeHud();
      if (purchaseDwell?.progress >= 1) completePlanetPurchase();
      else if (focusProgress >= 1 && focusTarget) {
        if (isPlanetRoute(focusTarget)) {
          const route = focusTarget;
          if (pickScopeTarget() !== route || !isPlanetRoute(route)) {
            clearFocus();
            updateScopeHud();
          } else {
            if (scopeZone === 'moon') {
              moonReturnYaw = scopeYaw;
              moonReturnPitch = scopePitch;
            }
            startScopeFlight(route.destination);
          }
        } else {
          const candidate = focusTarget;
          const token = focusWildToken;
          // Check both the actual center ray and UTC again immediately before the atomic claim.
          const aimed = pickScopeTarget();
          syncWildlifeClock();
          if (aimed === candidate && token === focusWildToken && matchesScopeFocus(candidate)) {
            collectScopePet(candidate, token);
          } else {
            clearFocus();
            updateScopeHud();
          }
        }
      }
    }
    if (activeFlight) {
      drawScopeFlight(now);
    } else if (scopeActive) {
      const scene = activeScopeScene();
      renderer.render(scene.scene, scene.camera);
      drawAnimalLabels(now, scene.camera, scene);
    } else {
      if (catchScene) {
        if (catchScene.animation.update(duration)) {
          const { petId, progressNotice } = catchScene;
          catchScene = null;
          ranchHud.hidden = animalLabelLayer.hidden = false;
          showCatchChoice(petId, progressNotice);
        }
      } else if (!overviewMode && !rangeMode) player.update(dt, elapsed);
      updateRanchHud();
      range.update(now);
      const view = range.view ?? (overviewMode ? mapCamera : camera);
      world.update(elapsed, dt, view);
      renderRanchFrame(view);
      catchScene?.animation.render(renderer);
      drawAnimalLabels(now, view);
    }
    drawFlightReveal(now);
    syncTutorial(dt * 1000);
    if (!document.hidden && document.hasFocus() && duration < 2) {
      measuredFrames++;
      measuredTime += duration;
      if (measuredTime >= 3) {
        if (measuredFrames / measuredTime < 38 && resolution > .7) {
          resolution = Math.max(.7, resolution * .88);
          resize();
        }
        measuredTime = 0;
        measuredFrames = 0;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

try {
  run();
} catch (exception) {
  console.error(exception);
  error.hidden = false;
  error.textContent = 'Не удалось запустить 3D-сцену. Проверьте поддержку WebGL 2 в браузере.';
}





