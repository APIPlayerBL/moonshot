import { PROGRESSION_ORDER } from './ranch-economy.js';
import { wildlifeSeedsForGeneration } from './wildlife-clock.js';
import { EXO_SYSTEMS, EXO_ZONE_IDS, EXO_ZONES, isExoZone } from './exo-catalog.js';

function zone(id, label, multiplier, atmospheric, species) {
  return Object.freeze({ id, label, multiplier, atmospheric, species: Object.freeze(species) });
}

const BASE_SOLAR_ZONES = Object.freeze({
  moon: zone('moon', 'Луна', 1, false, ['rabbit', 'rabbit', 'rabbit', 'rabbit']),
  mercury: zone('mercury', 'Меркурий', 5, false, ['mercury-sunskink', 'mercury-craterbeetle']),
  venus: zone('venus', 'Венера', 8, false, ['venus-mistmoth', 'venus-cloudslug']),
  earth: zone('earth', 'Земля', 12, false, ['earth-redpanda', 'earth-treefrog']),
  mars: zone('mars', 'Марс', 3, false, ['mars-fox', 'mars-tortoise']),
  jupiter: zone('jupiter', 'Юпитер', 18, true, ['jupiter-stormray', 'jupiter-jetjelly']),
  saturn: zone('saturn', 'Сатурн', 26, true, ['saturn-ringfin', 'saturn-hazecrab']),
  uranus: zone('uranus', 'Уран', 38, true, ['uranus-kiteray', 'uranus-frostshrimp']),
  neptune: zone('neptune', 'Нептун', 55, true, ['neptune-deepwhale', 'neptune-lanternsquid']),
});

// Keep the historic Sol ledger stable for saved wildlife slots.
export const SOLAR_ZONE_IDS = Object.freeze(Object.keys(BASE_SOLAR_ZONES));
const EXO_ORIGIN_MULTIPLIERS = Object.freeze([58, 59, 61, 62, 64, 65, 67, 68, 70, 72]);
export const SOLAR_ZONES = Object.freeze({
  ...BASE_SOLAR_ZONES,
  ...Object.fromEntries(EXO_ZONE_IDS.map(id => {
    const data = EXO_ZONES[id];
    return [id, Object.freeze({ ...data, multiplier: EXO_ORIGIN_MULTIPLIERS[Math.floor(data.ordinal / 5)] })];
  })),
});
export const WORLD_ZONE_IDS = Object.freeze([...SOLAR_ZONE_IDS, ...EXO_ZONE_IDS]);
export const EXOPLANET_ZONE_IDS = EXO_ZONE_IDS;
export const EXOPLANET_SYSTEMS = EXO_SYSTEMS;
export const EXOPLANET_SYSTEM_BY_ID = Object.freeze(Object.fromEntries(EXO_SYSTEMS.map(system => [system.id, system])));
export const isExoplanetZone = isExoZone;
export const NAVIGABLE_PROGRESSION_ORDER = Object.freeze(PROGRESSION_ORDER.filter(id => id !== 'earth'));
export const NAVIGABLE_ZONE_IDS = NAVIGABLE_PROGRESSION_ORDER;
export const SOLAR_PLANET_IDS = Object.freeze(NAVIGABLE_ZONE_IDS.filter(id => id !== 'moon'));
export const SOLAR_PLANETS = Object.freeze(SOLAR_PLANET_IDS.map(id => SOLAR_ZONES[id]));

export const isNavigableSolarZone = id => typeof id === 'string' && NAVIGABLE_ZONE_IDS.includes(id);
export const PLAYABLE_ZONE_IDS = Object.freeze([...NAVIGABLE_ZONE_IDS, ...EXO_ZONE_IDS]);
export const ALL_PROGRESSION_ORDER = PLAYABLE_ZONE_IDS;
export const isPlayableZone = id => isNavigableSolarZone(id) || isExoplanetZone(id);
export const EXOPLANET_GATE_ZONE = 'neptune';

// Distant systems are navigation destinations after Neptune, never 50 new purchase entries.
export function isZoneUnlocked(unlockedZones, id) {
  if (!Array.isArray(unlockedZones)) return false;
  if (isExoplanetZone(id)) return unlockedZones.includes(id);
  return isNavigableSolarZone(id) && unlockedZones.includes(id);
}

export function nextSolarZone(id) {
  const index = NAVIGABLE_PROGRESSION_ORDER.indexOf(id);
  return index < 0 ? null : NAVIGABLE_PROGRESSION_ORDER[index + 1] ?? null;
}

export function nextTransitZone(id) {
  const index = PLAYABLE_ZONE_IDS.indexOf(id);
  return index < 0 ? null : PLAYABLE_ZONE_IDS[index + 1] ?? null;
}

export function transitChoices(origin, unlockedZones) {
  const destinations = unlockedZones.includes(EXOPLANET_GATE_ZONE) ? PLAYABLE_ZONE_IDS : NAVIGABLE_ZONE_IDS;
  return destinations.filter(id => id !== 'moon' && id !== origin);
}

export function wildlifeSeedForZone(generation, id) {
  if (typeof id !== 'string' || !Object.hasOwn(SOLAR_ZONES, id)) return null;
  const { seed, moonSeed, marsSeed } = wildlifeSeedsForGeneration(generation);
  if (id === 'moon') return moonSeed;
  if (id === 'mars') return marsSeed;
  const slot = WORLD_ZONE_IDS.indexOf(id);
  const x = Math.imul((seed ^ Math.imul(slot + 1, 0x9e3779b9)) ^ 0x3c6ef372, 0x85ebca6b);
  return (x ^ (x >>> 16)) >>> 0;
}
