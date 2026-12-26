import { SOLAR_ZONES, NAVIGABLE_PROGRESSION_ORDER, ALL_PROGRESSION_ORDER, EXOPLANET_GATE_ZONE, isZoneUnlocked } from './solar-system.js';
import { EXO_SYSTEMS, isExoZone } from './exo-catalog.js';
import { zoneRequirements, exoResearchRequirement } from './ranch-economy.js';

export function planetAccess(id, unlockedZones, progression) {
  if (isZoneUnlocked(unlockedZones, id)) return null;
  const required = zoneRequirements(id);
  if (!required) return null;
  const next = ALL_PROGRESSION_ORDER.find(id => !unlockedZones.includes(id));
  const calibrationGoal = exoResearchRequirement(id);
  const calibration = calibrationGoal > 0 ? {
    required:calibrationGoal, source:ALL_PROGRESSION_ORDER[ALL_PROGRESSION_ORDER.indexOf(id) - 1],
    points:id === next ? progression.research ?? 0 : 0,
  } : null;
  const ready = progression.distance >= required.distance && progression.telescopeLevel >= required.telescopeLevel &&
    (!calibration || calibration.points >= calibration.required);
  const state = id !== next ? 'prerequisite' : ready ? 'available' : 'insufficient';
  return { destination:id, next, required, state, ...(calibration ? { calibration } : {}) };
}

export function requirementText({ telescopeLevel, distance }) {
  return 'Телескоп ур. ' + telescopeLevel + ' · ' + distance.toLocaleString('ru-RU') + ' м';
}

export function calibrationText({source, points, required}) {
  return 'Калибровка · ' + SOLAR_ZONES[source].label + ' · ' + points + ' / ' + required;
}

export function planetPickerGroups(current, unlockedZones, progression) {
  const makePlanet = id => {
    const unlocked = isZoneUnlocked(unlockedZones, id);
    const access = planetAccess(id, unlockedZones, progression);
    const behindNeptune = isExoZone(id) && !unlockedZones.includes(EXOPLANET_GATE_ZONE);
    const selectable = id !== current && id !== 'moon' && !behindNeptune;
    const status = id === current ? 'Текущая планета'
      : unlocked ? 'Открыта'
      : behindNeptune ? 'После Нептуна'
      : access.state === 'prerequisite' ? 'Закрыта'
      : access.state === 'insufficient'
        ? access.calibration && access.calibration.points < access.calibration.required ? 'Нужна калибровка' : 'Нужны улучшения'
        : 'Можно открыть';
    return { id, label: SOLAR_ZONES[id].label, status, required:access?.required, selectable,
      calibration:behindNeptune ? null : access?.calibration };
  };
  const solarIds = NAVIGABLE_PROGRESSION_ORDER.filter(id => id !== 'moon' || current === 'moon');
  return [
    { id: 'solar', label: 'Солнечная система', planets: solarIds.map(makePlanet) },
    ...EXO_SYSTEMS.map(system => ({ id: system.id, label: system.label, planets: system.planets.map(makePlanet) })),
  ];
}
