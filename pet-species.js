import { WORLD_ZONE_IDS, SOLAR_ZONES } from './solar-system.js';
import { EXO_SPECIES } from './exo-catalog.js';

export const DEFAULT_PET_SPECIES = 'rabbit';
const LABELS = Object.freeze({
  rabbit: 'Кролик',
  'mercury-sunskink': 'Солнечный сцинк',
  'mercury-craterbeetle': 'Кратерный жук',
  'venus-mistmoth': 'Туманная моль',
  'venus-cloudslug': 'Облачный слизень',
  'earth-redpanda': 'Красная панда',
  'earth-treefrog': 'Древесная лягушка',
  'mars-fox': 'Марсианская лиса',
  'mars-tortoise': 'Панцирник',
  'jupiter-stormray': 'Грозовой скат',
  'jupiter-jetjelly': 'Струйная медуза',
  'saturn-ringfin': 'Кольцеплав',
  'saturn-hazecrab': 'Дымчатый краб',
  'uranus-kiteray': 'Небесный скат',
  'uranus-frostshrimp': 'Морозная креветка',
  'neptune-deepwhale': 'Глубинный кит',
  'neptune-lanternsquid': 'Кальмар-фонарь',
});

export const PET_SPECIES = Object.freeze(Object.fromEntries(WORLD_ZONE_IDS.flatMap(zone => {
  const { multiplier, species } = SOLAR_ZONES[zone];
  return [...new Set(species)].map(id => [id, Object.freeze({ label: LABELS[id] ?? EXO_SPECIES[id]?.label, zone, multiplier })]);
})));

export function validPetSpecies(species) {
  return typeof species === 'string' && Object.hasOwn(PET_SPECIES, species);
}
