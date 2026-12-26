import {createPlanetZone} from './planet-zone.js';
import {createMarsEnvironment} from './mars-environment.js';
import {createMarsCreature} from './mars-visuals.js';

/** Mars retains its own terrain, optics and original fox/tortoise rigs. */
export function createMars(options={}){
  return createPlanetZone('mars',{
    ...options,environmentFactory:createMarsEnvironment,creatureFactory:createMarsCreature,
  });
}
